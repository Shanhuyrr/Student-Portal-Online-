// GitHub Pages version. Each person's file is AES-256 encrypted with a key made from that person's password.
// Later changes are kept, also encrypted, in this browser only.
import { result, today } from './store.js';

const enc = new TextEncoder();
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const text = (b) => { let s = ''; new Uint8Array(b).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
const pipe = (b, stream) => new Response(new Blob([b]).stream().pipeThrough(stream)).arrayBuffer();
const aes = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function unlock(raw, s) {
  const b = bytes(s);
  const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aes(raw), b.slice(12));
  return JSON.parse(new TextDecoder().decode(await pipe(out, new DecompressionStream('gzip'))));
}
async function lock(raw, data) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(raw), await pipe(enc.encode(JSON.stringify(data)), new CompressionStream('gzip'))));
  return text(new Uint8Array([...iv, ...c]));
}
async function keyFrom(password, salt) {
  const k = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 250000 }, k, 256);
}
async function sha(s) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join(''); }
const fileOf = async (id) => { const own = localStorage.getItem('portal:' + id); if (own) return JSON.parse(own); const r = await fetch(`vault/${id}.json`); return r.ok ? r.json() : null; };
async function saveFile(id, password, data) {
  const s = crypto.getRandomValues(new Uint8Array(16));
  localStorage.setItem('portal:' + id, JSON.stringify({ s: text(s), d: await lock(await keyFrom(password, s), data) }));
}
const makePassword = () => { const set = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; let p = ''; while (p.length < 10) { const x = crypto.getRandomValues(new Uint8Array(1))[0]; if (x < 216) p += set[x % 54]; } return p; };

let open = null; // { id, key, shared, base }
let waiting = null;
let tries = 0;
const events = async () => { const s = localStorage.getItem('portal-changes'); return s ? unlock(bytes(open.shared), s) : []; };
async function add(...list) { localStorage.setItem('portal-changes', await lock(bytes(open.shared), [...(await events()), ...list])); }
const by = () => (open.base.role === 'admin' ? 'admin' : open.id);
const clock = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
const log = (what) => ({ t: 'log', at: clock(), who: by(), what });

export async function login(rawId, password) {
  const id = rawId.trim().toLowerCase();
  const wrong = new Error('Wrong ID or password.');
  if (!/^[a-z0-9-]{3,30}$/.test(id)) throw wrong;
  const f = await fileOf(id);
  const key = await keyFrom(password, f ? bytes(f.s) : new Uint8Array(16));
  let data;
  try { data = await unlock(key, f.d); } catch { throw wrong; }
  open = { id, key: text(key), shared: data.shared, base: data.me };
  const m = await build();
  if (!m.user.active) { open = null; throw new Error('This account is blocked. Please contact the admin.'); }
  waiting = open; open = null; tries = 0;
  if (!m.user.faceRequired) { await enter(); return null; }
  return m.user.hasFace ? 'match' : 'enrol';
}
async function enter() { open = waiting; waiting = null; sessionStorage.setItem('portal', JSON.stringify({ id: open.id, key: open.key })); await add(log('Signed in')); }
export async function face(f) {
  const inside = open; // already signed in: a second check before an exam
  open = inside || waiting;
  if (!open) throw new Error('Please sign in.');
  const saved = (await events()).reduce((a, e) => (e.t === 'face' && e.id === open.id ? e.face : e.t === 'access' && e.id === open.id && e.resetFace ? null : a), null);
  open = inside;
  if (saved && Math.hypot(...f.map((x, i) => x - saved[i])) > 0.5) {
    if (++tries >= 5) { await logout(); throw new Error('The face did not match 5 times. Please sign in again.'); }
    throw new Error('This face does not match the account.');
  }
  tries = 0;
  if (!inside) await enter();
  await add(...(saved ? [] : [{ t: 'face', id: open.id, face: f }, log('Face ID saved')]), { t: 'checkin', roll: open.id, at: clock() });
}
export async function me() {
  if (!open) {
    const s = JSON.parse(sessionStorage.getItem('portal') || 'null');
    if (!s) return null;
    try { const d = await unlock(bytes(s.key), (await fileOf(s.id)).d); open = { ...s, shared: d.shared, base: d.me }; } catch { return null; }
  }
  const m = await build();
  if (!m.user.active) { logout(); return null; }
  return m;
}
export async function logout() { open = waiting = null; sessionStorage.removeItem('portal'); }
export const listen = (f) => { const g = (e) => { if (e.key === 'portal-changes') f(); }; addEventListener('storage', g); return () => removeEventListener('storage', g); };

