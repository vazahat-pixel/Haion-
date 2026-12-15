/** Turns a submitted form into the data of a generic entity (entities.config.js): checks every field and stores ref labels. */
import mongoose from 'mongoose';
import { DmsEntity } from '../models/entity.model.js';
import { DmsLocation, DmsProduct, DmsProfile, DmsMaster } from '../models/master.models.js';
import { DmsError, round2 } from './core.service.js';

const isId = (v) => mongoose.isValidObjectId(v);

/* ───────── ref label resolution ───────── */
export async function refLabel(kind, id) {
  if (!isId(id)) return null;
  switch (kind) {
    case 'location': { const l = await DmsLocation.findById(id).select('name city').lean(); return l && `${l.name}, ${l.city}`; }
    case 'product': { const p = await DmsProduct.findById(id).select('name productCode').lean(); return p && `${p.name} | ${p.productCode}`; }
    case 'profile': { const p = await DmsProfile.findById(id).select('displayName loginId').lean(); return p && `${p.displayName} (${p.loginId})`; }
    case 'state': case 'city': { const m = await DmsMaster.findOne({ _id: id, type: kind }).select('name').lean(); return m?.name || null; }
    default: {
      const e = await DmsEntity.findOne({ _id: id, type: kind }).select('docNo data').lean();
      if (!e) return null;
      const d = e.data || {};
      if (kind === 'employee') return `${d.name} (${e.docNo})`;
      if (kind === 'lead') return `${e.docNo} - ${d.partyName}`;
      if (kind === 'leavetype') return d.typeOfLeave;
      if (kind === 'beat') return `${d.date} ${d.task} ${d.area}`;
      return d.name || e.docNo;
    }
  }
}

