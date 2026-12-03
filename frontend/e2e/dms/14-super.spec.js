/**
 * Super Admin (/super): sees the current company (Haion), creates a new company with its own Distributor and
 * Service panels, the new company's admin signs in and sees none of Haion's data, suspend blocks sign-in.
 * Needs the local stack + crm-demo-seed + `SUPER_ADMIN_PASSWORD='Super@Demo123' node scripts/platform-superadmin.js`.
 */
import { test, expect } from '@playwright/test';

const SA = { id: 'SUPERADMIN', pw: 'Super@Demo123' };
const code = `T${String(Date.now()).slice(-6)}`;
const admin = { id: `${code}ADMIN`, pw: 'Beta@12345' };

async function fresh(page) {
  await page.context().clearCookies();
  await page.goto('/super/login');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
}
async function serviceLogin(page, id, pw) {
  await fresh(page);
  await page.goto('/distributor/service/login');
  await page.getByLabel('USER ID').fill(id);
  await page.getByLabel('PASSWORD').fill(pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
}

test('super admin creates a company; data stays separate; suspend blocks it', async ({ page }) => {
  test.setTimeout(300_000);
  page.on('dialog', (d) => d.accept());
  await fresh(page);
  await page.goto('/super/login');
  await page.getByLabel('USER ID').fill(SA.id);
  await page.getByLabel('PASSWORD').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.locator('.dms-alert')).toContainText(/invalid/i);
  await page.getByLabel('PASSWORD').fill(SA.pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Companies' })).toBeVisible({ timeout: 30_000 });
  const haion = page.locator('tr', { hasText: 'HAION' });
  await expect(haion).toContainText('Active');
  await expect(haion).toContainText(/\d+ \(\d+\)/); // service jobs of the current company

  // create the company
  await page.getByRole('button', { name: 'New Company' }).click();
  await page.getByLabel('Company Name').fill('Beta Corp');
  await page.getByLabel('Company Code').fill(code);
  await page.getByRole('textbox', { name: /^Admin Name/ }).fill('Beta Admin');
  await page.getByRole('textbox', { name: /^Admin Login ID/ }).fill(admin.id);
  await page.getByRole('textbox', { name: /^Admin Password/ }).fill(admin.pw);
  await page.getByRole('button', { name: 'Create Company' }).click();
  await expect(page.locator('.dms-alert.ok')).toContainText(admin.id, { timeout: 30_000 });
  const row = page.locator('tr', { hasText: code });
  await expect(row).toContainText('Beta Corp');
  await expect(row).toContainText('0 (0)');
  await page.screenshot({ path: 'test-results/super-companies.png' });

  // company detail: every role of both panels
  await haion.getByRole('link', { name: 'View details' }).click();
  await expect(page.getByText('Distributor roles')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('cell', { name: 'Sales Executive' })).toBeVisible();
  await page.screenshot({ path: 'test-results/super-detail-dms.png', fullPage: true });
  await page.getByRole('button', { name: 'Service', exact: true }).click();
  await expect(page.getByText('Service roles')).toBeVisible();
  await expect(page.getByRole('cell', { name: 'PY0003', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/super-detail-service.png' });
  await page.getByRole('link', { name: 'All companies' }).click();

  // the new company's admin: Service and Distributor open, empty, branded
  await serviceLogin(page, admin.id, admin.pw);
  await expect(page.locator('.dms-side')).toContainText('Beta Corp', { timeout: 30_000 });
  await expect(page.locator('.dms-tile').first()).toContainText('0');
  await page.goto('/distributor/service/jobs/search');
  await expect(page.getByText('No data available in table')).toBeVisible({ timeout: 20_000 });
  await page.goto('/distributor/home');
  await expect(page.locator('.dms-side')).toContainText('Beta Corp', { timeout: 30_000 });

  // Haion users still see Haion
  await serviceLogin(page, 'PY0003', 'DmsDemo@123');
  await expect(page.locator('.dms-side')).toContainText('Haion', { timeout: 30_000 });
  await page.goto('/distributor/service/jobs/asp');
  await expect(page.locator('.dms-table tbody tr').first()).not.toContainText('No data', { timeout: 20_000 });

  // suspend → blocked; activate → back
  await fresh(page);
  await page.goto('/super/login');
  await page.getByLabel('USER ID').fill(SA.id);
  await page.getByLabel('PASSWORD').fill(SA.pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.locator('tr', { hasText: code }).getByRole('button', { name: 'Suspend' }).click();
  await expect(page.locator('tr', { hasText: code })).toContainText('Suspended', { timeout: 20_000 });
  await serviceLogin(page, admin.id, admin.pw);
  await expect(page.locator('.dms-alert')).toContainText(/suspended/i, { timeout: 30_000 });
  await fresh(page);
  await page.goto('/super/login');
  await page.getByLabel('USER ID').fill(SA.id);
  await page.getByLabel('PASSWORD').fill(SA.pw);
  await page.getByRole('button', { name: 'Sign In', exact: true }).click();
  await page.locator('tr', { hasText: code }).getByRole('button', { name: 'Activate' }).click();
  await expect(page.locator('tr', { hasText: code })).toContainText('Active', { timeout: 20_000 });
});
