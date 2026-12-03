/* Super Admin panel (/super): companies, each with its own Distributor and Service panels. */
import { useEffect, useState, useCallback } from 'react';
import { Routes, Route, Navigate, useNavigate, NavLink } from 'react-router-dom';
import { Building2, Power, ShieldCheck, Truck, Wrench, Users, MapPin, FileText, KeyRound, Ban, CheckCircle2 } from 'lucide-react';
import { env } from '@/config/env';
import { PageTitle, Toolbar, Btn, DataTable, Field, Input, Alert, Modal } from '@/distributor/components/ui';
import '@/distributor/dms.css';
import '@/distributor/dms-modern.css';

const KEY = 'super:auth';
const base = () => `${env.apiBaseUrl.replace(/\/$/, '')}/platform`;
const getAuth = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
const setAuth = (v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

async function call(path, { method = 'GET', body } = {}) {
  const auth = getAuth();
  const r = await fetch(`${base()}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/auth/login') { setAuth(null); window.location.assign('/super/login'); }
  if (!r.ok) { const e = new Error(j.message || 'Request failed'); e.errors = j.errors || {}; throw e; }
  return j;
}

function SuperLogin() {
  const nav = useNavigate();
  const [v, setV] = useState({ loginId: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = 'Sign In | Super Admin'; }, []);
  if (getAuth()?.token) return <Navigate to="/super" replace />;
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (!v.loginId.trim() || !v.password) { setErr('Enter your User ID and Password.'); return; }
    setBusy(true);
    try { const r = await call('/auth/login', { method: 'POST', body: v }); setAuth(r.data); nav('/super', { replace: true }); } catch (x) { setErr(x.message); setBusy(false); }
  };
  return (
    <div className="dms-login">
      <div className="dms-login-art"><p>One place to run every company's Distributor and Service panels.</p></div>
      <div className="dms-login-side">
        <form className="dms-login-box" onSubmit={submit} noValidate>
          <div className="dms-login-logo"><b>HAION<span>SUPER</span></b></div>
          <h1>Super Admin sign in</h1>
          {err && <div className="dms-alert" role="alert">{err}</div>}
          <label className="dms-label" htmlFor="sa-user">USER ID <span className="req">*</span></label>
          <input id="sa-user" className="dms-input" autoComplete="username" autoFocus value={v.loginId} onChange={(e) => setV((s) => ({ ...s, loginId: e.target.value }))} />
          <label className="dms-label" htmlFor="sa-pass">PASSWORD <span className="req">*</span></label>
          <input id="sa-pass" className="dms-input" type="password" autoComplete="current-password" value={v.password} onChange={(e) => setV((s) => ({ ...s, password: e.target.value }))} />
          <button type="submit" className="dms-btn dms-login-btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign In'}</button>
        </form>
        <footer className="dms-login-foot">Copyright © {new Date().getFullYear()}. All Rights Reserved.</footer>
      </div>
    </div>
  );
}

const PW_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

function NewCompany({ onClose, onDone }) {
  const [v, setV] = useState({ name: '', code: '', adminName: '', adminLoginId: '', adminPassword: '', dms: true, service: true, phone: '', email: '', gstNo: '', address: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const submit = async () => {
    const er = {};
    if (!v.name.trim()) er.name = 'Required';
    if (!/^[A-Za-z0-9]{2,12}$/.test(v.code)) er.code = '2–12 letters/digits';
    if (!/^[A-Za-z0-9]{3,30}$/.test(v.adminLoginId)) er.adminLoginId = '3–30 letters/digits';
    if (!PW_RULE.test(v.adminPassword)) er.adminPassword = '8+ characters with upper, lower, digit and symbol';
    if (!v.dms && !v.service) er.modules = 'Choose at least one panel';
    setErrors(er);
    if (Object.keys(er).length) { setMsg('Please correct the highlighted fields.'); return; }
    setBusy(true); setMsg('');
    try {
      const r = await call('/companies', { method: 'POST', body: { ...v, modules: { dms: v.dms, service: v.service } } });
      onDone(r.message);
    } catch (x) { setMsg(x.message); setErrors(Object.fromEntries(Object.entries(x.errors || {}).map(([k, a]) => [k, a?.[0]]))); setBusy(false); }
  };
  return (
    <Modal open title="New Company" onClose={onClose} footer={<><Btn variant="default" onClick={onClose}>Cancel</Btn><button type="button" className="dms-btn" disabled={busy} onClick={submit}>{busy ? 'Creating…' : 'Create Company'}</button></>}>
      <Alert>{msg}</Alert>
      <div className="dms-form">
        <Field label="Company Name" required error={errors.name}><Input value={v.name} onChange={set('name')} /></Field>
        <Field label="Company Code" required error={errors.code}><Input value={v.code} onChange={set('code')} placeholder="e.g. ABC" /></Field>
        <Field label="Phone"><Input value={v.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><Input type="email" value={v.email} onChange={set('email')} /></Field>
        <Field label="GST No."><Input value={v.gstNo} onChange={set('gstNo')} /></Field>
        <Field label="Address"><Input value={v.address} onChange={set('address')} /></Field>
        <Field label="Panels" required error={errors.modules} full>
          <span style={{ display: 'flex', gap: 22 }}>
            <label><input type="checkbox" checked={v.dms} onChange={set('dms')} /> Distributor</label>
            <label><input type="checkbox" checked={v.service} onChange={set('service')} /> Service</label>
          </span>
        </Field>
        <h4 className="full" style={{ margin: '6px 0 0', color: 'var(--dms-primary)' }}>Company Admin login</h4>
        <Field label="Admin Name"><Input value={v.adminName} onChange={set('adminName')} /></Field>
        <Field label="Admin Login ID" required error={errors.adminLoginId}><Input value={v.adminLoginId} onChange={set('adminLoginId')} placeholder="e.g. ABCADMIN" /></Field>
        <Field label="Admin Password" required error={errors.adminPassword}><Input type="password" autoComplete="new-password" value={v.adminPassword} onChange={set('adminPassword')} /></Field>
      </div>
      <p className="dms-muted" style={{ fontSize: 12.5, marginTop: 8 }}>The company gets its own database. Its Admin signs in at the normal Distributor / Service sign-in with this Login ID and creates the company's locations, users and masters.</p>
    </Modal>
  );
}

function ResetPassword({ company, onClose, onDone }) {
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const submit = async () => {
    if (!PW_RULE.test(pw)) { setMsg('8+ characters with upper, lower, digit and symbol'); return; }
    try { const r = await call(`/companies/${company.code}/admin-password`, { method: 'POST', body: { password: pw } }); onDone(r.message); } catch (x) { setMsg(x.message); }
  };
  return (
    <Modal open title={`Reset admin password — ${company.name} (${company.adminLoginId})`} onClose={onClose} footer={<><Btn variant="default" onClick={onClose}>Cancel</Btn><button type="button" className="dms-btn" onClick={submit}>Reset</button></>}>
      <Alert>{msg}</Alert>
      <div className="dms-form"><Field label="New Password" required><Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field></div>
    </Modal>
  );
}

function Companies() {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const [modal, setModal] = useState(null);
  const load = useCallback(() => call('/companies').then((r) => setRows(r.data)).catch((x) => setErr(x.message)), []);
  useEffect(() => { load(); }, [load]);
  const update = async (c, body, label) => {
    setOk(''); setErr('');
    try { await call(`/companies/${c.code}`, { method: 'PATCH', body }); setOk(`${c.name}: ${label}`); load(); } catch (x) { setErr(x.message); }
  };
  const list = rows || [];
  const sum = (k) => list.reduce((s, c) => s + (c.stats?.[k] || 0), 0);
  const panel = (c, k, Icon, label) => (c.isDefault
    ? <span className="st-Approve" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon size={14} /> {label}</span>
    : <button type="button" className={`dms-btn sm ${c.modules?.[k] ? '' : 'default'}`} title={`${c.modules?.[k] ? 'Disable' : 'Enable'} ${label}`}
      onClick={() => window.confirm(`${c.modules?.[k] ? 'Switch off' : 'Switch on'} the ${label} panel for ${c.name}?`) && update(c, { modules: { ...c.modules, [k]: !c.modules?.[k] } }, `${label} ${c.modules?.[k] ? 'disabled' : 'enabled'}`)}>
      <Icon size={14} /> {label} {c.modules?.[k] ? 'On' : 'Off'}
    </button>);
  return (
    <div>
      <PageTitle icon={Building2}>Companies</PageTitle>
      <div className="dms-tiles">
        {[['Companies', list.length, Building2, '#1d4ed8'], ['Distributor users', sum('dmsUsers'), Users, '#22a84a'], ['Service users', sum('crmUsers'), Wrench, '#e8960c'], ['Locations', sum('locations'), MapPin, '#0e9bb5'], ['Invoices', sum('invoices'), FileText, '#64718c'], ['Service jobs', sum('jobs'), Truck, '#cf3341']].map(([l, n, I, c]) => (
          <div key={l} className="dms-tile" style={{ '--c': c }}><div className="v">{n}</div><I /><div className="lbl">{l}</div></div>
        ))}
      </div>
      <Toolbar><Btn onClick={() => setModal({ kind: 'new' })}>New Company</Btn></Toolbar>
      <Alert>{err}</Alert><Alert ok>{ok}</Alert>
      <DataTable rows={list} loading={!rows} rowKey="code" columns={[
        { key: '#', label: 'S.No', sortable: false },
        { key: 'name', label: 'Company', render: (c) => <span><b>{c.name}</b>{c.isDefault && <span className="dms-muted"> (current)</span>}</span>, text: (c) => c.name },
        { key: 'code', label: 'Code' },
        { key: 'adminLoginId', label: 'Admin Login ID', render: (c) => c.adminLoginId || (c.isDefault ? 'Existing users' : '') },
        { key: 'status', label: 'Status', render: (c) => <span className={c.status === 'Active' ? 'st-Approve' : 'st-Reject'}>{c.status}</span> },
        { key: 'panels', label: 'Panels', sortable: false, render: (c) => <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{panel(c, 'dms', Truck, 'Distributor')}{panel(c, 'service', Wrench, 'Service')}</span> },
        { key: 'u', label: 'Users (D / S)', render: (c) => `${c.stats?.dmsUsers ?? '-'} / ${c.stats?.crmUsers ?? '-'}` },
        { key: 'l', label: 'Locations', render: (c) => c.stats?.locations ?? '-' },
        { key: 'i', label: 'Invoices / POs', render: (c) => `${c.stats?.invoices ?? '-'} / ${c.stats?.pos ?? '-'}` },
        { key: 'j', label: 'Jobs (open)', render: (c) => `${c.stats?.jobs ?? '-'} (${c.stats?.openJobs ?? '-'})` },
        { key: 'createdAt', label: 'Created', render: (c) => new Date(c.createdAt).toLocaleDateString('en-IN') },
        { key: 'a', label: 'Action', sortable: false, render: (c) => (
          <span style={{ display: 'flex', gap: 6 }}>
            {!c.isDefault && (c.status === 'Active'
              ? <button type="button" className="dms-icon-btn danger" title="Suspend" aria-label="Suspend" onClick={() => window.confirm(`Suspend ${c.name}? All its users will be signed out of the Distributor and Service panels.`) && update(c, { status: 'Suspended' }, 'suspended')}><Ban size={16} /></button>
              : <button type="button" className="dms-icon-btn" title="Activate" aria-label="Activate" onClick={() => update(c, { status: 'Active' }, 'activated')}><CheckCircle2 size={16} /></button>)}
            {!c.isDefault && <button type="button" className="dms-icon-btn" title="Reset admin password" aria-label="Reset admin password" onClick={() => setModal({ kind: 'pw', c })}><KeyRound size={16} /></button>}
          </span>
        ) },
      ]} />
      {modal?.kind === 'new' && <NewCompany onClose={() => setModal(null)} onDone={(m) => { setModal(null); setOk(m); load(); }} />}
      {modal?.kind === 'pw' && <ResetPassword company={modal.c} onClose={() => setModal(null)} onDone={(m) => { setModal(null); setOk(m); }} />}
    </div>
  );
}

function SuperLayout() {
  const nav = useNavigate();
  const auth = getAuth();
  if (!auth?.token) return <Navigate to="/super/login" replace />;
  const logout = () => { setAuth(null); nav('/super/login', { replace: true }); };
  return (
    <div className="dms">
      <div className="dms-body">
        <aside className="dms-side" aria-label="Super Admin navigation">
          <div className="dms-logo"><b>HAION<span>SUPER</span></b></div>
          <div className="dms-user"><div>Welcome {auth.name} ({auth.loginId})</div><div className="dms-date">{new Date().toDateString()} <button type="button" onClick={logout} title="Logout" aria-label="Logout"><Power size={13} /></button></div></div>
          <ul className="dms-menu">
            <li><NavLink to="/super" end className={({ isActive }) => `dms-mi ${isActive ? 'active' : ''}`}><Building2 className="dms-ico" />Companies</NavLink></li>
            <li><a className="dms-mi" href="/distributor/login" target="_blank" rel="noreferrer"><Truck className="dms-ico" />Distributor sign-in</a></li>
            <li><a className="dms-mi" href="/distributor/service/login" target="_blank" rel="noreferrer"><ShieldCheck className="dms-ico" />Service sign-in</a></li>
            <li><button type="button" className="dms-mi" onClick={logout}><Power className="dms-ico" />Logout</button></li>
          </ul>
        </aside>
        <main className="dms-main"><div className="dms-page"><Companies /></div></main>
      </div>
      <footer className="dms-footer">Copyright © {new Date().getFullYear()}. All Rights Reserved.</footer>
    </div>
  );
}

export default function SuperRoutes() {
  return (
    <Routes>
      <Route path="login" element={<SuperLogin />} />
      <Route path="*" element={<SuperLayout />} />
    </Routes>
  );
}

