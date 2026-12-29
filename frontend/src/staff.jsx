import React, { useState } from 'react';
import { DEPTS, pct, result, showDay, today } from './store.js';
import { Card, Empty, Field, Go, Notices, Page, Password, Stats, Table, Tag, useAct } from './ui.jsx';

const Pick = ({ d, code, setCode }) => <Field label="Course"><select value={code} onChange={(e) => setCode(e.target.value)}>{d.courses.map((c) => <option key={c.code} value={c.code}>{c.code.toUpperCase()}, {c.title}</option>)}</select></Field>;
function Dashboard({ d }) {
  const live = d.exams.filter((x) => x.status === 'live');
  const n = new Date().getDay();
  const classes = d.courses.flatMap((c) => c.slots.filter((s) => s.day === n).map((s) => ({ ...s, title: c.title, code: c.code }))).sort((a, b) => a.time.localeCompare(b.time));
  return <Page title={`Salam, ${d.user.name.split(' ').slice(-1)}`} note={`${d.user.post || 'Teacher'}, ${DEPTS[d.user.dept]}`}><Stats items={[[d.courses.length, 'My courses', 'courses'], [new Set(d.courses.flatMap((c) => c.students.map((s) => s.roll))).size, 'My students', 'courses'], [live.length, 'Exams running', 'exams'], [d.courses.filter((c) => c.students.some((s) => s.final == null)).length, 'Courses need final marks', 'marks']]} />
    <div className="grid"><Card title="Exams running">{live.map((x) => <p key={x.id} className="row"><span><b>{x.course}</b>{x.title}</span><span>{x.attempts.length} submitted</span></p>)}{!live.length && <Empty>No exam is running.</Empty>}<Go to="exams">Exams</Go></Card><Card title="Classes today" tone="olive">{classes.map((c) => <p key={c.code + c.time} className="row"><span><b>{c.title}</b>{c.code.toUpperCase()}</span><span>{c.time}, {c.room}</span></p>)}{!classes.length && <Empty>No class today.</Empty>}</Card><Card title="Notices" tone="amber" wide><Notices list={d.notices.slice(0, 4)} /></Card></div></Page>;
}
export function Courses({ d }) {
  const [code, setCode] = useState(d.courses[0]?.code || '');
  const [q, setQ] = useState('');
  const c = d.courses.find((x) => x.code === code);
  if (!c) return <Page title="Courses"><Empty>No course is given to you yet.</Empty></Page>;
  return <Page title="Courses and classes" note={`${c.title}. Teacher: ${c.teacher}. Semester ${c.semester}.`}><div className="tools"><Pick d={d} code={code} setCode={setCode} /><Field label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or roll number" /></div><Table heads={['Roll number', 'Name', 'Section', 'Attendance', 'Total', 'Grade']} rows={c.students.filter((s) => (s.roll + s.name).toLowerCase().includes(q.toLowerCase())).map((s) => { const r = result(s); return { key: s.roll, cells: [s.roll.toUpperCase(), <b key="n">{s.name}</b>, s.section, `${pct(s.present, s.classes)}%`, r?.total ?? '', r?.grade ?? 'Not complete'] }; })} /></Page>;
}
export function Attendance({ d, act }) {
  const [code, setCode] = useState(d.courses[0]?.code || '');
  const [day, setDay] = useState(today());
  const [away, setAway] = useState([]);
  const [run, note, busy] = useAct(act);
  const c = d.courses.find((x) => x.code === code);
  if (!c) return <Page title="Attendance"><Empty>No course is given to you yet.</Empty></Page>;
  return <Page title="Take attendance" note="Everyone starts as present. Press the names of those who are away."><div className="tools"><Pick d={d} code={code} setCode={(v) => { setCode(v); setAway([]); }} /><Field label="Date" type="date" max={today()} value={day} onChange={(e) => setDay(e.target.value)} /><button className="btn" disabled={busy || !day} onClick={() => run('attendance', { code, day, present: c.students.map((s) => s.roll).filter((r) => !away.includes(r)) }, `Saved. ${c.students.length - away.length} present, ${away.length} away.`)}>Save attendance</button></div>{note}<ul className="pick">{c.students.map((s) => { const off = away.includes(s.roll); return <li key={s.roll}><button aria-pressed={off} className={off ? 'away' : ''} onClick={() => setAway(off ? away.filter((r) => r !== s.roll) : [...away, s.roll])}><b>{s.name}</b>{s.roll.toUpperCase()}<Tag kind={off ? 'due' : 'paid'}>{off ? 'Away' : 'Present'}</Tag></button></li>; })}</ul></Page>;
}
export function Marks({ d, act }) {
  const [code, setCode] = useState(d.courses[0]?.code || '');
  const [edit, setEdit] = useState({});
  const [run, note, busy] = useAct(act);
  const c = d.courses.find((x) => x.code === code);
  if (!c) return <Page title="Marks"><Empty>No course is given to you yet.</Empty></Page>;
  const now = (s) => ({ roll: s.roll, mid: s.mid, work: s.work, final: s.final, ...edit[s.roll] });
  const put = (s, k, v) => setEdit({ ...edit, [s.roll]: { ...edit[s.roll], [k]: v === '' ? null : +v } });
  return <Page title="Enter marks" note={c.published ? 'This result is published. Changes show to students at once.' : 'Students see marks after the admin publishes the result.'}><div className="tools"><Pick d={d} code={code} setCode={(v) => { setCode(v); setEdit({}); }} /><button className="btn" disabled={busy || !Object.keys(edit).length} onClick={async () => { if (await run('marks', { code, rows: c.students.filter((s) => edit[s.roll]).map(now) }, 'Marks saved.')) setEdit({}); }}>Save {Object.keys(edit).length || ''} changes</button></div>{note}<Table page={60} heads={['Roll number', 'Name', 'Mid, 30', 'Work, 20', 'Final, 50', 'Total']} rows={c.students.map((s) => ({ key: s.roll, cells: [s.roll.toUpperCase(), <b key="n">{s.name}</b>, ...[['mid', 30], ['work', 20], ['final', 50]].map(([k, top]) => <input key={k} type="number" min="0" max={top} step="0.5" aria-label={`${k} marks of ${s.name}`} value={now(s)[k] ?? ''} onChange={(e) => put(s, k, e.target.value)} />), result(now(s))?.total ?? ''] }))} /></Page>;
}
const blank = () => ({ q: '', o: ['', '', '', ''], a: 'a', mark: 2 });
function Editor({ d, act, exam, close }) {
  const [x, setX] = useState(exam || { code: d.courses[0]?.code, title: '', kind: 'online', date: today(), time: '10:00', minutes: 15, room: '', questions: [blank()] });
  const [run, note, busy] = useAct(act);
  const [bad, setBad] = useState('');
  const set = (k, v) => setX({ ...x, [k]: v });
  const setQ = (i, v) => set('questions', x.questions.map((q, j) => (j === i ? { ...q, ...v } : q)));
  const upload = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const lines = (await f.text()).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const list = lines.map((l) => { const [q, a, b, c, o, right = '', mark = '2'] = l.split('|').map((s) => s.trim()); return { q, o: [a, b, c, o], a: right.toLowerCase(), mark: +mark }; });
    const wrong = list.findIndex((q) => q.o.some((v) => !v) || !'abcd'.includes(q.a) || q.a.length !== 1 || !(q.mark > 0));
    if (wrong >= 0) return setBad(`Line ${wrong + 1} is not correct. Use: Question | A | B | C | D | right letter | marks`);
    setBad(''); set('questions', [...x.questions.filter((q) => q.q), ...list]);
  };
  const save = async (e) => { e.preventDefault(); const { id, code, title, kind, date, time, minutes, room } = x; if (await run('exam_save', { id, code, title, kind, date, time, minutes: +minutes, room: room || null, questions: kind === 'online' ? x.questions.map(({ q, o, a, mark }) => ({ q, o, a, mark: +mark })) : [] })) close(); };
  return <form className="editor" onSubmit={save}><Card title={exam ? 'Edit exam' : 'New exam'}><div className="tools"><Pick d={d} code={x.code} setCode={(v) => set('code', v)} /><Field label="Title" required maxLength={100} value={x.title} onChange={(e) => set('title', e.target.value)} placeholder="Quiz 3" /><Field label="Type"><select value={x.kind} onChange={(e) => set('kind', e.target.value)}><option value="online">Online</option><option value="centre">In the exam hall</option></select></Field><Field label="Date" type="date" required value={x.date} onChange={(e) => set('date', e.target.value)} /><Field label="Time" type="time" required value={x.time} onChange={(e) => set('time', e.target.value)} /><Field label="Minutes" type="number" required min="1" max="300" value={x.minutes} onChange={(e) => set('minutes', e.target.value)} />{x.kind === 'centre' && <Field label="Hall" required value={x.room || ''} onChange={(e) => set('room', e.target.value)} />}</div></Card>
    {x.kind === 'online' && <><Card title="Upload questions" tone="amber"><p>A text file with one question on each line:</p><code>Question | A | B | C | D | right letter | marks</code><Field label="Choose file" type="file" accept=".txt,.csv" onChange={upload} />{bad && <p role="alert" className="bad">{bad}</p>}</Card>
      {x.questions.map((q, i) => <Card key={i} title={`Question ${i + 1}`} tone="blue"><Field label="Question" required maxLength={500} value={q.q} onChange={(e) => setQ(i, { q: e.target.value })} /><div className="options">{q.o.map((o, j) => <label key={j}><input type="radio" name={'right' + i} aria-label={`Option ${'ABCD'[j]} is right`} checked={q.a === 'abcd'[j]} onChange={() => setQ(i, { a: 'abcd'[j] })} /><input required maxLength={200} aria-label={'Option ' + 'ABCD'[j]} placeholder={'Option ' + 'ABCD'[j]} value={o} onChange={(e) => setQ(i, { o: q.o.map((v, k) => (k === j ? e.target.value : v)) })} /></label>)}</div><div className="tools"><Field label="Marks" type="number" min="1" max="100" value={q.mark} onChange={(e) => setQ(i, { mark: e.target.value })} />{x.questions.length > 1 && <button type="button" className="link" onClick={() => set('questions', x.questions.filter((_, j) => j !== i))}>Remove</button>}</div></Card>)}
      <button type="button" className="btn plain" onClick={() => set('questions', [...x.questions, blank()])}>Add question</button></>}
    <div className="tools"><button className="btn" disabled={busy}>Save exam</button><button type="button" className="link" onClick={close}>Close</button></div>{note}</form>;
}
export function Exams({ d, act }) {
  const [edit, setEdit] = useState(null);
  const [show, setShow] = useState('');
  const [open, setOpen] = useState(null);
  const [run, note, busy] = useAct(act);
  if (edit) return <Page title="Exams"><Editor d={d} act={act} exam={edit === 'new' ? null : edit} close={() => setEdit(null)} /></Page>;
  const list = d.exams.filter((x) => !show || x.status === show).sort((a, b) => 'live draft scheduled closed'.indexOf(a.status) - 'live draft scheduled closed'.indexOf(b.status) || a.date.localeCompare(b.date));
  const go = (x, status, ask) => { if (!ask || window.confirm(ask)) run('exam_status', { id: x.id, status }, `${x.title}: ${status}.`); };
  const view = d.exams.find((x) => x.id === open);
  return <Page title="Exams" note="Save, schedule, then start. Students can open an online exam only while it is live." side={d.courses.length > 0 && <button className="btn" onClick={() => setEdit('new')}>New exam</button>}>
    <div className="tools"><Field label="Status"><select value={show} onChange={(e) => setShow(e.target.value)}><option value="">All</option>{['draft', 'scheduled', 'live', 'closed'].map((s) => <option key={s}>{s}</option>)}</select></Field></div>{note}
    {view && <Card title={`${view.course}, ${view.title}: scores`} tone="blue" wide><Table heads={['Roll number', 'Name', 'Score', 'Left the page']} rows={view.attempts.map((a) => [a.roll.toUpperCase(), <b key="n">{a.name}</b>, a.score == null ? 'Writing' : `${a.score} / ${view.total}`, a.leaves ? `${a.leaves} times` : 'No'])} empty="Nobody has started." /><button className="link" onClick={() => setOpen(null)}>Close scores</button></Card>}
    <Table heads={['Exam', 'When', 'Questions', 'Status', 'Submitted', 'Actions']} rows={list.map((x) => ({ key: x.id, cells: [<><b>{x.course}</b> {x.title} <small>{x.code.toUpperCase()}</small></>, <>{showDay(x.date)}, {x.time}<br />{x.minutes} min{x.room ? ', ' + x.room : ''}</>, x.kind === 'online' ? `${x.count}, ${x.total} marks` : 'In the hall', <Tag key="s">{x.status}</Tag>, x.kind === 'online' ? x.attempts.filter((a) => a.submitted).length : '',
      <span key="a" className="acts">{x.status === 'draft' && <button disabled={busy} onClick={() => go(x, 'scheduled')}>Schedule</button>}{x.kind === 'online' && ['draft', 'scheduled'].includes(x.status) && <button disabled={busy} onClick={() => go(x, 'live')}>Start now</button>}{x.status === 'live' && <button disabled={busy} onClick={() => go(x, 'closed', 'Close this exam? Students will see their scores.')}>Close</button>}{x.kind === 'centre' && x.status === 'scheduled' && <button disabled={busy} onClick={() => go(x, 'closed', 'Mark this paper as finished?')}>Finish</button>}{['draft', 'scheduled'].includes(x.status) && !x.attempts.length && <button onClick={() => setEdit(x)}>Edit</button>}{x.kind === 'online' && x.attempts.length > 0 && <button onClick={() => { setOpen(x.id); window.scrollTo(0, 0); }}>Scores</button>}</span>] }))} />
  </Page>;
}
export function NoticePage({ d, act }) {
  const admin = d.role === 'admin';
  const [f, setF] = useState({ title: '', body: '', audience: 'students' });
  const [run, note, busy] = useAct(act);
  return <Page title="Notices"><div className="grid"><Card title="Post a notice"><form onSubmit={async (e) => { e.preventDefault(); if (await run('notice', f, 'Notice posted.')) setF({ ...f, title: '', body: '' }); }}><Field label="Title" required maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /><Field label="Text"><textarea required rows={4} maxLength={1000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></Field>{admin && <Field label="For"><select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value })}><option value="students">Students</option><option value="staff">Staff</option><option value="all">Everyone</option></select></Field>}<button className="btn" disabled={busy}>Post notice</button>{note}</form></Card><Card title="All notices" tone="amber"><Notices list={d.notices} onDelete={admin ? (id) => { if (window.confirm('Delete this notice?')) run('notice_delete', { id }, 'Notice deleted.'); } : null} /></Card></div></Page>;
}
const Account = ({ d, act }) => <Page title="My account"><div className="grid"><Card title={d.user.name}><dl className="facts">{[['ID', d.user.id], ['Post', d.user.post], ['Department', DEPTS[d.user.dept]], ['Email', d.user.email], ['Phone', d.user.phone]].filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></Card><Password act={act} /></div></Page>;
export { Account };
export const staffPages = { dashboard: ['Dashboard', Dashboard], courses: ['Courses', Courses], exams: ['Exams', Exams], marks: ['Enter marks', Marks], attendance: ['Attendance', Attendance], notices: ['Notices', NoticePage], account: ['My account', Account] };
