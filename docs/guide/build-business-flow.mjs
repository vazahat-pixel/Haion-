/**
 * Builds docs/HAION-Business-Flow.pdf. Route tables are read from the two sidebar files, so they match the app.
 *   node docs/guide/build-business-flow.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { chromium } = createRequire(path.join(root, 'frontend/package.json'))('@playwright/test');
const read = (p) => fs.readFileSync(path.join(root, 'frontend/src/distributor', p), 'utf8');

/* ── what each screen does ── */
const DMS_NOTE = {
  'Dashboard 1': 'Saal bhar ka overview', 'Dashboard 2': 'Mahine ka overview', 'Lead Dashboard': 'Lead status summary',
  Account: 'Bank / account details', 'Admin/Users': 'User banana, role aur page rights', 'Brand Master': 'Brand (Service ke saath common)',
  'City Master': 'City, State se judi (common)', 'Color Master': 'Product colour', 'Coupon Master': 'Discount coupon', 'Courier Master': 'Dispatch ke courier',
  'Customer Master': 'Retail customer', 'Location Master': 'HO, Branch, Dealer waghera (common)', 'Other Tax Master': 'Extra tax %', 'Parameter Master': 'System settings values',
  'Price Master': 'Location type ke hisaab se rate', 'Product Category': 'Category (Service mein "Product")', 'Product Delivery': 'Delivery time: city se city',
  'Product Image': 'Product ki photo', 'Product Master': 'Bikne wala product', 'Product Sub Category': 'Sub category', 'Scheme Master': 'Offer / scheme',
  'Serial No. Activation': 'Serial activation upload', Specification: 'Product specification', 'State Master': 'State (common)', 'Tax Master': 'HSN aur GST rate (common)', 'Vendor Master': 'Jisse maal kharidte hain (common)',
  'Beat Report': 'Sales visit report', Collection: 'Payment collection', Inventory: 'Stock report', 'Inventory Aging': 'Kitna purana stock', ISD: 'ISD / ISP sale', 'Party Ledger': 'Party ka hisaab (Dr/Cr)',
  'Party Master Report': 'Party list', Payment: 'Payment status', 'Price Drop': 'Price kam hone ka asar', 'Purchase Order': 'PO report', Return: 'Return report', 'Sale Report': 'Sale report',
  'Serial No. Activation Report': 'Activation report', 'Stock Ledger List': 'Har stock movement', 'Vendor Purchase': 'Vendor se kharid',
  'Update Dispatch': 'Courier, docket, e-way bill bharna', Corporate: 'Approved PO se invoice banana', 'Multiple Serial No. Track': 'Kai serial ek saath dhoondna', Retail: 'Retail bill (customer / location)',
  'Single Serial No. Track': 'Ek serial ka poora safar', 'STN Distribution': 'Kai location ko stock bhejna', 'Stock Transfer': 'Location se location stock', 'Stock Transfer Approval': 'Transfer approve / reject', 'Stock Transfer for Job work': 'Job work ke liye maal bhejna',
  'Local Purchase': 'Vendor se seedhi kharid', Opening: 'Shuruaati stock', PO: 'Upar wali location ko order', 'PO Approval': 'Supplier side order approve karti hai', Vendor: 'Vendor ko PO',
  'Customer Return': 'Customer ne maal lautaya', 'Purchase Return': '', 'Return Approval': 'Return approve / reject',
  'Account Adjustment': 'Credit / Debit entry', 'Payment Approval': 'Aaya payment approve', 'Payment Receive': 'Payment ki entry',
  'From Location': 'Bheja hua maal receive (OK / Damage / Missing)', 'Received from Jobwork': 'Job work se wapsi',
  'Beat Scheduler': 'Sales visit plan', 'Deviation Approval': 'Plan badalne ki manzoori', Lead: 'Sales lead', 'My Beat Plan': 'Apna visit plan', 'PJP Master': 'Permanent journey plan', Quote: 'Quotation', Target: 'Sales target',
  'Locationwise Expense': 'Location ka kharcha', 'Query Status': 'Sawal / shikayat', 'App Feedback': 'App se feedback', 'App Task': 'App task', 'App Track Location': 'Staff ki location', 'Attendance Report': 'Attendance', 'TA DA Approval': 'Travel allowance approve',
  Activities: 'Roz ka kaam', 'Application Approve': 'Application approve', Attendance: 'Attendance', 'Claim Approvals': 'Claim approve', Claims: 'Staff claim', 'Department Master': 'Department', 'Designation Master': 'Designation',
  'Employee Master': 'Employee record', 'Holidays Master': 'Chhuttiyan', 'Leave Approve': 'Leave approve', 'Leave Master': 'Leave types', 'My Teams': 'Apni team', Notice: 'Notice', Policies: 'Company policy', 'Projects / Clients': 'Project / client', 'Resign Request': 'Resignation', 'Salary Generate': 'Salary banana', 'Salary Sheet': 'Salary',
  Application: 'Application bhejna', 'Employee Claims': 'Apna claim', 'Leave apply / View Status': 'Chhutti apply', 'My Documents': 'Apne documents', 'My Profile': 'Profile', 'Employee Details': 'Employee report', 'Leave Approve/Reject': 'Leave report', 'Other Request Report': 'Baaki requests', 'Salary Report': 'Salary report', 'Salary Slip': 'Salary slip print',
  Home: 'Shortcut tiles', Sale: 'Sale dashboard', Purchase: 'Purchase dashboard / return', 'Change Password': 'Password badalna',
};
const GROUP_NOTE = {
  'Return/Purchase': 'Kharida maal upar wali location ko lautana', 'Return/Vendor': 'Vendor ko maal lautana', 'Purchase/Vendor': 'Vendor ko PO aur receive',
  'Dashboard/Inventory': 'Stock dashboard', 'Report Master/Inventory': 'Stock report', 'Dashboard/Purchase': 'Purchase dashboard',
  'HRMS Emp./Attendance': 'Apni attendance punch', 'HRMS Emp./Activities': 'Apni activity likhna', 'HRMS Emp./Policies': 'Policy padhna', 'HRMS Emp./Resign Request': 'Resignation bhejna', 'HRMS Emp./Salary Sheet': 'Apni salary',
  'HRMS Report/Attendance': 'Attendance report',
};
const SVC_NOTE = {
  home: 'Shortcut tiles', 'call-booking': 'Mobile se customer dhoondo, complaint book karo', 'jobs/call-status': 'Complaint ka status', 'jobs/reassign': 'Job doosre ASP ko dena', amc: 'AMC dhoondna',
  'part-search': 'Part aur price', 'product-search': 'Product / model dhoondna', 'find-asp': 'Area ka service center', 'jobs/happy': 'Repair ke baad customer feedback', notice: 'Notice',
  'jobs/drop': 'Customer set chhod gaya (walk-in)', 'jobs/asp': 'ASP ke jobs: acknowledge, assign, repair', 'jobs/pickup': 'Pickup / drop wale jobs', 'jobs/reschedule': 'Visit ka time badalna', 'jobs/out-warranty': 'Out-of-warranty bill', 'jobs/reassign-eng': 'Engineer badalna', 'jobs/edit-list': 'Job details sudharna',
  'retail-invoice/new': 'Part ka bill banana', 'retail-invoice': 'Bills ki list', stock: 'ASP ka stock', po: 'WH se part mangwana (MSL)', 'pna-bucket': 'Jo part nahi tha, uska PO raise karna', 'stock-in': 'WH se aaya maal receive', 'engineer-stock': 'Engineer ke paas parts', 'purchase-return': 'Part WH ko wapas', 'faulty-bin': 'Kharab parts', 'faulty-dispatched': 'Bheje hue kharab parts', 'eng-issue': 'Engineer ko part dena', 'eng-demand': 'Engineer ki maang', 'eng-faulty': 'Engineer se kharab part wapas',
  expenses: 'Kharcha entry', payments: 'WH ko payment bhejna', accounts: 'Account balance', ledger: 'Party ka hisaab', attendance: 'Engineer attendance', profile: 'Apni profile', 'change-password': 'Password badalna',
  'grn/local': 'Local kharid', 'vendor-po': 'Vendor ko PO', 'wh/receive-return': 'ASP se wapas aaya maal', 'grn/gate-entry': 'Gate par maal aaya', 'grn/receive': 'Maal count karke stock mein lena', 'grn/status': 'GRN status',
  'wh/po': 'ASP ke PO ke against dispatch', 'wh/direct-dispatch': 'Bina PO dispatch', 'wh/stn': 'Warehouse transfer', dispatches: 'Invoice / challan', 'wh/scrap-out': 'Scrap / fresh bahar', 'wh/payment-receive': 'ASP ka payment receive', 'wh/cn': 'Credit note', 'wh/transfer': 'Security A/C mein transfer', 'wh/adjustment': 'Account adjustment', 'wh/reconciliation': 'Hisaab milaan', 'stock-adjustment': 'Stock sudhaar',
  'claims/approval': 'ASP claim approve', 'claims/invoices': 'Claim invoice aur dispatch', 'approvals/vendor-po': 'Vendor PO approve', 'jobs/request-approval': 'Deviation / special request', 'approvals/invoice-cancel': 'Invoice cancel', 'jobs/status-change': 'Job status admin se badalna', 'approvals/po-cancel': 'Pending PO cancel', 'jobs/search': 'Koi bhi job dhoondna',
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const table = (rows, head = ['Screen', 'Route', 'Kya hota hai']) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td${i === 1 && head[1] === 'Route' ? ' class="r"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;

function dmsMenu() {
  const src = read('menu.js');
  const body = src.slice(src.indexOf('export const MENU'), src.indexOf('export function filterMenu'));
  const groups = [];
  for (const line of body.split('\n')) {
    const g = line.match(/label: '([^']+)', icon:/);
    const items = [...line.matchAll(/label: '([^']+)', to: `\$\{D\}\/([^`]+)`/g)];
    if (g && !line.includes('to: `')) { groups.push({ name: g[1], rows: [] }); }
    else if (g && line.indexOf('icon:') < line.indexOf('items:') && line.includes('items:')) { groups.push({ name: g[1], rows: [] }); }
    else if (g && !line.includes('items')) { groups.push({ name: g[1], rows: [] }); }
    const single = g && !line.includes('items:') && line.match(/to: `\$\{D\}\/([^`]+)`/);
    if (single) groups.at(-1).rows.push([g[1], `/distributor/${single[1]}`, DMS_NOTE[g[1]] || '']);
    for (const [, label, to] of items) {
      if (!groups.length) continue;
      const clean = label;
      groups.at(-1).rows.push([clean, `/distributor/${to}`, GROUP_NOTE[`${groups.at(-1).name}/${clean}`] || DMS_NOTE[clean] || '']);
    }
  }
  return groups.map((g) => `<h3>${esc(g.name)}</h3>${table(g.rows)}`).join('');
}

function svcMenu(role) {
  const src = read('service/menu.js');
  const start = src.indexOf(role.includes(' ') ? `'${role}': [` : `  ${role}: [`);
  const next = [...src.slice(start + 5).matchAll(/\n  (?:'Call Center'|ASP|WH): \[|\n};/g)][0];
  const body = src.slice(start, start + 5 + next.index);
  let group = 'Home';
  const rows = [];
  for (const m of body.matchAll(/label: '([^']+)', icon: \w+, items|L\('([^']+)', '([^']+)'\)/g)) {
    if (m[1]) group = m[1];
    else rows.push([`${group} › ${m[2].replace(/\s+/g, ' ')}`, `/distributor/service/${m[3]}`, SVC_NOTE[m[3]] || (/^(dash|rpt)\//.test(m[3]) ? 'Report' : /^masters\//.test(m[3]) ? 'Master data add / edit' : /^claims\/generate/.test(m[3]) ? 'Mahine ka claim banana' : '')]);
  }
  return table(rows);
}

const img = (name, cap) => {
  const p = path.join(here, 'img', `${name}.png`);
  return fs.existsSync(p) ? `<figure><img src="${pathToFileURL(p).href}"><figcaption>${cap}</figcaption></figure>` : '';
};
const flow = (...steps) => `<div class="flow">${steps.map((s, i) => `<div class="step"><b>${i + 1}</b><span>${s}</span></div>`).join('')}</div>`;

const html = `<!doctype html><meta charset="utf-8"><style>
body{font:10.5pt/1.45 'Segoe UI',Arial,sans-serif;color:#1d2733;margin:0}
h1{font-size:24pt;margin:0 0 4px;color:#0f4c81}h2{font-size:15pt;color:#0f4c81;border-bottom:2px solid #0f4c81;padding-bottom:3px;margin:22px 0 10px;break-after:avoid}
h3{font-size:11.5pt;margin:14px 0 5px;break-after:avoid}p{margin:6px 0}
table{width:100%;border-collapse:collapse;font-size:8.8pt;margin:4px 0 8px}th,td{border:1px solid #cfd8e3;padding:3px 6px;text-align:left;vertical-align:top}th{background:#eaf1f8}td:first-child{width:28%}tr{break-inside:avoid}
td.r{font-family:Consolas,monospace;font-size:8pt;color:#0f4c81}
.flow{margin:6px 0}.step{display:flex;gap:9px;margin:3px 0;break-inside:avoid}.step b{flex:0 0 20px;height:20px;border-radius:50%;background:#0f4c81;color:#fff;text-align:center;font-size:8.5pt;line-height:20px}
.note{background:#fff6e0;border-left:4px solid #e0a800;padding:7px 10px;margin:8px 0;break-inside:avoid}
figure{margin:8px 0;break-inside:avoid}img{max-width:100%;border:1px solid #cfd8e3}figcaption{font-size:8.5pt;color:#667}
.page{break-before:page}code{font-size:9pt}
</style>
<h1>HAION — Complete Business Flow</h1>
<p>Super Admin → Distributor panel → Service panel. Har screen ka route aur kaam. Date: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</p>

<h2>1. System ek nazar mein</h2>
${table([
  ['Super Admin', '/super/login', 'Companies banata hai; har company ka alag database'],
  ['Distributor (DMS)', '/distributor/login', 'Maal ki kharid, bikri, stock, payment, sales team, HR'],
  ['Service CRM', '/distributor/service/login', 'Complaint, repair, spare parts, claim'],
], ['Panel', 'Route', 'Kaam'])}
<p>Flow: <b>Super Admin company banata hai</b> → company Admin login karta hai → masters bharta hai → locations aur users banata hai → roz ka business chalta hai → reports aur ledger.</p>

<h2>2. Super Admin</h2>
${table([
  ['Sign in', '/super/login', 'Super Admin ka alag login'],
  ['Companies', '/super', 'Nayi company (code, naam, panels, admin ID + password), activate / deactivate'],
  ['Company detail', '/super/company/:code', 'Roles, users, locations, data count, features; admin password reset; Add Location / Add User'],
])}
${flow('Company banao: code, naam, kaun se panel (Distributor / Service), Admin Login ID aur password.',
  'Company ka naya database banta hai. Ek company ka data doosri ko nahi dikhta.',
  'View details → Distributor ya Service tab → Add Location, phir Add User.',
  'Wo user apne panel ke normal login par sign in karta hai. Login ID sab companies mein unique hai.')}

<h2 class="page">3. Distributor panel — kaun kya hai</h2>
<h3>User roles</h3>
${table([
  ['Admin', 'Sab kuch: masters, users, rights, saare reports'],
  ['Sales Head, Regional Sales Head, State Head, Area / Territory Sales Manager', 'Apne region / location type ka data; approvals aur sales team'],
  ['Sales Executive, ISP/ISD', 'Lead, beat plan, visit, retail sale'],
  ['Location User', 'Ek location ka login: order, receive, bill, payment'],
  ['Director', 'Dekhne wale reports (jo rights diye)'],
  ['Employee', 'HRMS Emp.: attendance, leave, claim, salary'],
], ['Role', 'Kya karta hai'])}
<p>Har user ko kaun si screen dikhegi, ye Admin <code>/distributor/masters/users/:id/permission</code> par tay karta hai.</p>
<h3>Location ki seedhi</h3>
<p><b>Head Office → Branch → Super Stockist → Distributor → Dealer → Retailer</b>. Maal upar se neeche jaata hai; order aur payment neeche se upar.</p>

<h2>4. Distributor business flow</h2>
<h3>4.1 Setup (isi order mein)</h3>
${flow('State → City (State Master, City Master).', 'Brand → Category → Sub Category → Color; Tax Master (HSN).', 'Product Master → Price Master → Scheme / Coupon.',
  'Location Master → location mapping (kaun kisse kharidega).', 'Vendor Master, Courier Master, Account.', 'Admin/Users → rights. Opening stock (/distributor/purchase/opening).')}
<h3>4.2 Company vendor se maal kharidti hai</h3>
${flow('Purchase › Vendor: vendor PO banao (seedha Approved).', 'Maal aane par PO ke against receive karo → stock aur serial number HO mein aate hain.', 'Bina PO kharid: Purchase › Local Purchase → receive.', 'Kharab maal wapas: Return › Vendor → stock ghat jaata hai.')}
<h3>4.3 Order se payment tak (main flow)</h3>
${flow('Dealer / Distributor: Purchase › PO banata hai. Status <b>PFA</b> (approval baaki).', 'Supplier side: PO Approval → <b>Approved</b> ya Rejected (remark zaroori).',
  'Supplier: Invoicing › Corporate → PO ke against invoice. Stock <b>turant ghatta hai</b>, ledger mein Debit, PO <b>Processed</b>.', 'Logistic › Update Dispatch: courier, docket, vehicle → <b>Dispatched</b>.',
  'Buyer: Receive Stock › From Location → OK / Damage / Missing → <b>Received</b>. Stock buyer ke paas badhta hai.', 'Buyer: Payment Receive entry (PFA) → Supplier: Payment Approval → ledger mein Credit.', 'Reports › Party Ledger mein bakaya dikhta hai.')}
<h3>4.4 Document ke hisaab se stock aur ledger</h3>
${table([
  ['Corporate / Retail (location)', 'Bante hi ghatta hai', 'Receive par', 'Seller ledger Debit'],
  ['Retail (customer)', 'Bante hi ghatta hai, serial SOLD', '—', 'Seller ledger Debit'],
  ['Stock Transfer / Job work', 'Approval par', 'Receive par', 'Koi entry nahi'],
  ['Purchase Return', 'Approval par', 'Receive par', 'Lautane wale ko Credit'],
  ['Customer Return', '—', 'Bante hi badhta hai', 'Koi entry nahi'],
  ['Local Purchase', '—', 'Receive par', 'Koi entry nahi'],
  ['Vendor Return', 'Bante hi ghatta hai', '—', 'Koi entry nahi'],
], ['Document', 'Stock bahar', 'Stock andar', 'Ledger'])}
<p>Cancel sirf PFA / Pending document aur bina payment wale par; stock aur ledger wapas ho jaate hain.</p>
<h3>4.5 Sales team aur HR</h3>
${flow('Lead → Quote → Won. PJP / Beat plan → visit → zaroorat par Deviation approval.', 'Target set karo, Dashboard aur reports mein dekho.', 'Employee Master → Attendance → Leave / Claim apply → HR approve → Salary Generate → Salary Slip.')}
${img('dms-home', 'Distributor home')}

<h2 class="page">5. Distributor — saari screens aur routes</h2>
${dmsMenu()}
<p>Common pages: document <code>/distributor/doc/:id</code> (dispatch / receive / approve), PO <code>/distributor/po/:id</code>, payment <code>/distributor/payment/:id</code>, print <code>/distributor/print/…</code>.</p>

<h2 class="page">6. Service panel — kaun kya hai</h2>
${table([
  ['Admin', 'Masters, saare reports, approvals, claim banana'],
  ['Call Center', 'Customer, complaint booking, ASP assign, follow up, happy calling'],
  ['ASP (service center)', 'Job repair, engineer, spare stock, payment, claim'],
  ['WH (warehouse)', 'Parts kharidna, GRN, ASP ko dispatch, account'],
  ['Engineer, Pickup Boy, Delivery boy, Cordinator', 'ASP ke neeche ka field staff (ASP location zaroori)'],
], ['Role', 'Kya karta hai'])}
<p><b>Setup:</b> Admin: State → City → Brand → Product → Model → Partcode → VOC / Fault / Repair Action → Claim rate → Pincode → Location (ASP, Call Center, WH) → Users.</p>

<h2>7. Complaint ki poori life</h2>
${flow('Call Center: mobile se customer dhoondo / banao, product aur VOC chuno → job <b>Open</b>, ASP assign.', 'ASP: Acknowledge → <b>Acknowledged</b> (reject kare to Open rehta hai). Visit ho to <b>Appointment</b>.',
  'ASP: engineer assign → <b>Asigned</b>.', 'ASP repair update: Repair Done / Installation / Demo / Replacement, ya PNA (part nahi), EP (estimate), Request For Approval, Pending, RWR, Cancel.',
  'Part use hua to engineer / ASP stock ghatta hai, purana part Faulty bin mein jaata hai.', 'Handover: confirm karne wale ka naam aur number → <b>Handover</b>.', 'Call Center: Happy Calling se feedback.')}
${img('crm-call-booking', 'Call booking')}${img('crm-job-view', 'Job ki detail aur history')}

<h2>8. Spare parts ka flow</h2>
${flow('WH: Vendor PO → Admin approve → Gate Entry → GRN receive → stock. (Ya Local GRN.)', 'ASP: job PNA hua → PNA bucket → PO raise. Ya stock kam ho to MSL PO.', 'WH: Against PNA/MSL PO dispatch (ya Direct Dispatch) → invoice / challan.',
  'ASP: Stock In se receive → Engineer ko issue.', 'Repair mein part lagta hai → faulty part ASP ke Faulty bin mein → WH ko dispatch → WH receive.')}

<h2>9. Paisa: payment, claim, expense</h2>
${flow('ASP: Add Payment (Pending) → WH: Payment Receive → ledger mein Credit.', 'Admin: month, ASP aur type (Labour / Travel / Partner) chunkar claim generate. Sirf band jobs, rate Claim master se; TAT se deri par kam %.',
  'Claim <b>Generated</b> → Admin approve → <b>Approved</b>, Claim A/C mein Credit → courier detail → <b>Invoiced</b>.', 'ASP / WH expense entry → Admin approve. Reports: Party Ledger, Account Status, Profit and Loss.')}

<h2 class="page">10. Service — screens aur routes</h2>
<h3>Admin</h3>${svcMenu('Admin')}
<h3>Call Center</h3>${svcMenu('Call Center')}
<h3>ASP</h3>${svcMenu('ASP')}
<h3>WH (Warehouse)</h3>${svcMenu('WH')}
<p>Job pages: <code>/distributor/service/jobs/view/:id</code>, <code>ack</code>, <code>assign</code>, <code>repair</code>, <code>handover</code>, <code>edit</code>. Print: <code>/distributor/service/print/job|doc|po|claim/:id</code>.</p>

<h2>11. Data kahan se kahan jaata hai</h2>
${table([
  ['Brand', 'Brand Master', 'Brand'], ['Category', 'Product Category', 'Product'], ['State / City', 'State, City Master', 'State, City'],
  ['HSN tax', 'Tax Master', 'HSN Tax'], ['Vendor', 'Vendor Master', 'Supplier'], ['Location', 'Location Master', 'Location (ASP / Call Center / WH)'],
], ['Common data', 'Distributor mein', 'Service mein'])}
<p>Ye ek jagah add karo, dono mein dikhta hai. <b>Alag rehte hain:</b> Distributor <b>Product</b> aur Service <b>Model / Partcode</b>; dono ka stock; dono ke user rights.</p>
<p>Masters delete nahi hote; status <b>Deactive</b> karte hain, taaki purane bill aur job na tootein.</p>

<h2>12. Testing status aur khuli baatein</h2>
${table([
  ['Distributor masters aur 25 record types: create, read, list, edit', 'Pass, do companies mein (file fields mein test path diya, asli upload alag test mein)'],
  ['Service masters, model, part, ASP, engineer login', 'Pass, do companies mein'],
  ['Company data alag-alag rehna', 'Pass'],
  ['PO, invoice, receive, payment, service job flow', 'Automated tests pass; salary ka 1 test December date ki wajah se fail'],
  ['Har screen ko browser mein click karke dekhna', 'Is round mein poora nahi hua'],
], ['Check', 'Result'])}
<div class="note"><b>Note:</b> ASP ka PNA / MSL PO alag Admin approval ke bina WH dispatch karta hai; reference ke PO status (Pending, Processed, Dispatched, Received, Cancelled) se bhi yehi lagta hai.</div>
`;

const tmp = path.join(here, '_flow.html');
fs.writeFileSync(tmp, html);
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
  await page.pdf({
    path: path.join(root, 'docs/HAION-Business-Flow.pdf'), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#888">HAION — Business Flow · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '13mm', bottom: '15mm', left: '11mm', right: '11mm' },
  });
  await page.setViewportSize({ width: 800, height: 1100 });
  await page.screenshot({ path: path.join(process.env.TEMP, 'flow-preview.png'), fullPage: true });
} finally {
  await browser.close();
  fs.unlinkSync(tmp);
}
const counts = (html.match(/class="r"/g) || []).length;
console.log('routes listed:', counts);
