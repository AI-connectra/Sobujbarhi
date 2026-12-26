import { answerRequest, requestService } from './requests'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import { db, one, record, rows, edit, services } from './server'
import { id, name, phone, address } from './orders'
import { check, today, later, isFood, Product, Row } from './shop'
import { assess } from './providers'
export const img = z.string().regex(/^\/api\/photo\?id=[a-f0-9-]{36}$/)
const delivery = z.object({ name, phone, address, zone: z.enum(['Inside City', 'Outside City']) })
export const note = z.string().trim().min(2).max(1000)
export async function dashboard(u: Row) {
  const [entries, orders, messages] = await Promise.all([
    rows(
      sql`select id,uid,kind,created,data-'token' as data from entries where uid=${u.id} and kind in ('inquiry','address','review','claim','garden','case','plan') order by created desc`,
    ),
    rows(sql`select * from orders where uid=${u.id} order by created_at desc`),
    rows(sql`select body,created from messages where uid=${u.id} order by created desc limit 50`),
  ])
  return {
    me: u,
    visits: await rows(
      sql`select v.id,v.day::text,v.slot,v.duration,v.service,v.site,v.fee,v.paid,v.status,v.report,v.closed,t.name as technician from visits v join "user" t on t.id=v.tech where v.uid=${u.id} order by v.day,v.slot`,
    ),
    entries,
    messages,
    orders: orders.map((o) => ({
      ...o,
      ref: undefined,
      extra: {
        tracking: o.extra.tracking,
        courierStatus: o.extra.courierStatus,
        points: o.extra.points,
      },
      items: o.items.map(({ cost, ...i }: Row) => i),
    })),
  }
}
export async function memberAction(b: Row, u: Row) {
  const uid = u.id
  switch (b.action) {
    case 'inquiry':
      return requestService(b, u)
    case 'acceptQuote':
    case 'withdrawRequest':
      return answerRequest(b, u)
    case 'profile': {
      const p = phone.parse(b.phone)
      await db.execute(
        sql`update members set phone=${p},sms=${!!b.sms && services().sms} where id=${uid}`,
      )
      break
    }
    case 'refer': {
      const v = await one(
        sql`update members set referred_by=(select id from members where code=${id.parse(b.code).trim().toUpperCase()} and id<>${uid}) where id=${uid} and referred_by is null and not exists(select 1 from orders where uid=${uid}) returning referred_by`,
      )
      check(v?.referred_by, 'Use a valid referral before your first order')
      break
    }
    case 'address':
      await record(db, 'address', uid, delivery.parse(b))
      break
    case 'remove':
      await db.execute(
        sql`delete from entries where uid=${uid} and id=${id.parse(b.id)} and kind in ('garden','address')`,
      )
      break
    case 'garden': {
      const d = z
        .object({
          name,
          care: z.string().max(600),
          water: z.int().min(1).max(365),
          feed: z.int().min(1).max(365),
          repot: z.int().min(1).max(3650),
        })
        .parse(b)
      const v = { ...d, waterDue: later(d.water), feedDue: later(d.feed), repotDue: later(d.repot) }
      if (b.id)
        await db.execute(
          sql`update entries set data=data||${JSON.stringify(v)}::jsonb where uid=${uid} and id=${id.parse(b.id)} and kind='garden'`,
        )
      else await record(db, 'garden', uid, v)
      break
    }
    case 'done': {
      const task = z.enum(['water', 'feed', 'repot']).parse(b.task)
      const e = await one(
        sql`select * from entries where kind='garden' and id=${id.parse(b.id)} and uid=${uid}`,
      )
      check(e, 'Plant missing')
      await edit(db, e.id, { [task + 'Due']: later(e.data[task]), [task + 'Last']: today() })
      break
    }
    case 'plan': {
      const d = delivery
        .extend({
          product: id,
          qty: z.int().min(1).max(10),
          days: z.enum(['14', '30', '60']),
          cap: z.int().min(1).max(500000),
        })
        .parse(b)
      const p = await one(sql`select * from products where id=${d.product} and not archived`)
      check(p && isFood(p as Product), 'Select a fertilizer')
      check(b.consent === true, 'Confirm recurring COD')
      await record(db, 'plan', uid, {
        ...d,
        title: p.name,
        next: later(+d.days),
        token: randomUUID(),
        enabled: true,
      })
      break
    }
    case 'toggle': {
      const e = await one(
        sql`select * from entries where id=${id.parse(b.id)} and uid=${uid} and kind='plan'`,
      )
      check(e, 'Missing subscription')
      await edit(
        db,
        e.id,
        e.data.enabled
          ? { enabled: false, token: randomUUID() }
          : { enabled: true, token: randomUUID(), next: later(+e.data.days), problem: '' },
      )
      break
    }
    case 'case':
    case 'review':
    case 'claim': {
      const photo = b.photo ? img.parse(b.photo) : ''
      const media = photo
        ? await one(sql`select * from photos where uid=${uid} and id=${photo.split('=')[1]}`)
        : null
      check(!photo || media, 'Upload your own photo')
      const body = note.parse(b.text)
      if (b.action === 'case') {
        check(media && !media.public, 'Upload a private plant photo')
        let ai = ''
        if (b.consent === true && services().ai)
          ai = await assess(media.bytes).catch(() => 'Analysis unavailable. Awaiting expert review.')
        await record(db, 'case', uid, { photo, text: body, ai, state: 'Open' })
        break
      }
      const o = await one(
        sql`select * from orders where uid=${uid} and status='Delivered' and id=${id.parse(b.order)}`,
      )
      check(o, 'Delivered order required')
      if (b.action === 'review') {
        check(
          o.items.some((i: Row) => i.productId === b.product),
          'Purchase required',
        )
        if (media) check(!media.public, 'Choose a fresh review image')
        await record(db, 'review', uid, {
          photo,
          text: body,
          product: id.parse(b.product),
          rating: z.int().min(1).max(5).parse(b.rating),
          author: u.name.split(' ')[0],
          state: 'Pending',
        })
      } else {
        check(media && !media.public, 'Please attach a private damage photo')
        await record(db, 'claim', uid, { photo, text: body, order: o.id, state: 'Open' })
      }
      break
    }
    default:
      check(false, 'Unknown action')
  }
  return {}
}
