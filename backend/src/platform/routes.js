/**
 * Super Admin API (/api/platform) and the company scope used by /api/dms and /api/service-crm.
 */
import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.model.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { sendSuccess, sendCreated, sendError } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { logAudit } from '../services/audit.service.js';
import { runWithCompany, initCompanyDatabase } from './tenant.js';
import {
  PlatformCompany, PlatformLogin, PlatformSuperAdmin, DEFAULT_COMPANY_CODE, companyDbName, ensureDefaultCompany, getCompany, clearCompanyCache,
} from './models.js';
import { DmsProfile, DmsLocation, DmsProduct, DmsMaster, DmsCustomer, DMS_USER_TYPES } from '../dms/models/master.models.js';
import { DmsInvoice, DmsPurchaseOrder, DmsPayment } from '../dms/models/txn.models.js';
import { CrmUserProfile, CrmModel, CrmPart, CRM_USER_TYPES } from '../crm/models/crm.masters.js';
import { CrmPo, CrmDispatch, CrmClaim } from '../crm/models/crm.inventory.js';
import { CrmJob, CrmCustomer } from '../crm/models/crm.job.js';
import { nextLocationCode, nextSeq } from '../dms/services/core.service.js';
import { loginIdTaken } from './loginGuard.js';

const SECRET = `${env.jwtAccessSecret}::platform`;
const STRONG = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const MODULE_NAME = { dms: 'Distributor', service: 'Service' };

/* ───────── company scope for the Distributor and Service APIs ───────── */
export const companyScope = (module) => (req, res, next) => authenticate(req, res, async () => {
  try {
    const login = await PlatformLogin.findOne({ user: req.user._id }).select('company').lean();
    const company = await getCompany(login?.company || DEFAULT_COMPANY_CODE);
    if (!company) return sendError(res, { message: 'Company not found', statusCode: 403 });
    if (company.status !== 'Active') return sendError(res, { message: `${company.name} is suspended. Contact the administrator.`, statusCode: 403 });
    if (!company.modules?.[module]) return sendError(res, { message: `The ${MODULE_NAME[module]} panel is not enabled for ${company.name}.`, statusCode: 403 });
    req.company = company;
    return runWithCompany(company, () => next());
  } catch (e) {
    return next(e);
  }
});

/** Resolves the user record for a Login ID of any company (used by the shared sign-in). */
export async function userIdForLogin(loginId) {
  await ensureDefaultCompany();
  const hit = await PlatformLogin.findOne({ loginId: String(loginId).toUpperCase() }).select('user').lean();
  return hit?.user || null;
}

/* ───────── Super Admin ───────── */
const router = Router();

async function superAuth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const t = h.startsWith('Bearer ') ? h.slice(7) : '';
    const d = jwt.verify(t, SECRET);
    if (d.typ !== 'platform') throw new Error('bad token');
    const sa = await PlatformSuperAdmin.findById(d.sa).lean();
    if (!sa?.isActive) throw new Error('inactive');
    req.superAdmin = sa;
    return next();
  } catch {
    return sendError(res, { message: 'Super Admin sign in required', statusCode: 401 });
  }
}

router.post('/auth/login', asyncHandler(async (req, res) => {
  const loginId = String(req.body?.loginId || '').toUpperCase().trim();
  const password = String(req.body?.password || '');
  const sa = await PlatformSuperAdmin.findOne({ loginId }).select('+password');
  const fail = () => sendError(res, { message: 'Invalid User ID or Password', statusCode: 401 });
  if (!sa || !sa.isActive) return fail();
  if (sa.lockedUntil && sa.lockedUntil > new Date()) return sendError(res, { message: 'Too many attempts. Try again in 15 minutes.', statusCode: 429 });
  const ok = await (await import('bcryptjs')).default.compare(password, sa.password).catch(() => false);
  if (!ok) {
    sa.failedAttempts += 1;
    if (sa.failedAttempts >= 5) { sa.lockedUntil = new Date(Date.now() + 15 * 60_000); sa.failedAttempts = 0; }
    await sa.save();
    logAudit({ action: 'PLATFORM_LOGIN_FAILED', user: loginId, module: 'PLATFORM', ip: req.ip });
    return fail();
  }
  sa.failedAttempts = 0; sa.lockedUntil = undefined; sa.lastLoginAt = new Date();
  await sa.save();
  logAudit({ action: 'PLATFORM_LOGIN', user: loginId, module: 'PLATFORM', ip: req.ip });
  const token = jwt.sign({ sa: String(sa._id), typ: 'platform' }, SECRET, { expiresIn: '8h' });
  return sendSuccess(res, { data: { token, name: sa.name, loginId: sa.loginId } });
}));

