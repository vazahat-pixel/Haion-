/**
 * Platform records (main database only — never per company):
 *  - PlatformCompany: the companies the Super Admin manages (HAION is the default one).
 *  - PlatformLogin:   Login ID → company, so a single sign-in page finds the right company
 *                     and no Login ID can exist in two companies.
 *  - PlatformSuperAdmin: Super Admin accounts (separate from ERP users), used at /super/login.
 */
import mongoose from 'mongoose';
import { env } from '../config/env.js';

const { Schema } = mongoose;

const companySchema = new Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, required: true, trim: true },
  dbName: { type: String, required: true, unique: true },
  isDefault: { type: Boolean, default: false },
  status: { type: String, enum: ['Active', 'Suspended'], default: 'Active' },
  modules: { dms: { type: Boolean, default: true }, service: { type: Boolean, default: true } },
  adminLoginId: { type: String, uppercase: true, trim: true },
  address: String,
  gstNo: String,
  phone: String,
  email: String,
  createdBy: String,
}, { timestamps: true, collection: 'platform_companies' });
export const PlatformCompany = mongoose.models.PlatformCompany || mongoose.model('PlatformCompany', companySchema);

const loginSchema = new Schema({
  loginId: { type: String, required: true, unique: true, uppercase: true, trim: true },
  company: { type: String, required: true, uppercase: true, index: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true },
}, { timestamps: true, collection: 'platform_logins' });
export const PlatformLogin = mongoose.models.PlatformLogin || mongoose.model('PlatformLogin', loginSchema);

const superAdminSchema = new Schema({
  loginId: { type: String, required: true, unique: true, uppercase: true, trim: true },
  name: { type: String, default: 'Super Admin' },
  password: { type: String, required: true, select: false },
  isActive: { type: Boolean, default: true },
  failedAttempts: { type: Number, default: 0 },
  lockedUntil: Date,
  lastLoginAt: Date,
}, { timestamps: true, collection: 'platform_super_admins' });
export const PlatformSuperAdmin = mongoose.models.PlatformSuperAdmin || mongoose.model('PlatformSuperAdmin', superAdminSchema);

export const DEFAULT_COMPANY_CODE = 'HAION';
export const companyDbName = (code) => `${env.mongodbDbName}_co_${String(code).toLowerCase()}`;

/* ───────── company cache (status / modules change rarely) ───────── */
let cache = { at: 0, byCode: new Map() };
export function clearCompanyCache() { cache = { at: 0, byCode: new Map() }; }

let defaultReady = null;
/** Creates the HAION company record (pointing at the main database) the first time it is needed. */
export function ensureDefaultCompany() {
  if (!defaultReady) {
    defaultReady = (async () => {
      let c = await PlatformCompany.findOne({ isDefault: true }).lean();
      if (!c) {
        c = (await PlatformCompany.create({ code: DEFAULT_COMPANY_CODE, name: 'Haion', dbName: env.mongodbDbName, isDefault: true, createdBy: 'system' })).toObject();
      }
      await backfillDefaultLogins();
      return c;
    })().catch((e) => { defaultReady = null; throw e; });
  }
  return defaultReady;
}

/** Existing HAION Distributor / Service users get their Login ID registered (no data is changed). */
async function backfillDefaultLogins() {
  const db = mongoose.connection.db;
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
  const rows = [];
  for (const col of ['dms_profiles', 'crm_user_profiles']) {
    if (!names.includes(col)) continue;
    rows.push(...await db.collection(col).find({}, { projection: { loginId: 1, user: 1 } }).toArray());
  }
  if (!rows.length) return;
  const ops = rows.filter((r) => r.loginId).map((r) => ({
    updateOne: { filter: { loginId: String(r.loginId).toUpperCase() }, update: { $setOnInsert: { loginId: String(r.loginId).toUpperCase(), company: DEFAULT_COMPANY_CODE, user: r.user } }, upsert: true },
  }));
  if (ops.length) await PlatformLogin.bulkWrite(ops, { ordered: false }).catch(() => {});
}

export async function getCompany(code) {
  await ensureDefaultCompany();
  if (Date.now() - cache.at > 30_000) cache = { at: Date.now(), byCode: new Map() };
  const key = String(code || DEFAULT_COMPANY_CODE).toUpperCase();
  if (!cache.byCode.has(key)) cache.byCode.set(key, await PlatformCompany.findOne({ code: key }).lean());
  return cache.byCode.get(key);
}
