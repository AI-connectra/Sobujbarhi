import { test, expect, vi, afterEach } from 'vitest'
import { paymentLink, courier, assess, sendSms } from '../lib/providers'
import { env } from '../lib/server'
afterEach(() => {
  vi.unstubAllGlobals()
})
const o = {
  id: 'VR-SAMPLE',
  customer_name: 'Test',
  address: 'Sample',
  phone: '01700000000',
  extra: { email: 'example@example.test', city: 'Dhaka', postcode: '1207' },
  items: [{ qty: 2 }],
  total: 100,
}
Object.assign(env, {
  SSLCOMMERZ_ID: 'dummy',
  SSLCOMMERZ_PASSWORD: 'dummy',
  SSLCOMMERZ_MODE: 'sandbox',
  BETTER_AUTH_URL: 'https://example.test',
  STEADFAST_KEY: 'dummy',
  STEADFAST_SECRET: 'dummy',
  TWILIO_ACCOUNT_SID: 'dummy',
  TWILIO_AUTH_TOKEN: 'dummy',
  TWILIO_FROM: 'dummy',
  PLANT_ID_KEY: 'dummy',
})
test('mock checkout and redirect allowlist', async () => {
  const url = 'https://sandbox.sslcommerz.com/pay'
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ status: 'SUCCESS', GatewayPageURL: url }))
      .mockResolvedValueOnce(
        Response.json({ status: 'SUCCESS', GatewayPageURL: 'https://example.net/' }),
      ),
  )
  expect(await paymentLink(o)).toBe(url)
  await expect(paymentLink(o)).rejects.toThrow()
})
test('mock consignment collects only unpaid balance', async () => {
  const f = vi
    .fn()
    .mockImplementation(() =>
      Response.json({ consignment: { tracking_code: 'TEST', status: 'in_review' } }),
    )
  vi.stubGlobal('fetch', f)
  expect((await courier({ ...o, paid: 'Paid' }, false)).tracking).toBe('TEST')
  await courier({ ...o, paid: 'Due' }, false)
  expect(f.mock.calls.map((call) => JSON.parse(call[1].body).cod_amount)).toEqual([0, 100])
})
test('mock SMS and plant classification', async () => {
  const f = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ sid: 'dummy' }))
    .mockResolvedValueOnce(
      Response.json({
        result: {
          is_plant: { binary: true },
          is_healthy: { binary: false },
          disease: { suggestions: [{ name: 'Sample', probability: 0.71 }] },
        },
      }),
    )
  vi.stubGlobal('fetch', f)
  await sendSms('01700000000', 'Test')
  expect(f.mock.calls[0][1].body.get('To')).toBe('+8801700000000')
  expect(await assess(Buffer.from('sample'))).toBe('Sample 71%')
})