// Applies the later changes to the opened file.
async function build() { const m = structuredClone(open.base); for (const e of await events()) apply(m, e); return m; }
const forStudent = ({ questions, attempts, ...x }, old) => ({ ...x, qs: questions?.map(({ a, ...q }) => q), attempt: old?.attempt || null });
function apply(m, e) {
  const student = m.role === 'student';
  const mine = (id) => m.user.id === id;
  const course = m.courses.find((c) => c.code === e.code);
  const exam = m.exams.find((x) => x.id === e.exam);
  const person = m.role === 'admin' && [...m.students, ...m.staff].find((p) => p.id === e.id);
  if (e.t === 'log') { if (m.log) m.log.unshift(e); }
  else if (e.t === 'face') { if (mine(e.id)) m.user.hasFace = true; if (person) person.hasFace = true; }
  else if (e.t === 'checkin') { if (student && mine(e.roll) && m.checkins[0]?.slice(0, 10) !== e.at.slice(0, 10)) m.checkins.unshift(e.at); if (m.role === 'admin' && !m.checkins.some((c) => c[0] === e.roll && c[1].slice(0, 10) === e.at.slice(0, 10))) m.checkins.unshift([e.roll, e.at]); }
  else if (e.t === 'access') { for (const p of [mine(e.id) && m.user, person]) if (p) { p.active = e.active; p.faceRequired = e.faceRequired; if (e.resetFace) p.hasFace = false; } }
  else if (e.t === 'exam') { if (!course) return; const i = m.exams.findIndex((x) => x.id === e.x.id); const x = student ? forStudent(e.x, m.exams[i]) : { ...e.x, attempts: m.exams[i]?.attempts || [] }; if (i < 0) m.exams.push(x); else m.exams[i] = x; }
  else if (e.t === 'status') { if (exam) { exam.status = e.status; if (student && exam.attempt && e.status === 'closed') exam.attempt.score = exam.attempt.score ?? exam.attempt.kept; } }
  else if (e.t === 'start') { if (exam && student && mine(e.roll) && !exam.attempt) exam.attempt = { started: e.at, submitted: null, score: null }; }
  else if (e.t === 'submit') { if (!exam) return; if (student) { if (mine(e.roll)) exam.attempt = { started: e.at, submitted: e.at, score: exam.status === 'closed' ? e.score : null, kept: e.score }; } else exam.attempts.push({ roll: e.roll, name: e.name, score: e.score, submitted: e.at, leaves: e.leaves }); }
  else if (e.t === 'marks') { if (!course) return; for (const r of e.rows) { if (student) { if (mine(r.roll)) { course.kept = r; if (course.published || course.marks) course.marks = result(r); } } else Object.assign(course.students.find((s) => s.roll === r.roll) || {}, r); } }
  else if (e.t === 'publish') { if (!course) return; course.published = e.on; if (student) { const r = e.rows.find((x) => mine(x.roll)); course.marks = e.on && r ? result(r) : null; } }
  else if (e.t === 'attendance') {
    if (!course) return;
    if (student) { const d = course.days.filter((x) => x[0] !== e.day); d.push([e.day, e.present.includes(m.user.id) ? 1 : 0]); d.sort(); course.days = d; course.classes = d.length; course.present = d.filter((x) => x[1]).length; }
    else for (const s of course.students) { const was = (s.extra ||= {})[e.day]; const now = e.present.includes(s.roll) ? 1 : 0; if (was === undefined && !e.again) s.classes++; s.present += now - (was ?? 0); s.extra[e.day] = now; }
  }
  else if (e.t === 'notice') { if (m.role === 'admin' || ['all', student ? 'students' : 'staff'].includes(e.n.audience)) m.notices.unshift(e.n); }
  else if (e.t === 'unnotice') m.notices = m.notices.filter((n) => n.id !== e.id);
  else if (e.t === 'fee') { const f = m.fees?.find((x) => x.semester === e.semester && (student ? mine(e.roll) : x.roll === e.roll)); if (f) f.paid = e.day; }
  else if (e.t === 'student') {
    if (student) { if (mine(e.s.roll)) Object.assign(m.user, e.s); return; }
    if (m.role === 'admin') { const s = m.students.find((x) => x.roll === e.s.roll); if (s) Object.assign(s, e.s); else { m.students.push({ ...e.s, id: e.s.roll, active: true, faceRequired: true, hasFace: false, gpa: null, admitted: e.day }); m.fees.push({ roll: e.s.roll, semester: e.s.semester, amount: 58000, due: e.due, paid: null }); } }
    for (const c of m.courses) if (c.dept === e.s.dept && c.semester === e.s.semester && !c.students.some((x) => x.roll === e.s.roll)) c.students.push({ roll: e.s.roll, name: e.s.name, section: e.s.section, mid: null, work: null, final: null, present: 0, classes: 0 });
  }
  else if (e.t === 'staff' && m.role === 'admin') { const s = m.staff.find((x) => x.id === e.s.id); if (s) Object.assign(s, e.s); else m.staff.push({ ...e.s, active: true, faceRequired: false, hasFace: false }); }
}

