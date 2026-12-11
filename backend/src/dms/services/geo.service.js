/**
 * City ↔ State link, shared by the Distributor and Service panels.
 * The Distributor stored the state's name (attrs.state), the Service panel stored its id (parent), so a city
 * added in one panel did not appear under its state in the other. Reads fill in whichever side is missing.
 */
import { DmsMaster } from '../models/master.models.js';

const key = (s) => String(s || '').trim().toLowerCase();

export const findState = async (name) => {
  if (!key(name)) return null;
  const states = await DmsMaster.find({ type: 'state' }).select('name').lean();
  return states.find((s) => key(s.name) === key(name)) || null;
};

/** Returns the cities with both `parent` ({ _id, name }) and `attrs.state` set when the state is known. */
export async function linkCities(cities) {
  const states = await DmsMaster.find({ type: 'state' }).select('name').lean();
  const byId = new Map(states.map((s) => [String(s._id), s]));
  const byName = new Map(states.map((s) => [key(s.name), s]));
  return cities.map((c) => {
    const st = byId.get(String(c.parent?._id || c.parent || '')) || byName.get(key(c.attrs?.state));
    if (!st) return c;
    return { ...c, parent: { _id: st._id, name: st.name }, attrs: { ...(c.attrs || {}), state: st.name } };
  });
}
