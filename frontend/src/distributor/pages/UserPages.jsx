import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Users } from 'lucide-react';
import { dms, useDmsQuery, useDmsMutation, useLookups, apiError } from '../api';
import { PageTitle, Toolbar, Btn, BackBtn, DataTable, useListState, Field, Input, Select, EditLink, Alert, Status, locOpt } from '../components/ui';
import { MENU } from '../menu';
import { UserMappingFields, areaText, EMPTY_MAPPING, TOP, mappingBody } from '../components/UserMapping';
import { FilterBar } from './MasterPages';

/*
 * Admin/Users, laid out like the reference (adminusermgt.php / addAdminUser.php / update_permission.php / emp_history.php):
 *  - list: Login Id, User Type, Department / Area, Reports To, Phone No., Email-id, Status, View/Edit, History
 *  - add / edit: two-column form plus the mapping of the chosen type (area, department, Reports To, employee onboarding);
 *    edit adds "User Id" and the "Update Rights" button
 *  - Update User Permission: tabs Master / Region, Processes, Locations, Product Category, Brand
 */
const typeLabel = (t, codes) => (codes?.[t] ? `${t} ( ${codes[t]} )` : t);
const mappedTo = (r) => [r.department?.data?.name, areaText(r.scopes)].filter(Boolean).join(' | ');
const reportsTo = (r) => (r.reportsTo ? r.reportsTo.displayName : r.reportsTo === null && r.userType !== 'Admin' ? 'Company Admin' : '');

/**
 * Fills a form from the saved user. The query is loaded again in the background (after a save, or when the window gets
 * the focus back), so once the person has changed something the form is left alone until it is saved.
 * Returns [ready, markChanged, markSaved].
 */
function useSavedUser(user, id, fill) {
  const [readyId, setReadyId] = useState(null);
  const edits = useRef(0);
  useEffect(() => { edits.current = 0; }, [id]);
  useEffect(() => {
    if (!user || user._id !== id || edits.current) return;
    fill(user);
    setReadyId(id);
  }, [user, id]); // eslint-disable-line react-hooks/exhaustive-deps
  return [readyId === id, () => { edits.current += 1; }, edits];
}

const STATUS_OPTS = [{ value: 'Active', label: 'Activate' }, { value: 'Deactive', label: 'Deactivate' }];

export function UserList() {
  const list = useListState();
  const [f, setF] = useState({});
  const { data: lk } = useLookups();
  const codes = lk?.data?.userTypeCodes;
  const { data: op } = useDmsQuery('user-options', '/user-options');
  const { data, isFetching } = useDmsQuery('users', '/users', { ...list.params, ...f });
  return (
    <>
      <PageTitle icon={Users}>Admin/Users Master</PageTitle>
      <FilterBar
        defs={[{ name: 'status', label: 'Status', options: ['Active', 'Deactive'] }, { name: 'userType', label: 'User Type', options: lk?.data?.userTypes || [] },
          { name: 'region', label: 'Zone', options: lk?.data?.regions || [] }, { name: 'department', label: 'Department', options: op?.data?.departments || [] }]}
        opts={(d) => d.options} onGo={setF}
      />
      <Toolbar><Btn to="/distributor/masters/users/new">Add User</Btn></Toolbar>
      <DataTable
        loading={isFetching && !data} rows={data?.data} total={data?.pagination?.total ?? 0} {...list.tableProps}
        columns={[
          { key: '#', label: 'S.No' }, { key: 'loginId', label: 'Login Id' },
          { key: 'userType', label: 'User Type', render: (r) => typeLabel(r.userType, codes) },
          { key: 'map', label: 'Department / Area', sortable: false, render: mappedTo }, { key: 'boss', label: 'Reports To', sortable: false, render: reportsTo },
          { key: 'ph', label: 'Phone No.', render: (r) => r.user?.phone }, { key: 'em', label: 'Email-id', render: (r) => <span className="dms-wrap-any">{r.user?.email}</span> },
          { key: 'status', label: 'Status', render: (r) => <Status value={r.status} /> },
          { key: 'e', label: 'View/Edit', sortable: false, align: 'c', render: (r) => <EditLink to={`/distributor/masters/users/${r._id}`} /> },
          { key: 'h', label: 'History', sortable: false, align: 'c', render: (r) => <Link to={`/distributor/masters/users/${r._id}/history`} className="dms-icon-btn" title="History" aria-label={`History of ${r.loginId}`}><i className="fa fa-history fa-lg" aria-hidden="true" /></Link> },
        ]}
      />
    </>
  );
}

/** Reads an image file into a data URL; the reference asks for a 220 x 220 image. */
function readImage(file) {
  return new Promise((resolve, reject) => {
    if (!file) { resolve(''); return; }
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.type)) { reject(new Error('Profile Img must be a PNG, JPG, GIF or WEBP image')); return; }
    if (file.size > 220 * 1024) { reject(new Error('Profile Img is too large (use a 220 x 220 image)')); return; }
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('Could not read the image'));
    r.readAsDataURL(file);
  });
}

