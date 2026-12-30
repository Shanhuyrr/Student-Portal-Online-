import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LogOut, Menu, X } from 'lucide-react';
import '@fontsource-variable/inter';
import '@fontsource-variable/oswald';
import './style.css';
import { Brand, Demo, Home, Login } from './Home.jsx';
import { adminPages } from './admin.jsx';
import { staffPages } from './staff.jsx';
import { api, isPages } from './store.js';
import { studentPages } from './student.jsx';

const sets = { student: studentPages, staff: staffPages, admin: adminPages };
const route = () => window.location.hash.slice(1).split('/');

function App() {
  const [d, setD] = useState(undefined);
  const [[page, arg], setRoute] = useState(route);
  const [menu, setMenu] = useState(false);
  const load = async () => { const m = await api.me(); setD(m); return m; };
  useEffect(() => { load(); const f = () => { setRoute(route()); setMenu(false); window.scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const taking = page === 'take';
  useEffect(() => (d && !taking ? api.listen(load) : undefined), [!!d, taking]);
  if (d === undefined) return <p className="wait">Loading...</p>;
  if (!d) return page === 'login' ? <Login key={arg} who={['staff', 'admin'].includes(arg) ? arg : 'student'} onIn={async () => { await load(); window.location.hash = 'dashboard'; }} /> : <Home />;
  const pages = sets[d.role];
  const now = Object.hasOwn(pages, page) ? page : 'dashboard';
  const View = pages[now][1];
  const act = async (name, data) => { const r = await api.act(name, data); await load(); return r; };
  return (
    <div className="app">
      <header className="bar-top"><button className="menu" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button><Brand /><span>{d.user.name}</span></header>
      <aside className={menu ? 'open' : ''}><Brand /><nav>{Object.entries(pages).filter(([, v]) => v[0]).map(([k, v]) => <a key={k} href={'#' + k} aria-current={k === now ? 'page' : undefined}>{v[0]}</a>)}</nav><div className="me"><b>{d.user.name}</b><small>{d.user.id.toUpperCase()}</small><button onClick={async () => { await api.logout(); setD(null); window.location.hash = 'home'; }}><LogOut />Sign out</button></div></aside>
      <main id="main"><img className="mark" src="logo.avif" alt="" />{isPages && d.role !== 'student' && <p className="hint">GitHub version: your changes stay in this browser. Students who sign in on this computer see them.</p>}<View key={now + (arg || '')} d={d} act={act} reload={load} id={arg} /><Demo /></main>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
