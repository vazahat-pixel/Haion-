/*
 * Mapping part of "Add User", shared by Admin/Users and the Super Admin panel:
 *  - sales types: area (zone → states → cities) and Reports To
 *  - Office User / Employee: Department (from Department Master) and Reports To
 *  - Employee: onboarding details (identity, address, bank, salary)
 * `opts` is the answer of /user-options; `v` holds userType, regions, states, cities, department, reportsTo, employee.
 */
import { Field, Input, Select, TextArea, ruleProps } from './ui';

export const TOP = 'TOP'; // directly under the company Admin
export const EMPTY_MAPPING = { regions: [], states: [], cities: [], department: '', reportsTo: '', employee: {} };

/** "NORTH › Uttar Pradesh › Noida" */
export const areaText = (s) => [s?.regions, s?.states, s?.cities].filter((x) => x?.length).map((x) => x.join(', ')).join(' › ');

const inside = (big, small) => !big.length || (small.length > 0 && small.every((x) => big.includes(x)));
/** Same rule as the server: a manager is higher in the sales order and covers the whole area of the person. */
export function managerOptions(opts, v, selfId) {
  const rank = opts.salesOrder.indexOf(v.userType);
  return opts.managers.filter((m) => {
    if (m.id === selfId || m.userType === 'Admin') return false;
    if (rank < 0) return true;
    const r = opts.salesOrder.indexOf(m.userType);
    if (r < 0 || r >= rank) return false;
    return !v.regions.length || (inside(m.regions, v.regions) && inside(m.states, v.states) && inside(m.cities, v.cities));
  });
}

/** What to send for the mapping; when the type of a saved user changes, what no longer applies is cleared. */
export function mappingBody(opts, v, savedType) {
  const t = v.userType;
  const changed = Boolean(savedType) && savedType !== t;
  const body = {};
  if (opts.areaLevel[t]) body.scopes = { regions: v.regions, states: v.states, cities: v.cities };
  else if (changed && opts.areaLevel[savedType]) body.scopes = { regions: [], states: [], cities: [] };
  if (opts.departmentTypes.includes(t)) body.department = v.department || '';
  else if (changed) body.department = '';
  if (opts.reportingTypes.includes(t)) body.reportsTo = v.reportsTo || '';
  else if (changed) body.reportsTo = TOP;
  if (t === 'Employee') body.employee = v.employee || {};
  return body;
}

function Ticks({ label, required, items, checked, onToggle, error, hint }) {
  return (
    <div className="full">
      <span className="dms-label" style={{ display: 'block' }}>{label}{required && <span className="req"> *</span>}</span>
      <div className="dms-perm-grid dms-ticks" role="group" aria-label={label}>
        {items.map((i) => <label key={i}><input type="checkbox" checked={checked.includes(i)} onChange={() => onToggle(i)} /> {i}</label>)}
      </div>
      {hint && <div className="dms-muted">{hint}</div>}
      {error && <div className="dms-field-err">{[].concat(error)[0]}</div>}
    </div>
  );
}

const flip = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

function AreaFields({ opts, v, change, errors }) {
  const level = opts.areaLevel[v.userType];
  const zoneOf = new Map(opts.states.map((s) => [s.name, s.zone]));
  const stateOf = new Map(opts.cities.map((c) => [c.name, c.state]));
  const states = opts.states.filter((s) => v.regions.includes(s.zone)).map((s) => s.name);
  const cities = [...new Set(opts.cities.filter((c) => v.states.includes(c.state)).map((c) => c.name))];
  const toggleZone = (z) => {
    const regions = flip(v.regions, z);
    const keep = v.states.filter((s) => regions.includes(zoneOf.get(s)));
    change({ regions, states: keep, cities: v.cities.filter((c) => keep.includes(stateOf.get(c))) });
  };
  const toggleState = (s) => {
    const keep = flip(v.states, s);
    change({ states: keep, cities: v.cities.filter((c) => opts.cities.some((x) => x.name === c && keep.includes(x.state))) });
  };
  return (
    <>
      <Ticks label="Zone" required={!v.location} items={opts.zones} checked={v.regions} onToggle={toggleZone} error={errors.regions} hint={v.regions.length ? '' : 'Choose the zone to see its states.'} />
      {v.regions.length > 0 && (
        <Ticks label="State" required={level === 'state' && !v.location} items={states} checked={v.states} onToggle={toggleState} error={errors.states}
          hint={level === 'zone' ? 'No state ticked = the whole zone.' : ''} />
      )}
      {v.states.length > 0 && cities.length > 0 && (
        <Ticks label="City" items={cities} checked={v.cities} onToggle={(c) => change({ cities: flip(v.cities, c) })} error={errors.cities} hint="No city ticked = the whole state." />
      )}
      {!v.regions.length && errors.states && <div className="full dms-field-err">{[].concat(errors.states)[0]}</div>}
    </>
  );
}