export function UserForm() {
  const { id } = useParams();
  const isEdit = id && id !== 'new';
  const nav = useNavigate();
  const { data: lk } = useLookups();
  const codes = lk?.data?.userTypeCodes;
  const { data: rec } = useDmsQuery('user-one', `/users/${id}`, undefined, { enabled: Boolean(isEdit) });
  const { data: op } = useDmsQuery('user-options', '/user-options');
  const opts = op?.data;
  const [v, setForm] = useState({ status: 'Active', ...EMPTY_MAPPING });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const saved = isEdit && rec?.data?._id === id ? rec.data : null;
  const [ready, changed] = useSavedUser(saved, id, (r) => setForm({
    displayName: r.displayName, loginId: r.loginId, userType: r.userType, status: r.status, location: r.location?._id || '', phone: r.user?.phone, email: r.user?.email, profileImg: r.profileImg || '',
    regions: r.scopes?.regions || [], states: r.scopes?.states || [], cities: r.scopes?.cities || [], department: r.department?._id || r.department || '',
    reportsTo: r.reportsToUser?._id || (r.reportsTo === null ? TOP : ''), employee: r.employee || {},
  }));
  const setV = (x) => { changed(); setForm(x); };
  // a new user has no rights yet, so the rights page comes next
  const save = useDmsMutation((b) => (isEdit ? dms.put(`/users/${id}`, b) : dms.post('/users', b)), {
    onSuccess: (res) => nav(isEdit || res.data.userType === 'Admin' ? '/distributor/masters/users' : `/distributor/masters/users/${res.data._id}/permission`),
  });
  const submit = (e) => {
    e.preventDefault(); setErrors({}); setMsg('');
    const { displayName, userType, status, location, phone, email, password, profileImg } = v;
    const body = { displayName, userType, status, location, phone, email, password, profileImg, ...mappingBody(opts, v, saved?.userType) };
    save.mutate(body, { onError: (err) => { const a = apiError(err); setErrors(a.fieldErrors); setMsg(a.message); } });
  };
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const onImg = async (e) => {
    try { setErrors((x) => ({ ...x, profileImg: undefined })); setV({ ...v, profileImg: await readImage(e.target.files?.[0]) }); } catch (err) { setErrors((x) => ({ ...x, profileImg: err.message })); e.target.value = ''; }
  };
  const needsLocation = v.userType && v.userType !== 'Admin';
  if (!opts || (isEdit && !ready)) return <div className="dms-loading">Loading…</div>;
  return (
    <>
      <PageTitle icon={Users}>Admin/Users Details</PageTitle>
      <Alert>{msg}</Alert>
      <form onSubmit={submit}>
        <div className="dms-form two">
          <Field label="User Name" error={errors.displayName}><Input required value={v.displayName || ''} onChange={set('displayName')} /></Field>
          {isEdit ? <Field label="User Id"><Input value={v.loginId || ''} readOnly /></Field> : <div aria-hidden="true" />}
          <Field label="Password" error={errors.password}>
            <Input type="password" minLength={8} required={!isEdit} value={v.password || ''} autoComplete="new-password" placeholder={isEdit ? 'Leave blank to keep' : ''} onChange={set('password')} />
          </Field>
          <Field label="User Type" error={errors.userType}>
            <Select required placeholder="--Please Select--" value={v.userType || ''} options={(lk?.data?.userTypes || []).map((t) => ({ value: t, label: typeLabel(t, codes) }))} onChange={set('userType')} />
          </Field>
          <Field label="Mobile No." error={errors.phone}><Input required pattern="\d{10}" title="10 digits" value={v.phone || ''} onChange={set('phone')} /></Field>
          <Field label="Email-Id" error={errors.email}><Input type="email" required disabled={isEdit} value={v.email || ''} onChange={set('email')} /></Field>
          <Field label="Status"><Select placeholder={false} value={v.status} options={STATUS_OPTS} onChange={set('status')} /></Field>
          <Field label="Profile Img." error={errors.profileImg}>
            <div>
              <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={onImg} aria-label="Profile Img." />
              <div className="dms-img-note">Use (220px X 220px) Image Only</div>
              {v.profileImg && <img src={v.profileImg} alt="Profile" className="dms-profile-img" />}
            </div>
          </Field>
          {/* A Location User belongs to one location; the others may be tied to one, else their area decides what they see. */}
          {needsLocation && (
            <Field label="Location" required={v.userType === 'Location User'} error={errors.location}>
              <Select required={v.userType === 'Location User'} placeholder={v.userType === 'Location User' ? 'Please Select' : 'No fixed location'} value={v.location || ''} options={(lk?.data?.allLocations || []).map(locOpt)} onChange={set('location')} />
            </Field>
          )}
          <UserMappingFields
            opts={opts} v={v} setV={setV} errors={errors} saved={saved && { id, reportsTo: saved.reportsToUser }}
            masterHint={<>No department yet. Add one in <Link to="/distributor/e/department">Department Master</Link>.</>}
          />
        </div>
        <div className="dms-actions">
          <button type="submit" className="dms-btn" disabled={save.isPending}>{isEdit ? 'Update' : 'ADD'}</button>
          {isEdit && <Btn to={`/distributor/masters/users/${id}/permission`}>Update Rights</Btn>}
          <BackBtn to="/distributor/masters/users" />
        </div>
      </form>
    </>
  );
}

