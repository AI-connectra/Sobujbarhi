import { test, expect } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
test('range, spreadsheets, PDF authorization, batches and bulk media', async ({
  page,
  request,
}, info) => {
  test.skip(!process.env.E2E_OWNER_EMAIL || !process.env.E2E_OWNER_PASSWORD, 'Use test owner')
  const origin = 'http://localhost:3000'
  const headers = { origin }
  const guest = await request.post('/api/shop', {
    headers,
    data: {
      action: 'checkout',
      token: randomUUID(),
      method: 'Cash on Delivery',
      total: 1590,
      name: 'Example ক্রেতা',
      phone: '01700000000',
      zone: 'Inside City',
      address: 'ঢাকা Road 12',
      lines: ['p-101', 'p-202'].map((productId) => ({ productId, qty: 1, bundle: 'bundle-indoor' })),
    },
  })
  expect(guest.ok()).toBeTruthy()
  const { order, token } = await guest.json()
  const invoice = (key: string) =>
    request.post('/api/invoice', { headers, form: { id: order.id, token: key } })
  expect((await invoice(randomUUID())).status()).toBe(404)
  expect((await (await invoice(token)).body()).subarray(0, 4).toString()).toBe('%PDF')
  await page.goto('/')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByLabel('Email').fill(process.env.E2E_OWNER_EMAIL!)
  await page.getByLabel(/Password/).fill(process.env.E2E_OWNER_PASSWORD!)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByRole('button', { name: 'Admin' }).click()
  const tab = (name: string) => page.locator('main .tabs').getByText(name, { exact: true }).click()
  const download = async (name: string, file: string) => {
    const pending = page.waitForEvent('download')
    await page.getByRole('button', { name, exact: true }).first().click()
    const doc = await pending
    expect(doc.suggestedFilename()).toContain(file.slice(file.lastIndexOf('.')))
    await doc.saveAs(info.outputPath(file))
    expect(readFileSync(info.outputPath(file)).length).toBeGreaterThan(20)
  }
  await page.getByLabel('Through', { exact: true }).fill('2000-01-01')
  await expect(page.getByText('Sales will appear here after your first order.')).toBeVisible()
  await page.getByText('All dates', { exact: true }).click()
  await download('Excel · all sheets', 'sales.xlsx')
  await download('CSV · selected', 'sales.csv')
  await tab('Accounting')
  await page.getByLabel('Report', { exact: true }).selectOption('Trial balance')
  await expect(page.getByText('Totals', { exact: true })).toBeVisible()
  await download('Excel · all sheets', 'books.xlsx')
  await tab('Batches')
  await expect(page.getByText(/FIFO batches/)).toBeVisible()
  await tab('Media')
  const folder = 'Leaves-' + randomUUID().slice(0, 6)
  await page.getByLabel('New folder').fill(folder)
  await page.getByText('Create folder', { exact: true }).click()
  await page.getByLabel('Current folder').selectOption(folder)
  await page.locator('input[type=file]').setInputFiles(['public/icon-192.png', 'public/icon-512.png'])
  await expect(page.getByText('2 uploaded.', { exact: true })).toBeVisible()
  await expect(page.getByText('icon-192.png', { exact: true })).toBeVisible()
  await tab('Orders')
  await page.locator('summary').filter({ hasText: order.id }).click()
  await page.getByRole('button', { name: 'Invoice', exact: true }).click()
  await download('Download invoice · PDF', 'invoice.pdf')
})
