/**
 * Keeps Login IDs unique across companies: a profile can only take a Login ID that is free or already
 * belongs to the same company, and every saved profile is recorded in the platform login registry.
 */
import { currentCompany } from './tenant.js';
import { PlatformLogin, DEFAULT_COMPANY_CODE } from './models.js';

export function loginIdGuard(schema, makeError) {
  schema.pre('save', async function guard() {
    if (!this.isNew && !this.isModified('loginId')) return;
    const company = currentCompany()?.code || DEFAULT_COMPANY_CODE;
    const hit = await PlatformLogin.findOne({ loginId: String(this.loginId).toUpperCase() }).lean();
    if (hit && hit.company !== company) throw makeError(`Login ID ${this.loginId} is already in use. Choose another Login ID.`);
  });
  schema.post('save', async (doc) => {
    const company = currentCompany()?.code || DEFAULT_COMPANY_CODE;
    await PlatformLogin.updateOne(
      { loginId: String(doc.loginId).toUpperCase() },
      { $set: { company, user: doc.user } },
      { upsert: true },
    );
  });
}

/** True when the Login ID already belongs to another company (check before creating the User record). */
export async function loginIdTaken(loginId) {
  const company = currentCompany()?.code || DEFAULT_COMPANY_CODE;
  const hit = await PlatformLogin.findOne({ loginId: String(loginId).toUpperCase().trim() }).lean();
  return Boolean(hit && hit.company !== company);
}
