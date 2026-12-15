/**
 * Takes the screenshots for the client guide by working through the real flows on the LOCAL demo data.
 *   node docs/guide/capture-client-guide.mjs [super] [dms] [dmslists] [service] [servicelists]
 * Needs: local app on http://localhost:5273 with both demo seeds and the local Super Admin.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { chromium } = createRequire(path.join(root, 'frontend/package.json'))('@playwright/test');
const BASE = process.env.GUIDE_BASE_URL || 'http://localhost:5273';
if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) throw new Error('Local demo only');
const OUT = path.join(here, 'img', 'client');
fs.mkdirSync(OUT, { recursive: true });
const STATE = path.join(process.env.TEMP || here, 'guide-state.json');
const ctx = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const save = () => fs.writeFileSync(STATE, JSON.stringify(ctx));
const want = process.argv.slice(2);
const DEMO = 'DmsDemo@123';
const D = '/distributor'; const S = '/distributor/service';
const problems = [];

async function session(loginPath, id, pw, fn) {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage', '--disable-gpu', '--disable-extensions'] });
  const page = await (await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage();
  page.setDefaultTimeout(45_000);
  page.on('pageerror', (e) => problems.push(`${id}: ${page.url()} ${e.message}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) problems.push(`${id}: ${r.status()} ${r.url()}`); });
  try {
    await page.goto(loginPath, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    await page.getByLabel('USER ID').fill(id);
    await page.getByLabel('PASSWORD').fill(pw);
    await page.getByRole('button', { name: 'Sign In', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.endsWith('/login'), { waitUntil: 'commit', timeout: 60_000 });
    await page.locator('.dms-side').waitFor();
    await fn(page);
  } catch (e) {
    problems.push(`${id}: ${e.message.split('\n').slice(0, 3).join(' ')} @ ${page.url()}`);
    await page.screenshot({ path: path.join(process.env.TEMP || here, `fail-${id.replace(/\W/g, '')}.png`) }).catch(() => {});
  } finally { save(); await browser.close(); }
}
const settle = async (page) => { await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {}); await page.waitForTimeout(700); };
const open = async (page, url) => { await page.goto(url, { waitUntil: 'domcontentloaded' }); await settle(page); };
const shot = async (page, name) => { await settle(page); await page.screenshot({ path: path.join(OUT, `${name}.jpg`), type: 'jpeg', quality: 86 }); console.log('shot', name); };
const lists = async (page, rows) => { for (const [url, name] of rows) { try { await open(page, url); await shot(page, name); } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); } } };
const box = (page, label) => page.locator('.dms-form > div', { has: page.locator('label', { hasText: new RegExp(`^${label}`) }) });
const fill = (page, label, v) => box(page, label).locator('input,textarea').first().fill(v);
const sel = (page, label, o = { index: 1 }) => box(page, label).locator('select').first().selectOption(o);
const byText = async (select, text) => {
  const v = await select.evaluate((el, t) => [...el.options].find((x) => x.text.includes(t))?.value, text);
  if (!v) throw new Error(`no option "${text}"`);
  await select.selectOption(v);
};
const on = (k) => !want.length || want.includes(k);

if (on('super')) {
  await session('/super/login', 'SUPERADMIN', 'Super@Demo123', async (page) => {
    await page.getByRole('heading', { name: 'Companies' }).waitFor();
    if (!(await page.locator('tr', { hasText: 'SHREE' }).count())) {
      await page.getByRole('button', { name: 'New Company' }).click();
      await page.getByLabel('Company Name').fill('Shree Traders');
      await page.getByLabel('Company Code').fill('SHREE');
      await page.getByLabel('Phone').fill('9000012345');
      await page.getByLabel('Email').fill('office@shreetraders.example');
      await page.getByLabel('Address').fill('Sector 62, Noida');
      await page.getByRole('textbox', { name: /^Admin Name/ }).fill('Shree Admin');
      await page.getByRole('textbox', { name: /^Admin Login ID/ }).fill('SHREEADMIN');
      await page.getByRole('textbox', { name: /^Admin Password/ }).fill('Shree@12345');
      await shot(page, 'super-new-company');
      await page.getByRole('button', { name: 'Create Company' }).click();
      await page.locator('.dms-alert.ok').waitFor({ timeout: 90_000 });
    }
    await open(page, '/super');
    await shot(page, 'super-companies');
    await page.locator('tr', { hasText: 'SHREE' }).getByRole('link', { name: 'View details' }).click();
    await page.getByText('Distributor roles').waitFor();
    await page.getByRole('button', { name: 'Add Location' }).click();
    await page.getByLabel(/^Name\b/).fill('Shree Traders Head Office');
    await page.getByLabel('Location Type').selectOption('Head Office');
    await page.getByLabel(/^State\b/).first().selectOption('Uttar Pradesh');
    await page.getByLabel('City').fill('Noida');
    await page.getByLabel('Address').fill('Sector 62, Noida');
    await shot(page, 'super-add-location');
    await page.getByRole('button', { name: 'Save' }).click();
    await page.locator('.dms-alert.ok').waitFor();
    await page.getByRole('button', { name: 'Add User' }).click();
    await page.getByLabel(/^Name\b/).fill('Ravi Kumar');
    await page.getByLabel('Role').selectOption('Location User');
    await page.getByLabel(/^Location( \*)?$/).selectOption({ index: 1 });
    await page.getByLabel('Mobile No.').fill('9000012346');
    await page.getByLabel('Email').fill('ravi@shreetraders.example');
    await page.getByLabel('Password').fill('Ravi@12345');
    await shot(page, 'super-add-user');
    await page.getByRole('button', { name: 'Cancel' }).click();
  });
}

if (on('dms')) {
  await session(`${D}/login`, 'kma@demo.haion.local', DEMO, async (page) => {
    await shot(page, 'dms-dealer-home');
    await open(page, `${D}/purchase/po/new`);
    await byText(box(page, 'Purhase Order From').locator('select'), 'Krishna Mobiles');
    await page.getByRole('button', { name: 'Use parent location' }).click();
    await byText(page.getByLabel('Product row 1'), 'CH-20W');
    await page.getByLabel('Qty row 1').fill('5');
    await page.getByLabel('Price row 1').fill('540');
    await page.waitForTimeout(800);
    await shot(page, 'dms-po-form');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.waitForURL(/\/purchase\/po$/);
    await settle(page);
    ctx.poNo = (await page.locator('.dms-table tbody tr').first().innerText()).match(/\b[A-Z0-9]+PO\d+\b/)?.[0];
    if (!ctx.poNo) throw new Error('PO number not found in the list');
    await shot(page, 'dms-po-list');
  });
  await session(`${D}/login`, 'agra@demo.haion.local', DEMO, async (page) => {
    await open(page, `${D}/purchase/po-approval`);
    await page.getByLabel('Search').fill(ctx.poNo);
    await page.locator('.dms-table tbody tr', { hasText: ctx.poNo }).locator('a[href*="/approve"]').click();
    await box(page, 'Remark').locator('textarea').fill('Approved, stock available');
    await box(page, 'Remark').scrollIntoViewIfNeeded();
    await shot(page, 'dms-po-approve');
    await page.getByRole('button', { name: 'Update', exact: true }).click();
    await page.waitForURL(/po-approval/);
    await open(page, `${D}/invoicing/corporate`);
    await page.getByLabel('Search').fill(ctx.poNo);
    await shot(page, 'dms-corporate-queue');
    await page.locator('.dms-table tbody tr', { hasText: ctx.poNo }).getByRole('link', { name: 'Process' }).click();
    await shot(page, 'dms-invoice');
    await page.getByRole('button', { name: 'Process' }).click();
    await page.waitForURL(/\/distributor\/doc\/[a-f0-9]{24}$/);
    ctx.inv = page.url().split('/').pop();
    await open(page, `${D}/doc/${ctx.inv}/dispatch`);
    await byText(box(page, 'Logistic Name').locator('select'), 'DTDC');
    await fill(page, 'Docket No.', 'D45213890'); await fill(page, 'Logistic Person', 'Suresh');
    await sel(page, 'Transportation Mode', 'By Road'); await fill(page, 'Contact No.', '9000000999');
    await fill(page, 'Carrier No.', 'UP80AB1234'); await fill(page, 'Remark', 'Sent by road');
    await shot(page, 'dms-dispatch');
    await page.getByRole('button', { name: 'Update', exact: true }).click();
    await page.waitForURL(/logistic\/dispatch/);
  });
  await session(`${D}/login`, 'kma@demo.haion.local', DEMO, async (page) => {
    await open(page, `${D}/receive/location`);
    await shot(page, 'dms-receive-list');
    await open(page, `${D}/doc/${ctx.inv}/receive`);
    await page.locator('textarea').last().fill('All pieces received in good condition');
    await shot(page, 'dms-receive');
    await page.getByRole('button', { name: 'Receive', exact: true }).click();
    await page.waitForURL(/receive\/location/);
    await open(page, `${D}/payment/receive/new`);
    const from = box(page, 'From Location').locator('select'); if (await from.count()) await byText(from, 'Krishna');
    await page.waitForTimeout(500);
    const to = box(page, 'To Location').locator('select'); if (await to.count() && !(await to.inputValue())) await byText(to, 'Agra').catch(() => to.selectOption({ index: 1 }));
    await sel(page, 'Payment Mode', 'BANK'); await fill(page, 'Bank Name', 'HDFC Bank'); await fill(page, 'Transaction Id', 'UTR2612140087');
    await fill(page, 'Receiving Amount', '2700'); await fill(page, 'Remark', `Payment for ${ctx.poNo}`);
    await shot(page, 'dms-payment');
    await page.getByRole('button', { name: /^(Save|Submit|Process)$/ }).first().click();
    await page.waitForURL(/\/payment\/receive$/);
  });
  await session(`${D}/login`, 'agra@demo.haion.local', DEMO, async (page) => {
    await open(page, `${D}/payment/approval`);
    await shot(page, 'dms-payment-approval');
    await page.locator('.dms-table tbody a[href*="/approve"]').first().click();
    await settle(page);
    await page.getByPlaceholder(/\d/).first().fill('2700').catch(() => {});
    await shot(page, 'dms-payment-approve');
    await open(page, `${D}/reports/party-ledger`);
    const go = page.getByRole('button', { name: 'GO', exact: true }); if (await go.count()) await go.click();
    await shot(page, 'dms-ledger');
  });
}

if (on('dmslists')) {
  await session(`${D}/login`, 'dms.admin@demo.haion.local', DEMO, async (page) => {
    await shot(page, 'dms-home');
    await lists(page, [
      [`${D}/masters/locations`, 'dms-locations'], [`${D}/masters/products`, 'dms-products'], [`${D}/masters/prices`, 'dms-prices'], [`${D}/masters/users`, 'dms-users'],
      [`${D}/masters/city`, 'dms-city'], [`${D}/new/RETAIL_CUSTOMER`, 'dms-retail'], [`${D}/new/PRN`, 'dms-return'], [`${D}/new/STN`, 'dms-stn'], [`${D}/purchase/vendor`, 'dms-vendor-po'],
      [`${D}/e/lead`, 'dms-leads'], [`${D}/sf/beat-scheduler`, 'dms-beat'], [`${D}/e/employee`, 'dms-employees'], [`${D}/e/salary`, 'dms-salary'],
      [`${D}/reports/inventory`, 'dms-inventory'], [`${D}/dashboard/sale`, 'dms-sale-dashboard'], [`${D}/invoicing/serial-track`, 'dms-serial'],
    ]);
    await open(page, `${D}/masters/users`);
    const href = await page.locator('a[href*="/permission"]').nth(2).getAttribute('href').catch(() => null);
    if (href) { await open(page, href); await shot(page, 'dms-permission'); } else problems.push('no permission link');
  });
}

if (on('service')) {
  await session(`${S}/login`, 'ANJU', DEMO, async (page) => {
    await shot(page, 'svc-cc-home');
    await open(page, `${S}/call-booking`);
    await page.getByLabel('Mobile Number').fill('9123456780');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByRole('button', { name: 'New Complaint' }).click();
    await sel(page, 'Customer Category'); await fill(page, 'Pincode', '201002'); await fill(page, 'Customer Name', 'Rajesh Sharma'); await page.waitForTimeout(500);
    await sel(page, 'State'); await page.waitForTimeout(300); await sel(page, 'City');
    await fill(page, 'Contact No', '9123456780'); await fill(page, 'Address', '12, Gandhi Nagar');
    await sel(page, 'Assign Location', { label: 'TEST SERVICE (PY0003)' });
    await shot(page, 'svc-booking-customer');
    await sel(page, 'Product'); await sel(page, 'Brand'); await page.waitForTimeout(300); await sel(page, 'Model');
    await fill(page, 'Bill Purchase Date', '2026-10-01'); await sel(page, 'Call Type'); await sel(page, 'Call source', { index: 4 }); await sel(page, 'Service Type', { index: 2 });
    await page.waitForTimeout(400); await sel(page, 'VOC');
    await box(page, 'Bill Purchase Date').scrollIntoViewIfNeeded();
    await shot(page, 'svc-booking-product');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('heading', { name: 'Complaint Details' }).waitFor();
    ctx.job = page.url().split('/').pop();
  });
  await session(`${S}/login`, 'PY0003', DEMO, async (page) => {
    const away = (k) => page.waitForURL((u) => !u.pathname.includes(`/jobs/${k}/`));
    await open(page, `${S}/jobs/asp`); await shot(page, 'svc-asp-jobs');
    await open(page, `${S}/jobs/ack/${ctx.job}`);
    await page.locator('select').first().selectOption('Accepted'); await shot(page, 'svc-ack');
    await page.getByRole('button', { name: 'Update' }).click(); await away('ack');
    await open(page, `${S}/jobs/assign/${ctx.job}`);
    await page.locator('.dms-form select').first().selectOption({ index: 1 });
    await page.locator('.dms-form select').first().scrollIntoViewIfNeeded(); await shot(page, 'svc-assign');
    await page.getByRole('button', { name: 'Update' }).click(); await away('assign');
    await open(page, `${S}/jobs/repair/${ctx.job}`);
    await page.locator('.dms-form select').first().selectOption('Repair Done');
    await sel(page, 'Close Type', 'Nothing');
    const row = page.locator('.dms-table tbody tr').first();
    await row.locator('select').nth(0).selectOption({ index: 1 }); await row.locator('select').nth(1).selectOption({ index: 1 });
    await box(page, 'Close Type').scrollIntoViewIfNeeded(); await shot(page, 'svc-repair');
    await page.getByRole('button', { name: 'Save', exact: true }).click(); await away('repair');
    await open(page, `${S}/jobs/handover/${ctx.job}`);
    await fill(page, 'Confirm By', 'Rajesh Sharma'); await fill(page, 'Contact No', '9123456780'); await fill(page, 'Remark', 'Working fine'); await sel(page, 'Service Rating', { index: 5 });
    await box(page, 'Confirm By').scrollIntoViewIfNeeded(); await shot(page, 'svc-handover');
    await page.getByRole('button', { name: 'Confirm' }).click(); await away('handover');
    await open(page, `${S}/jobs/view/${ctx.job}`); await shot(page, 'svc-job-view');
    await open(page, `${S}/print/job/${ctx.job}`); await shot(page, 'svc-jobsheet');
    await open(page, `${S}/eng-issue`); const v = page.getByRole('button', { name: 'View', exact: true }).first();
    if (await v.count()) { await v.click(); await shot(page, 'check-view-button'); }
  });
}

if (on('servicelists')) {
  await session(`${S}/login`, 'PY0003', DEMO, async (page) => {
    await lists(page, [[`${S}/pna-bucket`, 'svc-pna'], [`${S}/po/new`, 'svc-msl-po'], [`${S}/stock-in`, 'svc-stock-in'], [`${S}/eng-issue/new`, 'svc-eng-issue'], [`${S}/faulty-bin`, 'svc-faulty'], [`${S}/payments`, 'svc-payments'], [`${S}/expenses`, 'svc-expenses'], [`${S}/accounts`, 'svc-accounts']]);
  });
  await session(`${S}/login`, 'CWH47', DEMO, async (page) => {
    await lists(page, [[`${S}/wh/po`, 'svc-wh-po'], [`${S}/vendor-po/new`, 'svc-wh-vendor-po'], [`${S}/grn/receive`, 'svc-grn'], [`${S}/dispatches`, 'svc-dispatches']]);
    await open(page, `${S}/wh/po`);
    const b = page.getByRole('button', { name: 'Dispatch', exact: true }).first();
    if (await b.count()) { await b.click(); await shot(page, 'svc-wh-dispatch'); }
  });
  await session(`${S}/login`, 'ANJU', DEMO, async (page) => { await lists(page, [[`${S}/jobs/happy`, 'svc-happy'], [`${S}/jobs/call-status`, 'svc-call-status'], [`${S}/find-asp`, 'svc-find-asp']]); });
  await session(`${S}/login`, 'CRMADMIN', DEMO, async (page) => {
    await shot(page, 'svc-admin-home');
    await lists(page, [[`${S}/masters/model`, 'svc-model'], [`${S}/masters/location`, 'svc-location'], [`${S}/masters/claimRate`, 'svc-claim-rate'], [`${S}/masters/city`, 'svc-city'], [`${S}/claims/generate/Labour`, 'svc-claim-generate'], [`${S}/claims/approval`, 'svc-claim-approval'], [`${S}/jobs/request-approval`, 'svc-request-approval'], [`${S}/dash/asp-tat`, 'svc-tat']]);
  });
}
console.log(problems.length ? `\nPROBLEMS\n- ${problems.join('\n- ')}` : '\nno problems');
