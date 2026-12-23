import { test, expect, vi } from 'vitest'
import { sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { pool, auth } from '../lib/auth'
import { db, one, record } from '../lib/server'
import { today, later } from '../lib/shop'
import { jobs } from '../lib/jobs'
import { place } from '../lib/orders'
import { validatePayment } from '../lib/providers'

// This suite writes orders and runs scheduled work. Only use a disposable, seeded local database.
test.skipIf(process.env.VR_DISPOSABLE_DB !== 'yes')(
  'scheduled orders and hosted payment lifecycle with simulated gateway',
  async () => {
    const url = new URL(process.env.DATABASE_URL!)
    expect(['127.0.0.1', 'localhost']).toContain(url.hostname)
    expect(process.env.TWILIO_AUTH_TOKEN).toBeFalsy()
    const buyer = (
      await auth().api.signUpEmail({
        body: { name: 'Garden test', email: randomUUID() + '@example.test', password: randomUUID() },
      })
    ).user
    const uid = buyer.id
    await db.execute(sql`insert into members(id) values(${uid})`)
    const delivery = {
      name: 'Garden test',
      phone: '01700000000',
      address: 'Delivery lane',
      zone: 'Inside City',
    }
    const plan = await record(db, 'plan', uid, {
      ...delivery,
      token: randomUUID(),
      enabled: true,
      next: today(),
      days: 30,
      qty: 1,
      cap: 800,
      product: 'p-202',
      title: 'Test food',
    })
    await record(db, 'garden', uid, {
      name: 'Basil',
      waterDue: today(),
      feedDue: later(1),
      repotDue: later(30),
    })
    await Promise.all([jobs(), jobs()])
    expect((await one(sql`select count(*)::int n from orders where uid=${uid}`)).n).toBe(1)
    expect(
      (await one(sql`select count(*)::int n from messages where uid=${uid} and body like 'Basil%'`)).n,
    ).toBe(1)
    expect((await one(sql`select data from entries where id=${plan.id}`)).data.next).toEqual(later(30))
    vi.stubEnv('SSLCOMMERZ_MODE', 'live')
    vi.stubEnv('SSLCOMMERZ_ID', 'mock')
    vi.stubEnv('SSLCOMMERZ_PASSWORD', 'mock')
    vi.stubEnv('BETTER_AUTH_URL', 'https://example.test')
    const online = () =>
      place(
        {
          ...delivery,
          lines: [{ productId: 'p-202', qty: 1 }],
          total: 560,
          method: 'Online',
          email: buyer.email,
          postcode: '1207',
          city: 'Dhaka',
          token: randomUUID(),
        },
        buyer,
      )
    const { order } = await online()
    const receipt = {
      status: 'VALID',
      tran_id: order.id,
      amount: '560.00',
      currency: 'BDT',
      risk_level: '0',
      bank_tran_id: randomUUID(),
      card_type: 'bKash',
    }
    const gateway = vi.fn().mockImplementation(() => Response.json(receipt))
    vi.stubGlobal('fetch', gateway)
    try {
      receipt.amount = '559.00'
      await expect(validatePayment('mock')).rejects.toThrow('Payment mismatch')
      expect((await one(sql`select paid from orders where id=${order.id}`)).paid).toBe('Awaiting')
      receipt.amount = '560.00'
      expect(await validatePayment('mock')).toBe('Paid')
      expect(await validatePayment('mock')).toBe('Paid')
      expect(gateway.mock.calls[0][0]).toContain('/validator/api/validationserverAPI.php')
      const second = await online()
      receipt.tran_id = second.order.id
      receipt.bank_tran_id = randomUUID()
      receipt.card_type = 'Nagad'
      receipt.risk_level = '1'
      expect(await validatePayment('risk')).toBe('Review')
      const late = await online()
      receipt.tran_id = late.order.id
      receipt.bank_tran_id = randomUUID()
      receipt.risk_level = '0'
      await db.execute(
        sql`update orders set created_at=now()-interval '3 hours' where id=${late.order.id}`,
      )
      await jobs()
      expect((await one(sql`select status from orders where id=${late.order.id}`)).status).toBe(
        'Cancelled',
      )
      expect(await validatePayment('late')).toBe('Review')
    } finally {
      vi.unstubAllGlobals()
      vi.unstubAllEnvs()
      await pool.end()
    }
  },
  20000,
)
