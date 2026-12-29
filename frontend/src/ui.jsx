import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';

export const Page = ({ title, note, side, children }) => <><header className="title"><div><h1>{title}</h1>{note && <p>{note}</p>}</div>{side && <div className="side">{side}</div>}</header>{children}</>;
export const Card = ({ title, tone = 'red', wide, children }) => <section className={`card ${tone} ${wide ? 'wide' : ''}`}>{title && <h2>{title}</h2>}{children}</section>;
export const Stats = ({ items }) => <dl className="stats">{items.map(([value, name, to], i) => { const x = <><dd>{value}</dd><dt>{name}</dt></>; return to ? <a key={name} href={'#' + to} className={`t${i % 5}`}>{x}</a> : <div key={name} className={`t${i % 5}`}>{x}</div>; })}</dl>;
export const Tag = ({ children, kind }) => <span className={`tag ${kind || String(children).toLowerCase()}`}>{children}</span>;
export const Go = ({ to, children }) => <a className="go" href={'#' + to}>{children}<ChevronRight /></a>;
export const Bar = ({ value, low }) => <span className="bar"><i className={low && value < low ? 'low' : ''} style={{ width: value + '%' }} /></span>;
export const Empty = ({ children }) => <p className="empty">{children}</p>;
export const Field = ({ label, children, ...p }) => <label>{label}{children || <input {...p} />}</label>;

export function Table({ heads, rows, empty = 'Nothing here yet.', page = 25 }) {
  const [n, setN] = useState(page);
  return <div className="table"><table><thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(0, n).map((r, i) => <tr key={r.key ?? i}>{(r.cells || r).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>{!rows.length && <Empty>{empty}</Empty>}{rows.length > n && <button className="link" onClick={() => setN(n + 100)}>Show more ({rows.length - n} left)</button>}</div>;
}
// Runs a change, then shows the answer or the error.
export function useAct(act) {
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const run = async (name, data, done = 'Saved.') => {
    setBusy(true); setNote(null);
    try { const r = await act(name, data); setNote({ ok: true, text: typeof done === 'function' ? done(r) : done }); return r || true; } catch (e) { setNote({ text: e.message }); return null; } finally { setBusy(false); }
  };
  return [run, note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'good' : 'bad'}>{note.text}</p>, busy];
}
export const Notices = ({ list, onDelete }) => <ul className="notices">{list.map((n) => <li key={n.id}><time>{n.date}</time><div><h3>{n.title}</h3><p>{n.body}</p><small>{n.author}</small>{onDelete && <> <button className="link" onClick={() => onDelete(n.id)}>Delete</button></>}</div></li>)}{!list.length && <Empty>No notices.</Empty>}</ul>;
export function Password({ act }) {
  const [f, setF] = useState({ old: '', password: '' });
  const [run, note, busy] = useAct(act);
  return <Card title="Change password" tone="blue"><form onSubmit={async (e) => { e.preventDefault(); if (await run('password', f, 'Your password is changed.')) setF({ old: '', password: '' }); }}><Field label="Old password" type="password" required autoComplete="current-password" value={f.old} onChange={(e) => setF({ ...f, old: e.target.value })} /><Field label="New password, 8 or more letters and numbers" type="password" required minLength={8} autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><button className="btn" disabled={busy}>Change password</button>{note}</form></Card>;
}
