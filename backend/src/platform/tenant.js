/**
 * Company (tenant) switching for the Distributor (DMS) and Service CRM modules.
 *
 * Every company has its own MongoDB database. The default company (HAION) keeps using the main
 * database exactly as before, so its data and behaviour are unchanged. Other companies get
 * `<main db>_co_<code>`. A request runs inside `runWithCompany(company, …)`; every DMS/CRM model
 * created with `tenantModel()` then reads and writes that company's database only.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';

const als = new AsyncLocalStorage();
const schemas = new Map(); // model name → schema (registered on every company connection)

export const runWithCompany = (company, fn) => als.run({ company }, fn);
export const currentCompany = () => als.getStore()?.company || null;

/** Connection of the current company (the main connection for the default company or outside a request). */
export function tenantConnection(company = currentCompany()) {
  if (!company || company.isDefault || !company.dbName) return mongoose.connection;
  const conn = mongoose.connection.useDb(company.dbName, { useCache: true });
  if (!conn.__tenantReady) {
    for (const [name, schema] of schemas) if (!conn.models[name]) conn.model(name, schema);
    conn.__tenantReady = true;
  }
  return conn;
}

/** Model bound to the current company's database at call time (same API as a normal Mongoose model). */
export function tenantModel(name, schema) {
  schemas.set(name, schema);
  const base = mongoose.models[name] || mongoose.model(name, schema);
  const resolve = () => {
    const conn = tenantConnection();
    if (conn === mongoose.connection) return base;
    return conn.models[name] || conn.model(name, schema);
  };
  return new Proxy(function TenantModel() {}, {
    get(_t, prop) {
      const m = resolve();
      const v = m[prop];
      return typeof v === 'function' && prop !== 'prototype' ? v.bind(m) : v;
    },
    set(_t, prop, value) { resolve()[prop] = value; return true; },
    construct(_t, args) { const M = resolve(); return new M(...args); },
    has(_t, prop) { return prop in resolve(); },
  });
}

/** Builds the indexes of every company model in a company database (used when a company is created). */
export async function initCompanyDatabase(company) {
  const conn = tenantConnection(company);
  await Promise.all([...schemas.keys()].map((name) => conn.model(name).init()));
}