/** Returns the control itself (not a component), so that Field can tie its label to it. */
function onboardingInput({ fd, value, set, error, opts }) {
  const common = { required: Boolean(fd.req), error, value: value ?? '', onChange: (e) => set(e.target.value) };
  if (fd.t === 'select') return <Select {...common} options={fd.opts} />;
  if (fd.t === 'ref') return <Select {...common} options={opts.designations} />;
  if (fd.t === 'textarea') return <TextArea {...common} />;
  if (fd.t === 'date') return <Input {...common} type="date" />;
  if (fd.t === 'number') return <Input {...common} type="number" step="any" min={fd.min ?? 0} />;
  if (fd.t === 'tel') return <Input {...common} type="tel" pattern="\d{10}" title="10 digits" />;
  return <Input {...common} {...ruleProps(fd, set)} />;
}

/** `saved`: the profile being edited; `masterHint`: where to add departments when there are none. */
export function UserMappingFields({ opts, v, setV, errors, saved, masterHint }) {
  if (!opts || !v.userType) return null;
  const t = v.userType;
  const change = (patch) => setV((s) => {
    const next = { ...s, ...patch };
    // the chosen manager must still cover the new area
    const was = saved?.reportsTo?._id;
    if (next.reportsTo && next.reportsTo !== TOP && next.reportsTo !== was && !managerOptions(opts, next, saved?.id).some((m) => m.id === next.reportsTo)) next.reportsTo = '';
    return next;
  });
  const managers = managerOptions(opts, v, saved?.id).map((m) => ({ value: m.id, label: `${m.name} — ${m.userType}` }));
  const boss = saved?.reportsTo;
  if (boss && v.reportsTo === boss._id && !managers.some((m) => m.value === boss._id)) managers.unshift({ value: boss._id, label: `${boss.displayName} (${boss.loginId}) — ${boss.userType}` });
  const isSales = opts.salesOrder.includes(t);
  return (
    <>
      {opts.areaLevel[t] && <AreaFields opts={opts} v={v} change={change} errors={errors} />}
      {opts.departmentTypes.includes(t) && (
        <Field label="Department" required error={errors.department}>
          <Select required value={v.department || ''} options={opts.departments} onChange={(e) => change({ department: e.target.value })} />
          {!opts.departments.length && <div className="dms-muted">{masterHint}</div>}
        </Field>
      )}
      {opts.reportingTypes.includes(t) && (
        <Field label="Reports To" required error={errors.reportsTo}>
          <Select required value={v.reportsTo || ''} options={[{ value: TOP, label: 'Company Admin (directly)' }, ...managers]} onChange={(e) => change({ reportsTo: e.target.value })} />
          {isSales && !managers.length && <div className="dms-muted">No one above {t} covers this area yet.</div>}
        </Field>
      )}
      {t === 'Employee' && (
        <>
          <h3 className="full dms-form-h">Employee Onboarding</h3>
          {opts.onboarding.map((fd) => (
            <Field key={fd.n} label={fd.label} required={Boolean(fd.req)} full={fd.t === 'textarea'} error={errors[`employee.${fd.n}`]}>
              {onboardingInput({
                fd, opts, value: v.employee?.[fd.n], error: errors[`employee.${fd.n}`], set: (x) => setV((s) => ({ ...s, employee: { ...s.employee, [fd.n]: x } })),
              })}
            </Field>
          ))}
        </>
      )}
    </>
  );
}
