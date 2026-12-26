import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { randomBytes, randomUUID } from 'node:crypto'
import { one, rows, record, edit, db, services, notify, Conn, safeOrder } from './server'
import { check, isPlant, Product, Row, nextStates, quote, today, later } from './shop'
import { paymentLink, courier } from './providers'
export const phone = z
  .string()
  .trim()
  .transform((s) => s.replace(/[ -]/g, '').replace(/^\+?88/, ''))
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, 'Enter a Bangladesh mobile number'))
export const name = z.string().trim().min(2).max(90),
  id = z.string().min(1).max(100),
  address = z.string().trim().min(6).max(250)
const checkout = z.object({
  name,
  phone,
  address,
  zone: z.enum(['Inside City', 'Outside City']),
  method: z.enum(['Cash on Delivery', 'Online']),
  email: z.string().max(80).default(''),
  city: z.string().trim().max(40).default(''),
  postcode: z.string().max(8).default(''),
  lines: z
    .array(z.object({ productId: id, qty: z.int().min(1).max(100), bundle: id.optional() }))
    .min(1)
    .max(100),
  token: z.uuid(),
  code: z.string().max(50).default(''),
  points: z.int().nonnegative().default(0),
  total: z.int().positive().max(500000),
  sms: z.boolean().default(false),
})
export async function stock(
  c: Conn,
  pid: string,
  qty: number,
  reason: string,
  uid: string | null,
  batch = '',
  opts: Row = {},
) {
  const p = await one(
    sql`update products set stock=stock+${qty} where id=${pid} and stock+${qty}>=0 returning name,stock,cost`,
    c,
  )
  check(p, 'Insufficient stock or unknown item', 409)
  const parts: Row[] = []
  let needed = Math.abs(qty)
  if (qty > 0 && opts.restore?.length) {
    for (const a of opts.restore) {
      const lot = await one(
        sql`update lots set remaining=remaining+${a.qty} where id=${a.id} and product=${pid} returning *`,
        c,
      )
      check(lot, 'Missing original lot')
      parts.push({ id: lot.id, batch: lot.batch, cost: lot.cost, qty: a.qty })
      needed -= a.qty
    }
  } else if (qty > 0) {
    const lot = await one(
      sql`insert into lots(product,batch,purchase,cost,units,remaining) values(${pid},${batch || reason},${opts.purchase || null},${opts.cost ?? p.cost},${qty},${qty}) returning *`,
      c,
    )
    parts.push({ id: lot.id, batch: lot.batch, cost: lot.cost, qty })
    needed = 0
  } else {
    const lots = await rows(
      sql`select * from lots where product=${pid} and remaining>0 and (${batch}='' or batch=${batch}) and (${opts.purchase || ''}='' or purchase=${opts.purchase || ''}) and (${opts.lot || ''}='' or id::text=${opts.lot || ''}) order by received,id for update`,
      c,
    )
    for (const lot of lots) {
      const n = Math.min(lot.remaining, needed)
      await c.execute(sql`update lots set remaining=remaining-${n} where id=${lot.id}`)
      parts.push({ id: lot.id, batch: lot.batch, cost: lot.cost, qty: n })
      needed -= n
      if (!needed) break
    }
  }
  check(!needed, 'Insufficient units in this batch', 409)
  const value = parts.reduce((s, a) => s + a.cost * a.qty, 0)
  const other =
    reason.startsWith('Sale ') || reason.startsWith('Cancel ')
      ? 'Reserved stock'
      : opts.service
        ? 'Cost of sales'
        : reason === 'Damage'
          ? 'Damage'
          : reason === 'Opening'
            ? 'Opening equity'
            : 'Stock adjustments'
  if (!opts.purchase)
    await c.execute(
      sql`select post_pair('Inventory',${other},${qty > 0 ? value : -value}::bigint,${reason + ' · ' + pid})`,
    )
  await record(c, 'movement', uid, {
    product: pid,
    name: p.name,
    qty,
    reason,
    batch: parts.map((a) => a.batch + ' #' + a.id + ' × ' + a.qty).join(', '),
    stock: p.stock,
    loss: reason === 'Damage' ? value : 0,
    parts,
    value,
  })
  return { value, parts }
}
export async function place(input: Row, u: Row | null, subscription = '') {
  const d = checkout.parse(input)
  const result = await db.transaction(async (c) => {
    await c.execute(sql`select pg_advisory_xact_lock(hashtext(${d.token}))`)
    const old = await one(sql`select * from orders where token=${d.token}`, c)
    if (old) {
      check(old.uid === (u?.id || null) && old.phone === d.phone, 'Checkout conflict', 409)
      return old
    }
    let interval = 0
    if (subscription) {
      const plan = await one(
        sql`select data from entries where id=${subscription} and uid=${u!.id} and kind='plan' for update`,
        c,
      )
      interval = Number(plan?.data.days)
      check(
        plan?.data.enabled && plan.data.token === d.token && plan.data.next <= today(),
        'Plan no longer due',
        410,
      )
    }
    const m = u ? await one(sql`select * from members where id=${u.id} for update`, c) : null
    const s = await one(sql`select * from store_settings where id=1`, c)
    const products = await rows(
      sql`select * from products where id in (${sql.join(
        [...new Set(d.lines.map((i) => i.productId))].map((i) => sql`${i}`),
        sql`,`,
      )}) order by id for update`,
      c,
    )
    const coupons = await rows(sql`select data from entries where kind='coupon'`, c)
    const q = quote(
      d.lines,
      products as Product[],
      { ...s, fee: d.zone === 'Inside City' ? s.inside_city_fee : s.outside_city_fee },
      coupons.map((i) => i.data),
      d.code,
      m?.points || 0,
      d.points,
    )
    check(q.total === d.total, 'Prices or discounts changed. Refresh the cart.', 409)
    const online = d.method === 'Online'
    if (online)
      check(
        services().online &&
          q.total >= 10 &&
          z.email().safeParse(d.email).success &&
          d.city &&
          /^\d{4}$/.test(d.postcode),
        'Check online payment details',
      )
    const orderId = 'VR-' + randomBytes(9).toString('hex').toUpperCase()
    const extra = {
      sms: d.sms && services().sms,
      code: d.code,
      points: q.redeem,
      bundle: q.bundleDiscount,
      email: d.email,
      city: d.city,
      postcode: d.postcode,
      sandbox: online && services().sandbox,
      subscription,
      fifoCost: 0,
      allocations: [] as Row[][],
    }
    if (d.points) await c.execute(sql`update members set points=points-${d.points} where id=${m!.id}`)
    for (const i of q.items) {
      const allocation = await stock(c, i.productId, -i.qty, 'Sale ' + orderId, u?.id || null)
      extra.allocations.push(allocation.parts)
      extra.fifoCost += allocation.value
      i.cost = allocation.value / i.qty
    }
    const o = await one(
      sql`insert into orders(id,uid,token,customer_name,phone,address,delivery_zone,payment_method,items,subtotal,discount,delivery_fee,total,paid,extra)
  values(${orderId},${u?.id || null},${d.token},${d.name},${d.phone},${d.address},${d.zone},${d.method},${JSON.stringify(q.items)}::jsonb,${q.subtotal},${q.discount},${q.fee},${q.total},${online ? 'Awaiting' : 'Due'},${JSON.stringify(extra)}::jsonb) returning *`,
      c,
    )
    if (subscription)
      await edit(c, subscription, {
        next: later(interval),
        token: randomUUID(),
        last: o.id,
        problem: '',
      })
    await notify(c, o, 'Verdant Root · ' + o.id + ' received · BDT ' + o.total)
    return o
  })
  return { order: safeOrder(result), token: result.token }
}
export async function resume(o: Row) {
  check(
    o?.paid === 'Awaiting' && o.status === 'Pending' && services().sandbox === o.extra.sandbox,
    'Payment unavailable',
  )
  return { url: await paymentLink(o) }
}
export async function cancel(c: Conn, o: Row, uid: string | null) {
  for (const { i, n } of o.items
    .map((i: Row, n: number) => ({ i, n }))
    .sort((a: Row, b: Row) => a.i.productId.localeCompare(b.i.productId))) {
    if (await one(sql`select id from products where id=${i.productId}`, c))
      await stock(c, i.productId, i.qty, 'Cancel ' + o.id, uid, '', {
        restore: o.extra.allocations?.[n],
        cost: i.cost || 0,
      })
  }
  if (o.uid && o.extra.points)
    await c.execute(sql`update members set points=points+${o.extra.points} where id=${o.uid}`)
  await c.execute(
    sql`update orders set status='Cancelled',paid=case when paid='Paid' then 'Refund due' else 'Void' end where id=${o.id}`,
  )
  await notify(c, o, o.id + ' · Cancelled')
}
async function rewards(c: Conn, o: Row) {
  if (!o.uid || o.status !== 'Delivered' || o.paid !== 'Paid' || o.extra.rewarded) return
  const pts = Math.floor(o.total / 50)
  const m = await one(sql`update members set points=points+${pts} where id=${o.uid} returning *`, c)
  if (m?.referred_by) {
    const created = await one(
      sql`insert into job_runs(k) values(${'ref:' + o.uid}) on conflict do nothing returning k`,
      c,
    )
    if (created)
      await c.execute(sql`update members set points=points+50 where id in (${o.uid},${m.referred_by})`)
  }
  await c.execute(sql`update orders set extra=extra||'{"rewarded":true}'::jsonb where id=${o.id}`)
}
export async function changeOrder(input: Row, u: Row) {
  const op = input.op
  return db.transaction(async (c) => {
    let o = await one(sql`select * from orders where id=${id.parse(input.id)} for update`, c)
    check(o, 'Order missing', 404)
    if (
      op === 'cancel' &&
      o.uid === u.id &&
      o.status === 'Pending' &&
      !o.extra.tracking &&
      o.paid !== 'Review'
    ) {
      await record(c, 'audit', u.id, { op: 'cancel', order: o.id, date: today() })
      await cancel(c, o, u.id)
      return {}
    }
    check(u.access.ship, 'Staff required', 403)
    if (op === 'state') {
      const status = id.parse(input.status)
      check(nextStates(o).includes(status), 'Change not allowed')
      if (status === 'Cancelled') {
        check(u.access.manage, 'Manager required', 403)
        await record(c, 'audit', u.id, { op: 'cancel', order: o.id, date: today() })
        await cancel(c, o, u.id)
        return {}
      }
      o = await one(sql`update orders set status=${status} where id=${o.id} returning *`, c)
      if (status === 'Delivered' && o.uid) {
        for (const i of o.items)
          if (isPlant(i))
            await record(c, 'garden', o.uid, {
              product: i.productId,
              name: i.name,
              care: i.care,
              water: 7,
              feed: 30,
              repot: 365,
              waterDue: later(7),
              feedDue: later(30),
              repotDue: later(365),
              order: o.id,
            })
      }
      await notify(c, o, o.id + ' · ' + status)
    } else if (op === 'collect') {
      check(
        u.access.manage &&
          o.status !== 'Cancelled' &&
          ['Due', 'Unverified', 'Review'].includes(o.paid) &&
          !o.extra.sandbox,
        'Cannot settle',
        403,
      )
      check(
        o.payment_method !== 'Cash on Delivery' || o.status === 'Delivered',
        'Confirm delivery first',
      )
      check(
        input.amount === o.total && input.checked === true,
        'Match the exact amount against merchant records',
      )
      const ref =
        o.ref ||
        (o.payment_method === 'Cash on Delivery'
          ? 'COD-' + o.id
          : o.payment_method + '-' + id.parse(input.reference).trim().toUpperCase())
      if (o.payment_method === 'Online')
        check(o.paid === 'Review' && o.ref, 'Gateway verification required')
      if (o.paid === 'Review' && o.ref) check(o.ref === input.reference, 'Gateway receipt mismatch')
      if (o.payment_trx_id)
        check(
          input.reference?.trim().toUpperCase() === o.payment_trx_id.toUpperCase(),
          'Reference mismatch',
        )
      o = await one(sql`update orders set paid='Paid',ref=${ref} where id=${o.id} returning *`, c)
      await notify(c, o, o.id + ' · Payment received')
    } else if (op === 'cost') {
      check(u.access.manage, 'Manager required', 403)
      await c.execute(
        sql`update orders set shipping_cost=${z.int().min(0).max(50000).parse(input.cost)} where id=${o.id}`,
      )
    } else if (op === 'refund') {
      check(
        u.access.manage &&
          ['Refund due', 'Review'].includes(o.paid) &&
          o.status === 'Cancelled' &&
          input.checked,
        'Check refund first',
      )
      await c.execute(
        sql`update orders set paid='Refunded',extra=extra||${JSON.stringify({ refund: id.parse(input.reference) })}::jsonb where id=${o.id}`,
      )
    } else if (['book', 'track', 'manual'].includes(op)) {
      check(
        o.status !== 'Cancelled' &&
          (op === 'track' ? o.extra.tracking : !o.extra.tracking && o.status === 'Processing'),
        'Check booking state',
      )
      const data =
        op === 'manual'
          ? { tracking: id.parse(input.tracking), courierStatus: 'Booked' }
          : await courier(o, op === 'track')
      await c.execute(
        sql`update orders set extra=extra||${JSON.stringify(data)}::jsonb where id=${o.id}`,
      )
    } else check(false, 'Unknown operation')
    await rewards(c, o)
    await record(c, 'audit', u.id, { op, order: o.id, date: today() })
    return {}
  })
}
