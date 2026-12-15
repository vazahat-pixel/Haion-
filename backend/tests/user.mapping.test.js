/**
 * Who reports to whom and who covers which area: zone → state → city, department, Reports To, employee onboarding.
 * In-memory MongoDB only.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import User from '../src/models/User.model.js';

let mem;
let adminTok;
let n = 0;
const ctx = {};
const api = (t = adminTok) => ({
  get: (u) => request(app).get(`/api/dms${u}`).set('Authorization', `Bearer ${t}`),
  post: (u, b = {}) => request(app).post(`/api/dms${u}`).set('Authorization', `Bearer ${t}`).send(b),
  put: (u, b = {}) => request(app).put(`/api/dms${u}`).set('Authorization', `Bearer ${t}`).send(b),
});
const ok = (res, code = 200) => {
  assert.equal(res.status, code, `${res.req?.method} ${res.req?.path} → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data;
};
const errorsOf = (res, code = 422) => { assert.equal(res.status, code, JSON.stringify(res.body)); return res.body.errors; };
const person = (displayName, userType, extra = {}) => {
  n += 1;
  return { displayName, userType, email: `map${n}@test.local`, phone: `93000000${String(n).padStart(2, '0')}`, password: 'Password123!', ...extra };
};
const add = async (...a) => ok(await api().post('/users', person(...a)), 201);
const tokenOf = async (p) => jwt.sign({ userId: (await User.findById(p.user))._id }, env.jwtAccessSecret, { expiresIn: '1h' });
const seen = async (p) => ok(await api(await tokenOf(p)).get('/lookups')).locations.map((l) => l.name).sort();

const ONBOARD = {
  fatherName: 'Ram Lal', dob: '1995-04-10', gender: 'Male', joiningDate: '2026-12-01', panNo: 'abcde1234f', aadhaarNo: '1234 5678 9012', address: 'Sector 62, Noida',
  bankAccountNo: '50100123456789', bankIfsc: 'HDFC0001234', basicSalary: 20000,
};

before(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri(), { dbName: 'dms_mapping_test' });
  const admin = await User.create({ email: 'map-admin@test.local', password: await User.hashPassword('Password123!'), firstName: 'A', lastName: 'Z', phone: '9299999999', role: 'MASTER_ADMIN', isActive: true });
  adminTok = jwt.sign({ userId: admin._id }, env.jwtAccessSecret, { expiresIn: '1h' });
  const loc = async (name, state, stateCode, city, region) => ok(await api().post('/locations', { name, state, stateCode, city, region, locationType: 'Dealer', billingAddress: 'x' }), 201);
  await loc('Agra Dealer', 'Uttar Pradesh', 'UP', 'Agra'); // no region: the zone comes from the state
  await loc('Noida Dealer', 'Uttar Pradesh', 'UP', 'Noida', 'NORTH');
  await loc('Jaipur Dealer', 'Rajasthan', 'RJ', 'Jaipur');
  await loc('Pune Dealer', 'Maharashtra', 'MH', 'Pune');
  ctx.accounts = ok(await api().post('/entities/department', { name: 'Accounts' }), 201);
  ctx.hr = ok(await api().post('/entities/department', { name: 'HR' }), 201);
});
after(async () => { await mongoose.disconnect(); await mem?.stop(); });

test('the sales chain is mapped zone → state → city and each level sees its own area only', async () => {
  assert.deepEqual(Object.keys(errorsOf(await api().post('/users', person('X', 'Regional Sales Head')))).sort(), ['regions', 'reportsTo']);
  assert.deepEqual(Object.keys(errorsOf(await api().post('/users', person('X', 'State Head', { reportsTo: 'TOP' })))), ['states']);

  ctx.head = await add('Head', 'Sales Head', { reportsTo: 'TOP', scopes: { regions: ['NORTH', 'SOUTH', 'EAST', 'WEST'] } });
  ctx.north = await add('North', 'Regional Sales Head', { reportsTo: ctx.head._id, scopes: { regions: ['NORTH'] } });
  ctx.west = await add('West', 'Regional Sales Head', { reportsTo: ctx.head._id, scopes: { regions: ['WEST'] } });
  ctx.up = await add('UP Head', 'State Head', { reportsTo: ctx.north._id, scopes: { states: ['Uttar Pradesh'] } });
  ctx.asm = await add('Agra ASM', 'Area Sales Manager', { reportsTo: ctx.up._id, pages: ['lead', 'hr_myteams'], scopes: { states: ['Uttar Pradesh'], cities: ['Agra'] } });
  assert.deepEqual(ctx.up.scopes.regions, ['NORTH'], 'the state brings its zone');

  assert.deepEqual(await seen(ctx.head), ['Agra Dealer', 'Jaipur Dealer', 'Noida Dealer', 'Pune Dealer']);
  assert.deepEqual(await seen(ctx.north), ['Agra Dealer', 'Jaipur Dealer', 'Noida Dealer']);
  assert.deepEqual(await seen(ctx.west), ['Pune Dealer']);
  assert.deepEqual(await seen(ctx.up), ['Agra Dealer', 'Noida Dealer']);
  assert.deepEqual(await seen(ctx.asm), ['Agra Dealer']);
});

test('a wrong mapping is refused: lower rank, other area, oneself, a loop', async () => {
  const up = { states: ['Uttar Pradesh'] };
  assert.match(errorsOf(await api().post('/users', person('X', 'State Head', { reportsTo: ctx.asm._id, scopes: up }))).reportsTo[0], /higher than State Head/);
  assert.match(errorsOf(await api().post('/users', person('X', 'State Head', { reportsTo: ctx.west._id, scopes: up }))).reportsTo[0], /does not cover this area/);
  assert.match(errorsOf(await api().put(`/users/${ctx.up._id}`, { reportsTo: ctx.up._id })).reportsTo[0], /themselves/);
  assert.match(errorsOf(await api().put(`/users/${ctx.north._id}`, { reportsTo: ctx.up._id })).reportsTo[0], /already reports to this user/);
  assert.match(errorsOf(await api().post('/users', person('X', 'State Head', { reportsTo: 'TOP', scopes: { states: ['Atlantis'] } }))).states[0], /from the list/);
});

test('a manager sees the records of the team, and My Teams lists everyone below', async () => {
  const se = await add('Agra Exec', 'Sales Executive', { reportsTo: ctx.asm._id, pages: ['lead'], scopes: { states: ['Uttar Pradesh'], cities: ['Agra'] } });
  const lead = ok(await api(await tokenOf(se)).post('/entities/lead', { partyName: 'New Shop', area: 'Agra', priority: 'High' }), 201);
  const boss = api(await tokenOf(ctx.asm));
  assert.deepEqual(ok(await boss.get('/entities/lead')).map((l) => l._id), [lead._id]);
  ok(await boss.get(`/entities/lead/${lead._id}`));
  const stranger = await add('West Exec', 'Sales Executive', { reportsTo: ctx.west._id, pages: ['lead'], scopes: { states: ['Maharashtra'] } });
  assert.equal(ok(await api(await tokenOf(stranger)).get('/entities/lead')).length, 0);
  const team = ok(await boss.get('/my-team'));
  assert.deepEqual(team.map((p) => [p.displayName, p.level, p.reportsTo.displayName]), [['Agra Exec', 1, 'Agra ASM']]);
});

test('Office User belongs to a department of the Department Master', async () => {
  assert.deepEqual(Object.keys(errorsOf(await api().post('/users', person('Clerk', 'Office User')))).sort(), ['department', 'reportsTo']);
  const u = await add('Clerk', 'Office User', { department: ctx.accounts._id, reportsTo: 'TOP' });
  const list = ok(await api().get(`/users?department=${ctx.accounts._id}`));
  assert.deepEqual(list.map((x) => [x.displayName, x.department.data.name]), [['Clerk', 'Accounts']]);
  const opts = ok(await api().get('/user-options'));
  assert.deepEqual(opts.departments.map((d) => d.label), ['Accounts', 'HR']);
  assert.ok(opts.userTypes.includes('Office User'));
  assert.equal(opts.states.find((s) => s.name === 'Kerala').zone, 'SOUTH');
  ok(await api().put(`/users/${u._id}`, { displayName: 'Clerk', userType: 'Office User', department: ctx.hr._id, reportsTo: 'TOP', location: '' }));
  assert.equal(ok(await api().get(`/users/${u._id}`)).department, ctx.hr._id);
});

test('Employee: onboarding details are required, checked and kept in the Employee Master', async () => {
  const missing = errorsOf(await api().post('/users', person('Emp', 'Employee', { department: ctx.hr._id, reportsTo: 'TOP' })));
  for (const k of ['panNo', 'aadhaarNo', 'dob', 'joiningDate', 'address']) assert.ok(missing[`employee.${k}`], k);
  const bad = errorsOf(await api().post('/users', person('Emp', 'Employee', { department: ctx.hr._id, reportsTo: 'TOP', employee: { ...ONBOARD, panNo: '123', bankIfsc: 'HDFC' } })));
  assert.deepEqual(Object.keys(bad).sort(), ['employee.bankIfsc', 'employee.panNo']);
  const dup = person('Emp', 'Employee', { department: ctx.hr._id, reportsTo: 'TOP', employee: { ...ONBOARD, panNo: 'x' } });
  await api().post('/users', dup);
  assert.equal(await User.countDocuments({ email: dup.email }), 0, 'a refused form leaves no login behind');

  const boss = await add('Emp Boss', 'Employee', { department: ctx.hr._id, reportsTo: 'TOP', employee: ONBOARD });
  const u = await add('Emp One', 'Employee', { department: ctx.hr._id, reportsTo: boss._id, employee: ONBOARD });
  const rec = ok(await api().get('/entities/employee?perPage=50')).find((x) => x.data.loginId === u.loginId);
  assert.equal(rec.data.panNo, 'ABCDE1234F');
  assert.equal(rec.data.aadhaarNo, '123456789012');
  assert.equal(rec.data.department_label, 'HR');
  assert.match(rec.data.manager_label, /^Emp Boss/);

  // the edit form gets the details back, and an update keeps one record
  const one = ok(await api().get(`/users/${u._id}`));
  assert.equal(one.employee.panNo, 'ABCDE1234F');
  ok(await api().put(`/users/${u._id}`, { userType: 'Employee', department: ctx.accounts._id, reportsTo: boss._id, employee: { ...ONBOARD, basicSalary: 25000 } }));
  const after = ok(await api().get('/entities/employee?perPage=50')).filter((x) => x.data.loginId === u.loginId);
  assert.equal(after.length, 1);
  assert.equal(after[0].data.basicSalary, 25000);
  assert.equal(after[0].data.department_label, 'Accounts');

  // Department changed in Employee Master → the user follows
  const body = Object.fromEntries(Object.entries(after[0].data).filter(([k]) => !k.endsWith('_label')));
  ok(await api().put(`/entities/employee/${after[0]._id}`, { ...body, department: ctx.hr._id }));
  assert.equal(ok(await api().get(`/users/${u._id}`)).department, ctx.hr._id);
});

test('rights are saved as ticked, also for a user without a location, and do not clear the area', async () => {
  ok(await api().put(`/users/${ctx.up._id}`, { pages: ['m_city', 'm_brand', 'not_a_page'], scopes: { regions: [], locationTypes: ['Dealer'], categories: [], brands: [] } }));
  const p = ok(await api().get(`/users/${ctx.up._id}`));
  assert.deepEqual(p.pages, ['m_city', 'm_brand']);
  assert.deepEqual(p.scopes.states, ['Uttar Pradesh']);
  assert.deepEqual(p.scopes.regions, ['NORTH']);
  ok(await api().put(`/users/${ctx.up._id}`, { displayName: 'UP Head', userType: 'State Head', location: '', reportsTo: ctx.north._id, phone: '9311111111' }));
  assert.deepEqual(ok(await api().get(`/users/${ctx.up._id}`)).pages, ['m_city', 'm_brand'], 'editing the user keeps the rights');
});

test('only an Admin can add or change an Admin user', async () => {
  const office = await add('Office Mgr', 'Office User', { department: ctx.hr._id, reportsTo: 'TOP', pages: ['m_users'] });
  const t = api(await tokenOf(office));
  assert.equal((await t.post('/users', person('Boss', 'Admin'))).status, 403);
  ok(await t.post('/users', person('Peer', 'Office User', { department: ctx.hr._id, reportsTo: 'TOP' })), 201);
  assert.equal((await t.put(`/users/${office._id}`, { userType: 'Admin' })).status, 403);
});
