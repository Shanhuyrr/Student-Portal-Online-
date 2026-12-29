"""Checks the API against a real Oracle database. Run: SEED=seed.json pytest"""
import json, os
import views
from app import app

D = json.load(open(os.environ['SEED']))
PW = {u['id']: u['password'] for u in D['users']}
A, B = 'f26-cs-001', 'f26-cs-002'
ONE, TWO = [0.1] * 128, [-0.1] * 128
LIVE = next(x for x in D['exams'] if x['code'].startswith('cs-1') and x['status'] == 'live')

def client(i, face=ONE):
    c = app.test_client()
    r = c.post('/api/login', json={'id': i, 'password': PW[i]}).json
    if r['need']: assert c.post('/api/face', json={'face': face}).status_code == 200
    return c
def do(c, name, /, **b): return c.post('/api/do/' + name, json=b)

def test_oracle_and_memory_views_agree():
    for i in ('admin', 'staff-001', 'f23-ai-125'):
        u = next(u for u in D['users'] if u['id'] == i)
        got, want = client(i).get('/api/me').json, json.loads(json.dumps(views.build(D, u)))
        for k in set(want) - {'user', 'log', 'checkins', 'students'}: assert got[k] == want[k], (i, k)
def test_student_sees_only_own_rows():
    c = client(A)
    text = c.get('/api/me').get_data(as_text=True)
    assert A in text and B not in text and 'answer' not in text and 'pass_hash' not in text
    assert do(c, 'marks', code='cs-101', rows=[]).status_code == 403
    assert do(c, 'reset_password', id=B).status_code == 403
def test_face_must_pass():
    c = app.test_client()
    assert c.post('/api/login', json={'id': B, 'password': PW[B]}).json['need'] == 'enrol'
    assert c.get('/api/me').status_code == 401
    assert c.post('/api/face', json={'face': ONE}).status_code == 200
    c = app.test_client()
    assert c.post('/api/login', json={'id': B, 'password': PW[B]}).json['need'] == 'match'
    assert c.post('/api/face', json={'face': TWO}).status_code == 400 and c.get('/api/me').status_code == 401
def test_lock_after_five():
    c, i = app.test_client(), 'f26-cs-009'
    for _ in range(5): assert 'Wrong' in c.post('/api/login', json={'id': i, 'password': 'no'}).json['error']
    assert 'Too many' in c.post('/api/login', json={'id': i, 'password': PW[i]}).json['error']
def test_exam_flow():
    c, n = client(A), LIVE['id']
    assert c.post(f'/api/exam/{n}/submit', json={'answers': []}).status_code == 400
    q = c.post(f'/api/exam/{n}/start', json={}).json
    assert len(q['questions']) == 5 and 'a' not in q['questions'][0] and 590 < q['left'] <= 600
    right = {x['id']: x['answer'] for x in D['questions']}
    assert c.post(f'/api/exam/{n}/submit', json={'answers': [{'id': x['id'], 'a': right[x['id']]} for x in q['questions'][:3]]}).status_code == 200
    assert c.post(f'/api/exam/{n}/start', json={}).status_code == 400
    mine = lambda: next(x for x in c.get('/api/me').json['exams'] if x['id'] == n)['attempt']['score']
    assert mine() is None
    other = next(x for x in D['exams'] if x['code'].startswith('ai-1') and x['status'] == 'live')
    assert c.post(f"/api/exam/{other['id']}/start", json={}).status_code == 400
    teacher = next(x['staff_id'] for x in D['courses'] if x['code'] == LIVE['code'])
    wrong = next(s['id'] for s in D['staff'] if s['id'] != teacher)
    assert do(client(wrong), 'exam_status', id=n, status='closed').status_code == 400
    assert do(client(teacher), 'exam_status', id=n, status='closed').status_code == 200
    assert mine() == 6
def test_staff_work():
    code = 'cs-101'
    c = client(next(x['staff_id'] for x in D['courses'] if x['code'] == code))
    e = {'code': code, 'title': 'Mid quiz', 'kind': 'online', 'date': '2027-01-10', 'time': '10:00', 'minutes': 15, 'room': None, 'questions': [{'q': 'Two plus two?', 'o': ['3', '4', '5', '6'], 'a': 'b', 'mark': 5}]}
    n = do(c, 'exam_save', **e).json['id']
    assert do(c, 'exam_save', **e, id=n).json['id'] == n
    assert do(c, 'exam_status', id=n, status='live').status_code == 200
    assert do(c, 'marks', code=code, rows=[{'roll': A, 'mid': 25, 'work': 18, 'final': 45}]).status_code == 200
    assert do(c, 'marks', code=code, rows=[{'roll': A, 'mid': 99, 'work': 18, 'final': 45}]).status_code == 400
    assert do(c, 'attendance', code=code, day='2026-12-01', present=[A]).status_code == 200
    s = client(A).get('/api/me').json
    k = next(x for x in s['courses'] if x['code'] == code)
    assert k['marks']['total'] == 88 and k['marks']['grade'] == 'A' and ['2026-12-01', 1] in k['days']
def test_admin_work():
    c = client('admin')
    new = {'roll': 'f26-cs-200', 'name': 'Test Student', 'father': 'Test Father', 'gender': 'Male', 'dept': 'cs', 'semester': 1, 'section': 'A', 'email': 'f26-cs-200@portal.example', 'phone': None, 'city': 'Haripur', 'dob': '2007-05-05'}
    PW[new['roll']] = do(c, 'student', **new).json['password']
    assert len(client(new['roll']).get('/api/me').json['courses']) == 5
    assert do(c, 'student', **{**new, 'roll': 'x'}).status_code == 400
    assert do(c, 'access', id=new['roll'], active=False, faceRequired=True).status_code == 200
    assert 'blocked' in app.test_client().post('/api/login', json={'id': new['roll'], 'password': PW[new['roll']]}).json['error']
    old = client('f26-cs-003')
    PW['f26-cs-003'] = do(c, 'reset_password', id='f26-cs-003').json['password']
    assert old.get('/api/me').status_code == 401
    assert do(c, 'publish', code='cs-103', on=True).status_code == 200
    assert do(c, 'staff', id='staff-025', name='New Teacher', gender='Male', post='Lecturer', dept='cs', email='staff-025@portal.example', phone=None).json['password']
    assert do(c, 'notice', title='Hello', body='Text', audience='all').status_code == 200