export async function start(id) {
  const x = (await me()).exams.find((e) => e.id === id);
  if (!x || x.status !== 'live') throw new Error('This exam is not open for you.');
  if (x.attempt?.submitted) throw new Error('You have already submitted this exam.');
  const at = x.attempt?.started || new Date().toISOString();
  if (!x.attempt) await add({ t: 'start', exam: id, roll: open.id, at });
  return { left: Math.max(0, Math.round(x.minutes * 60 - (Date.now() - new Date(at)) / 1000)), questions: x.qs.map(({ h, ...q }) => q) };
}
export async function submit(id, answers, leaves) {
  const m = await me();
  const x = m.exams.find((e) => e.id === id);
  let score = 0;
  for (const q of x.qs) { const a = answers.find((y) => y.id === q.id); if (a && (await sha(open.shared + q.id + a.a)) === q.h) score += q.mark; }
  await add({ t: 'submit', exam: id, roll: open.id, name: m.user.name, score, leaves, at: clock() });
}
// What a student's own file would hold, made from the admin's data. Used for a new student or a new password.
function studentFile(m, roll) {
  const s = m.students.find((x) => x.roll === roll);
  const inClass = m.courses.map((c) => [c, c.students.find((x) => x.roll === roll)]).filter((x) => x[1]);
  const codes = inClass.map(([c]) => c.code);
  return { role: 'student', user: { ...s, hasFace: false }, notices: m.notices.filter((n) => n.audience !== 'staff'), checkins: [], history: m.history.filter((h) => h.roll === roll), fees: m.fees.filter((f) => f.roll === roll).reverse(),
    courses: inClass.map(([c, e]) => ({ code: c.code, title: c.title, credit: c.credit, semester: c.semester, teacher: c.teacher, slots: c.slots, present: e.present, classes: e.classes, days: [], marks: c.published ? result(e) : null })),
    exams: m.exams.filter((x) => codes.includes(x.code) && x.status !== 'draft').map((x) => { const a = x.attempts.find((y) => y.roll === roll); return { ...forStudent(x), attempt: a ? { started: a.submitted, submitted: a.submitted, score: x.status === 'closed' ? a.score : null, kept: a.score } : null }; }) };
}
const hashed = async (x) => ({ ...x, count: x.questions.length, total: x.questions.reduce((a, q) => a + q.mark, 0), questions: await Promise.all(x.questions.map(async (q) => ({ ...q, h: await sha(open.shared + q.id + q.a) }))) });

