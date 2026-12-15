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

/** Zone of every Indian state; the zone set in the State Master wins. */
const DEFAULT_ZONES = {
  NORTH: ['Chandigarh', 'Delhi', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir', 'Ladakh', 'Punjab', 'Rajasthan', 'Uttar Pradesh', 'Uttarakhand'],
  SOUTH: ['Andhra Pradesh', 'Karnataka', 'Kerala', 'Lakshadweep', 'Puducherry', 'Tamil Nadu', 'Telangana'],
  EAST: ['Andaman and Nicobar Islands', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Jharkhand', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Sikkim', 'Tripura', 'West Bengal'],
  WEST: ['Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Goa', 'Gujarat', 'Madhya Pradesh', 'Maharashtra'],
};
/** Map: state name → EAST | WEST | NORTH | SOUTH ('' when a state of the master has no zone). */
export async function stateZones() {
  const out = new Map(Object.entries(DEFAULT_ZONES).flatMap(([zone, names]) => names.map((n) => [n, zone])));
  const known = new Map([...out.keys()].map((n) => [key(n), n]));
  for (const s of await DmsMaster.find({ type: 'state', status: 'Active' }).select('name attrs').lean()) {
    const name = known.get(key(s.name)) || s.name;
    const zone = [s.attrs?.zone, s.attrs?.circle].map((z) => String(z || '').toUpperCase()).find((z) => DEFAULT_ZONES[z]);
    if (zone || !out.has(name)) out.set(name, zone || '');
  }
  return out;
}

const exactly = (names) => names.map((n) => new RegExp(`^${String(n).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'));
/** Mongo filter for the locations inside an area. The zone of a location without a Region comes from its state. */
export async function areaFilter({ regions = [], states = [], cities = [] } = {}) {
  if (states.length) return { state: { $in: exactly(states) }, ...(cities.length ? { city: { $in: exactly(cities) } } : {}) };
  if (!regions.length) return {};
  const inZone = [...await stateZones()].filter(([, z]) => regions.includes(z)).map(([n]) => n);
  return { $or: [{ region: { $in: regions } }, { region: { $in: ['', null] }, state: { $in: exactly(inZone) } }] };
}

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
