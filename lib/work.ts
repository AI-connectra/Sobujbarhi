import { convertRequest } from './requests'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db, rows, one, record, notify, Conn } from './server'
import { rights, Row, check, today, later } from './shop'
import { phone, address, id, name, stock } from './orders'

export async function workData(u: Row) {
  const { schedule, field, books, hr } = rights(u.role)
  const visits =
    schedule || field || books
      ? await rows(sql`select v.id,v.day::text,v.slot,v.duration,v.service,v.customer,v.status,v.report,v.closed,v.revision,t.name technician,
 ${books || schedule ? sql`v.fee,v.paid` : sql`null as fee,null as paid`}
 ${schedule || field ? sql`,v.uid,v.tech,v.site,v.phone,v.instructions` : sql``}
 from visits v join "user" t on t.id=v.tech where ${field ? sql`v.tech=${u.id}` : sql`true`} order by v.day,v.slot`)
      : []
  const team =
    hr || schedule
      ? await rows(
          sql`select m.id,m.role,t.name,t.email from members m join "user" t on t.id=m.id where ${hr ? sql`m.role<>'Customer'` : sql`m.role='Technician'`} order by t.name`,
        )
      : []
  const clients = schedule
    ? await rows(
        sql`select t.id,t.name,t.email,m.phone from "user" t left join members m on t.id=m.id where coalesce(m.role,'Customer')='Customer' order by t.name`,
      )
    : []
  const supplies =
    field || schedule
      ? await rows(
          sql`select id,name,unit,stock from products where stock>0 and not archived order by name`,
        )
      : []
  const days = hr
    ? await rows(
        sql`select w.employee,w.state,w.day::text,t.name from workdays w join "user" t on w.employee=t.id order by w.day desc`,
      )
    : []
  const payroll = hr
    ? await rows(
        sql`select p.employee,p.period::text,p.amount,p.paid_on::text,t.name from payroll p join "user" t on p.employee=t.id order by p.period desc`,
      )
    : []
  const inquiries = schedule
    ? await rows(
        sql`select e.id,e.uid,e.data,e.created,t.name,t.email from entries e join "user" t on e.uid=t.id where kind='inquiry' order by e.created desc`,
      )
    : []
  return { inquiries, visits, team, clients, supplies, days, payroll }
}
export async function guardRole(c: Conn, uid: string, role: string) {
  const m = await one(sql`select role from members where id=${uid} for update`, c)
  if (m?.role === 'Technician' && role !== m.role)
    check(
      !(await one(sql`select id from visits where tech=${uid} and status='Scheduled'`, c)),
      'Reassign open visits first',
    )
}
const amount = z.int().positive().max(10000000)
const timing = z.object({
  day: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  duration: z.int().min(15).max(720),
  tech: id,
})
export function visitDate(day: string, index: number, repeat: string) {
  if (repeat !== 'Monthly') return later(index * (repeat === 'Weekly' ? 7 : 14), day)
  const d = new Date(day)
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + index + 1, 0))
  last.setUTCDate(Math.min(last.getUTCDate(), d.getUTCDate()))
  return last.toISOString().slice(0, 10)
}
async function available(c: Conn, b: Row, except: string) {
  const { day, time, duration, tech } = timing.parse(b)
  const [hour, min] = time.split(':').map(Number),
    slot = hour * 60 + min
  check(day >= today() && slot + duration <= 1440, 'Choose today or later and finish by midnight')
  check(
    await one(sql`select id from members where id=${tech} and role='Technician' for update`, c),
    'Choose a technician',
  )
  check(
    !(await one(
      sql`select 1 from workdays where employee=${tech} and day=${day} and state<>'Present'`,
      c,
    )),
    'Technician unavailable on ' + day,
  )
  check(
    !(await one(
      sql`select 1 from visits where tech=${tech} and day=${day} and status='Scheduled' and id::text<>${except} and slot<${slot + duration} and slot+duration>${slot}`,
      c,
    )),
    'Overlapping visit on ' + day,
  )
  return slot
}
export async function workAction(b: Row, u: Row) {
  const { schedule, field, books, hr } = rights(u.role)
  const allowed: Record<string, boolean> = {
    book: schedule,
    moveVisit: schedule,
    cancelVisit: schedule,
    finishVisit: field || schedule,
    collect: books,
    attendance: hr,
    salary: hr,
  }
  check(allowed[b.op] === true, 'Access denied', 403)
  await db.transaction(async (c) => {
    let target = ''
    if (b.op === 'attendance' || b.op === 'salary') {
      const employee = id.parse(b.employee)
      target = employee
      check(
        await one(sql`select id from members where id=${employee} and role<>'Customer' for update`, c),
        'Select a staff member',
      )
      if (b.op === 'attendance') {
        const day = z.iso.date().parse(b.day),
          state = z.enum(['Present', 'Absent', 'Leave']).parse(b.state)
        check(state === 'Leave' || day <= today(), 'Only leave can be entered ahead')
        if (state !== 'Present')
          check(
            !(await one(
              sql`select id from visits where tech=${employee} and day=${day} and status='Scheduled'`,
              c,
            )),
            'Reassign visits before marking unavailable',
          )
        await c.execute(
          sql`insert into workdays values(${employee},${day},${state}) on conflict(employee,day) do update set state=excluded.state`,
        )
      } else {
        const period = z.iso.date().parse(b.period + '-01'),
          value = amount.parse(b.amount)
        check(period <= today(), 'Choose current or earlier month')
        await c.execute(
          sql`insert into payroll(employee,period,amount) values(${employee},${period},${value})`,
        )
        await c.execute(
          sql`insert into journal(debit,credit,amount,memo,actor) values('Operating expenses','Cash',${value},${'Salary ' + period.slice(0, 7) + ' ' + employee},${u.id})`,
        )
      }
    } else if (b.op === 'book') {
      const d = timing
        .extend({
          uid: id.or(z.literal('')),
          phone,
          site: address,
          service: name,
          instructions: z.string().trim().max(500),
          fee: z.int().min(0).max(10000000),
          repeat: z.enum(['Weekly', 'Fortnightly', 'Monthly']),
          count: z.int().min(1).max(52),
        })
        .parse(b)
      const customer = d.uid
        ? (
            await one(
              sql`select t.name from "user" t left join members m on m.id=t.id where t.id=${d.uid} and coalesce(m.role,'Customer')='Customer'`,
              c,
            )
          )?.name
        : name.parse(b.customer)
      check(customer, 'Choose a customer')
      target = crypto.randomUUID()
      if (b.inquiry) await convertRequest(c, b.inquiry, d, target)
      for (let i = 0; i < d.count; i++) {
        const day = visitDate(d.day, i, d.repeat)
        const slot = await available(c, { ...d, day }, '')
        await c.execute(
          sql`insert into visits(series,uid,customer,phone,site,service,instructions,tech,day,slot,duration,fee) values(${target},${d.uid || null},${customer},${d.phone},${d.site},${d.service},${d.instructions},${d.tech},${day},${slot},${d.duration},${d.fee})`,
        )
      }
      await notify(
        c,
        d,
        d.service +
          ' · ' +
          d.count +
          ' visit(s) starting ' +
          d.day +
          ' ' +
          d.time +
          '. See Services for details.',
      )
    } else {
      target = z.uuid().parse(b.id)
      const v = await one(
        sql`select *,day::text as date_label from visits where id=${target} for update`,
        c,
      )
      check(v && (!field || v.tech === u.id), 'Visit unavailable', 403)
      check(v.revision === b.revision, 'Visit changed. Refresh and retry.', 409)
      if (b.op === 'collect') {
        const value = amount.parse(b.amount)
        check(v.status === 'Completed' && value <= v.fee - v.paid, 'Check the unpaid balance')
        await c.execute(sql`update visits set paid=paid+${value},revision=revision+1 where id=${target}`)
        await c.execute(
          sql`insert into journal(debit,credit,amount,memo,actor) values('Cash','Receivables',${value},${'Visit ' + target},${u.id})`,
        )
        await notify(c, v, v.service + ' · Received ৳' + value + ' for ' + v.date_label)
      } else {
        check(v.status === 'Scheduled', 'Visit already closed')
        if (b.op === 'moveVisit') {
          const slot = await available(c, b, target)
          await c.execute(
            sql`update visits set tech=${b.tech},day=${b.day},slot=${slot},duration=${b.duration},revision=revision+1 where id=${target}`,
          )
          await notify(c, v, v.service + ' · Moved from ' + v.date_label + ' to ' + b.day + ' ' + b.time)
        } else {
          const done = b.op === 'finishVisit',
            status = done ? 'Completed' : 'Cancelled'
          const report = z.string().trim().min(2).max(1000).parse(b.report)
          if (done) {
            check(v.date_label <= today(), 'Cannot complete a future visit')
            const items = z
              .array(z.object({ product: id, qty: z.int().min(1).max(10000) }))
              .max(20)
              .parse(b.items)
            for (const item of items.sort((a, b) => a.product.localeCompare(b.product)))
              await stock(c, item.product, -item.qty, 'Visit ' + target, u.id, '', { service: true })
            if (v.fee)
              await c.execute(
                sql`insert into journal(debit,credit,amount,memo,actor) values('Receivables','Service income',${v.fee},${'Visit ' + target},${u.id})`,
              )
          }
          await c.execute(
            sql`update visits set status=${status},report=${report},closed=now(),revision=revision+1 where id=${target}`,
          )
          await notify(c, v, v.service + ' · ' + v.date_label + ' · ' + status)
        }
      }
    }
    await record(c, 'audit', u.id, { op: b.op, target })
  })
  return {}
}
