/**
 * Builds docs/HAION-Client-Guide.pdf (for the client and their staff) from the screenshots in docs/guide/img/client.
 *   node docs/guide/capture-client-guide.mjs   (local demo app, refreshes the screenshots)
 *   node docs/guide/build-client-guide.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { chromium } = createRequire(path.join(root, 'frontend/package.json'))('@playwright/test');
const missing = [];
const shot = (name, cap) => {
  const p = path.join(here, 'img', 'client', `${name}.jpg`);
  if (!fs.existsSync(p)) { missing.push(name); return ''; }
  return `<figure><img src="${pathToFileURL(p).href}" alt="${cap}"><figcaption>${cap}</figcaption></figure>`;
};
const pair = (...f) => `<div class="pair">${f.join('')}</div>`;
const go = (...p) => `<span class="go">${p.join(' › ')}</span>`;
const steps = (...s) => `<ol class="steps">${s.map((x) => `<li>${x}</li>`).join('')}</ol>`;
const line = (...s) => `<div class="line">${s.map(([who, what]) => `<div class="node"><small>${who}</small>${what}</div>`).join('<i>›</i>')}</div>`;
const table = (head, rows) => `<table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const tip = (t) => `<div class="tip">${t}</div>`;
const part = (n, color, title, lead) => `<section class="part" style="--c:${color}"><span>Part ${n}</span><h1>${title}</h1><p>${lead}</p></section>`;

const CSS = `
*{box-sizing:border-box}body{font:10.5pt/1.5 "Segoe UI",Arial,sans-serif;color:#17233a;margin:0}
h1{font-size:23pt;line-height:1.15;margin:0}h2{font-size:15pt;color:#12407a;margin:20px 0 6px;break-after:avoid}h3{font-size:11.5pt;margin:14px 0 4px;break-after:avoid}
p{margin:5px 0 7px}.lead{font-size:11.5pt;color:#44516b}
.cover{height:255mm;display:flex;flex-direction:column;justify-content:center}.cover .logo{font-size:40pt;font-weight:800;color:#12407a}.cover h1{font-size:27pt;margin:10px 0 8px}
.cover ul{list-style:none;padding:0;margin:26px 0 0}.cover li{padding:9px 0;border-top:1px solid #d7dfeb}.cover li b{display:inline-block;width:42mm}
.part{break-before:page;break-after:avoid;border-top:6px solid var(--c);padding:14px 0 4px;margin-bottom:8px}.part span{color:var(--c);font-weight:700}.part p{font-size:11.5pt;color:#44516b;max-width:150mm}
.new{break-before:page}
table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:6px 0 10px}th,td{border:1px solid #d7dfeb;padding:5px 8px;text-align:left;vertical-align:top}th{background:#eef3fa}tr{break-inside:avoid}thead{display:table-header-group}
.steps{margin:6px 0 10px;padding-left:22px}.steps li{margin:5px 0;break-inside:avoid;padding-left:3px}.steps li::marker{font-weight:700;color:#12407a}
.go{background:#eef3fa;border-radius:4px;padding:1px 7px;font-weight:600;color:#12407a;font-size:9.6pt}
.line{display:flex;gap:5px;align-items:stretch;margin:8px 0 12px;break-inside:avoid}.line i{align-self:center;font-style:normal;color:#8090aa;font-size:13pt}
.node{border:1px solid #b9c9e0;background:#f7faff;border-radius:7px;padding:5px 9px;font-size:9pt;font-weight:600;flex:1 1 0}.node small{display:block;font-weight:400;color:#5b6882;font-size:8.2pt}
figure{margin:8px 0 12px;break-inside:avoid;break-before:avoid}figure img{width:100%;border:1px solid #c9d4e3;border-radius:6px;display:block}figcaption{font-size:8.8pt;color:#5b6882;margin-top:3px}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;break-inside:avoid}.pair figure{margin:6px 0 10px}
.tip{background:#fff8e6;border:1px solid #f0d995;border-radius:6px;padding:7px 11px;margin:8px 0 12px;break-inside:avoid;font-size:9.9pt}
.toc{padding-left:0;list-style:none}.toc li{padding:5px 0;border-bottom:1px solid #e6ebf3}.toc b{display:inline-block;width:18mm;color:#12407a}
.map{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0;break-inside:avoid}.map div{border:1.5px solid #b9c9e0;border-radius:8px;padding:9px 12px}.map .top{grid-column:1/3;background:#f1edfb;border-color:#c8bcec}.map .d{background:#eef5ff}.map .s{background:#ecf8f1;border-color:#b3dcc3}.map .b{grid-column:1/3;background:#fff8e6;border-color:#f0d995}.map b{display:block;font-size:11.5pt}
`;

const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>HAION User Guide</title><style>${CSS}</style>
<section class="cover">
  <div class="logo">HAION</div><h1>User Guide</h1>
  <p class="lead">How your business runs on the system, from setting up a company to selling stock, collecting payment and closing a service complaint.</p>
  <ul>
    <li><b>Super Admin</b>/super/login</li>
    <li><b>Distributor</b>/distributor/login</li>
    <li><b>Service</b>/distributor/service/login</li>
  </ul>
  <p style="margin-top:18px;color:#5b6882">Type these after your website address. Names, numbers and amounts in the pictures are examples.</p>
  <p style="color:#5b6882">${new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
</section>

<section class="new">
<h1>What is in this guide</h1>
<ul class="toc">
  <li><b>Start</b>The whole business in one page, signing in, using any screen</li>
  <li><b>Part 1</b>Super Admin: companies, locations and users</li>
  <li><b>Part 2</b>Distributor: buying, orders, invoices, stock, payments, sales team and HR</li>
  <li><b>Part 3</b>Service: complaints, repair, spare parts, claims</li>
  <li><b>Part 4</b>Daily work for each person, common questions, meaning of words</li>
</ul>
<h2>The whole business in one page</h2>
<div class="map">
  <div class="top"><b>Super Admin</b>Creates each company and gives its Admin a login. Companies never see each other's data.</div>
  <div class="d"><b>Distributor</b>Sells products: vendor purchase, dealer orders, invoices, dispatch, stock, payments, sales team, HR.</div>
  <div class="s"><b>Service</b>Looks after products already sold: complaints, engineers, repair, spare parts, service centre claims.</div>
  <div class="b"><b>Shared lists</b>Brand, category, state, city, location, tax (HSN) and vendor are added once and appear in both panels.</div>
</div>
<h3>From product to payment</h3>
${line(['Company', 'Buys from vendor'], ['Dealer', 'Places order'], ['Supplier', 'Approves and invoices'], ['Dealer', 'Receives stock'], ['Dealer', 'Pays'], ['Supplier', 'Approves payment'])}
<h3>From complaint to happy customer</h3>
${line(['Call Centre', 'Books complaint'], ['Service centre', 'Accepts, sends engineer'], ['Service centre', 'Repairs'], ['Customer', 'Confirms'], ['Call Centre', 'Feedback call'], ['Admin', 'Approves claim'])}

<h2>Signing in</h2>
${steps('Open the address of your panel (see the cover page).', 'Type your <b>User ID</b> and <b>Password</b>, then press <b>Sign In</b>.', 'On first use, open <b>Change Password</b> in the left menu and set your own password.')}
${tip('You only see the menus your role allows. If a screen is missing, ask your company Admin for the right.')}
<h2>Using any screen</h2>
${shot('dms-dealer-home', 'After signing in: menu on the left, your name and location at the top, today\'s work in the middle')}
${table(['What you see', 'What it does'], [
    ['Left menu', 'All your screens, in groups. Click a group to open it.'],
    ['Filters and <b>GO</b>', 'Choose date, status or location, then press GO to refresh the list.'],
    ['<b>Search</b> box', 'Finds any word or number in the list.'],
    ['Star (*)', 'The field must be filled. Missing fields are marked when you save.'],
    ['<b>Export</b> button', 'Downloads the list to Excel.'],
    ['Status: Active / Deactive', 'Master lists are not deleted. Set an old item to Deactive and it disappears from new forms, while old bills stay correct.'],
  ])}
</section>

${part(1, '#6b4fc0', 'Super Admin', 'For the owner of the system. Use it to open a new company and to see how each company is doing.')}
<h2>Create a company</h2>
${steps('On <b>Companies</b>, press <b>New Company</b>.', 'Enter the company name and a short code, for example SHREE.', 'Choose the panels it needs: Distributor, Service or both.', 'Give the company Admin a login ID and a strong password, then press <b>Create Company</b>.')}
${shot('super-new-company', 'New Company form')}
<p>The company starts empty, with its own separate database. Its Admin signs in at the normal Distributor or Service address.</p>
${shot('super-companies', 'Companies list: panels, users, locations, orders and jobs of every company')}
<h2>Add a location and a user</h2>
${steps('Press <b>View details</b> on the company.', 'Open the <b>Distributor</b> or <b>Service</b> tab.', 'Press <b>Add Location</b>. Choose the type and state; the state code fills itself.', 'Press <b>Add User</b>. Choose the role and location, then set the password.', 'Give the login ID to that person. They can sign in at once.')}
${pair(shot('super-add-location', 'Add Location'), shot('super-add-user', 'Add User'))}
<h2>Other controls</h2>
${table(['Button', 'Use it when'], [
    ['Suspend / Activate', 'A company must stop using the system for some time. Its users cannot work until you activate it. Data is kept.'],
    ['Distributor / Service switch', 'A company needs only one of the panels.'],
    ['Reset admin password', 'The company Admin has forgotten the password.'],
  ])}
${tip('A login ID can be used only once across all companies.')}

${part(2, '#1d62c4', 'Distributor', 'For the head office, branches, distributors and dealers who buy and sell the product.')}
<h2>Who does what</h2>
${table(['Person', 'Work'], [
    ['Admin', 'Sets up lists, prices, locations and users. Sees everything.'],
    ['Head Office / Branch user', 'Buys from vendors, approves dealer orders, makes invoices, dispatches, approves payments.'],
    ['Distributor / Dealer user', 'Places orders, receives stock, bills retail customers, sends payment.'],
    ['Sales managers and executives', 'Leads, visits, quotations, targets.'],
    ['Employee', 'Own attendance, leave, claims and salary slip.'],
  ])}
<p>Goods move down the chain: <b>Head Office › Branch › Super Stockist › Distributor › Dealer › Retailer</b>. Orders and payments move up.</p>
${shot('dms-home', 'Distributor home')}

<h2>First-time setup</h2>
<p>Do it in this order, because each step uses the one before it.</p>
${table(['Step', 'Where', 'What to add'], [
    ['1', go('Master Management', 'State Master, City Master'), 'States and cities you work in'],
    ['2', go('Master Management', 'Brand Master, Product Category, Tax Master'), 'Brands, product categories, HSN and GST rates'],
    ['3', go('Master Management', 'Product Master'), 'Products, with serial number tracking if needed'],
    ['4', go('Master Management', 'Location Master'), 'Head office, branches, dealers, and who buys from whom'],
    ['5', go('Master Management', 'Price Master'), 'Selling prices'],
    ['6', go('Master Management', 'Vendor Master, Courier Master'), 'Suppliers and transport companies'],
    ['7', go('Master Management', 'Admin/Users'), 'One login per person, with rights'],
    ['8', go('Purchase', 'Opening'), 'Stock you already have'],
  ])}
${pair(shot('dms-locations', 'Location Master'), shot('dms-products', 'Product Master'))}
${shot('dms-permission', 'User rights: choose what this person may use')}

<h2 class="new">A dealer order, from start to payment</h2>
<p>This is the main work of the Distributor panel. The pictures follow one order all the way through.</p>
<h3>1. Dealer places the order</h3>
<p>${go('Purchase', 'PO')} Add a new order, choose the product, quantity and price, then <b>Save</b>. The order shows <b>PFA</b>, which means pending for approval.</p>
${shot('dms-po-form', 'Dealer: new purchase order')}
<h3>2. Supplier approves</h3>
<p>${go('Purchase', 'PO Approval')} Open the order, choose Approved or Rejected, write a remark and press <b>Update</b>.</p>
${shot('dms-po-approve', 'Branch: approving the order')}
<h3>3. Supplier makes the invoice</h3>
<p>${go('Invoicing', 'Corporate')} Press <b>Process</b> on the approved order, check the quantities and serial numbers, then press <b>Process</b>. The stock leaves the supplier and the amount is added to the ledger.</p>
${shot('dms-invoice', 'Branch: invoice against the order')}
<h3>4. Supplier dispatches</h3>
<p>${go('Logistic', 'Update Dispatch')} Enter courier, docket number, vehicle and contact. Status becomes <b>Dispatched</b>.</p>
${shot('dms-dispatch', 'Branch: dispatch details')}
<h3>5. Dealer receives</h3>
<p>${go('Receive Stock', 'From Location')} Count the goods. Enter how many are OK, damaged or missing; the total must match the invoice. Press <b>Receive</b> and the stock is added to the dealer.</p>
${shot('dms-receive', 'Dealer: receiving the goods')}
<h3>6. Dealer pays, supplier approves</h3>
<p>Dealer: ${go('Payment', 'Payment Receive')} Enter the amount and bank reference. Supplier: ${go('Payment', 'Payment Approval')} Check the money and approve. Only then does the balance reduce.</p>
${pair(shot('dms-payment', 'Dealer: payment entry'), shot('dms-payment-approve', 'Branch: approving the payment'))}
<h3>7. Check the balance</h3>
<p>${go('Report Master', 'Party Ledger')} Shows every invoice and payment, with the balance.</p>
${shot('dms-ledger', 'Party ledger')}

<h2 class="new">Other Distributor work</h2>
${table(['To do this', 'Open', 'Remember'], [
    ['Buy from a vendor', go('Purchase', 'Vendor'), 'Make the PO, then receive against it. Stock increases on receiving.'],
    ['Buy without a PO', go('Purchase', 'Local Purchase'), 'Enter the vendor bill, then receive it.'],
    ['Bill a retail customer', go('Invoicing', 'Retail'), 'Stock reduces at once. The serial number is marked sold.'],
    ['Move stock between locations', go('Invoicing', 'Stock Transfer'), 'Needs approval. The other location must receive it.'],
    ['Return to supplier', go('Return', 'Purchase'), 'The supplier approves it and receives the goods.'],
    ['Take back from a customer', go('Return', 'Customer Return'), 'Stock increases at once.'],
    ['Return to vendor', go('Return', 'Vendor'), 'Stock reduces at once.'],
    ['Find a serial number', go('Invoicing', 'Single Serial No. Track'), 'Shows everywhere the piece has been.'],
    ['Correct a wrong bill', 'Cancel on the bill', 'Possible only before dispatch and before any payment. Stock comes back.'],
  ])}
${pair(shot('dms-retail', 'Retail bill'), shot('dms-stn', 'Stock transfer'))}
<h2>Sales team</h2>
${steps(`${go('Sale Force', 'Lead')} Add a possible customer and keep its status updated.`, `${go('Sale Force', 'Quote')} Send a price offer for the lead.`, `${go('Sale Force', 'Beat Scheduler')} Plan daily visits. The executive sees them in <b>My Beat Plan</b>.`, `${go('Sale Force', 'Target')} Set monthly targets.`)}
${shot('dms-leads', 'Lead list')}
<h2>Staff and salary</h2>
${steps(`HR adds each person in ${go('HRMS HR.', 'Employee Master')}. A user created with the role Employee is added here automatically.`, `Staff mark attendance and apply for leave or claims in ${go('HRMS Emp.')}.`, `HR approves in ${go('HRMS HR.', 'Leave Approve')} and ${go('HRMS HR.', 'Claim Approvals')}.`, `HR runs ${go('HRMS HR.', 'Salary Generate')} at month end, then prints slips.`)}
<h2>Reports worth checking</h2>
${table(['Question', 'Report'], [
    ['How much stock is where?', go('Report Master', 'Inventory')], ['Which stock is old?', go('Report Master', 'Inventory Aging')],
    ['How much did we sell?', go('Report Master', 'Sale Report')], ['Who owes money?', go('Report Master', 'Party Ledger')],
    ['How much was collected?', go('Report Master', 'Collection')], ['Which orders are pending?', go('Report Master', 'Purchase Order')],
  ])}
${shot('dms-inventory', 'Inventory report')}

${part(3, '#1b8a4f', 'Service', 'For the call centre, service centres (ASP) and the spare parts warehouse.')}
<h2>Who does what</h2>
${table(['Person', 'Work'], [
    ['Admin', 'Sets up models, parts, prices, service centres. Approves special requests and claims.'],
    ['Call Centre', 'Books complaints, follows them up, calls the customer after repair.'],
    ['ASP (service centre)', 'Accepts the job, sends the engineer, repairs, keeps spare stock.'],
    ['WH (warehouse)', 'Buys spare parts and sends them to service centres.'],
    ['Engineer, pickup and delivery staff', 'Added by the service centre and chosen on each job. They do not sign in to this website.'],
  ])}
${shot('svc-admin-home', 'Service Admin home')}
<h2>First-time setup</h2>
${table(['Step', 'Where', 'What to add'], [
    ['1', go('Masters', 'State, City, Brand, Product'), 'Skip anything already added in Distributor; it is here too'],
    ['2', go('Masters', 'Model'), 'Each model, with warranty days. Warranty is then worked out automatically.'],
    ['3', go('Masters', 'Partcode'), 'Spare parts, prices and the models they fit'],
    ['4', go('Masters', 'VOC, Fault, Repair Action'), 'Customer problems, defects and repair types to choose from'],
    ['5', go('Masters', 'Location'), 'Warehouse, call centre and service centres. Each gets its own login.'],
    ['6', go('Masters', 'Create Pincode'), 'Which service centre covers which pincode'],
    ['7', go('Masters', 'Claim'), 'What a service centre earns for each type of job'],
  ])}
${pair(shot('svc-model', 'Model master'), shot('svc-location', 'Location master'))}

<h2 class="new">A complaint, from call to closure</h2>
<h3>1. Call Centre books it</h3>
<p>${go('Registration', 'Customer Regisration/Call Booking')} Search the mobile number first. Press <b>New Complaint</b> and fill the details. Enter the purchase date to see if the product is in warranty. Save to get the <b>Job No.</b></p>
${pair(shot('svc-booking-customer', 'Customer details'), shot('svc-booking-product', 'Product, warranty and problem'))}
<h3>2. Service centre accepts</h3>
<p>${go('Jobs', 'Jobs/Call Status')} Each row has an icon for the next step. Accept the job, or reject it with a reason. A rejected job goes back to the Call Centre, who gives it to another centre.</p>
${shot('svc-asp-jobs', 'Service centre: job list')}
<h3>3. Engineer is sent</h3>
<p>Fix the visit date and time if needed, then assign the engineer.</p>
${pair(shot('svc-ack', 'Accept or reject the job'), shot('svc-assign', 'Assign the engineer'))}
<h3>4. Repair is recorded</h3>
<p>Press the repair icon and choose the result.</p>
${table(['Result', 'What happens'], [
    ['Repair Done', 'Record fault, repair and parts used. Parts reduce from stock. Go to step 5.'],
    ['Spare Part Unavailable', 'The job waits (PNA) until the part comes. See Spare parts below.'],
    ['Estimate Pending For Cost', 'For out of warranty work. The customer accepts or refuses the estimate.'],
    ['Request For Approval', 'Admin decides, for example on a replacement.'],
    ['Pending', 'Delay with a reason, for example customer not at home.'],
    ['Closed Without Repair / Cancel', 'The job ends with a reason.'],
  ])}
${shot('svc-repair', 'Recording the repair')}
<h3>5. Customer confirms</h3>
<p>Enter who confirmed, the phone number and the rating. The job is closed as <b>Set Delivered</b>.</p>
${shot('svc-handover', 'Customer confirmation')}
<h3>6. Feedback call</h3>
<p>Call Centre: ${go('Happy Calling', 'Happy Calling')} Call the customer and note the feedback.</p>
<h3>See everything about a job</h3>
<p>Click any Job No. to see its details and full history. The job sheet can be printed for the customer.</p>
${pair(shot('svc-job-view', 'Job details and history'), shot('svc-jobsheet', 'Printed job sheet'))}

<h2 class="new">Spare parts</h2>
<h3>When a part is not available</h3>
${line(['Service centre', 'Marks part unavailable'], ['Service centre', 'PNA bucket: order it'], ['Warehouse', 'Dispatches'], ['Service centre', 'Stock In: receive'], ['Service centre', 'Issues to engineer'], ['Service centre', 'Finishes repair'])}
${steps(`Service centre: ${go('Inventory', 'PNA bucket')} Choose the warehouse, tick the parts, press <b>SAVE</b>.`, `Warehouse: ${go('Dispatch', 'Against PNA/MSL PO')} Press <b>Dispatch</b>, enter quantity and courier.`, `Service centre: ${go('Inventory', 'Stock In')} Press <b>Receive</b> and count the parts.`, `Service centre: ${go('Inventory', 'Stock Issue To Engineer')} Give the part to the engineer and finish the repair.`)}
${pair(shot('svc-wh-po', 'Warehouse: orders from service centres'), shot('svc-stock-in', 'Service centre: receiving parts'))}
<p>To keep regular stock without a job, the service centre uses ${go('Inventory', 'Purchase Order')}.</p>
<h3>How the warehouse buys parts</h3>
${line(['Warehouse', 'PO To Vendor'], ['Admin', 'Approves PO'], ['Warehouse', 'Gate entry'], ['Warehouse', 'GRN: count and receive'])}
<h3>Old faulty parts go back</h3>
${steps(`Service centre collects the part: ${go('Inventory', 'Faulty Return From Engineer')}`, `Sends it: ${go('Inventory', 'Faulty/P2C Bin')} Press Dispatch.`, `Warehouse receives it: ${go('Stock In', 'Faulty/Sales Return')}`, `Warehouse gives credit: ${go('Account', 'CN Generate')}`)}

<h2>Money in Service</h2>
${table(['What', 'Who and where', 'Effect'], [
    ['Service centre pays for parts', `Service centre: ${go('My Account', 'Add Payment')}<br>Warehouse: ${go('Account', 'Payment Receive')}`, 'Balance reduces after the warehouse confirms. A pending payment can still be edited.'],
    ['Monthly claim (what the centre earns)', `Admin: ${go('Approvals', 'Labour Claim Generate')}, then ${go('Approvals', 'ASP Claim Approval')}`, 'Added to the centre\'s claim account. A job cannot be claimed twice.'],
    ['Expense', `Service centre: ${go('My Account', 'Expense')}`, 'Goes to Admin for approval. Can be viewed and printed.'],
    ['Out of warranty bill', `Service centre: ${go('Jobs', 'OUT Warranty Invoice')}`, 'Customer bill with parts, service charge and GST.'],
  ])}
${pair(shot('svc-claim-generate', 'Generate the monthly claim'), shot('svc-accounts', 'Account status'))}
<h2>Service reports</h2>
${table(['Question', 'Report'], [
    ['Which complaints are late?', go('Dashboard', 'Pending calls ageing')], ['Which centre is fast or slow?', go('Dashboard', 'ASP wise TAT')],
    ['Which model fails most?', go('Dashboard', 'Faulty Model Details')], ['All jobs with filters', go('Reports', 'All Job')], ['Spare stock', go('Reports', 'Stock Details')],
  ])}
${shot('svc-tat', 'Speed of each service centre')}

${part(4, '#b4690e', 'Daily work and help', 'Print this part and keep it near the desk.')}
<h2>Daily checklist</h2>
${table(['Person', 'Every day', 'Every month'], [
    ['Branch / Head Office', 'Approve orders, make invoices, update dispatch, approve payments', 'Check ledger and old stock'],
    ['Dealer', 'Receive stock the same day, bill customers, place orders', 'Match ledger with supplier'],
    ['Call Centre', 'Book complaints, reassign rejected jobs, happy calling', 'Review repeat complaints'],
    ['Service centre', 'Accept new jobs, update repairs, order missing parts, receive parts', 'Return faulty parts, check claim'],
    ['Warehouse', 'Dispatch pending orders, receive goods, confirm payments', 'Count stock and correct differences'],
    ['Service Admin', 'Answer approval requests, watch late jobs', 'Generate and approve claims'],
  ])}
<h2>Common questions</h2>
${table(['Question', 'Answer'], [
    ['I cannot see a screen.', 'Your role does not include it. Ask your Admin to add the right.'],
    ['I added an item but it is not in a list.', 'Check that its status is Active, then refresh the page. A city must be saved under the correct state.'],
    ['I added a Product in Distributor. Why is it not a Model in Service?', 'These are separate lists. Add the model and its warranty days in Service.'],
    ['Stock did not increase after dispatch.', 'Stock increases only when the receiving location presses Receive.'],
    ['I paid but the balance is the same.', 'The payment is waiting for approval by the other side.'],
    ['I cannot cancel an invoice.', 'It is already dispatched, received or paid. Use a return instead.'],
    ['Warranty shows OUT but the customer has a bill.', 'Check the purchase date and the warranty days of the model.'],
    ['The claim is less than expected.', 'Late jobs can be paid at a lower percentage, and jobs without a claim rate are not included.'],
    ['I forgot my password.', 'Ask your company Admin. The Super Admin can reset the Admin password.'],
  ])}
<h2>Meaning of words</h2>
${table(['Word', 'Meaning', 'Word', 'Meaning'], [
    ['PO', 'Purchase order', 'VOC', 'The problem as told by the customer'],
    ['PFA', 'Pending for approval', 'PNA', 'Part not available; job is waiting for a part'],
    ['Corporate invoice', 'Invoice against an approved order', 'MSL', 'Minimum stock a service centre keeps'],
    ['Docket No.', 'Courier receipt number', 'GRN', 'Goods received note'],
    ['HSN', 'Code that decides the GST rate', 'STN', 'Stock transfer note'],
    ['Ledger', 'Bills, payments and balance', 'CN', 'Credit note'],
    ['ASP', 'Authorised service centre', 'TAT', 'Time taken to close a complaint'],
    ['WH', 'Spare parts warehouse', 'AMC', 'Yearly maintenance contract'],
  ])}
${tip('<b>Keep logins safe.</b> Give each person their own login, never share passwords, and set a user to Deactive on the day they leave.')}
</html>`;

const tmp = path.join(here, '_client.html');
fs.writeFileSync(tmp, html);
const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
  await page.pdf({
    path: path.join(root, 'docs/HAION-Client-Guide.pdf'), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#7a879c">HAION User Guide · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',
    margin: { top: '15mm', bottom: '17mm', left: '14mm', right: '14mm' },
  });
} finally { await browser.close(); fs.unlinkSync(tmp); }
console.log(missing.length ? `MISSING: ${missing.join(', ')}` : 'all screenshots present', Math.round(fs.statSync(path.join(root, 'docs/HAION-Client-Guide.pdf')).size / 1024), 'KB');