/* ───────── validation / build ───────── */
export async function buildData(cfg, body, { partial } = {}) {
  const data = {};
  const errors = {};
  let status;
  for (const fd of cfg.fields) {
    if (cfg.computed && ['duration', 'amount'].includes(fd.n)) continue;
    let v = body[fd.n];
    if (v === undefined && partial) continue;
    if (typeof v === 'string') v = v.trim();
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
    if (empty) {
      if (fd.req) errors[fd.n] = ['Required'];
      else if (fd.def !== undefined && fd.n !== 'status') data[fd.n] = fd.def;
      else if (fd.n === 'status' && fd.def) status = fd.def;
      continue;
    }
    switch (fd.t) {
      case 'number': {
        const n = Number(v);
        if (!Number.isFinite(n)) errors[fd.n] = ['Must be a number'];
        else if (fd.min !== undefined && n < fd.min) errors[fd.n] = [`Must be at least ${fd.min}`];
        else data[fd.n] = n;
        break;
      }
      case 'date':
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) errors[fd.n] = ['Invalid date'];
        else data[fd.n] = v;
        break;
      case 'email':
        if (!/^\S+@\S+\.\S+$/.test(v)) errors[fd.n] = ['Invalid email'];
        else data[fd.n] = v;
        break;
      case 'tel':
        if (!/^\d{10}$/.test(v)) errors[fd.n] = ['Must be 10 digits'];
        else data[fd.n] = v;
        break;
      case 'url':
        if (!/^https?:\/\/\S+$/i.test(v)) errors[fd.n] = ['Must be a http(s) URL'];
        else data[fd.n] = v;
        break;
      case 'file': // path returned by POST /entities/upload
        // an uploaded file, or (older records / seed) a link to a document
        if (!/^\/uploads\/[A-Za-z0-9._-]+$/.test(v) && !/^https?:\/\/\S+$/i.test(v)) errors[fd.n] = ['Upload the file again'];
        else data[fd.n] = v;
        break;
      case 'multiselect': {
        const vals = (Array.isArray(v) ? v : [v]).map(String);
        if (vals.some((x) => !fd.opts.includes(x))) errors[fd.n] = ['Invalid choice'];
        else data[fd.n] = vals;
        break;
      }
      case 'select':
        if (!fd.opts.includes(v) && !(fd.legacy || []).includes(v)) errors[fd.n] = ['Invalid choice'];
        else if (fd.n === 'status') status = v;
        else data[fd.n] = v;
        break;
      case 'ref': {
        const label = await refLabel(fd.ref, v);
        if (!label) errors[fd.n] = ['Not found'];
        else { data[fd.n] = String(v); data[`${fd.n}_label`] = label; }
        break;
      }
      case 'multiref': {
        const ids = (Array.isArray(v) ? v : [v]).filter(isId);
        const labels = (await Promise.all(ids.map((i) => refLabel(fd.ref, i)))).filter(Boolean);
        if (labels.length !== ids.length) errors[fd.n] = ['Contains an unknown item'];
        else { data[fd.n] = ids; data[`${fd.n}_label`] = labels.join(', '); }
        break;
      }
      case 'lines': {
        if (!Array.isArray(v) || !v.length) { errors[fd.n] = ['Add at least one item']; break; }
        const out = [];
        for (const [i, l] of v.entries()) {
          const p = isId(l.product) ? await DmsProduct.findById(l.product).select('name productCode').lean() : null;
          const qty = Number(l.qty); const price = Number(l.price); const disc = Number(l.discountPerUnit || 0);
          const taxPer = Number(l.taxPer || 0); // quote lines: Tax Type / Tax % as in the reference
          if (!p || !(qty > 0) || !(price >= 0) || disc < 0 || disc > price || !(taxPer >= 0 && taxPer <= 100)) { errors[fd.n] = [`Item ${i + 1} is invalid`]; break; }
          const value = round2(qty * (price - disc));
          const taxAmt = round2((value * taxPer) / 100);
          out.push({
            product: String(p._id), productName: `${p.name} | ${p.productCode}`, qty, price, discountPerUnit: disc, value,
            ...(l.taxType || taxPer ? { taxType: String(l.taxType || '').slice(0, 60), taxPer, taxAmt } : {}), total: round2(value + taxAmt),
          });
        }
        data[fd.n] = out;
        break;
      }
      case 'grid': { // a table of simple rows (claim travel lines, target products); fd.cols describes the columns
        if (!Array.isArray(v)) { errors[fd.n] = ['Invalid rows']; break; }
        const out = [];
        for (const [i, row] of v.entries()) {
          const r = {};
          for (const c of fd.cols) {
            let x = row?.[c.n];
            if (typeof x === 'string') x = x.trim();
            if (x === undefined || x === null || x === '') { if (c.req) { errors[fd.n] = [`Row ${i + 1}: ${c.l} is required`]; } continue; }
            if (c.t === 'number') { x = Number(x); if (!Number.isFinite(x) || x < 0) { errors[fd.n] = [`Row ${i + 1}: ${c.l} must be a number`]; continue; } }
            else if (c.t === 'date') { if (!/^\d{4}-\d{2}-\d{2}$/.test(x)) { errors[fd.n] = [`Row ${i + 1}: ${c.l} is not a date`]; continue; } }
            else if (c.t === 'select') { if (!c.opts.includes(x)) { errors[fd.n] = [`Row ${i + 1}: ${c.l} is not valid`]; continue; } }
            else if (c.t === 'product') {
              const p = isId(x) ? await DmsProduct.findById(x).select('name productCode').lean() : null;
              if (!p) { errors[fd.n] = [`Row ${i + 1}: ${c.l} not found`]; continue; }
              r[`${c.n}_label`] = `${p.name} | ${p.productCode}`; x = String(p._id);
            } else x = String(x).slice(0, 300);
            r[c.n] = x;
          }
          if (Object.keys(r).length) out.push(r);
        }
        if (fd.req && !out.length) errors[fd.n] = ['Add at least one row'];
        data[fd.n] = out;
        if (fd.sumTo) data[fd.sumTo] = round2((data[fd.sumTo] || 0) + out.reduce((n, r) => n + (Number(r[fd.sumCol]) || 0), 0));
        break;
      }
      default: {
        const text = fd.up ? String(v).toUpperCase().replace(/\s+/g, '') : String(v);
        if (fd.re && !new RegExp(fd.re).test(text)) errors[fd.n] = [fd.hint || 'Invalid value'];
        else data[fd.n] = text;
      }
    }
  }
  if (cfg.validate?.startsWith('dateRange') && !Object.keys(errors).length) {
    const [, a, b] = cfg.validate.split(':');
    if (data[a] && data[b] && data[b] < data[a]) errors[b] = ['Must not be before the start date'];
  }
  if (Object.keys(errors).length) throw new DmsError('Please correct the highlighted fields', 422, errors);
  return { data, status };
}
