/**
 * Creates (or resets) the Super Admin account used at /super/login.
 *
 *   SUPER_ADMIN_PASSWORD='<strong password>' node scripts/platform-superadmin.js --login=SUPERADMIN [--name="Super Admin"]
 *
 * Uses backend/.env (MONGODB_URI / MONGODB_DB_NAME). Locally you may point MONGODB_URI / MONGODB_DB_NAME elsewhere.
 * The password is never printed and must have 8+ characters with upper case, lower case, a digit and a symbol.
 */
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from '../src/config/env.js';
import { PlatformSuperAdmin, ensureDefaultCompany } from '../src/platform/models.js';

const arg = (k) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').slice(k.length + 3);
const loginId = (arg('login') || 'SUPERADMIN').toUpperCase();
const name = arg('name') || 'Super Admin';
const password = process.env.SUPER_ADMIN_PASSWORD || '';

if (!/^[A-Z0-9]{3,30}$/.test(loginId)) { console.error('--login must be 3–30 letters/digits'); process.exit(1); }
if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)) {
  console.error('Set SUPER_ADMIN_PASSWORD: at least 8 characters with upper case, lower case, a digit and a symbol.');
  process.exit(1);
}

await mongoose.connect(env.mongodbUri, { dbName: env.mongodbDbName });
await ensureDefaultCompany();
const hash = await bcrypt.hash(password, 12);
const existing = await PlatformSuperAdmin.findOne({ loginId });
if (existing) {
  existing.password = hash; existing.name = name; existing.isActive = true; existing.failedAttempts = 0; existing.lockedUntil = undefined;
  await existing.save();
  console.log(`Super Admin ${loginId} password reset. Sign in at /super/login`);
} else {
  await PlatformSuperAdmin.create({ loginId, name, password: hash });
  console.log(`Super Admin ${loginId} created. Sign in at /super/login`);
}
await mongoose.disconnect();
