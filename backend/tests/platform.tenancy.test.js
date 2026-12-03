/**
 * Super Admin + one database per company for the Distributor and Service panels.
 * Runs against in-memory MongoDB (never MONGODB_URI).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import User from '../src/models/User.model.js';
import { PlatformSuperAdmin } from '../src/platform/models.js';

let mem;
let saToken;
let haionAdmin;
const ok = (res, code = 200) => {
  assert.equal(res.status, code, `${res.req?.method} ${res.req?.path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body.data;
};
const api = (base, token) => ({
  get: (u) => request(app).get(`${base}${u}`).set('Authorization', `Bearer ${token}`),
  post: (u, b) => request(app).post(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
  patch: (u, b) => request(app).patch(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
});
const loginAs = async (loginId, password) => {
  const r = await request(app).post('/api/auth/login').send({ email: loginId, password });
  return r;
};

before(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri(), { dbName: env.mongodbDbName });
  const u = await User.create({ email: 'erp-admin@test.local', password: await User.hashPassword('Password123!'), firstName: 'ERP', lastName: 'Admin', phone: '9000000001', role: 'MASTER_ADMIN', isActive: true });
  haionAdmin = jwt.sign({ userId: u._id }, env.jwtAccessSecret, { expiresIn: '1h' });
  await PlatformSuperAdmin.create({ loginId: 'SUPERADMIN', name: 'Super Admin', password: await bcrypt.hash('Super@1234', 12) });
});
after(async () => { await mongoose.disconnect(); await mem?.stop(); });

test('super admin: separate sign-in, wrong password rejected, ERP token not accepted', async () => {
  assert.equal((await request(app).post('/api/platform/auth/login').send({ loginId: 'SUPERADMIN', password: 'wrong' })).status, 401);
  assert.equal((await api('/api/platform', haionAdmin).get('/companies')).status, 401, 'an ERP token is not a Super Admin token');
  saToken = ok(await request(app).post('/api/platform/auth/login').send({ loginId: 'superadmin', password: 'Super@1234' })).token;
  const list = ok(await api('/api/platform', saToken).get('/companies'));
  assert.equal(list.length, 1);
  assert.equal(list[0].code, 'HAION');
  assert.equal(list[0].isDefault, true);
});

test('Haion keeps working in the main database', async () => {
  const d = api('/api/dms', haionAdmin);
  ok(await d.post('/masters/brand', { name: 'LAZER' }), 201);
  ok(await d.post('/masters/state', { name: 'Uttar Pradesh' }), 201);
  const loc = ok(await d.post('/locations', { name: 'Haion HQ', locationType: 'Head Office', state: 'Uttar Pradesh', stateCode: 'UP', city: 'Noida', billingAddress: 'Noida', docPrefix: 'HQ' }), 201);
  assert.ok(loc._id);
  const raw = await mongoose.connection.db.collection('dms_masters').countDocuments({ type: 'brand' });
  assert.equal(raw, 1, 'Haion data is in the main database as before');
  ok(await api('/api/service-crm', haionAdmin).post('/users', { loginId: 'PY0003', displayName: 'Test Service', password: 'Password123!', userType: 'ASP', location: loc._id }), 201);
});

let bAdmin;
test('super admin creates company B with its own Distributor and Service', async () => {
  const s = api('/api/platform', saToken);
  const bad = await s.post('/companies', { code: 'B', name: '', adminLoginId: 'x', adminPassword: 'weak' });
  assert.equal(bad.status, 422);
  assert.equal((await s.post('/companies', { code: 'BETA', name: 'Beta Corp', adminLoginId: 'PY0003', adminPassword: 'Beta@1234' })).status, 409, 'Login ID of another company is refused');
  const c = ok(await s.post('/companies', { code: 'beta', name: 'Beta Corp', adminLoginId: 'BETAADMIN', adminName: 'Beta Admin', adminPassword: 'Beta@1234' }), 201);
  assert.equal(c.code, 'BETA');
  assert.equal(c.dbName, `${env.mongodbDbName}_co_beta`);
  assert.equal((await s.post('/companies', { code: 'BETA', name: 'Again', adminLoginId: 'OTHER1', adminPassword: 'Beta@1234' })).status, 409);
  const r = await loginAs('BETAADMIN', 'Beta@1234');
  assert.equal(r.status, 200, 'company admin signs in with the normal sign-in');
  bAdmin = r.body.data.accessToken;
  const me = ok(await api('/api/dms', bAdmin).get('/me'));
  assert.equal(me.isAdmin, true);
  assert.equal(me.company.code, 'BETA');
  const me2 = ok(await api('/api/service-crm', bAdmin).get('/me'));
  assert.equal(me2.crmRole, 'Admin');
  assert.equal(me2.company.name, 'Beta Corp');
});

test('data is separate both ways, even by id', async () => {
  const b = api('/api/dms', bAdmin);
  assert.equal(ok(await b.get('/masters/brand')).length ?? ok(await b.get('/masters/brand')).rows?.length, 0, 'B sees no Haion brands');
  ok(await b.post('/masters/brand', { name: 'BETABRAND' }), 201);
  ok(await b.post('/masters/brand', { name: 'LAZER' }), 201); // same name as Haion is fine in another company
  const hBrands = ok(await api('/api/dms', haionAdmin).get('/masters/brand'));
  const names = (hBrands.rows || hBrands).map((x) => x.name);
  assert.deepEqual(names.sort(), ['LAZER'], 'Haion does not see Beta brands');
  // the same Login ID inside each company's own panel
  assert.equal((await api('/api/service-crm', bAdmin).post('/users', { loginId: 'PY0003', displayName: 'Clash', password: 'Password123!', userType: 'ASP' })).status, 409);
  const bUsers = ok(await api('/api/service-crm', bAdmin).get('/users'));
  assert.equal(bUsers.length, 1, 'B sees only its own users');
  // a Haion record id is not found from company B
  const hLoc = (await mongoose.connection.db.collection('dms_locations').findOne({}))._id;
  const res = await b.get(`/locations/${hLoc}`);
  assert.ok([404, 403].includes(res.status), `Haion location by id from B → ${res.status}`);
  const bDb = mongoose.connection.useDb(`${env.mongodbDbName}_co_beta`);
  assert.equal(await bDb.collection('dms_masters').countDocuments({ type: 'brand' }), 2);
  assert.equal(await mongoose.connection.db.collection('dms_masters').countDocuments({ type: 'brand' }), 1);
});

test('suspend / modules / admin password reset', async () => {
  const s = api('/api/platform', saToken);
  assert.equal((await s.patch('/companies/HAION', { status: 'Suspended' })).status, 422, 'the default company cannot be suspended');
  assert.equal((await s.patch('/companies/HAION', { modules: { dms: false, service: true } })).status, 422, 'the default company panels stay on');
  ok(await s.patch('/companies/BETA', { modules: { dms: true, service: false } }));
  assert.equal((await api('/api/service-crm', bAdmin).get('/me')).status, 403, 'Service disabled for Beta');
  assert.equal((await api('/api/dms', bAdmin).get('/me')).status, 200);
  ok(await s.patch('/companies/BETA', { status: 'Suspended' }));
  const blocked = await api('/api/dms', bAdmin).get('/me');
  assert.equal(blocked.status, 403);
  assert.match(blocked.body.message, /suspended/i);
  ok(await s.patch('/companies/BETA', { status: 'Active', modules: { dms: true, service: true } }));
  ok(await s.post('/companies/BETA/admin-password', { password: 'Newbeta@123' }));
  assert.equal((await loginAs('BETAADMIN', 'Beta@1234')).status, 401);
  assert.equal((await loginAs('BETAADMIN', 'Newbeta@123')).status, 200);
  const list = ok(await s.get('/companies'));
  const beta = list.find((c) => c.code === 'BETA');
  assert.equal(beta.stats.dmsUsers, 1);
  assert.equal(list.find((c) => c.code === 'HAION').stats.locations, 1);
});

test('company detail lists every role, users and locations of that company only', async () => {
  const s = api('/api/platform', saToken);
  const h = ok(await s.get('/companies/HAION'));
  assert.equal(h.dms.roles.length, 11);
  assert.equal(h.service.roles.length, 8);
  assert.ok(h.locations.some((l) => l.name === 'Haion HQ'));
  assert.ok(h.service.users.some((u) => u.loginId === 'PY0003'));
  const b = ok(await s.get('/companies/BETA'));
  assert.equal(b.locations.length, 0);
  assert.ok(!b.service.users.some((u) => u.loginId === 'PY0003'));
  assert.equal(b.dms.roles.find((r) => r.role === 'Admin').count, 1);
  assert.ok(!JSON.stringify(b).includes('password'));
  assert.equal((await s.get('/companies/NOPE')).status, 404);
});
