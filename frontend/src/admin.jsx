import React, { useState } from 'react';
import { DEPTS, pct, rs, showDay, today } from './store.js';
import { Account, Attendance, Courses, Exams, Marks, NoticePage } from './staff.jsx';
import { Bar, Card, Field, Page, Stats, Table, Tag, useAct } from './ui.jsx';

function Dashboard({ d }) {
  const due = d.fees.filter((f) => !f.paid);
  const day = today();
  return <Page title="Admin control" note="You control accounts, results, exams and fees."><Stats items={[[d.students.length, 'Students', 'students'], [d.staff.length, 'Staff', 'staff'], [d.courses.length, 'Courses', 'courses'], [d.exams.filter((x) => x.status === 'live').length, 'Exams running', 'exams'], [d.checkins.filter((c) => c[1].startsWith(day)).length, 'Face ID arrivals today']]} />
    <div className="grid"><Card title="Students by department">{Object.entries(DEPTS).map(([k, n]) => { const c = d.students.filter((s) => s.dept === k); const g = c.filter((s) => s.gender === 'Female').length; return <div key={k} className="meter"><p className="row"><b>{n}</b><span>{c.length}: {c.length - g} boys, {g} girls</span></p><Bar value={pct(c.length, d.students.length) * 3} /></div>; })}</Card>
      <Card title="Fees" tone="amber"><Stats items={[[rs(d.fees.filter((f) => f.paid).reduce((a, f) => a + f.amount, 0)), 'Received'], [rs(due.reduce((a, f) => a + f.amount, 0)), 'Still due', 'fees']]} /></Card>
      <Card title="Results" tone="olive"><p>{d.courses.filter((c) => c.published).length} of {d.courses.length} courses are published. {d.courses.filter((c) => !c.published && c.students.length && c.students.every((s) => s.final != null)).length} more are ready to publish.</p><a className="btn small" href="#results">Open results</a></Card>
      <Card title="Latest activity" tone="blue">{d.log.slice(0, 7).map((l, i) => <p key={i} className="row"><span><b>{l.who}</b>{l.what}</span><small>{l.at.replace('T', ' ')}</small></p>)}{!d.log.length && <p className="empty">No activity yet.</p>}</Card></div></Page>;
}
const emptyStudent = { roll: '', name: '', father: '', gender: 'Male', dept: 'cs', semester: 1, section: 'A', email: '', phone: '', city: '', dob: '' };
const emptyStaff = { id: '', name: '', gender: 'Male', post: 'Lecturer', dept: 'cs', email: '', phone: '' };
function People({ d, act, kind }) {
  const student = kind === 'student';
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [sem, setSem] = useState('');
  const [form, setForm] = useState(null);
  const [fresh, setFresh] = useState(null);
  const [run, note, busy] = useAct(act);
  const list = (student ? d.students : d.staff).filter((p) => (!dept || p.dept === dept) && (!sem || p.semester === +sem) && (p.id + p.name + (p.father || '')).toLowerCase().includes(q.toLowerCase()));
  const key = student ? 'roll' : 'id';
  const save = async (e) => { e.preventDefault(); const { isNew, ...x } = form; const r = await run(kind, x); if (r) { setForm(null); if (r.password) setFresh([x[key], r.password]); } };
  const reset = async (p) => { if (!window.confirm(`Give ${p.name} a new password? The old one stops working.`)) return; const r = await run('reset_password', { id: p.id }, 'New password made.'); if (r) setFresh([p.id, r.password]); };
  const access = (p, x) => run('access', { id: p.id, active: p.active, faceRequired: p.faceRequired, ...x }, `Access saved for ${p.name}.`);
  const F = (k, l, extra = {}) => <Field key={k} label={l} required value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} {...extra} />;
  const S = (k, l, o) => <Field key={k} label={l}><select value={form[k]} onChange={(e) => setForm({ ...form, [k]: k === 'semester' ? +e.target.value : e.target.value })}>{o.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></Field>;
  return <Page title={student ? 'Students' : 'Staff'} note={`${list.length} shown`} side={<button className="btn" onClick={() => setForm({ ...(student ? emptyStudent : emptyStaff), isNew: true })}>{student ? 'Add student' : 'Add staff'}</button>}>
    {fresh && <Card title="New password" tone="amber"><p>ID <b>{fresh[0]}</b>, password <code>{fresh[1]}</code></p><p>Write it down now. It is not shown again.</p><button className="link" onClick={() => setFresh(null)}>Close</button></Card>}
    {form && <form onSubmit={save}><Card title={form.isNew ? 'New record' : `Edit ${form[key]}`} tone="blue"><div className="tools">{F(key, student ? 'Roll number' : 'Staff ID', { disabled: !form.isNew, placeholder: student ? 'f26-cs-126' : 'staff-025' })}{F('name', 'Name', { maxLength: 80 })}{student && F('father', 'Father', { maxLength: 80 })}{S('gender', 'Gender', [['Male', 'Male'], ['Female', 'Female']])}{S('dept', 'Department', Object.entries(DEPTS))}{student && S('semester', 'Semester', [1, 3, 5, 7].map((n) => [n, n]))}{student && S('section', 'Section', [['A', 'A'], ['B', 'B']])}{!student && F('post', 'Post')}{F('email', 'Email', { type: 'email' })}{F('phone', 'Phone', { required: false })}{student && F('city', 'City', { required: false })}{student && F('dob', 'Date of birth', { type: 'date' })}</div><div className="tools"><button className="btn" disabled={busy}>Save</button><button type="button" className="link" onClick={() => setForm(null)}>Close</button></div></Card></form>}
    {note}<div className="tools"><Field label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or ID" /><Field label="Department"><select value={dept} onChange={(e) => setDept(e.target.value)}><option value="">All</option>{Object.entries(DEPTS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Field>{student && <Field label="Semester"><select value={sem} onChange={(e) => setSem(e.target.value)}><option value="">All</option>{[1, 3, 5, 7].map((n) => <option key={n}>{n}</option>)}</select></Field>}</div>
    <Table heads={student ? ['Roll number', 'Name', 'Class', 'City', 'CGPA', 'Face ID', 'Access', 'Actions'] : ['ID', 'Name', 'Post', 'Courses', 'Access', 'Actions']} rows={list.map((p) => ({ key: p.id, cells: [p.id.toUpperCase(), <><b>{p.name}</b><small>{student ? p.father : p.email}</small></>, ...(student ? [`${p.dept.toUpperCase()}\u00a0${p.semester}${p.section}`, p.city, p.gpa ?? '', p.hasFace ? 'Saved' : 'Not saved'] : [<>{p.post}<small>{DEPTS[p.dept]}</small></>, d.courses.filter((c) => c.staffId === p.id).length]), <Tag key="t" kind={p.active ? 'paid' : 'due'}>{p.active ? 'Active' : 'Blocked'}</Tag>,
      <span key="a" className="acts"><button onClick={() => { const { isNew, ...x } = { ...(student ? emptyStudent : emptyStaff) }; setForm(Object.fromEntries(Object.keys(x).map((k) => [k, k === 'roll' ? p.id : p[k] ?? '']))); window.scrollTo(0, 0); }}>Edit</button><button disabled={busy} onClick={() => reset(p)}>New password</button><button disabled={busy} onClick={() => access(p, { active: !p.active })}>{p.active ? 'Block' : 'Unblock'}</button>{student && <button disabled={busy} onClick={() => access(p, { faceRequired: !p.faceRequired })}>Face ID {p.faceRequired ? 'off' : 'on'}</button>}{p.hasFace && <button disabled={busy} onClick={() => access(p, { resetFace: true })}>Reset face</button>}</span>] }))} />
  </Page>;
}
function Results({ d, act }) {
  const [run, note, busy] = useAct(act);
  return <Page title="Results" note="Teachers enter marks. Students see them only after you publish.">{note}<Table page={80} heads={['Course', 'Teacher', 'Final marks entered', 'Average', 'Status', '']} rows={d.courses.map((c) => { const done = c.students.filter((s) => s.final != null); const avg = done.length ? (done.reduce((a, s) => a + s.mid + s.work + s.final, 0) / done.length).toFixed(1) : ''; return { key: c.code, cells: [<><b>{c.title}</b> {c.code.toUpperCase()}</>, c.teacher, `${done.length} of ${c.students.length}`, avg, <Tag key="t" kind={c.published ? 'paid' : 'draft'}>{c.published ? 'Published' : 'Hidden'}</Tag>, <span key="a" className="acts"><button disabled={busy} onClick={() => run('publish', { code: c.code, on: !c.published }, `${c.title}: ${c.published ? 'hidden' : 'published'}.`)}>{c.published ? 'Hide' : 'Publish'}</button></span>] }; })} /></Page>;
}
function Fees({ d, act }) {
  const [q, setQ] = useState(''); const [show, setShow] = useState('due');
  const [run, note, busy] = useAct(act);
  const names = Object.fromEntries(d.students.map((s) => [s.roll, s.name]));
  const list = d.fees.filter((f) => (show === 'all' || (show === 'paid') === !!f.paid) && (f.roll + names[f.roll]).toLowerCase().includes(q.toLowerCase()));
  return <Page title="Fees" note={`${list.length} records, ${rs(list.reduce((a, f) => a + f.amount, 0))}`}>{note}<div className="tools"><Field label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or roll number" /><Field label="Show"><select value={show} onChange={(e) => setShow(e.target.value)}><option value="due">Due</option><option value="paid">Paid</option><option value="all">All</option></select></Field></div><Table heads={['Roll number', 'Name', 'Semester', 'Amount', 'Due date', 'Status', '']} rows={list.map((f) => ({ key: f.roll + f.semester, cells: [f.roll.toUpperCase(), <b key="n">{names[f.roll]}</b>, f.semester, rs(f.amount), showDay(f.due), <Tag key="t">{f.paid ? 'Paid' : 'Due'}</Tag>, f.paid ? showDay(f.paid) : <span key="a" className="acts"><button disabled={busy} onClick={() => run('fee', { roll: f.roll, semester: f.semester }, 'Fee marked as paid.')}>Mark paid</button></span>] }))} /></Page>;
}
// Shows the rows behind the pages, table by table.
function Database({ d }) {
  const T = {
    students: [['roll', 'name', 'father', 'gender', 'dept', 'semester', 'section', 'email', 'phone', 'city', 'dob', 'admitted'], d.students], staff: [['id', 'name', 'gender', 'post', 'dept', 'email', 'phone'], d.staff],
    users: [['id', 'role', 'active', 'face_required', 'face'], [...d.students.map((s) => ({ ...s, role: 'student' })), ...d.staff.map((s) => ({ ...s, role: 'staff' }))].map((u) => ({ id: u.id, role: u.role, active: +u.active, face_required: +u.faceRequired, face: u.hasFace ? 'saved' : '' }))],
    courses: [['code', 'title', 'credit', 'dept', 'semester', 'staff_id', 'published'], d.courses.map((c) => ({ ...c, staff_id: c.staffId, published: +c.published }))], slots: [['code', 'day_no', 'start_time', 'room'], d.courses.flatMap((c) => c.slots.map((s) => ({ code: c.code, day_no: s.day, start_time: s.time, room: s.room })))],
    enrolments: [['roll', 'code', 'mid', 'work', 'final_mark'], d.courses.flatMap((c) => c.students.map((s) => ({ ...s, code: c.code, final_mark: s.final })))], exams: [['id', 'code', 'title', 'kind', 'date', 'time', 'minutes', 'room', 'status'], d.exams],
    questions: [['id', 'exam_id', 'q', 'answer', 'mark'], d.exams.flatMap((x) => x.questions.map((q) => ({ ...q, exam_id: x.id, answer: q.a })))], attempts: [['exam_id', 'roll', 'score', 'submitted', 'leaves'], d.exams.flatMap((x) => x.attempts.map((a) => ({ ...a, exam_id: x.id })))],
    history: [['roll', 'semester', 'gpa'], d.history], fees: [['roll', 'semester', 'amount', 'due', 'paid'], d.fees], notices: [['id', 'title', 'audience', 'author', 'date'], d.notices], activity_log: [['at', 'who', 'what'], d.log],
  };
  const [t, setT] = useState('students'); const [q, setQ] = useState('');
  const [cols, data] = T[t];
  const list = data.filter((r) => cols.some((c) => String(r[c] ?? '').toLowerCase().includes(q.toLowerCase())));
  const save = () => { const cell = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`; }; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([[cols, ...list.map((r) => cols.map((c) => r[c]))].map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = t + '.csv'; a.click(); };
  return <Page title="Database" note="Passwords are stored only as hashes, so nobody can read them here." side={<button className="btn" onClick={save}>Download {t}.csv</button>}><nav className="tabs">{Object.entries(T).map(([k, v]) => <button key={k} aria-pressed={k === t} onClick={() => { setT(k); setQ(''); }}>{k}<small>{v[1].length}</small></button>)}</nav><div className="tools"><Field label={`Search ${t}`} value={q} onChange={(e) => setQ(e.target.value)} /></div><Table key={t} heads={cols} rows={list.map((r) => cols.map((c) => r[c] ?? ''))} /></Page>;
}
const Log = ({ d }) => <Page title="Activity" note="Who did what, newest first."><Table heads={['Time', 'Who', 'What']} rows={d.log.map((l) => [l.at.replace('T', ' '), <b key="w">{l.who}</b>, l.what])} /></Page>;

export const adminPages = { dashboard: ['Dashboard', Dashboard], students: ['Students', (p) => <People {...p} kind="student" />], staff: ['Staff', (p) => <People {...p} kind="staff" />], courses: ['Courses', Courses], exams: ['Exams', Exams], marks: ['Marks', Marks], attendance: ['Attendance', Attendance], results: ['Results', Results], fees: ['Fees', Fees], notices: ['Notices', NoticePage], database: ['Database', Database], activity: ['Activity', Log], account: ['My account', Account] };
