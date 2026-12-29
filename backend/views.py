"""Turns table rows into what each person may see. app.py gives it only the rows of the signed-in person."""
from collections import defaultdict

GRADES = [(85, 'A', 4.0), (80, 'A-', 3.7), (75, 'B+', 3.3), (70, 'B', 3.0), (65, 'B-', 2.7), (60, 'C+', 2.3), (55, 'C', 2.0), (50, 'D', 1.0), (0, 'F', 0.0)]

def group(rows, *keys):
    out = defaultdict(list)
    for r in rows: out[r[keys[0]] if len(keys) == 1 else tuple(r[k] for k in keys)].append(r)
    return out
def result(e):
    if None in (e['mid'], e['work'], e['final_mark']): return None
    total = e['mid'] + e['work'] + e['final_mark']
    _, grade, point = next(g for g in GRADES if total >= g[0])
    return {'mid': e['mid'], 'work': e['work'], 'final': e['final_mark'], 'total': total, 'grade': grade, 'point': point}
def notices(D, who):
    return [{'id': n['id'], 'title': n['title'], 'body': n['body'], 'audience': n['audience'], 'author': n['author'], 'date': n['posted_at'][:10]} for n in sorted(D['notices'], key=lambda n: (n['posted_at'], n['id']), reverse=True) if who == 'admin' or n['audience'] in ('all', who)]
def account(u): return {'id': u['id'], 'active': bool(u['active']), 'faceRequired': bool(u['face_required']), 'hasFace': bool(u['face'])}
def slots(rows): return [{'day': s['day_no'], 'time': s['start_time'], 'room': s['room']} for s in sorted(rows, key=lambda s: (s['day_no'], s['start_time']))]
def exam(x, c, qs): return {'id': x['id'], 'code': x['code'], 'course': c['title'], 'title': x['title'], 'kind': x['kind'], 'date': x['exam_day'], 'time': x['start_time'], 'minutes': x['minutes'], 'room': x['room'], 'status': x['status'], 'count': len(qs), 'total': sum(q['mark'] for q in qs)}
def question(q): return {'id': q['id'], 'q': q['body'], 'o': [q['a'], q['b'], q['c'], q['d']], 'mark': q['mark']}

def student(D, roll):
    s, names, courses = D['students'][0], {t['id']: t['name'] for t in D['staff']}, {c['code']: c for c in D['courses']}
    att, sl, enr, qs, tries = group(D['attendance'], 'code'), group(D['slots'], 'code'), {e['code']: e for e in D['enrolments']}, group(D['questions'], 'exam_id'), {a['exam_id']: a for a in D['attempts']}
    out = []
    for code, c in sorted(courses.items()):
        if code not in enr: continue
        a = sorted(att[code], key=lambda r: r['class_day'])
        out.append({'code': code, 'title': c['title'], 'credit': c['credit'], 'semester': c['semester'], 'teacher': names.get(c['staff_id'], ''), 'slots': slots(sl[code]), 'present': sum(r['present'] for r in a), 'classes': len(a), 'days': [[r['class_day'], r['present']] for r in a], 'marks': result(enr[code]) if c['published'] else None})
    exams = []
    for x in sorted(D['exams'], key=lambda x: x['id']):
        if x['code'] not in enr or x['status'] == 'draft': continue
        t = tries.get(x['id'])
        exams.append({**exam(x, courses[x['code']], qs[x['id']]), 'attempt': t and {'started': t['started_at'], 'submitted': t['submitted_at'], 'score': t['score'] if x['status'] == 'closed' else None}})
    return {'role': 'student', 'user': {**account(D['users'][0]), **{k: s[k] for k in 'name father gender dept semester section email phone city dob admitted'.split()}}, 'courses': out, 'exams': exams,
            'history': [{'semester': h['semester'], 'gpa': h['gpa']} for h in sorted(D['history'], key=lambda h: h['semester'])], 'fees': [{'semester': f['semester'], 'amount': f['amount'], 'due': f['due_day'], 'paid': f['paid_day']} for f in sorted(D['fees'], key=lambda f: -f['semester'])],
            'checkins': sorted((c['checkin_at'] for c in D['checkins']), reverse=True)[:15], 'notices': notices(D, 'students')}

