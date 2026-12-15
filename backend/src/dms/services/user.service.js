/**
 * Distributor users: who they are (user type), which area they cover (zone → state → city), which department they
 * belong to and whom they report to. Used by Admin/Users and by the Super Admin's "Add User", so both ask for and
 * check the same things. An Employee also gets an Employee Master record (onboarding details).
 */
import mongoose from 'mongoose';
import User from '../../models/User.model.js';
import { loginIdTaken } from '../../platform/loginGuard.js';
import { DmsProfile, DmsLocation, DmsMaster, DMS_USER_TYPES, DMS_USER_TYPE_CODES, DMS_REGIONS } from '../models/master.models.js';
import { DmsEntity } from '../models/entity.model.js';
import { ONBOARDING_FIELDS } from '../entities.config.js';
import { DmsError, nextSeq } from './core.service.js';
import { buildData } from './entityData.service.js';
import { stateZones, linkCities } from './geo.service.js';

const isId = (v) => Boolean(v) && mongoose.isValidObjectId(v);
const lower = (s) => String(s || '').toLowerCase();
const uniq = (a) => [...new Set(a)];
const nameOf = (p) => `${p.displayName} (${p.loginId})`;

/** Sales hierarchy, top first. A person can only report to somebody higher up. */
export const SALES_ORDER = ['Director', 'Sales Head', 'Regional Sales Head', 'State Head', 'Area Sales Manager', 'Territory Sales Manager', 'Sales Executive'];
/** How precisely the area of each sales type has to be given. */
export const AREA_LEVEL = {
  'Sales Head': 'zone', 'Regional Sales Head': 'zone', 'State Head': 'state', 'Area Sales Manager': 'state', 'Territory Sales Manager': 'state', 'Sales Executive': 'state',
};
export const DEPARTMENT_TYPES = ['Office User', 'Employee'];
/** User types that must say whom they report to ("TOP" = directly under the company Admin). */
export const REPORTING_TYPES = [...SALES_ORDER.slice(1), 'ISP/ISD', ...DEPARTMENT_TYPES];
export const TOP = 'TOP';

const areaOf = (p) => ({ regions: p.scopes?.regions || [], states: p.scopes?.states || [], cities: p.scopes?.cities || [] });

/** True when the manager's area contains the person's area. An empty list means "everywhere". */
export function areaCovers(manager, person) {
  const m = areaOf(manager);
  const p = areaOf(person);
  if (!p.regions.length) return true; // no area given (e.g. mapped by location)
  const inside = (big, small) => !big.length || (small.length > 0 && small.every((x) => big.includes(x)));
  return inside(m.regions, p.regions) && inside(m.states, p.states) && inside(m.cities, p.cities);
}

/** Everyone below this person in the Reports To chain, nearest first, with their `level` (1 = reports directly). */
export async function teamProfiles(profileId, fields = 'loginId reportsTo') {
  if (!profileId) return [];
  const all = await DmsProfile.find({ reportsTo: { $ne: null } }).select(fields).lean();
  const kids = new Map();
  for (const p of all) {
    const k = String(p.reportsTo);
    if (!kids.has(k)) kids.set(k, []);
    kids.get(k).push(p);
  }
  const out = [];
  const seen = new Set([String(profileId)]);
  let next = kids.get(String(profileId)) || [];
  for (let level = 1; next.length; level += 1) {
    const fresh = next.filter((p) => !seen.has(String(p._id)));
    for (const p of fresh) { seen.add(String(p._id)); out.push({ ...p, level }); }
    next = fresh.flatMap((p) => kids.get(String(p._id)) || []);
  }
  return out;
}
export const teamLoginIds = async (profileId) => (await teamProfiles(profileId)).map((p) => lower(p.loginId));

/** "Name (ID)" of the person this profile reports to. */
export async function managerLabel(profileId) {
  const p = isId(profileId) ? await DmsProfile.findById(profileId).select('reportsTo').lean() : null;
  const m = p?.reportsTo ? await DmsProfile.findById(p.reportsTo).select('displayName loginId').lean() : null;
  return m ? nameOf(m) : '';
}