router.use(superAuth);

router.get('/auth/me', (req, res) => sendSuccess(res, { data: { name: req.superAdmin.name, loginId: req.superAdmin.loginId } }));

async function statsOf(company) {
  return runWithCompany(company, async () => {
    const [dmsUsers, crmUsers, locations, invoices, pos, jobs, openJobs] = await Promise.all([
      DmsProfile.countDocuments(), CrmUserProfile.countDocuments(), DmsLocation.countDocuments(), DmsInvoice.countDocuments(),
      DmsPurchaseOrder.countDocuments(), CrmJob.countDocuments(), CrmJob.countDocuments({ status: { $nin: ['Handover', 'Cancel', 'RWR', 'BER'] } }),
    ]);
    return { dmsUsers, crmUsers, locations, invoices, pos, jobs, openJobs };
  });
}

router.get('/companies', asyncHandler(async (_req, res) => {
  await ensureDefaultCompany();
  const list = await PlatformCompany.find().sort({ isDefault: -1, createdAt: 1 }).lean();
  const rows = await Promise.all(list.map(async (c) => ({ ...c, stats: await statsOf(c).catch(() => null) })));
  sendSuccess(res, { data: rows });
}));

const DMS_LOCATION_TYPES = ['Head Office', 'Branch', 'Super Stockist', 'Distributor', 'Dealer', 'Retailer'];
const SERVICE_LOCATION_TYPES = ['ASP', 'Call Center', 'WH'];

/* Read-only view of one company: every role of both panels, its users, locations and data counts. */
router.get('/companies/:code', asyncHandler(async (req, res) => {
  await ensureDefaultCompany();
  const company = await PlatformCompany.findOne({ code: String(req.params.code).toUpperCase() }).lean();
  if (!company) return sendError(res, { message: 'Company not found', statusCode: 404 });
  const data = await runWithCompany(company, async () => {
    const [dmsProfiles, crmProfiles, locations] = await Promise.all([
      DmsProfile.find().select('loginId displayName userType location status').populate('location', 'name code').sort({ loginId: 1 }).lean(),
      CrmUserProfile.find().select('loginId displayName crmRole userType location status').populate('location', 'name code').sort({ loginId: 1 }).lean(),
      DmsLocation.find().select('code name locationType city state status').sort({ name: 1 }).lean(),
    ]);
    const [products, brands, customers, pos, invoices, payments, models, parts, svcCustomers, jobs, svcPos, dispatches, claims, jobsByStatus] = await Promise.all([
      DmsProduct.countDocuments(), DmsMaster.countDocuments({ type: 'brand' }), DmsCustomer.countDocuments(), DmsPurchaseOrder.countDocuments(), DmsInvoice.countDocuments(), DmsPayment.countDocuments(),
      CrmModel.countDocuments(), CrmPart.countDocuments(), CrmCustomer.countDocuments(), CrmJob.countDocuments(), CrmPo.countDocuments(), CrmDispatch.countDocuments(), CrmClaim.countDocuments(),
      CrmJob.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
    ]);
    const userRow = (u) => ({ loginId: u.loginId, name: u.displayName, role: u.crmRole || u.userType, userType: u.userType, location: u.location?.name || '', status: u.status });
    const byType = (types) => types.map((type) => ({ type, count: locations.filter((l) => l.locationType === type).length }));
    return {
      dms: {
        roles: DMS_USER_TYPES.map((role) => ({ role, count: dmsProfiles.filter((u) => u.userType === role).length })),
        locationTypes: byType(DMS_LOCATION_TYPES),
        users: dmsProfiles.map(userRow),
        counts: { Brands: brands, Products: products, Customers: customers, 'Purchase orders': pos, Invoices: invoices, Payments: payments },
      },
      service: {
        roles: CRM_USER_TYPES.map((role) => ({ role, count: crmProfiles.filter((u) => u.userType === role).length })),
        locationTypes: byType(SERVICE_LOCATION_TYPES),
        users: crmProfiles.map(userRow),
        counts: { Models: models, 'Spare parts': parts, Customers: svcCustomers, Jobs: jobs, 'Spare POs': svcPos, 'Invoices / challans': dispatches, Claims: claims },
        jobsByStatus: jobsByStatus.map((j) => ({ status: j._id, count: j.n })),
      },
      locations: locations.map((l) => ({ id: String(l._id), code: l.code, name: l.name, type: l.locationType, city: l.city, state: l.state, status: l.status })),
    };
  });
  return sendSuccess(res, { data: { company, ...data } });
}));