def manage(D, own=None):
    """Courses with their class lists, and exams with questions and scores. `own` limits it to one teacher."""
    names, st, att, sl, enr = {t['id']: t['name'] for t in D['staff']}, {s['roll']: s for s in D['students']}, defaultdict(lambda: [0, 0]), group(D['slots'], 'code'), group(D['enrolments'], 'code')
    for a in D['attendance']: k = att[a['roll'], a['code']]; k[0] += a['present']; k[1] += 1
    courses = {c['code']: c for c in D['courses'] if own is None or c['staff_id'] == own}
    qs, tries = group(D['questions'], 'exam_id'), group(D['attempts'], 'exam_id')
    return {'courses': [{'code': c['code'], 'title': c['title'], 'credit': c['credit'], 'dept': c['dept'], 'semester': c['semester'], 'staffId': c['staff_id'], 'teacher': names.get(c['staff_id'], ''), 'published': bool(c['published']), 'slots': slots(sl[c['code']]),
                         'students': [{'roll': e['roll'], 'name': st[e['roll']]['name'], 'section': st[e['roll']]['section'], 'mid': e['mid'], 'work': e['work'], 'final': e['final_mark'], 'present': att[e['roll'], c['code']][0], 'classes': att[e['roll'], c['code']][1]} for e in sorted(enr[c['code']], key=lambda e: e['roll'])]} for c in sorted(courses.values(), key=lambda c: c['code'])],
            'exams': [{**exam(x, courses[x['code']], qs[x['id']]), 'questions': [{**question(q), 'a': q['answer']} for q in sorted(qs[x['id']], key=lambda q: q['id'])],
                       'attempts': [{'roll': a['roll'], 'name': st[a['roll']]['name'], 'score': a['score'], 'submitted': a['submitted_at'], 'leaves': a['leaves']} for a in sorted(tries[x['id']], key=lambda a: a['roll'])]} for x in sorted(D['exams'], key=lambda x: x['id']) if x['code'] in courses]}

def person(t): return {k: t[k] for k in 'id name gender post dept email phone'.split()}
def staff(D, i):
    me = next(t for t in D['staff'] if t['id'] == i)
    return {'role': 'staff', 'user': {**account(D['users'][0]), **person(me)}, **manage(D, i), 'notices': notices(D, 'staff')}
def admin(D):
    users, hist = {u['id']: u for u in D['users']}, group(D['history'], 'roll')
    return {'role': 'admin', 'user': {**account(users['admin']), 'name': 'Admin'}, **manage(D),
            'students': [{**s, **account(users[s['roll']]), 'gpa': round(sum(h['gpa'] for h in hist[s['roll']]) / len(hist[s['roll']]), 2) if hist[s['roll']] else None} for s in sorted(D['students'], key=lambda s: s['roll'])],
            'staff': [{**person(t), **account(users[t['id']])} for t in sorted(D['staff'], key=lambda t: t['id'])],
            'history': [{'roll': h['roll'], 'semester': h['semester'], 'gpa': h['gpa']} for h in sorted(D['history'], key=lambda h: (h['roll'], h['semester']))],
            'fees': [{'roll': f['roll'], 'semester': f['semester'], 'amount': f['amount'], 'due': f['due_day'], 'paid': f['paid_day']} for f in sorted(D['fees'], key=lambda f: (f['roll'], f['semester']))],
            'checkins': [[c['roll'], c['checkin_at']] for c in sorted(D['checkins'], key=lambda c: c['checkin_at'], reverse=True)[:200]],
            'log': [{'at': l['log_at'], 'who': l['who'], 'what': l['what']} for l in sorted(D['activity_log'], key=lambda l: -l['id'])[:200]], 'notices': notices(D, 'admin')}

def rows_for(D, u):
    """The same filter that app.py does in SQL, for a data set held in memory."""
    i = u['id']
    if u['role'] == 'admin': return D
    own = {**D, 'users': [u]}
    if u['role'] == 'student':
        for t in 'students attendance enrolments history attempts fees checkins'.split(): own[t] = [r for r in D[t] if r['roll'] == i]
    return own
def build(D, u): return admin(D) if u['role'] == 'admin' else {'student': student, 'staff': staff}[u['role']](rows_for(D, u), u['id'])