/** Everything the Add User form needs for its dropdowns. */
export async function userFormOptions() {
  const [zones, cities, locations, departments, designations, managers] = await Promise.all([
    stateZones(),
    DmsMaster.find({ type: 'city', status: 'Active' }).select('name parent attrs.state').lean().then(linkCities),
    DmsLocation.find({ status: 'Active' }).select('city state').lean(),
    DmsEntity.find({ type: 'department', status: 'Active' }).select('data.name').sort({ 'data.name': 1 }).lean(),
    DmsEntity.find({ type: 'designation', status: 'Active' }).select('data.name').sort({ 'data.name': 1 }).lean(),
    DmsProfile.find({ status: 'Active' }).select('displayName loginId userType scopes').sort({ displayName: 1 }).lean(),
  ]);
  const places = new Map();
  for (const c of [...cities.map((x) => ({ name: x.name, state: x.attrs?.state })), ...locations.map((l) => ({ name: l.city, state: l.state }))]) {
    if (c.name && c.state) places.set(`${lower(c.state)}|${lower(c.name)}`, { name: c.name, state: c.state });
  }
  const opt = (d) => ({ value: String(d._id), label: d.data.name });
  return {
    userTypes: DMS_USER_TYPES,
    userTypeCodes: DMS_USER_TYPE_CODES,
    zones: DMS_REGIONS,
    salesOrder: SALES_ORDER,
    areaLevel: AREA_LEVEL,
    departmentTypes: DEPARTMENT_TYPES,
    reportingTypes: REPORTING_TYPES,
    states: [...zones].map(([name, zone]) => ({ name, zone })).sort((a, b) => a.name.localeCompare(b.name)),
    cities: [...places.values()].sort((a, b) => a.name.localeCompare(b.name)),
    departments: departments.map(opt),
    designations: designations.map(opt),
    managers: managers.map((m) => ({ id: String(m._id), name: nameOf(m), userType: m.userType, ...areaOf(m) })),
    onboarding: ONBOARDING_FIELDS.map((x) => ({ ...x, label: x.l })),
  };
}

/** Area: a state brings its zone, and a city needs its state. */
async function resolveArea(given, saved, errors) {
  const list = (k) => uniq((Array.isArray(given?.[k]) ? given[k] : saved?.[k] || []).map(String).filter(Boolean));
  const zones = await stateZones();
  const states = list('states');
  const cities = list('cities');
  let regions = list('regions').filter((r) => DMS_REGIONS.includes(r));
  if (states.some((s) => !zones.has(s))) errors.states = ['Choose states from the list'];
  const idle = states.length && Array.isArray(given?.states) ? regions.find((r) => !states.some((s) => zones.get(s) === r)) : null;
  if (idle) errors.states = errors.states || [`Choose a state of ${idle} too, or untick that zone`];
  if (states.length) regions = uniq(states.map((s) => zones.get(s)).filter(Boolean));
  if (cities.length && !states.length) errors.cities = ['Choose the state first'];
  return { regions, states, cities };
}

/**
 * Checks and completes the mapping of a user: area, department, reporting manager.
 * `current` is the saved profile on edit. Returns the fields to store and the field errors.
 */
