/* One company: both panels with every role, users, locations, data counts and features (read only). */
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Building2, Truck, Wrench, ArrowLeft, Plus } from 'lucide-react';
import { PageTitle, DataTable, Panel, KV, Alert, Btn } from '@/distributor/components/ui';
import AddModal from './AddForms';
import { MENU } from '@/distributor/menu';
import { CRM_MENUS } from '@/distributor/service/menu';
import { call } from './api';

/** What each Service role is for, shown next to its user count. */
const SERVICE_ROLE_INFO = {
  Admin: 'All masters, reports and approvals',
  'Call Center': 'Books complaints, reassigns, happy calling',
  ASP: 'Repairs jobs, spare stock, engineers',
  WH: 'Buys and dispatches spare parts',
  Engineer: 'Assigned to jobs (no web panel)',
  'Pickup Boy': 'Picks up units (no web panel)',
  'Delivery boy': 'Delivers units (no web panel)',
  Cordinator: 'Field coordinator (no web panel)',
};
const DMS_ROLE_INFO = {
  Admin: 'Full Distributor rights',
  'Location User': 'Works for one location (HO, Branch, Dealer …)',
  Director: 'Top of the sales team',
  'Sales Head': 'Covers one or more zones',
  'Regional Sales Head': 'Covers one or more zones',
  'State Head': 'Covers states',
  'Area Sales Manager': 'Covers states or cities',
  'Territory Sales Manager': 'Covers states or cities',
  'Sales Executive': 'Field sales: beats, leads',
  'Office User': 'Office staff of one department',
  Employee: 'Employee with onboarding details',
};

const USER_COLS = [
  { key: '#', label: 'S.No', sortable: false }, { key: 'loginId', label: 'Login ID' }, { key: 'name', label: 'Name' },
  { key: 'userType', label: 'Role' }, { key: 'location', label: 'Location' }, { key: 'status', label: 'Status' },
];

const Chips = ({ items }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
    {items.map(([label, n]) => (
      <div key={label} style={{ border: '1px solid var(--dms-border)', borderRadius: 12, padding: '8px 14px', minWidth: 120, opacity: n ? 1 : 0.6 }}>
        <div style={{ fontSize: 20, fontWeight: 700 }}>{n}</div><div style={{ fontSize: 12 }}>{label}</div>
      </div>
    ))}
  </div>
);

function RoleTable({ roles, info }) {
  return (
    <div className="dms-table-wrap"><table className="dms-table">
      <thead><tr><th>Role</th><th>Users</th><th>What it does</th></tr></thead>
      <tbody>{roles.map((r) => <tr key={r.role}><td><b>{r.role}</b></td><td>{r.count}</td><td>{info[r.role] || 'Rights set by the company Admin'}</td></tr>)}</tbody>
    </table></div>
  );
}

function Features({ groups }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
      {groups.map((g) => (
        <div key={g.label}>
          <b>{g.label}</b> <span className="dms-muted">({g.items.length})</span>
          <div style={{ fontSize: 12.5, lineHeight: 1.7 }}>{g.items.map((i) => i.label).join(' · ')}</div>
        </div>
      ))}
    </div>
  );
}

function AddBar({ onAdd, panel }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
      <button type="button" className="dms-btn" onClick={() => onAdd(`${panel}-location`)}><Plus size={15} /> Add Location</button>
      <button type="button" className="dms-btn" onClick={() => onAdd(`${panel}-user`)}><Plus size={15} /> Add User</button>
    </div>
  );
}