/* Menu groups on the first two tabs of the reference "Update User Permission" page. */
const MASTER_GROUPS = ['Home', 'Dashboard', 'Master Management', 'Report Master'];
const TABS = [
  { key: 'master', label: 'Master / Region', fa: 'fa-database' },
  { key: 'process', label: 'Processes', fa: 'fa-cogs' },
  { key: 'loc', label: 'Locations', fa: 'fa-university' },
  { key: 'cat', label: 'Product Category', fa: 'fa-suitcase' },
  { key: 'brand', label: 'Brand', fa: 'fa-tag' },
];

function CheckGrid({ title, items, checked, onToggle, disabled, all }) {
  if (!items.length) return null;
  return (
    <div className="dms-perm-group">
      {title && <h4>{title}</h4>}
      <div className="dms-perm-grid">
        {items.map((i) => (
          <label key={i.value}><input type="checkbox" disabled={disabled} checked={all || checked.includes(i.value)} onChange={() => onToggle(i.value)} /> {i.label}</label>
        ))}
      </div>
    </div>
  );
}

export function UserPermission() {
  const { id } = useParams();
  const { data: lk } = useLookups();
  const { data: rec } = useDmsQuery('user-one', `/users/${id}`);
  const [tab, setTab] = useState(0);
  const [pages, setPageList] = useState([]);
  const [scopes, setScopeLists] = useState({ regions: [], locationTypes: [], categories: [], brands: [] });
  const [msg, setMsg] = useState({ text: '', ok: false });
  const r = rec?.data?._id === id ? rec.data : null;
  const [ready, changed, edits] = useSavedUser(r, id, (u) => {
    setPageList(u.pages || []);
    setScopeLists({ regions: u.scopes?.regions || [], locationTypes: u.scopes?.locationTypes || [], categories: (u.scopes?.categories || []).map(String), brands: (u.scopes?.brands || []).map(String) });
  });
  const setPages = (x) => { changed(); setPageList(x); };
  const setScopes = (x) => { changed(); setScopeLists(x); };
  const byState = Boolean(r?.scopes?.states?.length); // zone comes from the states
  const groups = useMemo(() => {
    const seen = new Set();
    return MENU.map((g) => ({
      label: g.label,
      items: (g.items || (g.page ? [g] : [])).filter((i) => i.page && !seen.has(i.page) && seen.add(i.page)).map((i) => ({ value: i.page, label: i.label })),
    })).filter((g) => g.items.length);
  }, []);
  const save = useDmsMutation(({ body }) => dms.put(`/users/${id}`, body), {
    // ticks made while the save was running are still unsaved
    onSuccess: (_res, sent) => { if (edits.current === sent.edits) edits.current = 0; setMsg({ text: 'Rights updated successfully', ok: true }); },
  });
  const togglePage = (val) => setPages((p) => (p.includes(val) ? p.filter((x) => x !== val) : [...p, val]));
  const tgScope = (k) => (val) => setScopes((s) => ({ ...s, [k]: s[k].includes(val) ? s[k].filter((x) => x !== val) : [...s[k], val] }));
  const cats = [...(lk?.data?.categories || []), ...(lk?.data?.subcategories || [])].map((c) => ({ value: c._id, label: c.name }));
  const brands = (lk?.data?.brands || []).map((b) => ({ value: b._id, label: b.name }));
  const tabPages = (k) => groups.filter((g) => (k === 'master' ? MASTER_GROUPS.includes(g.label) : !MASTER_GROUPS.includes(g.label))).flatMap((g) => g.items.map((i) => i.value));
  const setAll = (on) => {
    const t = TABS[tab].key;
    if (t === 'master' || t === 'process') {
      const keys = tabPages(t);
      setPages((p) => (on ? [...new Set([...p, ...keys])] : p.filter((x) => !keys.includes(x))));
      if (t === 'master' && !byState) setScopes((s) => ({ ...s, regions: on ? [...(lk?.data?.regions || [])] : [] }));
    } else {
      const map = { loc: ['locationTypes', lk?.data?.locationTypes || []], cat: ['categories', cats.map((c) => c.value)], brand: ['brands', brands.map((b) => b.value)] }[t];
      setScopes((s) => ({ ...s, [map[0]]: on ? [...map[1]] : [] }));
    }
  };
  const submit = () => { setMsg({ text: '', ok: false }); save.mutate({ body: { pages, scopes }, edits: edits.current }, { onError: (err) => setMsg({ text: apiError(err).message, ok: false }) }); };
  const t = TABS[tab].key;
  if (!ready) return <div className="dms-loading">Loading…</div>;
  const isAdmin = r?.userType === 'Admin';
  return (
    <>
      <PageTitle icon={Users}>Update User Permission</PageTitle>
      {r && <p className="dms-perm-user">{r.displayName} ({r.loginId})</p>}
      {msg.text && <div className={`dms-alert ${msg.ok ? 'ok' : ''}`} role="status">{msg.text}</div>}
      {isAdmin && <div className="dms-alert ok">This user is an Admin: every page and all data are always open. To give limited rights, change the User Type first.</div>}
      <ul className="dms-tabs" role="tablist">
        {TABS.map((x, i) => (
          <li key={x.key}><button type="button" role="tab" aria-selected={tab === i} className={tab === i ? 'active' : ''} onClick={() => setTab(i)}><i className={`fa ${x.fa}`} aria-hidden="true" /> {x.label}</button></li>
        ))}
      </ul>
      <div className="dms-perm-pane">
        {!isAdmin && <div className="dms-perm-tools">
          <button type="button" className="dms-btn" onClick={() => setAll(true)}>Check All</button>
          <button type="button" className="dms-btn" onClick={() => setAll(false)}>Uncheck All</button>
        </div>}
        {(t === 'master' || t === 'process') && groups.filter((g) => (t === 'master' ? MASTER_GROUPS.includes(g.label) : !MASTER_GROUPS.includes(g.label))).map((g) => (
          <CheckGrid key={g.label} title={g.label} items={g.items} checked={pages} onToggle={togglePage} disabled={isAdmin} all={isAdmin} />
        ))}
        {t === 'master' && <CheckGrid title="Region" items={(lk?.data?.regions || []).map((x) => ({ value: x, label: x }))} checked={scopes.regions} onToggle={tgScope('regions')} disabled={isAdmin || byState} all={isAdmin} />}
        {t === 'master' && byState && !isAdmin && <p className="dms-muted">The region follows the area of this user ({areaText(r.scopes)}). Change it in the user form.</p>}
        {t === 'loc' && <CheckGrid title="Location Type" items={(lk?.data?.locationTypes || []).map((x) => ({ value: x, label: x }))} checked={scopes.locationTypes} onToggle={tgScope('locationTypes')} disabled={isAdmin} all={isAdmin} />}
        {t === 'cat' && <CheckGrid items={cats} checked={scopes.categories} onToggle={tgScope('categories')} disabled={isAdmin} all={isAdmin} />}
        {t === 'brand' && <CheckGrid items={brands} checked={scopes.brands} onToggle={tgScope('brands')} disabled={isAdmin} all={isAdmin} />}
        <p className="dms-muted">{t === 'master' || t === 'process' ? 'Ticked pages appear in the user\'s menu.' : 'Nothing ticked = no restriction. Product Category and Brand limit the products offered in the user\'s forms.'}</p>
        <div className="dms-actions">
          {tab > 0 && <button type="button" className="dms-btn" onClick={() => setTab(tab - 1)}>Previous</button>}
          {!isAdmin && <button type="button" className="dms-btn" disabled={save.isPending} onClick={submit}>Save</button>}
          {tab < TABS.length - 1 && <button type="button" className="dms-btn" onClick={() => setTab(tab + 1)}>Next</button>}
          <BackBtn to={`/distributor/masters/users/${id}`} />
        </div>
      </div>
    </>
  );
}

export function UserHistory() {
  const { id } = useParams();
  const { data, isLoading } = useDmsQuery('user-history', `/users/${id}/history`);
  const d = data?.data;
  return (
    <>
      <PageTitle icon={Users}>History</PageTitle>
      {d && <p className="dms-perm-user">{d.displayName} ({d.loginId})</p>}
      <DataTable
        loading={isLoading} rows={(d?.history || []).map((h, i) => ({ _id: String(i), ...h }))}
        columns={[
          { key: '#', label: 'S.No' },
          { key: 'at', label: 'Date & Time', render: (h) => (h.at ? new Date(h.at).toLocaleString('en-IN') : '') },
          { key: 'by', label: 'Changed By' },
          { key: 'change', label: 'Change' },
        ]}
      />
      <div className="dms-actions"><BackBtn to="/distributor/masters/users" /></div>
    </>
  );
}