async function resolveMapping(body, current) {
  const userType = body.userType ?? current?.userType;
  const errors = {};
  const scopes = await resolveArea(body.scopes, current?.scopes, errors);
  const out = { scopes };

  const level = AREA_LEVEL[userType];
  const locationId = body.location !== undefined ? body.location : current?.location;
  if (level && !isId(locationId)) { // a sales user is mapped to an area, or (as before) to one location
    if (level === 'zone' && !scopes.regions.length) errors.regions = ['Choose at least one zone'];
    if (level === 'state' && !scopes.states.length) errors.states = errors.states || ['Choose at least one state'];
  }

  const department = body.department !== undefined ? body.department : current?.department;
  out.department = null;
  if (isId(department)) {
    if (await DmsEntity.exists({ _id: department, type: 'department' })) out.department = department;
    else errors.department = ['Department not found'];
  } else if (DEPARTMENT_TYPES.includes(userType)) errors.department = ['Required'];

  const to = body.reportsTo !== undefined ? body.reportsTo : current?.reportsTo;
  if (userType === 'Admin' || to === TOP) out.reportsTo = null;
  else if (isId(to)) {
    const m = await DmsProfile.findById(to).select('displayName loginId userType status scopes').lean();
    const rank = SALES_ORDER.indexOf(userType);
    const mRank = SALES_ORDER.indexOf(m?.userType);
    const sales = rank >= 0 && m?.userType !== 'Admin';
    if (!m) errors.reportsTo = ['User not found'];
    else if (current && String(m._id) === String(current._id)) errors.reportsTo = ['A user cannot report to themselves'];
    else if (current && (await teamProfiles(current._id)).some((p) => String(p._id) === String(m._id))) errors.reportsTo = [`${m.displayName} already reports to this user`];
    else if (m.status !== 'Active' && String(current?.reportsTo || '') !== String(m._id)) errors.reportsTo = ['This user is not active'];
    else if (sales && !(mRank >= 0 && mRank < rank)) errors.reportsTo = [`Must be someone higher than ${userType}`];
    else if (sales && !areaCovers(m, { scopes })) errors.reportsTo = [`${m.displayName} does not cover this area`];
    if (m) out.reportsTo = m._id;
  } else if (REPORTING_TYPES.includes(userType) && !(current && current.reportsTo === null)) errors.reportsTo = ['Required'];
  return { out, errors };
}

/** Validates the onboarding details of an Employee. Field errors are keyed "employee.<field>". */
async function checkOnboarding(employee) {
  try {
    const { data } = await buildData({ fields: ONBOARDING_FIELDS }, employee || {});
    return { data, errors: {} };
  } catch (e) {
    if (e instanceof DmsError && e.errors) return { data: null, errors: Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [`employee.${k}`, v])) };
    throw e;
  }
}

/** Creates or updates the Employee Master record that belongs to this user. */
async function saveEmployeeRecord(profile, { phone, email, details, actor }) {
  const loc = profile.location ? await DmsLocation.findById(profile.location).lean() : null;
  const dept = profile.department ? await DmsEntity.findById(profile.department).select('data.name').lean() : null;
  const boss = profile.reportsTo ? await DmsProfile.findById(profile.reportsTo).select('displayName loginId').lean() : null;
  const bossRec = boss ? await DmsEntity.findOne({ type: 'employee', ownerLoginId: lower(boss.loginId) }).select('docNo data.name').lean() : null;
  const doc = await DmsEntity.findOne({ type: 'employee', ownerLoginId: lower(profile.loginId) });
  const data = { ...(doc?.data || {}) };
  if (details) {
    for (const x of ONBOARDING_FIELDS) { delete data[x.n]; delete data[`${x.n}_label`]; }
    Object.assign(data, details);
  }
  for (const k of ['manager', 'manager_label', 'department', 'department_label']) delete data[k];
  Object.assign(data, {
    name: profile.displayName, loginId: profile.loginId, profile: String(profile._id), profile_label: nameOf(profile),
    ...(phone ? { phone } : {}),
    ...(email ? { email } : {}),
    ...(dept ? { department: String(dept._id), department_label: dept.data.name } : {}),
    ...(boss ? { manager_label: nameOf(boss) } : {}),
    ...(bossRec ? { manager: String(bossRec._id), manager_label: `${bossRec.data.name} (${bossRec.docNo})` } : {}),
    ...(loc ? { location: String(loc._id), location_label: `${loc.name}, ${loc.city}`, locationType: loc.locationType, city: loc.city, state: loc.state } : {}),
  });
  if (doc) {
    doc.data = data;
    doc.status = profile.status;
    if (loc) doc.location = loc._id;
    doc.actions.push({ by: actor.name, action: 'Edited (from Admin/Users)' });
    doc.markModified('data');
    return doc.save();
  }
  return DmsEntity.create({
    type: 'employee', docNo: `EMP${String(await nextSeq('ENT:employee')).padStart(4, '0')}`, status: profile.status, location: loc?._id || null,
    ownerLoginId: lower(profile.loginId), createdBy: actor.userId, createdByName: actor.name, data, actions: [{ by: actor.name, action: 'Created (from Admin/Users)' }],
  });
}

