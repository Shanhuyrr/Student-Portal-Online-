"""Flask API. It joins the React pages to the Oracle database. All changes go through the PL/SQL package `portal`."""
import json, math, os, re, secrets, time
from datetime import datetime
from functools import wraps
import oracledb
from flask import Flask, jsonify, request, session
import views
from seed import hash_password, new_password

oracledb.defaults.fetch_lobs = False
app = Flask(__name__)
app.config.update(SECRET_KEY=os.environ['SECRET_KEY'], SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE='Strict', SESSION_COOKIE_SECURE=os.environ.get('HTTPS') == '1', PERMANENT_SESSION_LIFETIME=7200, MAX_CONTENT_LENGTH=1_000_000)
pool = oracledb.create_pool(user=os.environ.get('DB_USER', 'portal'), password=os.environ['DB_PASSWORD'], dsn=os.environ.get('DB_DSN', 'localhost/FREEPDB1'), min=1, max=8)
FACE_LIMIT = 0.5  # distance between two face prints. Lower is stricter.

class Problem(Exception): pass

@app.errorhandler(Problem)
def problem(e): return jsonify(error=str(e)), 400

def plain(name, v):
    if isinstance(v, datetime): return v.strftime('%Y-%m-%dT%H:%M' if name.endswith('_at') or name == 'locked_until' else '%Y-%m-%d')
    return v
def rows(sql, **binds):
    with pool.acquire() as con, con.cursor() as cur:
        cur.execute(sql, binds)
        names = [d[0].lower() for d in cur.description]
        return [{n: plain(n, v) for n, v in zip(names, r)} for r in cur]
def call(name, *args, out=False):
    """Runs one PL/SQL procedure in one transaction. Rule messages from the package go to the screen."""
    with pool.acquire() as con, con.cursor() as cur:
        extra = [cur.var(int)] if out else []
        try:
            cur.callproc('portal.' + name, [*args, *extra])
            con.commit()
        except oracledb.DatabaseError as e:
            con.rollback()
            err = e.args[0]
            if err.code == 20001: raise Problem(err.message.split('\n')[0].split(': ', 1)[1])
            app.logger.error('%s: %s', name, err.message)
            raise Problem('This could not be saved. Please check the form.')
        return extra[0].getvalue() if out else None

def load(u):
    """Reads only the rows this person may see."""
    i, role = u['id'], u['role']
    D = {'users': [u], 'checkins': [], 'activity_log': [], 'notices': rows('select * from notices'), 'staff': rows('select * from staff')}
    if role == 'admin':
        D['users'] = rows('select id, role, active, face_required, nvl2(face, 1, 0) face from users')
        for t in ('students', 'courses', 'slots', 'enrolments', 'attendance', 'history', 'exams', 'questions', 'attempts', 'fees'): D[t] = rows(f'select * from {t}')
        D['checkins'] = rows('select * from checkins order by checkin_at desc fetch first 200 rows only')
        D['activity_log'] = rows('select * from activity_log order by id desc fetch first 200 rows only')
    elif role == 'staff':
        mine = '(select code from courses where staff_id = :i)'
        D['courses'] = rows('select * from courses where staff_id = :i', i=i)
        for t in ('slots', 'enrolments', 'attendance', 'exams'): D[t] = rows(f'select * from {t} where code in {mine}', i=i)
        for t in ('questions', 'attempts'): D[t] = rows(f'select * from {t} where exam_id in (select id from exams where code in {mine})', i=i)
        D['students'] = rows(f'select * from students where roll in (select roll from enrolments where code in {mine})', i=i)
    else:
        mine = '(select code from enrolments where roll = :i)'
        for t in ('students', 'enrolments', 'attendance', 'history', 'attempts', 'fees', 'checkins'): D[t] = rows(f'select * from {t} where roll = :i', i=i)
        for t in ('courses', 'slots', 'exams'): D[t] = rows(f'select * from {t} where code in {mine}', i=i)
        D['questions'] = rows(f'select id, exam_id, mark from questions where exam_id in (select id from exams where code in {mine})', i=i)
    return D
def me(u):
    D = load(u)
    return views.admin(D) if u['role'] == 'admin' else views.staff(D, u['id']) if u['role'] == 'staff' else views.student(D, u['id'])

def account(i): return next(iter(rows('select * from users where id = :i', i=i)), None)
def signed_in(*roles):
    def wrap(f):
        @wraps(f)
        def go(*a, **k):
            u = account(session.get('id', '')) if session.get('ok') else None
            # A new password signs out every older session.
            if not u or not u['active'] or session.get('v') != u['salt'][:8]:
                if session.get('ok'): session.clear()  # keep a sign in that still waits for the face
                return jsonify(error='Please sign in.'), 401
            if roles and u['role'] not in roles: return jsonify(error='You are not allowed to do this.'), 403
            return f(u, *a, **k)
        return go
    return wrap
def body():
    if not request.is_json: raise Problem('Send JSON.')
    b = request.get_json(silent=True)
    if not isinstance(b, (dict, list)): raise Problem('Send JSON.')
    return b

@app.post('/api/login')
def login():
    b = body()
    i = str(b.get('id', '')).strip().lower()[:30]
    with pool.acquire() as con, con.cursor() as cur: state = cur.callfunc('portal.login_state', str, [i])
    if state == 'locked': raise Problem('Too many wrong passwords. Try again in 10 minutes.')
    u = account(i)
    good = secrets.compare_digest(hash_password(str(b.get('password', ''))[:100], u['salt'] if u else '00' * 16), u['pass_hash'] if u else 'x')
    if not good:
        call('login_done', i, 0)
        raise Problem('Wrong ID or password.')
    if state == 'blocked': raise Problem('This account is blocked. Please contact the admin.')
    session.clear()
    session.permanent = True
    session.update(id=i, v=u['salt'][:8], ok=not u['face_required'], tries=0)
    if session['ok']: call('login_done', i, 1)
    return jsonify(need=None if session['ok'] else 'match' if u['face'] else 'enrol')

