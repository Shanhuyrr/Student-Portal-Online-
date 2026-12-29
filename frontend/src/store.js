// Where the pages get their data. With the server: Flask. On GitHub Pages: a locked file per person, opened with that person's password.
import * as local from './local.js';

export const isPages = import.meta.env.MODE === 'pages';
async function send(path, data) {
  const r = await fetch('/api/' + path, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const out = await r.json().catch(() => ({ error: 'The server gave no answer.' }));
  if (!r.ok) throw new Error(out.error || 'Something went wrong.');
  return out;
}
const server = {
  login: (id, password) => send('login', { id, password }).then((r) => r.need),
  face: (face) => send('face', { face }),
  me: () => send('me').catch(() => null),
  logout: () => send('logout', {}),
  start: (exam) => send(`exam/${exam}/start`, {}),
  submit: (exam, answers, leaves) => send(`exam/${exam}/submit`, { answers, leaves }),
  act: (name, data) => send('do/' + name, data),
  listen: (f) => { const s = new EventSource('/live'); s.onmessage = f; return () => s.close(); },
};
export const api = isPages ? local : server;

export const DEPTS = { cs: 'Computer Science', it: 'Information Technology', se: 'Software Engineering', ai: 'Artificial Intelligence' };
export const GRADES = [[85, 'A', 4], [80, 'A-', 3.7], [75, 'B+', 3.3], [70, 'B', 3], [65, 'B-', 2.7], [60, 'C+', 2.3], [55, 'C', 2], [50, 'D', 1], [0, 'F', 0]];
export function result({ mid, work, final }) {
  if ([mid, work, final].some((x) => x == null)) return null;
  const total = mid + work + final;
  const [, grade, point] = GRADES.find((g) => total >= g[0]);
  return { mid, work, final, total, grade, point };
}
export function gpa(courses) {
  const done = courses.filter((c) => c.marks);
  const hours = done.reduce((a, c) => a + c.credit, 0);
  return hours ? (done.reduce((a, c) => a + c.marks.point * c.credit, 0) / hours).toFixed(2) : null;
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const showDay = (d) => (d ? new Date(d.slice(0, 10) + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const rs = (n) => 'Rs. ' + n.toLocaleString('en-US');
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