/** Department / Reporting Manager changed in Employee Master → keep the user's mapping the same. */
export async function syncProfileFromEmployee(doc) {
  const d = doc?.data || {};
  if (!d.loginId) return;
  const profile = await DmsProfile.findOne({ loginId: String(d.loginId).toUpperCase() });
  if (!profile) return;
  if (isId(d.department)) profile.department = d.department;
  if (isId(d.manager)) {
    const m = await DmsEntity.findById(d.manager).select('data.loginId').lean();
    const boss = m?.data?.loginId ? await DmsProfile.findOne({ loginId: String(m.data.loginId).toUpperCase() }).select('_id').lean() : null;
    const loop = boss && [String(profile._id), ...(await teamProfiles(profile._id)).map((p) => String(p._id))].includes(String(boss._id));
    if (boss && !loop) profile.reportsTo = boss._id;
  }
  if (profile.isModified()) await profile.save();
}

const refuse = (errors) => { if (Object.keys(errors).length) throw new DmsError('Please correct the highlighted fields', 422, errors); };
/** Only an Admin may create an Admin or change one. */
const guardAdmin = (actor, ...types) => { if (!actor.isAdmin && types.includes('Admin')) throw new DmsError('Only an Admin can add or change an Admin user', 403); };

/** actor: { loginId, name, userId, isAdmin }. `extra`: already cleaned profile fields (pages, profileImg, scopes). */
export async function createDmsUser(body, actor, extra = {}) {
  const errors = Object.fromEntries(['displayName', 'password', 'userType', 'email', 'phone'].filter((k) => !String(body[k] ?? '').trim()).map((k) => [k, ['Required']]));
  if (!errors.userType && !DMS_USER_TYPES.includes(body.userType)) errors.userType = ['Invalid user type'];
  if (!errors.phone && !/^\d{10}$/.test(String(body.phone).trim())) errors.phone = ['10 digits'];
  if (!errors.password && String(body.password).length < 8) errors.password = ['Min 8 characters'];
  if (body.loginId && !/^[A-Za-z0-9]{3,30}$/.test(String(body.loginId).trim())) errors.loginId = ['3–30 letters/digits'];
  guardAdmin(actor, body.userType);
  const loc = isId(body.location) ? await DmsLocation.findById(body.location).lean() : null;
  if (body.location && !loc) errors.location = ['Not found'];
  // a Location User belongs to one location; the sales hierarchy covers an area instead
  if (body.userType === 'Location User' && !loc) errors.location = ['Required for a Location User'];
  const map = await resolveMapping(body, null);
  const isEmployee = body.userType === 'Employee';
  const onboarding = isEmployee ? await checkOnboarding(body.employee) : { data: null, errors: {} };
  refuse({ ...errors, ...map.errors, ...onboarding.errors });

  // Login IDs are unique across ALL companies, so an auto-generated one skips numbers another company already took.
  let loginId = body.loginId ? String(body.loginId).toUpperCase().trim() : '';
  if (!loginId) {
    const stem = loc ? (loc.code.startsWith('IN') ? 'INUSR' : 'DEUSR') + loc.code.slice(2, 6) : 'INUSR';
    for (let n = 0; n < 200; n += 1) {
      loginId = `${stem}${await nextSeq('USR')}`;
      if (!(await loginIdTaken(loginId))) break;
    }
  }
  if (await loginIdTaken(loginId)) throw new DmsError(`Login ID ${loginId} is already in use`, 409, { loginId: ['Already in use'] });

  const displayName = String(body.displayName).trim();
  const status = body.status === 'Deactive' ? 'Deactive' : 'Active';
  const phone = String(body.phone).trim();
  const email = lower(body.email).trim();
  const [firstName, ...rest] = displayName.split(/\s+/);
  const user = await User.create({
    email, password: await User.hashPassword(String(body.password)), firstName, lastName: rest.join(' ') || '-', phone, role: 'DMS_USER', isActive: status === 'Active',
  });
  let profile;
  try {
    profile = await DmsProfile.create({
      ...extra, user: user._id, loginId, displayName, userType: body.userType, location: loc?._id, status,
      department: map.out.department, reportsTo: map.out.reportsTo, scopes: { ...(extra.scopes || {}), ...map.out.scopes },
      history: [{ at: new Date(), by: actor.loginId, change: actor.createdNote || 'Created' }],
    });
    if (isEmployee) await saveEmployeeRecord(profile, { phone, email, details: onboarding.data, actor });
  } catch (e) { // nothing half-made stays behind
    if (profile) await DmsProfile.deleteOne({ _id: profile._id });
    await User.deleteOne({ _id: user._id });
    throw e;
  }
  return profile;
}

