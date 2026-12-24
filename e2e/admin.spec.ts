import { test, expect } from '@playwright/test'
test('staff sign in, dashboard and stock controls', async ({ page }) => {
  test.skip(!process.env.E2E_OWNER_EMAIL || !process.env.E2E_OWNER_PASSWORD, 'Use test owner')
  await page.goto('/')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByLabel('Email').fill(process.env.E2E_OWNER_EMAIL!)
  await page.getByLabel(/Password/).fill(process.env.E2E_OWNER_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Admin' }).click()
  await expect(page.getByText(/Collected, delivered/)).toBeVisible()
  for (const label of [
    'Inventory',
    'Suppliers',
    'Expenses',
    'Customers',
    'Inbox',
    'Campaigns',
    'Settings',
    'Orders',
  ]) {
    await page.locator('main .tabs').getByText(label, { exact: true }).click()
    await expect(page.locator('main .tabs .selected')).toHaveText(label)
  }
})
test('guest checkout and private tracking', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Add combo' }).first().click()
  await page.getByRole('button', { name: 'Checkout' }).click()
  await page.getByLabel('Full name').fill('Test Guest')
  await page.getByLabel('Mobile').fill('01700000000')
  await page.getByLabel('Full delivery address').fill('Test address')
  await page.getByRole('button', { name: 'Place order' }).click()
  await expect(page.getByText('Order received', { exact: true })).toBeVisible()
  await page.locator('dialog').getByRole('button', { name: 'Track order' }).click()
  await page.getByRole('button', { name: 'Look up order' }).click()
  await expect(page.getByText('Pending · Due')).toBeVisible()
  await expect(page.locator('dialog')).not.toContainText('Test Guest')
})
