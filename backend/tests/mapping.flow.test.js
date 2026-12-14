/**
 * "Add it once, see it everywhere": a master saved in the Distributor panel shows in the Service panel's
 * dropdowns and the other way round. In-memory MongoDB only.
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
import { DmsMaster } from '../src/dms/models/master.models.js';

let mem;
let token;
const ok = (res, code = 200) => {
  assert.equal(res.status, code, `${res.req?.method} ${res.req?.path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body.data;
};
const api = (base) => ({
  get: (u) => request(app).get(`${base}${u}`).set('Authorization', `Bearer ${token}`),
  post: (u, b) => request(app).post(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
  put: (u, b) => request(app).put(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
});
const dms = api('/api/dms');
const svc = api('/api/service-crm');

before(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri(), { dbName: env.mongodbDbName });
  const u = await User.create({ email: 'map-admin@test.local', password: await User.hashPassword('Password123!'), firstName: 'Map', lastName: 'Admin', phone: '9000000009', role: 'MASTER_ADMIN', isActive: true });
  token = jwt.sign({ userId: u._id }, env.jwtAccessSecret, { expiresIn: '1h' });
});
after(async () => { await mongoose.disconnect(); await mem?.stop(); });

test('state and city added in the Distributor show in Service under the same state', async () => {
  const st = ok(await dms.post('/masters/state', { name: 'Uttar Pradesh', code: 'UP', attrs: { zone: 'NORTH' } }), 201);
  ok(await dms.post('/masters/city', { name: 'Noida', attrs: { state: 'Uttar Pradesh' } }), 201);
  const lk = ok(await svc.get('/lookups'));
  assert.ok(lk.states.some((s) => s.name === 'Uttar Pradesh'));
  const noida = lk.cities.find((c) => c.name === 'Noida');
  assert.equal(String(noida.parent?._id || noida.parent), String(st._id), 'Service filters cities by the state id');
  assert.equal(ok(await svc.get('/shared/city')).find((c) => c.name === 'Noida').parent.name, 'Uttar Pradesh');
});

test('city added in Service shows in the Distributor under the same state', async () => {
  ok(await svc.post('/shared/city', { name: 'Agra', state: 'Uttar Pradesh' }), 201);
  assert.equal(ok(await dms.get('/lookups')).cities.find((c) => c.name === 'Agra').state, 'Uttar Pradesh');
  const list = ok(await dms.get('/masters/city'));
  assert.equal((list.rows || list).find((c) => c.name === 'Agra').attrs.state, 'Uttar Pradesh');
});

test('cities saved before this fix (one side only) are linked on read', async () => {
  const st = await DmsMaster.findOne({ type: 'state', name: 'Uttar Pradesh' });
  await DmsMaster.create({ type: 'city', name: 'OldService', parent: st._id });
  await DmsMaster.create({ type: 'city', name: 'OldDistributor', attrs: { state: 'Uttar Pradesh' } });
  assert.equal(ok(await dms.get('/lookups')).cities.find((c) => c.name === 'OldService').state, 'Uttar Pradesh');
  const c = ok(await svc.get('/lookups')).cities.find((x) => x.name === 'OldDistributor');
  assert.equal(String(c.parent?._id || c.parent), String(st._id));
});

test('brand, category and location flow between the panels', async () => {
  ok(await dms.post('/masters/brand', { name: 'LAZER' }), 201);
  ok(await dms.post('/masters/category', { name: 'Trimmer' }), 201);
  ok(await svc.post('/shared/brand', { name: 'HAIONX' }), 201);
  const s = ok(await svc.get('/lookups'));
  assert.ok(s.brands.some((b) => b.name === 'LAZER'));
  assert.ok(s.products.some((p) => p.name === 'Trimmer'), 'Service "Product" is the Distributor product category');
  assert.ok(ok(await dms.get('/lookups')).brands.some((b) => b.name === 'HAIONX'));
  ok(await dms.post('/locations', { name: 'Noida HO', locationType: 'Head Office', state: 'Uttar Pradesh', stateCode: 'UP', city: 'Noida', billingAddress: 'Noida' }), 201);
  assert.ok(ok(await svc.get('/lookups')).locations.some((l) => l.name === 'Noida HO'));
  ok(await svc.post('/shared/location', { name: 'Agra ASP', locationType: 'ASP', state: 'Uttar Pradesh', city: 'Agra', address: 'Agra' }), 201);
  assert.ok(ok(await dms.get('/lookups')).locations.some((l) => l.name === 'Agra ASP'));
});

test('editing a state in Service keeps the Distributor fields', async () => {
  const st = await DmsMaster.findOne({ type: 'state', name: 'Uttar Pradesh' }).lean();
  await DmsMaster.updateOne({ _id: st._id }, { $set: { 'attrs.gstCode': '09' } });
  ok(await svc.put(`/shared/state/${st._id}`, { name: 'Uttar Pradesh', code: 'UP', circle: 'NORTH' }));
  const now = await DmsMaster.findById(st._id).lean();
  assert.equal(now.attrs.gstCode, '09');
  assert.equal(now.attrs.zone, 'NORTH');
});
