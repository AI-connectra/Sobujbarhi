import { test, expect } from 'vitest'
import { sql } from 'drizzle-orm'
import { db, one } from '../lib/server'
import { today, later } from '../lib/shop'
import { admin, staffAction } from '../lib/staff'
import { dashboard, memberAction } from '../lib/members'
import { stock } from '../lib/orders'
import { visitDate } from '../lib/work'

test('monthly schedules keep the original anchor', () => {
  expect(visitDate('2028-01-31', 1, 'Monthly')).toBe('2028-02-29')
  expect(visitDate('2028-01-31', 2, 'Monthly')).toBe('2028-03-31')
})
test.skipIf(process.env.VR_DISPOSABLE_DB !== 'yes')(
  'service lifecycle, staff boundaries, materials, payment, HR',
  async () => {
    expect(['localhost', '127.0.0.1']).toContain(new URL(process.env.DATABASE_URL!).hostname)
    async function user(role: string) {
      const id = crypto.randomUUID()
      await db.execute(
        sql`insert into "user"(id,name,email,"emailVerified","createdAt","updatedAt") values(${id},${role},${id + '@example.org'},false,now(),now())`,
      )
      await db.execute(sql`insert into members(id,role) values(${id},${role})`)
      return { role, id }
    }
    const client = await user('Customer'),
      tech = await user('Technician'),
      other = await user('Technician'),
      hr = await user('HR'),
      office = await user('Coordinator'),
      books = await user('Accountant')
    const booking = {
      op: 'book',
      tech: tech.id,
      uid: client.id,
      service: 'Roof garden care',
      site: 'Dhaka test roof',
      phone: '01700000000',
      instructions: 'Ring bell',
      day: today(),
      time: '09:00',
      duration: 60,
      fee: 850,
      count: 2,
      repeat: 'Weekly',
    }
    await expect(staffAction(booking, client)).rejects.toThrow('Access denied')
    await staffAction(booking, office)
    await expect(staffAction({ ...booking, time: '09:30' }, office)).rejects.toThrow('Overlapping')
    const [v, w] = (await admin(tech)).visits
    expect(v.fee).toBeNull()
    expect(w.day).toBe(later(7))
    expect((await admin(other)).visits).toHaveLength(0)
    expect((await dashboard(client)).visits).toHaveLength(2)
    expect((await dashboard(other)).visits).toHaveLength(0)
    const leave = { op: 'attendance', day: w.day, state: 'Leave', employee: tech.id }
    await expect(staffAction(leave, hr)).rejects.toThrow('Reassign')
    await staffAction({ ...booking, op: 'moveVisit', id: w.id, revision: 0, day: later(8) }, office)
    await staffAction(leave, hr)
    await expect(staffAction({ ...booking, time: '11:00' }, office)).rejects.toThrow('unavailable')
    expect((await admin(tech)).visits).toHaveLength(2)
    await staffAction({ op: 'cancelVisit', id: w.id, revision: 1, report: 'Customer request' }, office)
    const product = crypto.randomUUID()
    await db.execute(
      sql`insert into products(id,name,category,price,unit) values(${product},'Soil','Indoor Plants',300,'bag')`,
    )
    await stock(db, product, 2, 'Opening', office.id, '', { cost: 50 })
    const done = {
      op: 'finishVisit',
      id: v.id,
      revision: 0,
      report: 'Soil replaced',
      items: [{ product, qty: 1 }],
    }
    await expect(staffAction(done, other)).rejects.toThrow('unavailable')
    await expect(staffAction({ ...done, items: [{ product, qty: 3 }] }, tech)).rejects.toThrow(
      'Insufficient',
    )
    await staffAction(done, tech)
    await expect(staffAction(done, tech)).rejects.toThrow('changed')
    expect((await one(sql`select stock from products where id=${product}`)).stock).toBe(1)
    const pay = { op: 'collect', id: v.id, revision: 1, amount: 300 }
    await expect(staffAction(pay, office)).rejects.toThrow('Access denied')
    await staffAction(pay, books)
    await expect(staffAction(pay, books)).rejects.toThrow('changed')
    await expect(staffAction({ ...pay, revision: 2, amount: 551 }, books)).rejects.toThrow('balance')
    expect((await dashboard(client)).visits[0].paid).toBe(300)
    const salary = { op: 'salary', period: today().slice(0, 7), employee: tech.id, amount: 25000 }
    await staffAction(salary, hr)
    await expect(staffAction(salary, hr)).rejects.toThrow()
    expect((await admin(hr)).payroll).toHaveLength(1)
    const journal = (await admin(books)).journal.filter((j: any) => j.memo.includes(v.id))
    expect(journal.map((j: any) => [j.debit, j.credit, j.amount])).toEqual([
      ['Cost of sales', 'Inventory', 50],
      ['Receivables', 'Service income', 850],
      ['Cash', 'Receivables', 300],
    ])

    const job = { ...booking, service: 'Roof garden installation', time: '14:00', count: 1 }
    await memberAction(
      { ...job, action: 'inquiry', area: 300, preferred: '', brief: 'Install roof planters' },
      client,
    )
    const req = (await admin(office)).inquiries.find((r) => r.uid === client.id)!
    const offer = {
      action: 'staff',
      op: 'quoteService',
      fee: job.fee,
      scope: 'Two raised beds',
      id: req.id,
    }
    await expect(staffAction(offer, tech)).rejects.toThrow('Access denied')
    await staffAction(offer, office)
    const accept = { action: 'acceptQuote', id: req.id }
    await expect(memberAction(accept, other)).rejects.toThrow('Access denied')
    await memberAction(accept, client)
    const convert = { ...job, inquiry: req.id }
    await expect(staffAction({ ...convert, fee: 999 }, office)).rejects.toThrow('accepted quote')
    await staffAction(convert, office)
    await expect(staffAction(convert, office)).rejects.toThrow('accepted quote')
    expect((await dashboard(client)).entries.find((e) => e.id === req.id)?.data.state).toBe('Booked')
  },
)
