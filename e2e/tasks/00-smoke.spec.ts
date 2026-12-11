// Playwright smoke test for task 00. Copy to e2e/tasks/00-smoke.spec.ts.
// Assumes: API on :4000, web on :5174, test admin from seed-users.json, Customer + Item metadata loaded.
import { test, expect } from '@playwright/test';

const WEB = 'http://localhost:5174';
const ADMIN_EMAIL = process.env.TESSERA_ADMIN_EMAIL ?? '';
const ADMIN_PASSWORD = process.env.TESSERA_ADMIN_PASSWORD ?? '';

test('login, create a customer from the generated form, see it in the list', async ({ page }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Set TESSERA_ADMIN_EMAIL and TESSERA_ADMIN_PASSWORD to the local test admin');
  // Unique per run so the test can be repeated without resetting the database.
  const name = `Test Customer ${Date.now()}`;
  await page.goto(`${WEB}/login`);
  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await page.getByRole('link', { name: 'Customer' }).click();
  await page.getByRole('button', { name: 'New' }).click();
  await page.getByLabel('Customer name').fill(name);
  await page.getByLabel('Credit limit').fill('750');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved')).toBeVisible();

  await page.getByRole('link', { name: 'Customer' }).click();
  await expect(page.getByRole('row', { name: new RegExp(name) })).toBeVisible();
});

test('required field validation is enforced by the generated form', async ({ page }) => {
  test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'Set TESSERA_ADMIN_EMAIL and TESSERA_ADMIN_PASSWORD to the local test admin');
  await page.goto(`${WEB}/login`);
  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  // Wait until the login has completed (session cookie set) before navigating directly.
  await expect(page.getByRole('link', { name: 'Customer' })).toBeVisible();
  await page.goto(`${WEB}/app/customer/new`);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText(/Customer name is required/i)).toBeVisible();
});