export async function act(name, b) {
  const m = await me();
  if (!m) throw new Error('Please sign in.');
  const admin = m.role === 'admin';
  const need = (ok) => { if (!ok) throw new Error('You are not allowed to do this.'); };
  const own = (code) => { const c = m.courses.find((x) => x.code === code); need(m.role !== 'student' && c); return c; };
  if (name === 'password') {
    const f = await fileOf(open.id);
    try { await unlock(await keyFrom(b.old, bytes(f.s)), f.d); } catch { throw new Error('The old password is wrong.'); }
    if (b.password.length < 8 || !/\d/.test(b.password) || !/[a-z]/i.test(b.password)) throw new Error('Use 8 or more characters with letters and numbers.');
    await saveFile(open.id, b.password, { shared: open.shared, me: open.base });
    const saved = await fileOf(open.id);
    open.key = text(await keyFrom(b.password, bytes(saved.s)));
    sessionStorage.setItem('portal', JSON.stringify({ id: open.id, key: open.key }));
    return {};
  }
  if (name === 'exam_save') {
    const c = own(b.code);
    const old = b.id && m.exams.find((x) => x.id === b.id);
    if (old && (['live', 'closed'].includes(old.status) || old.attempts.length)) throw new Error('This exam has started, so it cannot be edited.');
    const id = b.id || Date.now();
    await add({ t: 'exam', code: b.code, x: await hashed({ ...b, id, course: c.title, status: old?.status || 'draft', questions: b.questions.map((q, i) => ({ ...q, id: id * 100 + i })) }) }, log(`Exam saved: ${b.title} (${b.code})`));
    return { id };
  }
  if (name === 'exam_status') {
    const x = m.exams.find((e) => e.id === b.id); own(x?.code);
    if (x.status === 'closed') throw new Error('This exam is closed.');
    if (b.status === 'live' && (x.kind !== 'online' || !x.questions.length)) throw new Error('Only an online exam with questions can be started.');
    return add({ t: 'exam', code: x.code, x: await hashed({ ...x, attempts: undefined, status: x.status }) }, { t: 'status', exam: b.id, status: b.status }, log(`Exam ${b.status}: ${x.title} (${x.code})`));
  }
  if (name === 'marks') { own(b.code); if (b.rows.some((r) => r.mid > 30 || r.work > 20 || r.final > 50 || Math.min(r.mid, r.work, r.final) < 0)) throw new Error('Limits: mid 30, coursework 20, final 50.'); return add({ t: 'marks', code: b.code, rows: b.rows }, log('Marks saved: ' + b.code)); }
  if (name === 'attendance') { own(b.code); return add({ t: 'attendance', code: b.code, day: b.day, present: b.present }, log(`Attendance saved: ${b.code}, ${b.day}`)); }
  if (name === 'notice') { need(admin || (m.role === 'staff' && b.audience === 'students')); return add({ t: 'notice', n: { ...b, id: Date.now(), author: m.user.name, date: today() } }, log('Notice posted: ' + b.title)); }
  need(admin);
  if (name === 'notice_delete') return add({ t: 'unnotice', id: b.id }, log('Notice deleted'));
  if (name === 'publish') { const c = own(b.code); return add({ t: 'publish', code: b.code, on: b.on, rows: c.students.map(({ roll, mid, work, final }) => ({ roll, mid, work, final })) }, log(`Result ${b.on ? 'published' : 'hidden'}: ${b.code}`)); }
  if (name === 'fee') return add({ t: 'fee', roll: b.roll, semester: b.semester, day: today() }, log(`Fee received: ${b.roll}, semester ${b.semester}`));
  if (name === 'access') { need(b.id !== 'admin'); return add({ t: 'access', ...b }, log('Access changed for ' + b.id)); }
  if (name === 'student' || name === 'staff') {
    const id = String(name === 'student' ? b.roll : b.id).trim().toLowerCase();
    if (!(name === 'student' ? /^f\d{2}-[a-z]{2}-\d{3}$/ : /^staff-\d{3}$/).test(id)) throw new Error(name === 'student' ? 'Roll number must look like f26-cs-126.' : 'Staff ID must look like staff-025.');
    const s = { ...b, [name === 'student' ? 'roll' : 'id']: id };
    const isNew = !(name === 'student' ? m.students : m.staff).some((x) => x.id === id);
    const due = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    await add({ t: name, s, day: today(), due }, log(`${name === 'student' ? 'Student' : 'Staff'} saved: ${id}`));
    if (!isNew) return { password: null };
    const password = makePassword();
    await saveFile(id, password, { shared: open.shared, me: name === 'student' ? studentFile(await me(), id) : { role: 'staff', user: { ...s, active: true, faceRequired: false, hasFace: false }, courses: [], exams: [], notices: [] } });
    return { password };
  }
  if (name === 'reset_password') {
    if (!m.students.some((s) => s.id === b.id)) throw new Error('On GitHub Pages only student passwords can be reset.');
    const password = makePassword();
    // The file is made again from the admin's data, so changes already inside it must not be applied twice.
    const plain = structuredClone(open.base);
    for (const e of await events()) if (['student'].includes(e.t)) apply(plain, e);
    await saveFile(b.id, password, { shared: open.shared, me: studentFile(plain, b.id) });
    await add(log('New password for ' + b.id));
    return { password };
  }
  throw new Error('Not found.');
}