@app.post('/api/face')
def face():
    """The browser sends 128 numbers that describe the face, never the picture. The comparison is done here."""
    u = account(session.get('id', ''))
    if not u or session.get('v') != u['salt'][:8]: return jsonify(error='Please sign in.'), 401
    f = body().get('face')
    if not (isinstance(f, list) and len(f) == 128 and all(isinstance(x, (int, float)) and abs(x) < 2 for x in f)): raise Problem('The face was not read. Please try again.')
    if not u['face']: call('save_face', u['id'], json.dumps(f))
    elif math.dist(f, json.loads(u['face'])) > FACE_LIMIT:
        session['tries'] = session.get('tries', 0) + 1
        if session['tries'] >= 5: call('login_done', u['id'], 0); session.clear(); return jsonify(error='The face did not match 5 times. Please sign in again.'), 401
        raise Problem('This face does not match the account.')
    session.update(ok=True, face=int(time.time()))
    call('login_done', u['id'], 1)
    if u['role'] == 'student': call('checkin', u['id'])
    return jsonify(ok=True)

@app.post('/api/logout')
def logout(): session.clear(); return jsonify(ok=True)

@app.get('/api/me')
@signed_in()
def get_me(u): return jsonify(me(u))

@app.post('/api/exam/<int:n>/start')
@signed_in('student')
def start(u, n):
    if u['face_required'] and time.time() - session.get('face', 0) > 600: raise Problem('Please check your face again.')
    call('start_attempt', u['id'], n)
    a = rows('select a.started_at, x.minutes, extract(day from (systimestamp - a.started_at) * 86400) gone from attempts a join exams x on x.id = a.exam_id where a.exam_id = :n and a.roll = :r', n=n, r=u['id'])[0]
    return jsonify(left=max(0, a['minutes'] * 60 - int(a['gone'])), questions=[views.question(q) for q in rows('select id, body, a, b, c, d, mark from questions where exam_id = :n order by id', n=n)])

@app.post('/api/exam/<int:n>/submit')
@signed_in('student')
def submit(u, n):
    b = body()
    call('submit_attempt', u['id'], n, json.dumps(b.get('answers', [])), min(int(b.get('leaves', 0)), 9999))
    return jsonify(ok=True)

def fresh(): p, s = new_password(), secrets.token_hex(16); return p, hash_password(p, s), s
def save_person(proc, u, b, key):
    b[key] = str(b.get(key, '')).strip().lower()
    p, h, s = (None, None, None) if account(b[key]) else fresh()
    call(proc, u['id'], json.dumps(b), h, s)
    return {'password': p}
def do_password(u, b):
    old, new = str(b.get('old', '')), str(b.get('password', ''))
    if not secrets.compare_digest(hash_password(old, u['salt']), u['pass_hash']): raise Problem('The old password is wrong.')
    if len(new) < 8 or not re.search(r'\d', new) or not re.search('[A-Za-z]', new): raise Problem('Use 8 or more characters with letters and numbers.')
    s = secrets.token_hex(16)
    call('set_password', u['id'], u['id'], hash_password(new, s), s)
    session['v'] = s[:8]
def do_reset(u, b): p, h, s = fresh(); call('set_password', u['id'], b['id'], h, s); return {'password': p}

ACTIONS = {
    'password': (None, do_password),
    'exam_save': (('staff', 'admin'), lambda u, b: {'id': call('save_exam', u['id'], json.dumps(b), out=True)}),
    'exam_status': (('staff', 'admin'), lambda u, b: call('exam_status', u['id'], b['id'], b['status'])),
    'marks': (('staff', 'admin'), lambda u, b: call('save_marks', u['id'], b['code'], json.dumps(b['rows']))),
    'attendance': (('staff', 'admin'), lambda u, b: call('save_attendance', u['id'], b['code'], b['day'], json.dumps(b['present']))),
    'notice': (('staff', 'admin'), lambda u, b: {'id': call('add_notice', u['id'], u['id'] if u['role'] == 'admin' else next(t['name'] for t in rows('select name from staff where id = :i', i=u['id'])), b['title'], b['body'], b['audience'], out=True)}),
    'notice_delete': (('admin',), lambda u, b: call('delete_notice', u['id'], b['id'])),
    'publish': (('admin',), lambda u, b: call('publish', u['id'], b['code'], int(bool(b['on'])))),
    'fee': (('admin',), lambda u, b: call('pay_fee', u['id'], b['roll'], b['semester'])),
    'access': (('admin',), lambda u, b: call('set_user', u['id'], b['id'], int(bool(b['active'])), int(bool(b['faceRequired'])), int(bool(b.get('resetFace'))))),
    'student': (('admin',), lambda u, b: save_person('save_student', u, b, 'roll')),
    'staff': (('admin',), lambda u, b: save_person('save_staff', u, b, 'id')),
    'reset_password': (('admin',), do_reset),
}
@app.post('/api/do/<name>')
@signed_in()
def do(u, name):
    if name not in ACTIONS: return jsonify(error='Not found.'), 404
    roles, run = ACTIONS[name]
    if roles and u['role'] not in roles: return jsonify(error='You are not allowed to do this.'), 403
    try: return jsonify(run(u, body()) or {'ok': True})
    except (KeyError, TypeError, ValueError): raise Problem('Something is missing in the form.')

@app.after_request
def private(r): r.headers['Cache-Control'] = 'no-store'; return r

if __name__ == '__main__': app.run(port=5000)
