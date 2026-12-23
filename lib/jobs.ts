import { sql } from 'drizzle-orm'
import { db, edit, one, rows, services, notify } from './server'
import { Row, ShopError, today, quote } from './shop'
import { cancel, place } from './orders'
import { sendSms } from './providers'
export async function jobs() {
  const day = today()
  const orders = await rows(
    sql`select id from orders where status='Pending' and paid in ('Test','Awaiting') and created_at<now()-interval '2 hours'`,
  )
  for (const order of orders)
    await db.transaction(async (c) => {
      const o = await one(
        sql`select * from orders where id=${order.id} and paid in ('Test','Awaiting') and status='Pending' for update`,
        c,
      )
      if (o) await cancel(c, o, null)
    })
  const entries = await rows(
    sql`select e.*,m.sms,m.phone,m.points from entries e join members m on m.id=e.uid where kind in ('garden','plan')`,
  )
  for (const e of entries) {
    const d = e.data
    const recipient = { uid: e.uid, extra: { sms: e.sms }, phone: e.phone }
    if (e.kind === 'garden') {
      const due = ['water', 'feed', 'repot'].filter((k) => d[k + 'Due'] <= day)
      if (!due.length) continue
      await db.transaction(async (c) => {
        const key = 'garden:' + day + ':' + e.id
        if (await one(sql`insert into job_runs(k) values(${key}) on conflict do nothing returning k`, c))
          await notify(c, recipient, d.name + ' · Check whether to ' + due.join(', '))
      })
    } else if (d.enabled && d.next <= day) {
      const p = await one(sql`select * from products where id=${d.product}`)
      const s = await one(sql`select * from store_settings where id=1`)
      const coupons = await rows(sql`select data from entries where kind='coupon'`)
      try {
        const lines = [{ productId: d.product, qty: d.qty }]
        const { total } = quote(
          lines,
          [p as any],
          { ...s, fee: d.zone === 'Inside City' ? s.inside_city_fee : s.outside_city_fee },
          coupons.map((c) => c.data),
          '',
          e.points,
        )
        if (total > d.cap) throw new ShopError('Above price limit')
        const current = await one(
          sql`select data from entries where id=${e.id} and data->>'token'=${d.token} and data->>'enabled'='true'`,
        )
        if (!current) continue
        await place({ ...d, lines, total, sms: e.sms, method: 'Cash on Delivery' }, { id: e.uid }, e.id)
      } catch (ex) {
        if (!(ex instanceof ShopError)) throw ex
        if (ex.status === 410) continue
        await db.transaction(async (c) => {
          const current = await one(
            sql`select id from entries where id=${e.id} and data->>'token'=${d.token} and data->>'enabled'='true' for update`,
            c,
          )
          if (!current) return
          await edit(c, e.id, { enabled: false, problem: ex.message })
          await notify(c, recipient, d.title + ' · Plan paused · ' + ex.message)
        })
      }
    }
  }
  let sent = 0
  if (services().sms) {
    const batch = await rows(
      sql`update messages set state='Sending' where id in (select id from messages where state='Queued' and phone is not null order by created limit 10 for update skip locked) returning *`,
    )
    await Promise.all(
      batch.map(async (m: Row) => {
        try {
          await sendSms(m.phone, m.body)
          sent++
          await db.execute(sql`update messages set state='Submitted' where id=${m.id}`)
        } catch {
          await db.execute(sql`update messages set state='Check provider' where id=${m.id}`)
        }
      }),
    )
  }
  await db.execute(sql`delete from limits where expires<now()`)
  await db.execute(
    sql`delete from job_runs where k like 'garden:%' and created<now()-interval '30 days'`,
  )
  return { sent, expired: orders.length }
}
