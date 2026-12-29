import React, { useEffect, useRef, useState } from 'react';
import FaceCheck from './face.jsx';
import { DEPTS, api, gpa, pct, rs, showDay, today } from './store.js';
import { Bar, Card, Empty, Go, Notices, Page, Password, Stats, Table, Tag } from './ui.jsx';

const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const seen = (d) => d.exams.filter((x) => x.status !== 'draft');
const overall = (d) => { const all = [...d.history.map((h) => h.gpa), ...(gpa(d.courses) ? [+gpa(d.courses)] : [])]; return all.length ? (all.reduce((a, b) => a + b, 0) / all.length).toFixed(2) : 'New'; };
const rate = (d) => pct(d.courses.reduce((a, c) => a + c.present, 0), d.courses.reduce((a, c) => a + c.classes, 0));

function Dashboard({ d }) {
  const live = seen(d).filter((x) => x.status === 'live' && !x.attempt?.submitted);
  const next = seen(d).filter((x) => x.kind === 'centre' && x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const n = new Date().getDay();
  const classes = d.courses.flatMap((c) => c.slots.filter((s) => s.day === n).map((s) => ({ ...s, ...c, time: s.time }))).sort((a, b) => a.time.localeCompare(b.time));
  return (
    <Page title={`Salam, ${d.user.name.split(' ')[0]}`} note={`${d.user.roll?.toUpperCase() || d.user.id.toUpperCase()}, ${DEPTS[d.user.dept]}, semester ${d.user.semester}`}>
      <Stats items={[[live.length, 'Exams open now', 'online'], [next.length, 'Papers coming', 'centre'], [rate(d) + '%', 'Attendance', 'attendance'], [overall(d), 'CGPA', 'results'], [d.fees.filter((f) => !f.paid).length ? 'Due' : 'Paid', 'Fees', 'fees']]} />
      <div className="grid">
        <Card title="Open now" tone="red">{live.map((x) => <p key={x.id} className="row"><span><b>{x.course}</b>{x.title}, {x.minutes} minutes</span><Go to="online">Open</Go></p>)}{!live.length && <Empty>No exam is open for you.</Empty>}</Card>
        <Card title="Next papers" tone="amber">{next.slice(0, 4).map((x) => <p key={x.id} className="row"><span><b>{x.course}</b>{showDay(x.date)}, {x.time}</span><span>{x.room}</span></p>)}{!next.length && <Empty>No paper is planned.</Empty>}</Card>
        <Card title="Classes today" tone="olive">{classes.map((c) => <p key={c.code + c.time} className="row"><span><b>{c.title}</b>{c.teacher}</span><span>{c.time}, {c.room}</span></p>)}{!classes.length && <Empty>No class today.</Empty>}</Card>
        <Card title="Arrivals by Face ID" tone="blue">{d.checkins.slice(0, 5).map((c) => <p key={c} className="row"><span>{showDay(c)}</span><b>{c.slice(11)}</b></p>)}{!d.checkins.length && <Empty>No arrival yet.</Empty>}</Card>
        <Card title="Notices" tone="red" wide><Notices list={d.notices.slice(0, 4)} /></Card>
      </div>
    </Page>
  );
}
const Profile = ({ d, act }) => <Page title="My profile"><div className="grid"><Card title={d.user.name}><dl className="facts">{[['Roll number', d.user.id.toUpperCase()], ['Father', d.user.father], ['Gender', d.user.gender], ['Department', DEPTS[d.user.dept]], ['Semester', `${d.user.semester}, section ${d.user.section}`], ['Email', d.user.email], ['Phone', d.user.phone], ['City', d.user.city], ['Date of birth', showDay(d.user.dob)], ['Admission', showDay(d.user.admitted)], ['Face ID', d.user.hasFace ? 'Saved' : 'Not saved']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || 'Not given'}</dd></div>)}</dl><p className="small">To correct anything, or to reset Face ID, contact the admin.</p></Card><Password act={act} /></div></Page>;
const Courses = ({ d }) => <Page title="My courses" note={`Semester ${d.user.semester}`}><div className="grid three">{d.courses.map((c, i) => <Card key={c.code} title={c.title} tone={['red', 'amber', 'olive', 'blue', 'red'][i % 5]}><dl className="facts"><div><dt>Code</dt><dd>{c.code.toUpperCase()}</dd></div><div><dt>Credit hours</dt><dd>{c.credit}</dd></div><div><dt>Teacher</dt><dd>{c.teacher}</dd></div><div><dt>Attendance</dt><dd>{pct(c.present, c.classes)}%</dd></div></dl></Card>)}</div></Page>;
function Timetable({ d }) {
  const all = d.courses.flatMap((c) => c.slots.map((s) => ({ ...s, title: c.title, teacher: c.teacher })));
  return <Page title="Timetable"><div className="week">{[1, 2, 3, 4, 5].map((n) => <section key={n} className={`t${n - 1}`}><h2>{DAYS[n]}</h2>{all.filter((s) => s.day === n).sort((a, b) => a.time.localeCompare(b.time)).map((s) => <p key={s.time + s.title}><b>{s.time}</b>{s.title}<small>{s.room}, {s.teacher}</small></p>)}{!all.some((s) => s.day === n) && <Empty>Free day</Empty>}</section>)}</div></Page>;
}
const Attendance = ({ d }) => <Page title="Attendance" note="You need 75% in each course to sit in the final exam." side={<b className="big">{rate(d)}%</b>}><div className="grid">{d.courses.map((c) => { const p = pct(c.present, c.classes); return <Card key={c.code} title={c.title} tone={p < 75 ? 'red' : 'olive'}><p className="row"><Bar value={p} low={75} /><b>{p}%</b></p><p>{c.present} of {c.classes} classes{p < 75 && c.classes > 0 ? '. Below 75%.' : ''}</p><ul className="days">{c.days.map(([day, here]) => <li key={day} className={here ? '' : 'away'} title={showDay(day)}>{here ? 'P' : 'A'}<small>{day.slice(8)}/{day.slice(5, 7)}</small></li>)}</ul></Card>; })}</div></Page>;