router.post('/companies', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const code = String(b.code || '').toUpperCase().trim();
  const name = String(b.name || '').trim();
  const adminLoginId = String(b.adminLoginId || '').toUpperCase().trim();
  const adminName = String(b.adminName || '').trim() || `${name} Admin`;
  const modules = { dms: b.modules?.dms !== false, service: b.modules?.service !== false };
  const errors = {};
  if (!/^[A-Z0-9]{2,12}$/.test(code)) errors.code = ['2–12 letters/digits'];
  if (!name) errors.name = ['Required'];
  if (!/^[A-Z0-9]{3,30}$/.test(adminLoginId)) errors.adminLoginId = ['3–30 letters/digits'];
  if (!STRONG.test(String(b.adminPassword || ''))) errors.adminPassword = ['At least 8 characters with upper case, lower case, a digit and a symbol'];
  if (!modules.dms && !modules.service) errors.modules = ['Choose Distributor, Service or both'];
  if (Object.keys(errors).length) return sendError(res, { message: 'Please correct the highlighted fields', statusCode: 422, errors });
  await ensureDefaultCompany();
  if (await PlatformCompany.findOne({ code })) return sendError(res, { message: `Company code ${code} already exists`, statusCode: 409, errors: { code: ['Already exists'] } });
  if (await PlatformLogin.findOne({ loginId: adminLoginId })) return sendError(res, { message: `Login ID ${adminLoginId} is already in use`, statusCode: 409, errors: { adminLoginId: ['Already in use'] } });

  const company = (await PlatformCompany.create({
    code, name, dbName: companyDbName(code), modules, adminLoginId, address: b.address, gstNo: b.gstNo, phone: b.phone, email: b.email, createdBy: req.superAdmin.loginId,
  })).toObject();
  clearCompanyCache();
  try {
    await runWithCompany(company, async () => {
      await initCompanyDatabase(company);
      const user = await User.create({
        email: `${adminLoginId.toLowerCase()}@${code.toLowerCase()}.company.local`,
        phone: `8${String(Date.now()).slice(-5)}${Math.floor(1000 + Math.random() * 9000)}`,
        password: await User.hashPassword(String(b.adminPassword)),
        firstName: adminName, lastName: 'Admin', role: 'DMS_USER', isActive: true,
      });
      if (modules.dms) await DmsProfile.create({ user: user._id, loginId: adminLoginId, displayName: adminName, userType: 'Admin', status: 'Active' });
      if (modules.service) await CrmUserProfile.create({ user: user._id, loginId: adminLoginId, displayName: adminName, crmRole: 'Admin', userType: 'Admin', status: 'Active' });
      await PlatformLogin.updateOne({ loginId: adminLoginId }, { $set: { company: code, user: user._id } }, { upsert: true });
    });
  } catch (e) {
    await PlatformCompany.deleteOne({ code }); // nothing half-made stays behind
    clearCompanyCache();
    throw e;
  }
  logAudit({ action: 'PLATFORM_COMPANY_CREATE', user: req.superAdmin.loginId, module: 'PLATFORM', metadata: { code, name, modules, adminLoginId }, ip: req.ip });
  return sendCreated(res, { data: company, message: `Company ${name} created. Admin Login ID: ${adminLoginId}` });
}));

router.patch('/companies/:code', asyncHandler(async (req, res) => {
  const c = await PlatformCompany.findOne({ code: String(req.params.code).toUpperCase() });
  if (!c) return sendError(res, { message: 'Company not found', statusCode: 404 });
  const b = req.body || {};
  if (b.status && c.isDefault && b.status !== 'Active') return sendError(res, { message: 'The default company cannot be suspended', statusCode: 422 });
  if (b.status) c.status = b.status === 'Suspended' ? 'Suspended' : 'Active';
  if (b.name) c.name = String(b.name).trim();
  if (b.modules && c.isDefault) return sendError(res, { message: 'The panels of the default company cannot be switched off here', statusCode: 422 });
  if (b.modules) {
    const m = { dms: b.modules.dms !== false, service: b.modules.service !== false };
    if (!m.dms && !m.service) return sendError(res, { message: 'Keep at least one panel enabled', statusCode: 422 });
    c.modules = m;
  }
  for (const k of ['address', 'gstNo', 'phone', 'email']) if (b[k] !== undefined) c[k] = b[k];
  await c.save();
  clearCompanyCache();
  logAudit({ action: 'PLATFORM_COMPANY_UPDATE', user: req.superAdmin.loginId, module: 'PLATFORM', metadata: { code: c.code, status: c.status, modules: c.modules }, ip: req.ip });
  return sendSuccess(res, { data: c, message: 'Company updated' });
}));

