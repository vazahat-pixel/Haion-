/**
 * CRUD sweep: every Distributor master and entity type is created, read, listed, edited and re-read, in TWO companies
 * (Haion in the main database + a Super-Admin-created company with its own database). In-memory MongoDB only.
 * Failures are collected per type and printed in one table instead of stopping at the first one.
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
import { CRM_MASTER_TYPES } from '../src/crm/models/crm.masters.js';

let mem;
const tokens = {};
const api = (base, token) => ({
  get: (u) => request(app).get(`${base}${u}`).set('Authorization', `Bearer ${token}`),
  post: (u, b) => request(app).post(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
  put: (u, b) => request(app).put(`${base}${u}`).set('Authorization', `Bearer ${token}`).send(b),
});
const today = new Date().toISOString().slice(0, 10);
const rowsOf = (b) => b?.data?.rows || b?.data?.data || b?.data?.items || (Array.isArray(b?.data) ? b.data : []);

before(async () => {
  if (mongoose.connection.readyState) await mongoose.disconnect();
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri(), { dbName: env.mongodbDbName });
  const u = await User.create({ email: 'haion-admin@test.local', password: await User.hashPassword('Password123!'), firstName: 'Haion', lastName: 'Admin', phone: '9000000001', role: 'MASTER_ADMIN', isActive: true });
  tokens.HAION = jwt.sign({ userId: u._id }, env.jwtAccessSecret, { expiresIn: '1h' });
  await PlatformSuperAdmin.create({ loginId: 'SUPERADMIN', name: 'Super Admin', password: await bcrypt.hash('Super@1234', 12) });
  const sa = (await request(app).post('/api/platform/auth/login').send({ loginId: 'SUPERADMIN', password: 'Super@1234' })).body.data.token;
  const c = await request(app).post('/api/platform/companies').set('Authorization', `Bearer ${sa}`).send({ code: 'BETA', name: 'Beta Corp', adminLoginId: 'BETAADMIN', adminName: 'Beta Admin', adminPassword: 'Beta@1234' });
  assert.equal(c.status, 201, JSON.stringify(c.body).slice(0, 300));
  const l = await request(app).post('/api/auth/login').send({ email: 'BETAADMIN', password: 'Beta@1234' });
  tokens.BETA = l.body.data.accessToken;
});
after(async () => { await mongoose.disconnect(); await mem?.stop(); });

for (const company of ['HAION', 'BETA']) {
  test(`${company}: Distributor masters + entities CRUD`, async () => {
    const d = api('/api/dms', tokens[company]);
    const fails = [];
    const note = (what, res, extra = '') => fails.push(`${what} → ${res.status} ${JSON.stringify(res.body).slice(0, 160)} ${extra}`);

    /* ── masters (brand, category, state, city …) ── */
    const ids = {};
    const mk = async (type, body) => {
      const r = await d.post(`/masters/${type}`, body);
      if (r.status !== 201) { note(`master ${type} create`, r); return null; }
      ids[type] = r.body.data._id;
      const g = await d.get(`/masters/${type}?search=${encodeURIComponent(body.name)}`);
      if (!rowsOf(g.body).some((x) => x._id === ids[type])) fails.push(`master ${type} not in list after create`);
      const u = await d.put(`/masters/${type}/${ids[type]}`, { ...body, name: `${body.name} X`, attrs: body.attrs });
      if (u.status !== 200) note(`master ${type} update`, u);
      const g2 = await d.get(`/masters/${type}?search=${encodeURIComponent(`${body.name} X`)}`);
      if (!rowsOf(g2.body).some((x) => x._id === ids[type])) fails.push(`master ${type} edit not visible in list`);
      const off = await d.put(`/masters/${type}/${ids[type]}`, { ...body, name: `${body.name} X`, status: 'Deactive', attrs: body.attrs });
      if (off.status !== 200) note(`master ${type} deactivate`, off);
      return ids[type];
    };
    await mk('state', { name: `State-${company}`, code: 'UP', attrs: { zone: 'NORTH', gstCode: '09' } });
    await mk('city', { name: `City-${company}`, attrs: { state: `State-${company}` } });
    await mk('category', { name: `Cat-${company}` });
    await mk('subcategory', { name: `Sub-${company}`, parent: ids.category });
    for (const t of ['brand', 'color', 'courier', 'parameter']) await mk(t, { name: `${t}-${company}`, attrs: {} });
    await mk('account', { name: `account-${company}`, attrs: { accountNo: '1234567890', ifsc: 'HDFC0001234', bank: 'HDFC' } });
    await mk('othertax', { name: `othertax-${company}`, attrs: { percent: 5 } });
    await mk('coupon', { name: `coupon-${company}`, attrs: { amount: 100, type: 'Amount', validFrom: today, validTo: today } });

    /* ── HSN, vendor, location, customer, product, price ── */
    const crud = async (path, body, edit) => {
      const r = await d.post(path, body);
      if (r.status !== 201) { note(`${path} create`, r); return null; }
      const id = r.body.data._id;
      const g = await d.get(`${path}/${id}`);
      if (g.status !== 200) note(`${path} read`, g);
      const l = await d.get(path);
      if (l.status !== 200) note(`${path} list`, l);
      const u = await d.put(`${path}/${id}`, { ...body, ...edit });
      if (u.status !== 200) note(`${path} update`, u);
      return id;
    };
    await crud('/hsn', { hsnCode: '85171290', description: 'Phones', gstRate: 18 }, { gstRate: 12 });
    await crud('/vendors', { name: `Vendor-${company}`, gstin: '09ABCDE1234F1Z5', state: 'Uttar Pradesh', city: 'Noida', address: 'Noida', phone: '9876543210' }, { city: 'Agra' });
    const loc = await crud('/locations', { name: `Loc-${company}`, locationType: 'Head Office', state: 'Uttar Pradesh', stateCode: 'UP', city: 'Noida', billingAddress: 'Noida', docPrefix: 'HQ' }, { city: 'Agra' });
    await crud('/customers', { name: `Cust-${company}`, phone: '9876543211', state: 'Uttar Pradesh', city: 'Noida', address: 'x', location: loc }, { city: 'Agra' });
    const hsn = (await d.get('/hsn')).body;
    const hsnRow = rowsOf(hsn)[0];
    await crud('/products', { name: `Prod-${company}`, productCode: `P-${company}`, brand: ids.brand, category: ids.category, hsn: hsnRow?._id, hsnCode: hsnRow?.hsnCode, gstRate: 18, mrp: 1000, uom: 'PCS' }, { mrp: 1200 });

    /* ── users: create with a role, then edit, sign in ── */
    const un = await d.post('/users', { displayName: `U ${company}`, userType: 'Location User', email: `u.${company.toLowerCase()}@test.local`, phone: '9876543212', password: 'Password@123', location: loc });
    if (un.status !== 201) note('user create', un);
    else {
      const up = await d.put(`/users/${un.body.data._id}`, { displayName: `U ${company} Edited` });
      if (up.status !== 200) note('user update', up);
      const li = await request(app).post('/api/auth/login').send({ email: un.body.data.loginId || `u.${company.toLowerCase()}@test.local`, password: 'Password@123' });
      if (li.status !== 200) note('new user sign-in', li);
    }

    /* ── entities (lead, quote, target, expense, leave, notice, employee …): all types ── */
    const schemas = (await d.get('/entities/schemas')).body.data.types;
    const made = {};
    const IDENTITY = { panNo: 'ABCDE1234F', aadhaarNo: '123456789012', uanNo: '123456789012', bankAccountNo: '50100123456789', bankIfsc: 'HDFC0001234' };
    const value = async (fd, i) => {
      if (fd.re) return IDENTITY[fd.n];
      switch (fd.t) {
        case 'number': return Math.max(fd.min ?? 1, 5);
        case 'date': return today;
        case 'email': return `e${i}${company.toLowerCase()}@test.local`;
        case 'tel': return `98765${String(10000 + i).slice(-5)}`;
        case 'select': return fd.def || fd.opts?.[0];
        case 'ref': case 'multiref': {
          const o = (await d.get(`/entities/options/${fd.ref}`)).body?.data?.[0]?.value || (made[fd.ref]?.[0]);
          return o ? (fd.t === 'multiref' ? [o] : o) : undefined;
        }
        case 'checkbox': return true;
        case 'url': return 'https://example.com/a.pdf';
        case 'file': return '/uploads/sweep-test.pdf';
        case 'multiselect': return [fd.opts[0]];
        case 'lines': { const prod = rowsOf((await d.get('/products')).body)[0]; return [{ product: prod?._id, qty: 2, price: 100 }]; }
        case 'grid': {
          const prod = rowsOf((await d.get('/products')).body)[0];
          const cell = { number: 5, date: today, product: prod?._id };
          return [Object.fromEntries(fd.cols.map((c) => [c.n, cell[c.t] ?? (c.t === 'select' ? c.opts[0] : 'row')]))];
        }
        default: return `${fd.l || fd.n} ${i}`;
      }
    };
    let i = 0;
    for (let pass = 0; pass < 3; pass += 1) {
      for (const [key, s] of Object.entries(schemas)) {
        if (made[key] || s.noCreate) continue;
        i += 1;
        const body = {};
        for (const fd of s.fields) { const v = await value(fd, i); if (v !== undefined) body[fd.n] = v; }
        const r = await d.post(`/entities/${key}`, body);
        if (r.status !== 201) { if (pass === 2) note(`entity ${key} create`, r); continue; }
        made[key] = [r.body.data._id];
        const g = await d.get(`/entities/${key}/${r.body.data._id}`);
        if (g.status !== 200) note(`entity ${key} read`, g);
        const l = await d.get(`/entities/${key}`);
        if (l.status !== 200 || !rowsOf(l.body).some((x) => x._id === r.body.data._id)) note(`entity ${key} list`, l, '(new record missing)');
        if (!s.noEdit) {
          const txt = s.fields.find((fd) => fd.t === 'text' && !fd.unique);
          const edit = txt ? { ...body, [txt.n]: `${body[txt.n]} edited` } : body;
          const u = await d.put(`/entities/${key}/${r.body.data._id}`, edit);
          if (u.status !== 200) note(`entity ${key} update`, u);
          else if (txt) {
            const g2 = await d.get(`/entities/${key}/${r.body.data._id}`);
            if (!JSON.stringify(g2.body).includes('edited')) fails.push(`entity ${key} edit not saved`);
          }
        }
      }
    }
    console.log(`\n[${company}] entity types created: ${Object.keys(made).length}/${Object.values(schemas).filter((s) => !s.noCreate).length}`);
    assert.deepEqual(fails, [], `\n${company} CRUD problems:\n - ${fails.join('\n - ')}`);
  });
}