function Service({ d, onAdd }) {
  const roles = ['Admin', 'Call Center', 'ASP', 'WH'];
  const [role, setRole] = useState('Admin');
  return (
    <>
      <AddBar panel="service" onAdd={onAdd} />
      <Panel title="Service data"><Chips items={Object.entries(d.counts)} />{d.jobsByStatus.length > 0 && <p style={{ marginTop: 10 }}><b>Jobs by status:</b> {d.jobsByStatus.map((j) => `${j.status} ${j.count}`).join(' · ')}</p>}</Panel>
      <Panel title="Service roles"><RoleTable roles={d.roles} info={SERVICE_ROLE_INFO} /></Panel>
      <Panel title="Service locations"><Chips items={d.locationTypes.map((t) => [t.type, t.count])} /></Panel>
      <Panel title="Features by role">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          {roles.map((r) => <button type="button" key={r} className={`dms-btn sm ${r === role ? '' : 'default'}`} onClick={() => setRole(r)}>{r}</button>)}
        </div>
        <Features groups={CRM_MENUS[role].filter((g) => g.items)} />
      </Panel>
      <Panel title={`Service users (${d.users.length})`}><DataTable columns={USER_COLS} rows={d.users} rowKey="loginId" /></Panel>
    </>
  );
}

function Distributor({ d, onAdd }) {
  return (
    <>
      <AddBar panel="dms" onAdd={onAdd} />
      <Panel title="Distributor data"><Chips items={Object.entries(d.counts)} /></Panel>
      <Panel title="Location hierarchy (Head Office → Retailer)"><Chips items={d.locationTypes.map((t) => [t.type, t.count])} /></Panel>
      <Panel title="Distributor roles"><RoleTable roles={d.roles} info={DMS_ROLE_INFO} /></Panel>
      <Panel title="Features (the company Admin gives page rights to each user)"><Features groups={MENU.filter((g) => g.items)} /></Panel>
      <Panel title={`Distributor users (${d.users.length})`}><DataTable columns={USER_COLS} rows={d.users} rowKey="loginId" /></Panel>
    </>
  );
}

export default function CompanyDetail() {
  const { code } = useParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState('dms');
  const [modal, setModal] = useState(null);
  const [ok, setOk] = useState('');
  const load = () => call(`/companies/${code}`).then((r) => setData(r.data)).catch((e) => setErr(e.message));
  useEffect(() => { setData(null); load(); }, [code]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <Alert>{err}</Alert>;
  if (!data) return <div className="dms-loading">Loading…</div>;
  const c = data.company;
  const tabs = [['dms', 'Distributor', Truck], ['service', 'Service', Wrench], ['locations', `Locations (${data.locations.length})`, Building2]];
  return (
    <div>
      <PageTitle icon={Building2}>{c.name}</PageTitle>
      <p><Link to="/super"><ArrowLeft size={14} /> All companies</Link></p>
      <Panel title="Company">
        <KV pairs={[['Code', c.code], ['Status', c.status], ['Admin Login ID', c.adminLoginId || 'Existing users'], ['Panels', [c.modules?.dms && 'Distributor', c.modules?.service && 'Service'].filter(Boolean).join(' + ')],
          ['Phone', c.phone], ['Email', c.email], ['GST No.', c.gstNo], ['Address', c.address]]} />
      </Panel>
      <div style={{ display: 'flex', gap: 8, margin: '14px 0', flexWrap: 'wrap' }}>
        {tabs.map(([k, label, Icon]) => <button type="button" key={k} className={`dms-btn ${tab === k ? '' : 'default'}`} onClick={() => setTab(k)}><Icon size={15} /> {label}</button>)}
      </div>
      <Alert ok>{ok}</Alert>
      {tab === 'dms' && <Distributor d={data.dms} onAdd={setModal} />}
      {tab === 'service' && <Service d={data.service} onAdd={setModal} />}
      {modal && <AddModal kind={modal} company={c} data={data} dmsRoles={data.dms.roles.map((r) => r.role)} onClose={() => setModal(null)} onDone={(m) => { setModal(null); setOk(m); load(); }} />}
      {tab === 'locations' && (
        <Panel title="All locations">
          <DataTable rowKey="code" rows={data.locations} columns={[{ key: '#', label: 'S.No', sortable: false }, { key: 'code', label: 'Code' }, { key: 'name', label: 'Name' }, { key: 'type', label: 'Type' }, { key: 'city', label: 'City' }, { key: 'state', label: 'State' }, { key: 'status', label: 'Status' }]} />
        </Panel>
      )}
    </div>
  );
}
