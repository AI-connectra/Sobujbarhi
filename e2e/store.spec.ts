import { test, expect, APIRequestContext } from '@playwright/test'
import { randomUUID } from 'node:crypto'
const origin = 'http://localhost:3000'
const customer = () => ({
  name: 'Sample Gardener',
  email: randomUUID() + '@example.test',
  password: randomUUID(),
})
async function post(r: APIRequestContext, data: any, url = '/api/shop') {
  const res = await r.post(url, { data, headers: { origin } })
  const value = await res.json()
  expect(res.ok(), url + ' · ' + (value.error || value.message || res.status())).toBeTruthy()
  return value
}
test('public catalog and staff boundary', async ({ request }) => {
  const publicData = await (await request.get('/api/shop?view=catalog')).json()
  expect(publicData.orders).toBeUndefined()
  expect(publicData.products[0].cost).toBeUndefined()
  expect(
    (
      await request.post('/api/shop', { headers: { origin }, data: { action: 'staff', op: 'settings' } })
    ).status(),
  ).toBe(401)
  expect((await request.get('/api/cron')).status()).toBe(403)
  expect((await request.get('/api/orders')).status()).toBe(404)
})
test('mobile storefront, translation, product SEO and combo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'বাংলা' }).click()
  await expect(page.getByText('কেনাকাটা করুন')).toBeVisible()
  await page.getByRole('button', { name: 'English' }).click()
  await page.getByRole('button', { name: 'Add combo' }).first().click()
  await expect(page.getByRole('dialog')).toContainText('৳1,590')
  await page.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('link', { name: 'Monstera Deliciosa' }).first().click()
  await expect(page).toHaveTitle(/Monstera/)
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1)
  expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
})
test('registration, personal garden and sign out', async ({ page }) => {
  const u = customer()
  await page.goto('/')
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByText('Create an account').click()
  await page.getByLabel('Name', { exact: true }).fill(u.name)
  await page.getByLabel('Email', { exact: true }).fill(u.email)
  await page.getByLabel(/Password/).fill(u.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(u.name)).toBeVisible()
  await page.locator('nav').getByText('My garden').click()
  await page.getByRole('button', { name: 'Add plant' }).click()
  await page.getByLabel('Plant name').fill('Kitchen basil')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Kitchen basil' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Care calendar' })).toBeVisible()
  await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/shop') && r.request().method() === 'GET'),
    page.getByRole('button', { name: 'Done', exact: true }).first().click(),
  ])
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: /Grow a little/ })).toBeVisible()
})
test('two checkouts for the final unit, retries, fulfillment and returns', async ({
  request,
  playwright,
}) => {
  test.skip(
    !process.env.E2E_OWNER_EMAIL || !process.env.E2E_OWNER_PASSWORD,
    'Use a disposable test database and owner.',
  )
  const staff = await playwright.request.newContext({ baseURL: origin })
  await post(
    staff,
    { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD },
    '/api/auth/sign-in/email',
  )
  const admin = async () => await (await staff.get('/api/shop?view=staff')).json()
  const name = 'Sample ' + randomUUID().slice(0, 10)
  await post(staff, {
    action: 'staff',
    op: 'product',
    name,
    price: 400,
    cost: 200,
    stock: 1,
    unit: '1 pot',
    category: 'Indoor Plants',
    image: '/images/monstera.jpg',
    care: 'Check moisture',
    tag: '',
    description: 'Test plant',
    details: {
      photos: [],
      size: 'Small',
      light: 'Low',
      effort: 'Easy',
      group: '',
      bn: '',
      bnCare: '',
      bnDesc: '',
    },
  })
  const productId = (await admin()).products.find((p: any) => p.name === name).id
  await post(request, customer(), '/api/auth/sign-up/email')
  expect((await request.get('/api/shop?view=staff')).status()).toBe(403)
  const payload = {
    action: 'checkout',
    lines: [{ productId, qty: 1 }],
    name: 'Test Customer',
    phone: '01700000000',
    address: 'Example test street',
    zone: 'Inside City',
    total: 470,
    method: 'Cash on Delivery',
  }
  const results = await Promise.all(
    [1, 2].map(() =>
      request.post('/api/shop', { headers: { origin }, data: { ...payload, token: randomUUID() } }),
    ),
  )
  expect(results.map((r) => r.status()).sort()).toEqual([200, 400])
  const { order, token } = await results.find((r) => r.ok())!.json()
  expect((await post(request, { ...payload, token })).order.id).toBe(order.id)
  expect((await post(request, { action: 'track', token })).phone).toBeUndefined()
  await post(request, { action: 'order', op: 'cancel', id: order.id })
  expect((await admin()).products.find((p: any) => p.id === productId).stock).toBe(1)
  const id = (await post(request, { ...payload, token: randomUUID() })).order.id
  for (const status of ['Processing', 'Shipped', 'Delivered'])
    await post(staff, { action: 'order', op: 'state', status, id })
  await post(staff, { action: 'order', op: 'collect', amount: 470, checked: true, id })
  await post(request, {
    action: 'review',
    order: id,
    product: productId,
    text: 'Healthy plant',
    rating: 5,
  })
  const profile = await (await request.get('/api/shop')).json()
  expect(profile.me.points).toBe(9)
  expect(
    profile.entries.some((e: any) => e.kind === 'garden' && e.data.product === productId),
  ).toBeTruthy()
  const f = await request.post('/api/photo', {
    headers: { origin },
    multipart: {
      file: {
        name: 'sample.png',
        mimeType: 'image/png',
        buffer: (await import('node:fs')).readFileSync('public/icon-192.png'),
      },
    },
  })
  expect(f.status()).toBe(200)
  const { src } = await f.json()
  await post(request, { action: 'claim', order: id, text: 'Damaged in transit', photo: src })
  const claim = (await admin()).entries.find((e: any) => e.kind === 'claim' && e.data.order === id)
  for (const state of ['Approved', 'Refunded'])
    await post(staff, { action: 'staff', op: 'resolve', id: claim.id, state, answer: 'Test receipt' })
  expect((await (await request.get('/api/shop')).json()).me.points).toBe(0)
  await post(staff, { action: 'staff', op: 'archive', id: productId })
  await staff.dispose()
})

