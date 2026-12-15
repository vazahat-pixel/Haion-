/**
 * Super Admin adds locations and users (with roles) inside a company's Distributor and Service panels,
 * and those people can sign in. Needs the local stack + `SUPER_ADMIN_PASSWORD='Super@Demo123' node scripts/platform-superadmin.js`.
 */
import { test, expect } from '@playwright/test';

const SA = { id: 'SUPERADMIN', pw: 'Super@Demo123' };
const code = `A${String(Date.now()).slice(-6)}`;
const admin = { id: `${code}ADMIN`, pw: 'Beta@12345' };
const PW = 'Worker@123';

async function fresh(page) {
  await page.context().clearCookies();
  await page.goto('/super/login');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
}
async function panelLogin(page, path, id, pw) {
  await fresh(page);
  await page.goto(path);
  await page.getByLabel('USER ID').fill(id);
  await page.getByLabel('PASSWORD').fill(pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
}
const modal = (page) => page.locator('.dms-modal, [role="dialog"]').last();

test('super admin adds locations and users to a company', async ({ page }) => {
  test.setTimeout(240_000);
  page.setDefaultTimeout(30_000);
  await fresh(page);
  await page.getByLabel('USER ID').fill(SA.id);
  await page.getByLabel('PASSWORD').fill(SA.pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Companies' })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: 'New Company' }).click();
  await page.getByLabel('Company Name').fill('Add Corp');
  await page.getByLabel('Company Code').fill(code);
  await page.getByRole('textbox', { name: /^Admin Login ID/ }).fill(admin.id);
  await page.getByRole('textbox', { name: /^Admin Password/ }).fill(admin.pw);
  await page.getByRole('button', { name: 'Create Company' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(admin.id, { timeout: 30_000 });
  await page.locator('tr', { hasText: code }).getByRole('link', { name: 'View details' }).click();
  await expect(page.getByText('Distributor roles')).toBeVisible({ timeout: 30_000 });

  // Distributor: location, then a Location User in it
  await page.getByRole('button', { name: 'Add Location' }).click();
  await page.getByRole('button', { name: 'Save' }).click(); // empty → errors, nothing saved
  await expect(page.getByText('Please correct the highlighted fields.')).toBeVisible();
  await page.getByLabel(/^Name\b/).fill('Add Corp HO');
  await page.getByLabel('Location Type').selectOption('Head Office');
  await page.getByLabel(/^State\b/).first().selectOption('Uttar Pradesh');
  await page.getByLabel('City').fill('Noida');
  await page.getByLabel('Address').fill('Sector 62');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(/Location created/, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Add User' }).click();
  await page.getByLabel(/^Name\b/).fill('Ravi Dealer');
  await page.getByLabel('Role').selectOption('Location User');
  await page.getByLabel(/^Location( \*)?$/).selectOption({ index: 1 });
  await page.getByLabel('Mobile No.').fill('9876501234');
  await page.getByLabel('Email').fill(`ravi@${code.toLowerCase()}.test`);
  await page.getByLabel('Login ID (optional)').fill(`${code}RAVI`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(`${code}RAVI`, { timeout: 30_000 });
  await expect(page.getByRole('cell', { name: `${code}RAVI` })).toBeVisible();
  // State Head with an area; Employee shows the onboarding fields
  await page.getByRole('button', { name: 'Add User' }).click();
  await page.getByLabel(/^Name\b/).fill('Asha Head');
  await page.getByLabel('Role').selectOption('Employee');
  await expect(page.getByLabel('PAN Card No.')).toBeVisible();
  await expect(page.getByText('This company has no department yet.')).toBeVisible();
  await page.getByLabel('Role').selectOption('State Head');
  await page.getByRole('checkbox', { name: 'NORTH' }).check();
  await page.getByRole('checkbox', { name: 'Uttar Pradesh' }).check();
  await page.getByLabel('Reports To').selectOption('TOP');
  await page.screenshot({ path: 'test-results/super-add-head.png' });
  await page.getByLabel('Mobile No.').fill('9876501235');
  await page.getByLabel('Email').fill(`asha@${code.toLowerCase()}.test`);
  await page.getByLabel('Login ID (optional)').fill(`${code}ASHA`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(`${code}ASHA`, { timeout: 30_000 });
  await page.screenshot({ path: 'test-results/super-add-dms.png', fullPage: true });

  // Service: ASP with a login, then an Engineer under it
  await page.getByRole('button', { name: 'Service', exact: true }).click();
  await page.getByRole('button', { name: 'Add Location' }).click();
  await page.getByLabel(/^Name\b/).fill('Add Corp ASP');
  await page.getByLabel('Location Type').selectOption('ASP');
  await page.getByLabel(/^State\b/).first().selectOption('Delhi');
  await page.getByLabel('City').fill('Delhi');
  await page.getByLabel('Address').fill('Okhla');
  await page.getByLabel('User ID (login)').fill(`${code}ASP`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(`${code}ASP`, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Add User' }).click();
  await page.getByLabel(/^Name\b/).fill('Sunil Engineer');
  await page.getByLabel('Role').selectOption('Engineer');
  await page.getByLabel(/^ASP( \*)?$/).selectOption({ index: 1 });
  await page.getByLabel('Login ID').fill(`${code}ENG`);
  await page.getByLabel('Password').fill(PW);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(`${code}ENG`, { timeout: 30_000 });
  await expect(page.getByRole('cell', { name: `${code}ENG` })).toBeVisible();
  await page.screenshot({ path: 'test-results/super-add-service.png', fullPage: true });

  // they can sign in, and see their own company only
  await panelLogin(page, '/distributor/login', `${code}RAVI`, PW);
  await expect(page.locator('.dms-side')).toContainText('Add Corp', { timeout: 30_000 });
  await panelLogin(page, '/distributor/service/login', `${code}ASP`, PW);
  await expect(page.locator('.dms-side')).toContainText('Add Corp', { timeout: 30_000 });
});