const ExamCentre = ({ d }) => {
  const list = seen(d).filter((x) => x.kind === 'centre').sort((a, b) => a.date.localeCompare(b.date));
  return <Page title="Exam centre" note="Papers in the hall. Bring this admit card." side={<button className="btn" onClick={() => print()}>Print admit card</button>}><section className="paper"><h2>Admit card</h2><dl className="facts">{[['Name', d.user.name], ['Father', d.user.father], ['Roll number', d.user.id.toUpperCase()], ['Class', `${DEPTS[d.user.dept]}, semester ${d.user.semester}-${d.user.section}`]].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <Table heads={['Date', 'Time', 'Paper', 'Hall', 'Entry']} rows={list.map((x) => { const c = d.courses.find((k) => k.code === x.code); const ok = !c || !c.classes || pct(c.present, c.classes) >= 75; return [showDay(x.date), `${x.time}, ${x.minutes} min`, <><b>{x.course}</b> {x.code.toUpperCase()}</>, x.room, <Tag key="t" kind={ok ? 'paid' : 'due'}>{ok ? 'Allowed' : 'Short attendance'}</Tag>]; })} empty="No paper is planned." /><p className="small">Come 30 minutes early with your university card. Phones are not allowed in the hall.</p></section></Page>;
};
const Online = ({ d }) => <Page title="Online exams" note="An exam opens when your teacher starts it. Your face is checked before you begin."><Table heads={['Exam', '', 'Status', 'Date', 'Time', 'Questions']} rows={seen(d).filter((x) => x.kind === 'online').sort((a, b) => (b.status === 'live') - (a.status === 'live') || b.date.localeCompare(a.date)).map((x) => [<><b>{x.course}</b> {x.title}</>, <Tag key="s" kind={x.status}>{x.attempt?.submitted ? 'Submitted' : x.status === 'closed' ? 'Missed' : x.status}</Tag>, x.status === 'live' && !x.attempt?.submitted ? <a key="a" className="btn small" href={'#take/' + x.id}>{x.attempt ? 'Continue' : 'Start'}</a> : x.attempt?.score != null ? <b key="b">{x.attempt.score} / {x.total}</b> : x.attempt?.submitted ? 'Score comes when the exam closes' : '', showDay(x.date), x.minutes + ' min', `${x.count}, ${x.total} marks`]).map(([a, s, go, ...r]) => [a, go, s, ...r])} /></Page>;

function Take({ d, id, reload }) {
  const x = d.exams.find((e) => e.id === +id);
  const [face, setFace] = useState(!d.user.faceRequired);
  const [paper, setPaper] = useState(null);
  const [answers, setAnswers] = useState(() => JSON.parse(sessionStorage.getItem('answers-' + id) || '{}'));
  const [left, setLeft] = useState(null);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const leaves = useRef(0); const now = useRef(answers); const sending = useRef(false);
  now.current = answers;
  const send = async () => {
    if (sending.current) return;
    sending.current = true;
    try { await api.submit(+id, Object.entries(now.current).map(([q, a]) => ({ id: +q, a })), leaves.current); sessionStorage.removeItem('answers-' + id); setSent(true); await reload(); } catch (e) { setError(e.message); sending.current = false; }
  };
  const begin = async () => { try { const p = await api.start(+id); setPaper(p.questions); setLeft(p.left); } catch (e) { setError(e.message); } };
  useEffect(() => {
    if (!paper || sent) return;
    const end = Date.now() + left * 1000;
    const t = setInterval(() => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(s); if (!s) { clearInterval(t); send(); } }, 500);
    const away = () => { if (document.hidden) leaves.current++; };
    document.addEventListener('visibilitychange', away);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', away); };
  }, [paper, sent]);
  if (!x) return <Page title="Exam not found"><Go to="online">Online exams</Go></Page>;
  if (sent) return <Page title="Submitted" note="Your answers are saved. The score shows after your teacher closes the exam."><Go to="online">Online exams</Go></Page>;
  if (!face) return <Page title={x.course} note={`${x.title}. First, your face.`}><FaceCheck onFace={async (f) => { await api.face(f); await reload(); setFace(true); }} onCancel={() => { window.location.hash = 'online'; }} /></Page>;
  if (!paper) return <Page title={x.course} note={x.title}><Card title="Before you start"><ul className="plain"><li>You have {x.minutes} minutes. The time does not stop if you leave.</li><li>{x.count} questions, {x.total} marks. You can submit once.</li><li>Your teacher sees how many times you leave this page.</li></ul><button className="btn" onClick={begin}>Start exam</button>{error && <p role="alert" className="bad">{error}</p>}</Card></Page>;
  const done = Object.keys(answers).length;
  return (
    <Page title={x.course} note={`${x.title}. ${done} of ${paper.length} answered.`} side={<b className={`big ${left < 60 ? 'bad' : ''}`} role="timer">{String(Math.floor(left / 60)).padStart(2, '0')}:{String(left % 60).padStart(2, '0')}</b>}>
      <ol className="questions">{paper.map((q, i) => <li key={q.id}><fieldset><legend>{i + 1}. {q.q} <small>{q.mark} marks</small></legend>{q.o.map((o, j) => { const a = 'abcd'[j]; return <label key={a} className={answers[q.id] === a ? 'on' : ''}><input type="radio" name={'q' + q.id} checked={answers[q.id] === a} onChange={() => { const n = { ...answers, [q.id]: a }; setAnswers(n); sessionStorage.setItem('answers-' + id, JSON.stringify(n)); }} />{o}</label>; })}</fieldset></li>)}</ol>
      {error && <p role="alert" className="bad">{error}</p>}<button className="btn" onClick={() => { if (done === paper.length || window.confirm(`${paper.length - done} questions are empty. Submit?`)) send(); }}>Submit exam</button>
    </Page>
  );
}
const Results = ({ d }) => <Page title="Results" side={<button className="btn" onClick={() => print()}>Print result</button>}><section className="paper"><h2>{d.user.name}, {d.user.id.toUpperCase()}</h2><Stats items={[[gpa(d.courses) || 'Waiting', 'GPA this semester'], [overall(d), 'CGPA'], [`${d.courses.filter((c) => c.marks).length} of ${d.courses.length}`, 'Results published']]} />
  <Table heads={['Course', 'Mid, 30', 'Work, 20', 'Final, 50', 'Total', 'Grade', 'Points']} rows={d.courses.map((c) => (c.marks ? [<><b>{c.title}</b> {c.code.toUpperCase()}</>, c.marks.mid, c.marks.work, c.marks.final, <b key="t">{c.marks.total}</b>, <Tag key="g" kind={c.marks.grade === 'F' ? 'due' : 'paid'}>{c.marks.grade}</Tag>, c.marks.point.toFixed(1)] : [<><b>{c.title}</b> {c.code.toUpperCase()}</>, '', '', '', 'Not published', '', '']))} />
  <h2>Quizzes</h2><Table heads={['Exam', 'Date', 'Score']} rows={seen(d).filter((x) => x.attempt?.score != null).map((x) => [<><b>{x.course}</b> {x.title}</>, showDay(x.date), `${x.attempt.score} / ${x.total}`])} empty="No quiz result yet." />
  <h2>Earlier semesters</h2><Table heads={['Semester', 'GPA']} rows={d.history.map((h) => [`Semester ${h.semester}`, h.gpa.toFixed(2)])} empty="This is your first semester." /></section></Page>;
const Fees = ({ d }) => <Page title="Fees" note="Pay at the bank or the accounts office. The admin marks it as paid here."><Table heads={['Semester', 'Amount', 'Due date', 'Paid on', 'Status']} rows={d.fees.map((f) => [`Semester ${f.semester}`, rs(f.amount), showDay(f.due), showDay(f.paid), <Tag key="s">{f.paid ? 'Paid' : 'Due'}</Tag>])} /></Page>;

export const studentPages = { dashboard: ['Dashboard', Dashboard], profile: ['My profile', Profile], courses: ['Courses', Courses], timetable: ['Timetable', Timetable], attendance: ['Attendance', Attendance], centre: ['Exam centre', ExamCentre], online: ['Online exams', Online], results: ['Results', Results], fees: ['Fees', Fees], notices: ['Notices', ({ d }) => <Page title="Notices"><Notices list={d.notices} /></Page>], take: [null, Take] };
