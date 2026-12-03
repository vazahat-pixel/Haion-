/* Super Admin API client (its own token, separate from ERP / panel sessions). */
import { env } from '@/config/env';

const KEY = 'super:auth';
const base = () => `${env.apiBaseUrl.replace(/\/$/, '')}/platform`;
export const getAuth = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const setAuth = (v) => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch { /* private mode */ } };

export async function call(path, { method = 'GET', body } = {}) {
  const auth = getAuth();
  const r = await fetch(`${base()}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...(auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/auth/login') { setAuth(null); window.location.assign('/super/login'); }
  if (!r.ok) { const e = new Error(j.message || 'Request failed'); e.errors = j.errors || {}; throw e; }
  return j;
}

