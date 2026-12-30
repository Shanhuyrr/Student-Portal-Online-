import React, { useState } from 'react';
import { ChevronRight, Menu, X } from 'lucide-react';
import FaceCheck from './face.jsx';
import { api, isPages } from './store.js';

const photo = (id, w, h) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&h=${h}&q=75`;
const doors = [['student', 'Students', 'Exams, results, attendance, fees and your timetable.'], ['staff', 'Staff', 'Upload and start exams, enter marks, take attendance.'], ['admin', 'Admin', 'Full control of students, staff, results and access.']];
export const Brand = () => <a className="brand" href="#home"><img src="logo.avif" alt="" />Student Portal</a>;
export const Demo = () => <p className="demo">Student demo project. Not the official University of Haripur website. Do not use your real university password here.</p>;

export function Home() {
  const [menu, setMenu] = useState(false);
  return (
    <div className="home">
      <Demo />
      <p className="strip">Quiz 2 is open for all classes. <a className="btn small" href="#login/student">Sign in<ChevronRight /></a></p>
      <header className="top"><Brand /><nav className={menu ? 'open' : ''} onClick={() => setMenu(false)}>{doors.map(([id, t]) => <a key={id} href={'#login/' + id}>{t}</a>)}</nav><button className="menu" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button></header>
      <section className="hero"><img src="uoh-building.avif" alt="University of Haripur main building and lawns" fetchPriority="high" /><img className="seal" src="logo.avif" alt="University of Haripur logo" /><div><h1>Your classes, <u>your</u> exams, your <u>results</u></h1><p>One portal for the whole university, opened with your password and your face.</p><a className="round" href="#login/student">Open my portal<ChevronRight /></a></div></section>
      <section className="tiles">{[['1758270704524-596810e891b5', 'Online exams', 900, 900], ['1534644107580-3a4dbd494a95', 'Exam centre'], ['1758270704113-9fb2ac81788f', 'Attendance'], ['1758270705518-b61b40527e76', 'Results'], ['1561089489-f13d5e730d72', 'Timetable']].map(([id, t, w = 520, h = 520], i) => <a key={t} href="#login/student" className={`t${i}`}><img src={photo(id, w, h)} alt="" loading="lazy" /><b>{t}</b></a>)}</section>
      <section className="doors"><h2>Choose your door</h2><ul>{doors.map(([id, t, x], i) => <li key={id} className={`t${i}`}><h3>{t}</h3><p>{x}</p><a className="go" href={'#login/' + id}>Sign in<ChevronRight /></a></li>)}</ul></section>
      <section className="how"><h2>Safe to open</h2><ol>{[['Password', 'Each person has a different one. Five wrong tries lock the account.'], ['Face ID', 'Your camera checks that it is really you, with a small head turn.'], ['Your data only', 'A student can open only their own marks, exams and fees.']].map(([t, x]) => <li key={t}><h3>{t}</h3><p>{x}</p></li>)}</ol></section>
      <footer><Brand /><p>Student demo project, not the official University of Haripur website. The people and records are made up. Other photos: Unsplash.{isPages && ' This GitHub version keeps changes in your browser only.'}</p></footer>
    </div>
  );
}

export function Login({ who, onIn }) {
  const [id, setId] = useState(who === 'admin' ? 'admin' : '');
  const [password, setPassword] = useState('');
  const [need, setNeed] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { const n = await api.login(id, password); if (n) setNeed(n); else await onIn(); } catch (x) { setError(x.message); }
    setBusy(false);
  };
  const [, name] = doors.find((d) => d[0] === who) || doors[0];
  return (
    <div className="login"><img src="uoh-building.avif" alt="" />
      <main><Brand />{need ? <FaceCheck first={need === 'enrol'} onFace={async (f) => { await api.face(f); await onIn(); }} onCancel={() => { setNeed(null); setPassword(''); }} /> : <>
        <h1>{name} sign in</h1>
        <Demo />
        <form onSubmit={submit}><label>{who === 'student' ? 'Roll number' : who === 'staff' ? 'Staff ID' : 'Admin ID'}<input id="login-id" required autoComplete="username" autoCapitalize="none" value={id} onChange={(e) => setId(e.target.value)} placeholder={who === 'student' ? 'f26-cs-001' : who === 'staff' ? 'staff-001' : ''} /></label><label>Password<input id="login-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>{error && <p role="alert" className="bad">{error}</p>}<button className="btn" disabled={busy}>{busy ? 'Checking...' : 'Sign in'}</button></form>
        <p className="small">{who === 'student' ? 'After the password, the camera opens for Face ID. ' : ''}Forgot the password? The admin can give you a new one.</p>
        <nav>{doors.filter((d) => d[0] !== who).map(([d, t]) => <a key={d} href={'#login/' + d}>{t}</a>)}</nav></>}
      </main></div>
  );
}