router.post('/companies/:code/admin-password', asyncHandler(async (req, res) => {
  const c = await PlatformCompany.findOne({ code: String(req.params.code).toUpperCase() }).lean();
  if (!c) return sendError(res, { message: 'Company not found', statusCode: 404 });
  if (c.isDefault) return sendError(res, { message: 'Reset HAION users from its own Admin panel', statusCode: 422 });
  if (!STRONG.test(String(req.body?.password || ''))) return sendError(res, { message: 'At least 8 characters with upper case, lower case, a digit and a symbol', statusCode: 422 });
  const login = await PlatformLogin.findOne({ loginId: c.adminLoginId, company: c.code }).lean();
  if (!login) return sendError(res, { message: 'Company admin login not found', statusCode: 404 });
  await User.updateOne({ _id: login.user }, { $set: { password: await User.hashPassword(String(req.body.password)), refreshTokens: [] } });
  logAudit({ action: 'PLATFORM_ADMIN_PASSWORD_RESET', user: req.superAdmin.loginId, module: 'PLATFORM', metadata: { code: c.code }, ip: req.ip });
  return sendSuccess(res, { message: `Password reset for ${c.adminLoginId}` });
}));

/* ───────── Super Admin creates locations and users inside a company ───────── */
const need = (b, keys) => Object.fromEntries(keys.filter((k) => !String(b[k] ?? '').trim()).map((k) => [k, ['Required']]));
const fail = (res, message, statusCode, errors) => sendError(res, { message, statusCode, ...(errors ? { errors } : {}) });

/** Loads the company, checks the panel is switched on, then runs `fn` inside that company's database. */
async function inCompany(req, res, module, fn) {
  const company = await PlatformCompany.findOne({ code: String(req.params.code).toUpperCase() }).lean();
  if (!company) return fail(res, 'Company not found', 404);
  if (!company.modules?.[module]) return fail(res, `The ${MODULE_NAME[module]} panel is not enabled for ${company.name}`, 422);
  return runWithCompany(company, () => fn(company));
}
const audit = (req, action, metadata) => logAudit({ action, user: req.superAdmin.loginId, module: 'PLATFORM', metadata, ip: req.ip });
const stateCodeOf = (b) => String(b.stateCode || b.state || '').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase();

/** Distributor location (Head Office … Retailer). */
router.post('/companies/:code/dms/locations', asyncHandler(async (req, res) => {
  await inCompany(req, res, 'dms', async (company) => {
    const b = req.body || {};
    const errors = need(b, ['name', 'locationType', 'state', 'city', 'billingAddress']);
    if (b.locationType && !DMS_LOCATION_TYPES.includes(b.locationType)) errors.locationType = [`One of ${DMS_LOCATION_TYPES.join(', ')}`];
    if (!errors.state && stateCodeOf(b).length < 2) errors.stateCode = ['2 letters, e.g. UP'];
    if (Object.keys(errors).length) return fail(res, 'Please fill all required fields', 422, errors);
    const stateCode = stateCodeOf(b);
    let parent = null;
    if (b.parent) {
      parent = await DmsLocation.findById(b.parent).select('_id').lean().catch(() => null);
      if (!parent) return fail(res, 'Parent location not found in this company', 422, { parent: ['Not found'] });
    }
    const doc = await DmsLocation.create({
      name: String(b.name).trim(), locationType: b.locationType, state: String(b.state).trim(), stateCode, city: String(b.city).trim(),
      billingAddress: String(b.billingAddress).trim(), phone: b.phone, email: b.email, contactPerson: b.contactPerson, gstNo: b.gstNo,
      pincode: b.pincode, parent: parent?._id || null, status: 'Active',
      docPrefix: b.docPrefix ? String(b.docPrefix).toUpperCase() : undefined,
      code: await nextLocationCode(b.locationType, stateCode),
      history: [{ at: new Date(), by: req.superAdmin.loginId, change: 'Created by Super Admin' }],
    });
    audit(req, 'PLATFORM_DMS_LOCATION_CREATE', { company: company.code, code: doc.code, name: doc.name });
    return sendCreated(res, { data: { _id: doc._id, code: doc.code, name: doc.name, locationType: doc.locationType }, message: `Location created. Code: ${doc.code}` });
  });
}));

