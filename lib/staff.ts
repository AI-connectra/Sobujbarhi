import { answerRequest } from './requests'
import { workData, workAction, guardRole } from './work'
import { accounts } from './books'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { db, one, record, rows, edit, notify } from './server'
import { id, name, phone, stock } from './orders'
import { note, img } from './members'
import { today, rights, roles, Row, check } from './shop'
import { ALL_CATEGORIES, STUDIO_IMAGES } from './constants'
const price = z.int().min(0).max(10000000)
const picture = z
  .string()
  .refine((s) => STUDIO_IMAGES.some((p) => p.src === s) || img.safeParse(s).success)
const text = z.string().trim().max(900)
const product = z.object({
  name,
  price: price.min(1),
  cost: price,
  unit: name,
  category: z.enum(ALL_CATEGORIES.slice(1)),
  tag: text,
  care: text,
  description: text,
  image: picture,
  details: z.object({
    sku: text.default(''),
    spec: text.default(''),
    group: text,
    size: text,
    effort: text,
    light: text,
    photos: z.array(picture).max(8),
    bn: text,
    bnCare: text,
    bnDesc: text,
  }),
})
export async function admin(u: Row) {
  const { manage, stock, ship, owner, books, schedule, field, hr } = rights(u.role)
  check(manage || stock || ship || books || schedule || field || hr, 'Staff only', 403)
  const [products, orders, entries, customers, photos, messages, lots, folders, journal] =
    await Promise.all([
      stock ? rows(sql`select * from products order by name`) : [],
      ship
        ? rows(
            manage
              ? sql`select * from orders order by created_at desc`
              : sql`select id,customer_name,address,phone,delivery_zone,payment_method,total,status,paid,jsonb_build_object('tracking',extra->'tracking','courierStatus',extra->'courierStatus') as extra,created_at,(select jsonb_agg(i-'cost') from jsonb_array_elements(items) i) as items from orders where status in ('Processing','Shipped') order by created_at desc`,
          )
        : [],
      manage
        ? rows(
            sql`select * from entries where kind in ('coupon','claim','review','case','supplier','return','purchase','expense','movement','memo','plan','audit') order by created desc`,
          )
        : books
          ? rows(sql`select * from entries where kind='expense' order by created desc`)
          : stock
            ? rows(
                sql`select * from entries where kind in ('movement','supplier','return','purchase') order by created desc`,
              )
            : [],
      manage
        ? rows(
            sql`select u.id,u.name,u.email,coalesce(m.role,'Customer') as role,m.points,m.phone from "user" u left join members m on u.id=m.id order by u."createdAt" desc`,
          )
        : [],
      stock
        ? rows(
            sql`select id,folder,filename from photos where public and not exists(select 1 from entries e where e.kind='review' and e.data->>'photo'='/api/photo?id='||photos.id) order by created desc`,
          )
        : [],
      manage ? rows(sql`select created,body,state from messages order by created desc limit 100`) : [],
      stock ? rows(sql`select * from lots order by received,id`) : [],
      stock ? rows(sql`select name from folders order by name`) : [],
      books
        ? rows(
            sql`select id,day::text,debit,credit,amount::float8,memo,actor from journal order by day,id`,
          )
        : [],
    ])
  return {
    ...(await workData(u)),
    lots,
    folders,
    journal,
    products,
    orders,
    entries,
    customers,
    photos,
    messages,
    owner,
  }
}
export async function staffAction(b: Row, u: Row) {
  if (['quoteService', 'declineRequest'].includes(b.op)) return answerRequest(b, u)
  if (
    ['book', 'moveVisit', 'cancelVisit', 'finishVisit', 'collect', 'attendance', 'salary'].includes(b.op)
  )
    return workAction(b, u)
  const { stock: canStock, manage, owner, books } = rights(u.role)
  check(
    manage ||
      (books && b.op === 'expense') ||
      (canStock &&
        ['product', 'archive', 'adjust', 'purchase', 'receive', 'supplier', 'folder', 'move'].includes(
          b.op,
        )),
    'Access denied',
    403,
  )
  await db.transaction(async (c) => {
    switch (b.op) {
      case 'product': {
        const p = product.parse(b)
        for (const pic of [p.image, ...p.details.photos])
          if (pic.startsWith('/api/'))
            check(
              await one(sql`select id from photos where id=${pic.split('=')[1]} and public`, c),
              'Use a public product image',
            )
        const pid = b.id ? id.parse(b.id) : 'p-' + randomUUID()
        if (b.id)
          await c.execute(
            sql`update products set name=${p.name},category=${p.category},unit=${p.unit},price=${p.price},cost=${p.cost},tag=${p.tag},description=${p.description},image=${p.image},care=${p.care},details=${JSON.stringify(p.details)}::jsonb where id=${pid}`,
          )
        else {
          await c.execute(
            sql`insert into products(id,name,category,unit,price,cost,tag,description,image,care,details) values(${pid},${p.name},${p.category},${p.unit},${p.price},${p.cost},${p.tag},${p.description},${p.image},${p.care},${JSON.stringify(p.details)}::jsonb)`,
          )
          if (b.stock) await stock(c, pid, price.parse(b.stock), 'Opening', u.id)
        }
        break
      }
      case 'archive':
        await c.execute(sql`update products set archived=not archived where id=${id.parse(b.id)}`)
        break
      case 'adjust': {
        const reason = z.enum(['Damage', 'Restock', 'Count correction']).parse(b.reason)
        const qty = z.int().min(-100000).max(100000).parse(b.qty)
        check(
          qty && !(reason === 'Damage' && qty > 0) && !(reason === 'Restock' && qty < 0),
          'Use negative quantities for losses and positive for restocks',
        )
        await stock(c, id.parse(b.product), qty, reason, u.id, text.parse(b.batch), {
          lot: b.lot ? id.parse(b.lot) : '',
        })
        break
      }
      case 'supplier':
        await record(c, 'supplier', u.id, z.object({ name, phone, details: text }).parse(b))
        break
      case 'purchase': {
        const d = z
          .object({
            supplier: id,
            product: id,
            qty: z.int().min(1).max(10000),
            unitCost: price,
            paid: price,
            batch: name,
          })
          .parse(b)
        check(
          await one(sql`select id from entries where id=${d.supplier} and kind='supplier'`, c),
          'Missing supplier',
        )
        check(await one(sql`select id from products where id=${d.product}`, c), 'Missing product')
        check(d.paid <= d.qty * d.unitCost, 'Excess payment')
        const po = await record(c, 'purchase', u.id, {
          ...d,
          received: false,
          returned: 0,
          recovered: 0,
        })
        await c.execute(
          sql`select post_pair('Supplier advances','Cash',${d.paid}::bigint,${'Advance ' + po.id})`,
        )
        break
      }
      case 'receive':
      case 'pay': {
        const e = await one(
          sql`select * from entries where id=${id.parse(b.id)} and kind='purchase' for update`,
          c,
        )
        check(e, 'Purchase not found')
        const d = e.data
        if (b.op === 'receive') {
          check(!d.received, 'Already received')
          await stock(c, d.product, d.qty, 'Received', u.id, d.batch, {
            cost: d.unitCost,
            purchase: e.id,
          })
          await c.execute(
            sql`select post_pair('Inventory','Payables',${d.qty * d.unitCost}::bigint,${'Receipt ' + e.id}),post_pair('Payables','Supplier advances',${d.paid}::bigint,${'Apply advance ' + e.id})`,
          )
          await c.execute(sql`update products set cost=${d.unitCost} where id=${d.product}`)
          await edit(c, e.id, { received: true })
        } else {
          const paid = d.paid + price.parse(b.amount)
          check(paid <= (d.qty - (d.returned || 0)) * d.unitCost, 'Overpayment')
          await c.execute(
            sql`select post_pair(${d.received ? 'Payables' : 'Supplier advances'},'Cash',${paid - d.paid}::bigint,${'Payment ' + e.id})`,
          )
          await edit(c, e.id, { paid })
        }
        break
      }
      case 'openingCost':
      case 'identify': {
        check(owner, 'Owner required', 403)
        const pid = id.parse(b.product)
        await c.execute(sql`select id from products where id=${pid} for update`)
        const source = await one(
          sql`select * from lots where product=${pid} and opening and remaining>0 for update`,
          c,
        )
        check(source, 'No opening units available')
        if (b.op === 'openingCost') {
          const cost = price.parse(b.cost)
          check(source.remaining === source.units, 'Only untouched opening stock may be revalued')
          await c.execute(sql`update lots set cost=${cost} where id=${source.id}`)
          await c.execute(
            sql`select post_pair('Inventory','Opening equity',${source.units * (cost - source.cost)}::bigint,${'Opening valuation ' + pid})`,
          )
        } else {
          const po = await one(
            sql`select * from entries where kind='purchase' and id=${id.parse(b.id)} for update`,
            c,
          )
          check(
            po?.data.received && po.data.product === pid && po.data.returned === undefined,
            'Select a legacy receipt',
          )
          const d = po.data
          const qty = z.int().min(1).max(Math.min(d.qty, source.remaining)).parse(b.qty)
          const day = z.iso.date().parse(b.date)
          check(day <= today() && b.checked === true, 'Confirm the original receipt and date')
          await c.execute(sql`update lots set remaining=remaining-${qty} where id=${source.id}`)
          const lot = await one(
            sql`insert into lots(product,batch,purchase,received,units,remaining,cost) values(${pid},${d.batch},${po.id},${day}::date::timestamp at time zone 'Asia/Dhaka',${qty},${qty},${d.unitCost}) returning id`,
            c,
          )
          await c.execute(
            sql`select post_pair('Inventory','Opening equity',${qty * (d.unitCost - source.cost)}::bigint,${'Reconcile ' + po.id})`,
          )
          await edit(c, po.id, { returned: 0, recovered: 0 })
          await record(c, 'movement', u.id, {
            product: pid,
            name: d.batch,
            qty: 0,
            reason: 'Opening transfer',
            batch: '#' + source.id + ' to #' + lot.id + ' × ' + qty,
            stock: (await one(sql`select stock from products where id=${pid}`, c)).stock,
            parts: [
              { id: source.id, qty: -qty },
              { id: lot.id, qty },
            ],
          })
        }
        break
      }
      case 'folder': {
        const label = z.string().trim().min(1).max(60).parse(b.name)
        await c.execute(sql`insert into folders(name) values(${label})`)
        break
      }
      case 'move': {
        const ids = z.array(z.uuid()).min(1).max(100).parse(b.ids)
        for (const key of ids)
          check(
            await one(
              sql`update photos set folder=${id.parse(b.folder)} where id=${key} and public and not exists(select 1 from entries where kind='review' and data->>'photo'='/api/photo?id='||${key}) returning id`,
              c,
            ),
            'Select catalog photos',
          )
        break
      }
      case 'return':
      case 'recover': {
        const po = await one(
          sql`select * from entries where id=${id.parse(b.id)} and kind='purchase' for update`,
          c,
        )
        check(po?.data.received, 'Receive this purchase first')
        const d = po.data,
          reason = note.parse(b.reason),
          returned = d.returned || 0,
          recovered = d.recovered || 0
        const due = (d.qty - returned) * d.unitCost - d.paid + recovered
        if (b.op === 'return') {
          const qty = z
            .int()
            .positive()
            .max(d.qty - returned)
            .parse(b.qty)
          const value = qty * d.unitCost,
            offset = Math.min(value, Math.max(0, due))
          await stock(c, d.product, -qty, 'Supplier return', u.id, d.batch, { purchase: po.id })
          await edit(c, po.id, { returned: returned + qty })
          await record(c, 'return', u.id, { purchase: po.id, qty, value, reason })
          await c.execute(
            sql`select post_pair('Payables','Inventory',${offset}::bigint,${'Return ' + po.id}),post_pair('Supplier credits','Inventory',${value - offset}::bigint,${'Return ' + po.id})`,
          )
        } else {
          const amount = z.int().positive().max(-due).parse(b.amount)
          await edit(c, po.id, { recovered: recovered + amount })
          await record(c, 'return', u.id, { purchase: po.id, recovered: amount, reason })
          await c.execute(
            sql`select post_pair('Cash','Supplier credits',${amount}::bigint,${'Recovered ' + po.id})`,
          )
        }
        break
      }
      case 'expense': {
        const d = z.object({ description: note, amount: price.min(1), date: z.iso.date() }).parse(b)
        await record(c, 'expense', u.id, d)
        await c.execute(
          sql`insert into journal(day,debit,credit,amount,memo,actor) values(${d.date},'Operating expenses','Cash',${d.amount},${d.description},${u.id})`,
        )
        break
      }
      case 'journal': {
        check(owner, 'Owner required', 403)
        const d = z
          .object({
            date: z.iso.date(),
            debit: z.enum(accounts),
            credit: z.enum(accounts),
            amount: price.min(1),
            memo: note,
          })
          .parse(b)
        check(d.debit !== d.credit, 'Choose distinct accounts')
        await c.execute(
          sql`insert into journal(day,debit,credit,amount,memo,actor) values(${d.date},${d.debit},${d.credit},${d.amount},${d.memo},${u.id})`,
        )
        break
      }
      case 'memo':
        await record(c, 'memo', id.parse(b.uid), { text: note.parse(b.text) })
        break
      case 'role': {
        check(owner && roles.includes(b.role) && u.id !== b.uid, 'Owner only', 403)
        await guardRole(c, id.parse(b.uid), b.role)
        await c.execute(
          sql`insert into members(id,role) values(${id.parse(b.uid)},${b.role}) on conflict(id) do update set role=excluded.role where members.role<>'Owner'`,
        )
        await c.execute(sql`delete from "session" where "userId"=${b.uid}`)
        break
      }
      case 'settings': {
        check(owner, 'Only the owner can change payout and store details', 403)
        const s = z
          .object({
            store_name: name,
            inside_city_fee: price,
            outside_city_fee: price,
            free_delivery_threshold: price,
            whatsapp_number: z.string().regex(/^(8801[3-9]\d{8})?$/),
          })
          .parse(b)
        await c.execute(
          sql`update store_settings set store_name=${s.store_name},inside_city_fee=${s.inside_city_fee},outside_city_fee=${s.outside_city_fee},free_delivery_threshold=${s.free_delivery_threshold},whatsapp_number=${s.whatsapp_number},updated_at=now() where id=1`,
        )
        break
      }
      case 'coupon': {
        const d = z
          .object({
            code: z
              .string()
              .trim()
              .toUpperCase()
              .regex(/^[A-Z0-9-]{2,30}$/),
            percent: z.int().min(1).max(80),
            auto: z.boolean().optional(),
            start: z.union([z.iso.date(), z.literal('')]),
            end: z.union([z.iso.date(), z.literal('')]),
            banner: text,
          })
          .parse(b)
        check(!d.start || !d.end || d.start <= d.end, 'Date range invalid')
        await record(c, 'coupon', u.id, { ...d, enabled: true })
        break
      }
      case 'campaign':
        await c.execute(
          sql`update entries set data=jsonb_set(data,'{enabled}',to_jsonb(not (data->>'enabled')::boolean)) where kind='coupon' and id=${id.parse(b.id)}`,
        )
        break
      case 'resolve': {
        const e = await one(
          sql`select * from entries where id=${id.parse(b.id)} and kind in ('case','review','claim') for update`,
          c,
        )
        check(e, 'No case found')
        const state = id.parse(b.state)
        if (e.kind === 'review') {
          check(['Published', 'Hidden'].includes(state), 'Invalid review status')
          if (e.data.photo)
            await c.execute(
              sql`update photos set public=${state === 'Published'} where uid=${e.uid} and id=${e.data.photo.split('=')[1]}`,
            )
        } else if (e.kind === 'case')
          check(state === 'Answered' && note.safeParse(b.answer).success, 'Enter expert feedback')
        else {
          check(
            e.data.state === 'Open'
              ? ['Approved', 'Declined'].includes(state)
              : e.data.state === 'Approved' && ['Refunded', 'Replaced'].includes(state),
            'Invalid claim transition',
          )
          if (state === 'Refunded') {
            check(note.safeParse(b.answer).success, 'Record a refund receipt reference')
            const o = await one(
              sql`update orders set paid='Refunded' where id=${e.data.order} and paid='Paid' returning *`,
              c,
            )
            check(o, 'Only collected orders can be refunded')
            if (o.uid && o.extra.rewarded)
              await c.execute(
                sql`update members set points=greatest(0,points-${Math.floor(o.total / 50)})+${o.extra.points || 0} where id=${o.uid}`,
              )
          }
        }
        await edit(c, e.id, { state, answer: text.parse(b.answer || '') })
        await notify(c, { uid: e.uid }, e.kind + ' · ' + state)
        break
      }
      default:
        check(false, 'Unknown action')
    }
    await record(c, 'audit', u.id, { op: b.op, target: b.id || b.uid || '' })
  })
  return {}
}