test('data of one company is invisible to the other', async () => {
  const a = await api('/api/dms', tokens.HAION).get('/masters/brand');
  const b = await api('/api/dms', tokens.BETA).get('/masters/brand');
  assert.ok(rowsOf(a.body).every((x) => !/-BETA/.test(x.name)), 'Haion must not see Beta brands');
  assert.ok(rowsOf(b.body).every((x) => !/-HAION/.test(x.name)), 'Beta must not see Haion brands');
});

for (const company of ['HAION', 'BETA']) {
  test(`${company}: Service panel CRUD + shared masters reach the Distributor`, async () => {
    const sv = api('/api/service-crm', tokens[company]);
    const d = api('/api/dms', tokens[company]);
    const fails = [];
    const note = (what, res) => fails.push(`${what} → ${res.status} ${JSON.stringify(res.body).slice(0, 170)}`);
    const ids = {};
    const shared = async (type, body, edit) => {
      const r = await sv.post(`/shared/${type}`, body);
      if (r.status !== 201) { note(`shared ${type} create`, r); return null; }
      const id = r.body.data._id; ids[type] = id;
      const l = await sv.get(`/shared/${type}`);
      if (!rowsOf(l.body).some((x) => x._id === id)) fails.push(`shared ${type} missing in list`);
      const u = await sv.put(`/shared/${type}/${id}`, { ...body, ...edit });
      if (u.status !== 200) note(`shared ${type} update`, u);
      return id;
    };
    await shared('state', { name: `SvState-${company}`, code: 'DL', circle: 'NORTH' }, { circle: 'WEST' });
    await shared('city', { name: `SvCity-${company}`, state: `SvState-${company}` }, {});
    await shared('brand', { name: `SvBrand-${company}` }, {});
    await shared('product', { name: `SvProduct-${company}` }, {});
    await shared('hsn', { hsnCode: '85171299', description: 'Parts', gstRate: 18 }, { gstRate: 12 });
    await shared('supplier', { name: `SvSupplier-${company}`, phone: '9876543299', state: 'Delhi', city: 'Delhi', address: 'x' }, { city: 'Noida' });
    // data added in Service must be visible in the Distributor
    const dl = (await d.get('/lookups')).body.data;
    const dst = rowsOf((await d.get('/masters/state?search=SvState')).body);
    if (!dst.some((x) => x.name === `SvState-${company}`)) fails.push('Distributor State Master does not show the state added in Service');
    for (const [k, n] of [['brands', `SvBrand-${company}`], ['cities', `SvCity-${company}`]]) {
      if (!(dl[k] || []).some((x) => x.name === n)) fails.push(`Distributor lookups.${k} does not show ${n} added in Service`);
    }
    const city = (dl.cities || []).find((x) => x.name === `SvCity-${company}`);
    if (city && city.state !== `SvState-${company}`) fails.push(`Distributor shows city under state "${city.state}"`);

    // Service-only masters (every type)
    for (const t of CRM_MASTER_TYPES) {
      const r = await sv.post(`/masters/${t}`, { name: `${t}-${company}`, brand: ids.brand, product: ids.product });
      if (r.status !== 201) { note(`crm master ${t} create`, r); continue; }
      const u = await sv.put(`/masters/${t}/${r.body.data._id}`, { name: `${t}-${company} edited` });
      if (u.status !== 200 || u.body.data.name !== `${t}-${company} edited`) note(`crm master ${t} update`, u);
      const l = await sv.get(`/masters/${t}`);
      if (!rowsOf(l.body).some((x) => x.name === `${t}-${company} edited`)) fails.push(`crm master ${t} edit not in list`);
    }
    // model, part
    const m = await sv.post('/models', { modelName: `Model ${company}`, brand: ids.brand, product: ids.product });
    if (m.status !== 201) note('model create', m);
    else {
      const u = await sv.put(`/models/${m.body.data._id}`, { modelName: `Model ${company} v2` });
      if (u.status !== 200) note('model update', u);
      const p = await sv.post('/parts', { partcode: `PC${company}1`, partName: 'Battery', brand: ids.brand, product: ids.product, models: [m.body.data._id], price: 100 });
      if (p.status !== 201) note('part create', p);
      else {
        const pu = await sv.put(`/parts/${p.body.data._id}`, { partName: 'Battery 2' });
        if (pu.status !== 200) note('part update', pu);
        const pl = await sv.get('/parts');
        if (!rowsOf(pl.body).some((x) => x.partName === 'Battery 2')) fails.push('part edit not in list');
      }
    }
    // ASP location + login, then engineer under it
    const asp = await sv.post('/shared/location', { name: `ASP ${company}`, locationType: 'ASP', state: `SvState-${company}`, city: `SvCity-${company}`, address: 'x', loginId: `ASP${company}01`, password: 'Password@123', phone: '9876543298', email: `asp.${company.toLowerCase()}@test.local` });
    if (asp.status !== 201) note('ASP location create', asp);
    else {
      const eng = await sv.post('/users', { loginId: `ENG${company}01`, displayName: 'Eng One', password: 'Password@123', userType: 'Engineer', location: asp.body.data._id });
      if (eng.status !== 201) note('engineer create', eng);
      else {
        const eu = await sv.put(`/users/${eng.body.data._id}`, { displayName: 'Eng One Edited' });
        if (eu.status !== 200) note('engineer update', eu);
        const li = await request(app).post('/api/auth/login').send({ email: `ENG${company}01`, password: 'Password@123' });
        if (li.status !== 200) note('engineer sign-in', li);
      }
      const dl2 = (await d.get('/locations')).body;
      if (!rowsOf(dl2).some((x) => x.name === `ASP ${company}`)) fails.push('ASP location added in Service is not in the Distributor Location Master');
    }
    assert.deepEqual(fails, [], `\n${company} Service problems:\n - ${fails.join('\n - ')}`);
  });
}
