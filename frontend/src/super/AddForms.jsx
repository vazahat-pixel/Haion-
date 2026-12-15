/* Super Admin: add a location or a user (with a role) inside one company's Distributor or Service panel. */
import { useEffect, useState } from 'react';
import { Field, Input, Select, Alert, Modal, Btn } from '@/distributor/components/ui';
import { UserMappingFields, EMPTY_MAPPING, mappingBody } from '@/distributor/components/UserMapping';
import { STATES, stateCodeOf } from '@/distributor/pages/masters.config';
import { call } from './api';

const DMS_LOC = ['Head Office', 'Branch', 'Super Stockist', 'Distributor', 'Dealer', 'Retailer'];
const SVC_LOC = ['ASP', 'Call Center', 'WH'];
const FIELD_STAFF = ['Engineer', 'Pickup Boy', 'Delivery boy', 'Cordinator'];
const SVC_ROLES = ['Admin', 'Call Center', 'ASP', 'WH', ...FIELD_STAFF];

const TITLES = { 'dms-location': 'Add Distributor Location', 'dms-user': 'Add Distributor User', 'service-location': 'Add Service Location', 'service-user': 'Add Service User' };
const PATHS = { 'dms-location': 'dms/locations', 'dms-user': 'dms/users', 'service-location': 'service/locations', 'service-user': 'service/users' };
const START = {
  'dms-location': { name: '', locationType: '', state: '', stateCode: '', city: '', billingAddress: '', phone: '', parent: '' },
  'dms-user': { displayName: '', userType: '', location: '', email: '', phone: '', loginId: '', password: '', ...EMPTY_MAPPING },
  'service-location': { name: '', locationType: '', state: '', stateCode: '', city: '', address: '', phone: '', loginId: '', password: '' },
  'service-user': { displayName: '', userType: '', location: '', loginId: '', password: '' },
};
const REQUIRED = {
  'dms-location': ['name', 'locationType', 'state', 'stateCode', 'city', 'billingAddress'],
  'dms-user': ['displayName', 'userType', 'email', 'phone', 'password'],
  'service-location': ['name', 'locationType', 'state', 'stateCode', 'city', 'address', 'loginId', 'password'],
  'service-user': ['displayName', 'userType', 'loginId', 'password'],
};

const locOptions = (locations, types) => locations.filter((l) => types.includes(l.type)).map((l) => ({ value: l.id, label: `${l.name} | ${l.city} | ${l.code}` }));

