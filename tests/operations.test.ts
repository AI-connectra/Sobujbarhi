import { test, expect } from 'vitest'
import { sql } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { db, one, rows, record } from '../lib/server'
import { place, changeOrder } from '../lib/orders'
import { staffAction } from '../lib/staff'
import { rights, today } from '../lib/shop'
import { statements, due, within } from '../lib/books'
import { csv, workbook } from '../lib/download'
import { unzipSync, strFromU8 } from 'fflate'

test('report boundaries, cumulative balances and text-safe exports', () => {
  const data = statements(
    [
      { day: '2026-01-01', debit: 'Cash', credit: 'Capital', amount: 500 },
      { day: '2026-02-01', debit: 'Operating expenses', credit: 'Cash', amount: 120 },
    ],
    '2026-02-01',
    '2026-02-01',
  )
  expect(within('2026-02-01', '2026-02-01', '2026-02-01')).toBe(true)
  expect(data['Cash flow'].at(-1)).toEqual(['Closing cash', 380])
  expect(data['Income statement'].at(-1)).toEqual(['Net profit', -120])
  expect(data['Balance sheet'].at(-1)).toEqual(['Liabilities and equity', 380])
  expect(csv([['=test', 'a"b', -1]])).toContain("'=test")
  const files = unzipSync(
    workbook({
      Orders: [
        ['Total', 'Product'],
        [12, '=A1'],
      ],
    }),
  )
  expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain('<v>12</v>')
  expect(strFromU8(files['xl/worksheets/sheet1.xml'])).not.toContain('<f>')
})
test.skipIf(process.env.VR_DISPOSABLE_DB !== 'yes')(
  'lot allocation, cancellation, supplier credit, receipt and double-entry statements',
  async () => {
    expect(['127.0.0.1', 'localhost']).toContain(new URL(process.env.DATABASE_URL!).hostname)
    const product = randomUUID(),
      u = { id: randomUUID(), role: 'Owner', access: rights('Owner') }
    const staff = (op: string, b: any) => staffAction({ op, ...b }, u)
    await db.execute(
      sql`insert into products(id,name,category,price,unit) values(${product},'Jade','Indoor Plants',300,'pot')`,
    )
    const supplier = (await record(db, 'supplier', u.id, { name: 'Test grower' })).id
    const start = (await one(sql`select coalesce(max(id),0) as n from journal`)).n
    const purchase = async (batch: string, unitCost: number, paid: number) => {
      await staff('purchase', { product, supplier, batch, qty: 3, unitCost, paid })
      const po = await one(
        sql`select id from entries where kind='purchase' and data->>'product'=${product} and data->>'batch'=${batch}`,
      )
      await staff('receive', { id: po.id })
      return po.id
    }
    const first = await purchase('AA', 100, 300)
    const second = await purchase('BB', 140, 0)
    const buy = () =>
      place(
        {
          token: randomUUID(),
          lines: [{ productId: product, qty: 4 }],
          total: 1270,
          name: 'Buyer',
          address: 'Sample street',
          zone: 'Inside City',
          phone: '01700000000',
          method: 'Cash on Delivery',
        },
        null,
      )
    const stock = async () =>
      (await rows(sql`select remaining from lots where product=${product} order by id`)).map(
        (x) => x.remaining,
      )
    const { order } = await buy()
    expect(await stock()).toEqual([0, 2])
    expect(order.items[0].cost).toBeUndefined()
    await expect(staff('return', { id: first, qty: 1, reason: 'Damage' })).rejects.toThrow()
    await changeOrder({ op: 'state', id: order.id, status: 'Cancelled' }, u)
    expect(await stock()).toEqual([3, 3])
    await staff('return', { id: first, qty: 1, reason: 'Defect' })
    await staff('recover', { id: first, amount: 100, reason: 'Cash receipt' })
    await staff('return', { id: second, qty: 1, reason: 'Rejected' })
    await staff('pay', { id: second, amount: 280 })
    expect(due((await one(sql`select data from entries where id=${first}`)).data)).toBe(0)
    expect(await stock()).toEqual([2, 2])
    const id = (await buy()).order.id
    for (const status of ['Processing', 'Shipped', 'Delivered'])
      await changeOrder({ op: 'state', id, status }, u)
    await changeOrder({ op: 'collect', id, checked: true, amount: 1270 }, u)
    await staff('expense', { amount: 50, date: today(), description: 'Supplies' })
    await staff('journal', {
      date: today(),
      amount: 500,
      debit: 'Cash',
      credit: 'Capital',
      memo: 'Owner investment',
    })
    const j = await rows(
      sql`select day::text,debit,credit,amount::float8 from journal where id>${start} and (memo like ${'%' + id + '%'} or actor=${u.id} or memo like ${'%' + first + '%'} or memo like ${'%' + second + '%'} or memo like ${'%' + product + '%'})`,
    )
    const reports = statements(j, '', '')
    expect(reports['Income statement'].at(-1)).toEqual(['Net profit', 740])
    expect(reports['Balance sheet'].at(-1)).toEqual(['Liabilities and equity', 1240])
    expect(reports['Cash flow'].at(-1)).toEqual(['Closing cash', 1240])
    expect(await stock()).toEqual([0, 0])
  },
)
test.skipIf(process.env.VR_DISPOSABLE_DB !== 'yes')(
  'legacy opening stock is split only once against a verified purchase',
  async () => {
    expect(['127.0.0.1', 'localhost']).toContain(new URL(process.env.DATABASE_URL!).hostname)
    const product = 'p-103',
      owner = { id: randomUUID(), role: 'Owner' }
    const opening = await one(sql`select * from lots where opening and product=${product}`)
    const po = await record(db, 'purchase', owner.id, {
      product,
      unitCost: 35,
      batch: 'Legacy',
      received: true,
      qty: 3,
      paid: 105,
    })
    await staffAction({ op: 'openingCost', product, cost: 25 }, owner)
    const b = { op: 'identify', product, id: po.id, date: '2020-04-02', qty: 2, checked: true }
    await staffAction(b, owner)
    await expect(staffAction(b, owner)).rejects.toThrow()
    const lots = await rows(sql`select * from lots where product=${product} order by received,id`)
    expect(lots[0].purchase).toBe(po.id)
    expect(lots[0].remaining + lots[1].remaining).toBe(opening.units)
    expect(lots[1].cost).toBe(25)
  },
)