const FIELD_LABEL = {
  displayName: 'User Name', userType: 'User Type', location: 'Location', status: 'Status', pages: 'Rights', profileImg: 'Profile Img', scopes: 'Region / Location / Category / Brand',
  department: 'Department', reportsTo: 'Reports To',
};
const plain = (v) => JSON.stringify(v === undefined || v === null ? '' : v);

/** Updates a user. The rights (pages / scopes) can be saved alone; the mapping is checked when the user form is saved. */
export async function updateDmsUser(profile, body, actor, extra = {}) {
  guardAdmin(actor, profile.userType, body.userType);
  const before = profile.toObject();
  const errors = {};
  const set = { ...extra };
  for (const k of ['displayName', 'userType', 'status']) if (body[k] !== undefined) set[k] = body[k];
  if (body.location !== undefined) set.location = isId(body.location) ? body.location : null; // "" = no location
  const type = set.userType ?? before.userType;
  if (!DMS_USER_TYPES.includes(type)) errors.userType = ['Invalid user type'];
  if (type === 'Location User' && !(body.location !== undefined ? set.location : before.location)) errors.location = ['Required for a Location User'];
  if (body.phone !== undefined && !/^\d{10}$/.test(String(body.phone).trim())) errors.phone = ['10 digits'];
  if (body.password && String(body.password).length < 8) errors.password = ['Min 8 characters'];

  const typeChanged = type !== before.userType;
  const mapping = typeChanged || ['reportsTo', 'department', 'employee'].some((k) => body[k] !== undefined);
  let details = null;
  if (mapping) {
    const map = await resolveMapping(body, before);
    Object.assign(errors, map.errors);
    set.department = map.out.department;
    if (map.out.reportsTo !== undefined) set.reportsTo = map.out.reportsTo;
    set.scopes = { ...(before.scopes || {}), ...(extra.scopes || {}), ...map.out.scopes };
    if (type === 'Employee' && (body.employee !== undefined || typeChanged)) {
      const on = await checkOnboarding(body.employee);
      Object.assign(errors, on.errors);
      details = on.data;
    }
  } else if (extra.scopes) { // rights page: the Region ticks cannot contradict the states this user is mapped to
    const area = await resolveArea({ regions: extra.scopes.regions }, before.scopes, {});
    set.scopes = { ...(before.scopes || {}), ...extra.scopes, ...area };
  }
  refuse(errors);

  const changed = Object.keys(set).filter((k) => plain(before[k]) !== plain(set[k])).map((k) => FIELD_LABEL[k] || k);
  const account = await User.findById(profile.user).select('phone email').lean();
  const phone = body.phone !== undefined ? String(body.phone).trim() : account?.phone;
  if (body.phone !== undefined && String(account?.phone || '') !== phone) changed.push('Mobile No.');
  if (body.password) changed.push('Password');
  if (details) changed.push('Employee details');
  profile.set(set);
  if (changed.length) profile.history.push({ at: new Date(), by: actor.loginId, change: `Updated: ${changed.join(', ')}` });
  await profile.save();
  await User.updateOne({ _id: profile.user }, {
    isActive: profile.status === 'Active',
    ...(body.phone !== undefined ? { phone } : {}),
    ...(body.password ? { password: await User.hashPassword(String(body.password)) } : {}),
  });
  if (type === 'Employee' && (mapping || body.displayName !== undefined || body.status !== undefined)) {
    await saveEmployeeRecord(profile, { phone, email: account?.email, details, actor });
  }
  return profile;
}

/** The onboarding details of an Employee user, as the form needs them. */
export async function employeeDetails(profile) {
  if (profile.userType !== 'Employee') return undefined;
  const doc = await DmsEntity.findOne({ type: 'employee', ownerLoginId: lower(profile.loginId) }).select('docNo data').lean();
  return doc ? { docNo: doc.docNo, ...Object.fromEntries(ONBOARDING_FIELDS.map((x) => [x.n, doc.data[x.n] ?? ''])) } : {};
}