export default function AddModal({ kind, company, data, dmsRoles, onClose, onDone }) {
  const [v, setV] = useState(START[kind]);
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState(null); // zones, states, departments, managers of this company
  useEffect(() => {
    if (kind === 'dms-user') call(`/companies/${company.code}/dms/user-options`).then((r) => setOpts(r.data)).catch((x) => setMsg(x.message));
  }, [kind, company.code]);
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  const submit = async () => {
    const er = {};
    for (const k of REQUIRED[kind]) if (!String(v[k] || '').trim()) er[k] = 'Required';
    if (kind === 'dms-user' && v.userType === 'Location User' && !v.location) er.location = 'Required for a Location User';
    if (kind === 'service-user' && FIELD_STAFF.includes(v.userType) && !v.location) er.location = 'Choose the ASP this person works for';
    if (v.password && v.password.length < 8) er.password = 'At least 8 characters';
    if (v.phone && kind === 'dms-user' && !/^\d{10}$/.test(v.phone)) er.phone = '10 digits';
    if (v.stateCode && !/^[A-Za-z]{2}$/.test(v.stateCode)) er.stateCode = '2 letters, e.g. UP';
    setErrors(er);
    if (Object.keys(er).length) { setMsg('Please correct the highlighted fields.'); return; }
    setBusy(true); setMsg('');
    try {
      const { regions, states, cities, department, reportsTo, employee, ...own } = v;
      const body = { ...Object.fromEntries(Object.entries(own).filter(([, x]) => x !== '')), ...(kind === 'dms-user' ? mappingBody(opts, v) : {}) };
      const r = await call(`/companies/${company.code}/${PATHS[kind]}`, { method: 'POST', body });
      onDone(r.message);
    } catch (x) { setMsg(x.message); setErrors(Object.fromEntries(Object.entries(x.errors || {}).map(([k, a]) => [k, a?.[0]]))); setBusy(false); }
  };
  const E = (k) => errors[k];
  const locFields = (types, addr) => (
    <>
      <Field label="Name" required error={E('name')}><Input value={v.name} onChange={set('name')} /></Field>
      <Field label="Location Type" required error={E('locationType')}><Select options={types} value={v.locationType} onChange={set('locationType')} /></Field>
      <Field label="State" required error={E('state')}><Select options={STATES} value={v.state} onChange={(e) => setV((s) => ({ ...s, state: e.target.value, stateCode: stateCodeOf(e.target.value) }))} /></Field>
      <Field label="State Code" required error={E('stateCode')}><Input value={v.stateCode} onChange={set('stateCode')} placeholder="e.g. UP" maxLength={2} /></Field>
      <Field label="City" required error={E('city')}><Input value={v.city} onChange={set('city')} /></Field>
      <Field label="Phone" error={E('phone')}><Input value={v.phone} onChange={set('phone')} /></Field>
      <Field label="Address" required error={E(addr)} full><Input value={v[addr]} onChange={set(addr)} /></Field>
    </>
  );
  return (
    <Modal open title={`${TITLES[kind]} — ${company.name}`} onClose={onClose}
      footer={<><Btn variant="default" onClick={onClose}>Cancel</Btn><button type="button" className="dms-btn" disabled={busy || (kind === 'dms-user' && !opts)} onClick={submit}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <Alert>{msg}</Alert>
      <div className="dms-form">
        {kind === 'dms-location' && (
          <>
            {locFields(DMS_LOC, 'billingAddress')}
            <Field label="Parent Location" error={E('parent')}><Select options={locOptions(data.locations, DMS_LOC)} value={v.parent} onChange={set('parent')} placeholder="None (top level)" /></Field>
          </>
        )}
        {kind === 'service-location' && (
          <>
            {locFields(SVC_LOC, 'address')}
            <Field label="User ID (login)" required error={E('loginId')}><Input value={v.loginId} onChange={set('loginId')} placeholder="e.g. ASP001" autoComplete="off" /></Field>
            <Field label="Password" required error={E('password')}><Input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} /></Field>
          </>
        )}
        {kind === 'dms-user' && (
          <>
            <Field label="Name" required error={E('displayName')}><Input value={v.displayName} onChange={set('displayName')} /></Field>
            <Field label="Role" required error={E('userType')}><Select options={dmsRoles} value={v.userType} onChange={set('userType')} /></Field>
            <Field label={v.userType === 'Location User' ? 'Location' : 'Location (optional)'} required={v.userType === 'Location User'} error={E('location')}>
              <Select options={locOptions(data.locations, DMS_LOC)} value={v.location} onChange={set('location')} placeholder="No location" />
            </Field>
            <UserMappingFields opts={opts} v={v} setV={setV} errors={errors} masterHint="This company has no department yet. Its Admin adds them in Master Management → Department Master." />
            <Field label="Mobile No." required error={E('phone')}><Input value={v.phone} onChange={set('phone')} maxLength={10} /></Field>
            <Field label="Email" required error={E('email')}><Input type="email" value={v.email} onChange={set('email')} /></Field>
            <Field label="Login ID (optional)" error={E('loginId')}><Input value={v.loginId} onChange={set('loginId')} placeholder="Auto-generated if empty" autoComplete="off" /></Field>
            <Field label="Password" required error={E('password')}><Input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} /></Field>
          </>
        )}
        {kind === 'service-user' && (
          <>
            <Field label="Name" required error={E('displayName')}><Input value={v.displayName} onChange={set('displayName')} /></Field>
            <Field label="Role" required error={E('userType')}><Select options={SVC_ROLES} value={v.userType} onChange={set('userType')} /></Field>
            <Field label={FIELD_STAFF.includes(v.userType) ? 'ASP' : 'Location (optional)'} required={FIELD_STAFF.includes(v.userType)} error={E('location')}>
              <Select options={locOptions(data.locations, FIELD_STAFF.includes(v.userType) ? ['ASP'] : SVC_LOC)} value={v.location} onChange={set('location')} placeholder={FIELD_STAFF.includes(v.userType) ? 'Please Select ASP' : 'No location'} />
            </Field>
            <Field label="Login ID" required error={E('loginId')}><Input value={v.loginId} onChange={set('loginId')} autoComplete="off" /></Field>
            <Field label="Password" required error={E('password')}><Input type="password" autoComplete="new-password" value={v.password} onChange={set('password')} /></Field>
          </>
        )}
      </div>
      <p className="dms-muted" style={{ marginTop: 10, fontSize: 12.5 }}>
        {kind.startsWith('dms') ? 'The company Admin can later give page rights from Master Management → Users.' : 'This person signs in at /distributor/service/login with the Login ID and password above.'}
      </p>
    </Modal>
  );
}