/** Distributor user with a role. */
router.post('/companies/:code/dms/users', asyncHandler(async (req, res) => {
  await inCompany(req, res, 'dms', async (company) => {
    const b = req.body || {};
    const errors = need(b, ['displayName', 'userType', 'email', 'phone', 'password']);
    if (b.userType && !DMS_USER_TYPES.includes(b.userType)) errors.userType = ['Invalid role'];
    if (b.phone && !/^\d{10}$/.test(String(b.phone).trim())) errors.phone = ['10 digits'];
    if (b.password && String(b.password).length < 8) errors.password = ['Min 8 characters'];
    if (b.loginId && !/^[A-Za-z0-9]{3,30}$/.test(String(b.loginId).trim())) errors.loginId = ['3–30 letters/digits'];
    if (b.userType === 'Location User' && !b.location) errors.location = ['Required for a Location User'];
    if (Object.keys(errors).length) return fail(res, 'Please correct the highlighted fields', 422, errors);
    let loc = null;
    if (b.location) {
      loc = await DmsLocation.findById(b.location).select('code name').lean().catch(() => null);
      if (!loc) return fail(res, 'Location not found in this company', 422, { location: ['Not found'] });
    }
    let loginId = b.loginId ? String(b.loginId).toUpperCase().trim() : '';
    if (!loginId) {
      const stem = loc ? (loc.code.startsWith('IN') ? 'INUSR' : 'DEUSR') + loc.code.slice(2, 6) : 'INUSR';
      for (let n = 0; n < 200; n += 1) {
        loginId = `${stem}${await nextSeq('USR')}`;
        if (!(await loginIdTaken(loginId))) break;
      }
    }
    if (await loginIdTaken(loginId)) return fail(res, `Login ID ${loginId} is already in use`, 409, { loginId: ['Already in use'] });
    const [firstName, ...rest] = String(b.displayName).trim().split(/\s+/);
    const user = await User.create({
      email: String(b.email).toLowerCase().trim(), password: await User.hashPassword(String(b.password)), firstName, lastName: rest.join(' ') || '-',
      phone: String(b.phone).trim(), role: 'DMS_USER', isActive: true,
    });
    try {
      await DmsProfile.create({
        user: user._id, loginId, displayName: String(b.displayName).trim(), userType: b.userType, location: loc?._id, status: 'Active',
        history: [{ at: new Date(), by: req.superAdmin.loginId, change: 'Created by Super Admin' }],
      });
    } catch (e) { await User.deleteOne({ _id: user._id }); throw e; }
    audit(req, 'PLATFORM_DMS_USER_CREATE', { company: company.code, loginId, userType: b.userType });
    return sendCreated(res, { data: { loginId, userType: b.userType }, message: `User created. Login ID: ${loginId}. The company Admin can give page rights from Master Management → Users.` });
  });
}));