test('wallet IDs are rejected and account tracking stays private after logout', async ({ request }) => {
  const token = randomUUID()
  const payload = {
    action: 'checkout',
    token,
    lines: ['p-101', 'p-202'].map((productId) => ({ productId, qty: 1, bundle: 'bundle-indoor' })),
    name: 'Private Shopper',
    phone: '01700000000',
    address: 'Sample Road',
    zone: 'Inside City',
    total: 1590,
    method: 'Cash on Delivery',
  }
  const send = (data: any) => request.post('/api/shop', { headers: { origin }, data })
  await post(request, customer(), '/api/auth/sign-up/email')
  for (const method of ['bKash', 'Nagad'])
    expect((await send({ ...payload, method, ref: 'SAMPLE123', sender: payload.phone })).status()).toBe(
      400,
    )
  expect((await send({ ...payload, total: 1740 })).status()).toBe(409)
  const { order } = await post(request, payload)
  expect(order).toMatchObject({ discount: 150, total: 1590, paid: 'Due' })
  const cancel = { action: 'order', op: 'cancel', id: order.id }
  await post(request, cancel)
  expect((await send(cancel)).ok()).toBeFalsy()
  await post(request, {}, '/api/auth/sign-out')
  expect((await send({ action: 'track', token })).status()).toBe(404)
  expect((await request.get('/api/shop?view=staff')).status()).toBe(401)
})

test('changing staff access requires a fresh login and restricts inventory staff', async ({
  request,
  playwright,
}) => {
  test.skip(!process.env.E2E_OWNER_EMAIL || !process.env.E2E_OWNER_PASSWORD, 'Use test owner')
  const owner = await playwright.request.newContext({ baseURL: origin })
  await post(
    owner,
    { email: process.env.E2E_OWNER_EMAIL, password: process.env.E2E_OWNER_PASSWORD },
    '/api/auth/sign-in/email',
  )
  const person = customer()
  test.setTimeout(110000)
  const register = () => request.post('/api/auth/sign-up/email', { headers: { origin }, data: person })
  let registration = await register()
  if (registration.status() === 429) {
    await new Promise((resolve) => setTimeout(resolve, 61000))
    registration = await register()
  }
  expect(registration.ok()).toBeTruthy()
  const uid = (await (await request.get('/api/shop')).json()).me.id
  const change = (role: string) => post(owner, { action: 'staff', op: 'role', uid, role })
  await change('Inventory')
  expect((await request.get('/api/shop?view=staff')).status()).toBe(401)
  await post(request, { email: person.email, password: person.password }, '/api/auth/sign-in/email')
  const desk = await (await request.get('/api/shop?view=staff')).json()
  expect(desk.products.length).toBeGreaterThan(0)
  expect(desk.orders).toEqual([])
  expect(desk.customers).toEqual([])
  await change('Customer')
  expect((await request.get('/api/shop?view=staff')).status()).toBe(401)
  await owner.dispose()
})