/** Service location (ASP, Call Center, WH) with its own login. */
router.post('/companies/:code/service/locations', asyncHandler(async (req, res) => {
  await inCompany(req, res, 'service', async (company) => {
    const b = req.body || {};
    const errors = need(b, ['name', 'locationType', 'state', 'city', 'address', 'loginId', 'password']);
    if (b.locationType && !SERVICE_LOCATION_TYPES.includes(b.locationType)) errors.locationType = [`One of ${SERVICE_LOCATION_TYPES.join(', ')}`];
    if (b.loginId && !/^[A-Za-z0-9]{3,30}$/.test(String(b.loginId).trim())) errors.loginId = ['3–30 letters/digits'];
    if (b.password && String(b.password).length < 8) errors.password = ['Min 8 characters'];
    if (!errors.state && stateCodeOf(b).length < 2) errors.stateCode = ['2 letters, e.g. UP'];
    if (Object.keys(errors).length) return fail(res, 'Please correct the highlighted fields', 422, errors);
    const code = String(b.loginId).toUpperCase().trim();
    if (await DmsLocation.findOne({ code }) || await CrmUserProfile.findOne({ loginId: code }) || await loginIdTaken(code)) {
      return fail(res, `User id ${code} is already in use`, 409, { loginId: ['Already used'] });
    }
    const doc = await DmsLocation.create({
      code, name: String(b.name).trim(), locationType: b.locationType, state: String(b.state).trim(), stateCode: stateCodeOf(b), city: String(b.city).trim(),
      billingAddress: String(b.address).trim(), phone: b.phone, email: b.email, contactPerson: b.contactPerson, pincode: b.pincode, status: 'Active',
      history: [{ at: new Date(), by: req.superAdmin.loginId, change: 'Created by Super Admin' }],
    });
    try {
      const user = await User.create({
        email: `${code.toLowerCase()}@crm.local`, phone: `9${String(Date.now()).slice(-5)}${Math.floor(1000 + Math.random() * 9000)}`,
        password: await User.hashPassword(String(b.password)), firstName: doc.name, lastName: doc.locationType, role: 'SERVICE_CENTER', isActive: true,
      });
      await CrmUserProfile.create({ user: user._id, loginId: code, displayName: doc.name, crmRole: doc.locationType, userType: doc.locationType, location: doc._id, phone: doc.phone, email: doc.email });
    } catch (e) { await DmsLocation.deleteOne({ _id: doc._id }); throw e; }
    audit(req, 'PLATFORM_SERVICE_LOCATION_CREATE', { company: company.code, code, locationType: doc.locationType });
    return sendCreated(res, { data: { _id: doc._id, code, name: doc.name, locationType: doc.locationType }, message: `${doc.locationType} created. Login ID: ${code}` });
  });
}));

/** Service user with a role (Admin, Call Center, ASP, WH, or field staff under an ASP). */
router.post('/companies/:code/service/users', asyncHandler(async (req, res) => {
  await inCompany(req, res, 'service', async (company) => {
    const b = req.body || {};
    const FIELD = ['Engineer', 'Pickup Boy', 'Delivery boy', 'Cordinator'];
    const errors = need(b, ['loginId', 'displayName', 'password', 'userType']);
    if (b.userType && !CRM_USER_TYPES.includes(b.userType)) errors.userType = ['Invalid role'];
    if (b.loginId && !/^[A-Za-z0-9_]{3,30}$/.test(String(b.loginId).trim())) errors.loginId = ['3–30 letters/digits'];
    if (b.password && String(b.password).length < 8) errors.password = ['Min 8 characters'];
    if (FIELD.includes(b.userType) && !b.location) errors.location = ['Choose the ASP this person works for'];
    if (Object.keys(errors).length) return fail(res, 'Please correct the highlighted fields', 422, errors);
    let loc = null;
    if (b.location) {
      loc = await DmsLocation.findById(b.location).select('code name locationType').lean().catch(() => null);
      if (!loc) return fail(res, 'Location not found in this company', 422, { location: ['Not found'] });
      if (FIELD.includes(b.userType) && loc.locationType !== 'ASP') return fail(res, 'Field staff must belong to an ASP location', 422, { location: ['Choose an ASP'] });
    }
    const loginId = String(b.loginId).toUpperCase().trim();
    if (await CrmUserProfile.findOne({ loginId }) || await loginIdTaken(loginId)) return fail(res, 'Login ID already exists', 409, { loginId: ['Already in use'] });
    const [firstName, ...rest] = String(b.displayName).trim().split(' ');
    const user = await User.create({
      email: `${loginId.toLowerCase()}@crm.local`, phone: `9${String(Date.now()).slice(-5)}${Math.floor(1000 + Math.random() * 9000)}`,
      password: await User.hashPassword(String(b.password)), firstName: firstName || loginId, lastName: rest.join(' ') || 'User', role: 'SERVICE_CENTER', isActive: true,
    });
    try {
      await CrmUserProfile.create({
        user: user._id, loginId, displayName: String(b.displayName).trim(), userType: b.userType,
        crmRole: FIELD.includes(b.userType) ? 'ASP' : b.userType, location: loc?._id || null, phone: b.phone || '', email: b.email || '',
      });
    } catch (e) { await User.deleteOne({ _id: user._id }); throw e; }
    audit(req, 'PLATFORM_SERVICE_USER_CREATE', { company: company.code, loginId, userType: b.userType });
    return sendCreated(res, { data: { loginId, userType: b.userType }, message: `User created. Login ID: ${loginId}` });
  });
}));

export default router;
