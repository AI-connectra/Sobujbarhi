import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { SERVICE_MENU } from './constants'
import { db, one, edit, record, notify, Conn } from './server'
import { Row, check, rights, today } from './shop'
import { address, phone } from './orders'

export async function requestService(b: Row, u: Row) {
  check(u.role === 'Customer', 'Use a customer account', 403)
  const d = z
    .object({
      service: z.enum(SERVICE_MENU.map(([s]) => s)),
      phone,
      site: address,
      area: z.int().min(0).max(10000000),
      preferred: z.iso.date().or(z.literal('')),
      brief: z.string().trim().min(3).max(800),
    })
    .parse(b)
  check(!d.preferred || d.preferred >= today(), 'Select today or later')
  await record(db, 'inquiry', u.id, { ...d, state: 'Requested' })
  return {}
}

async function locked(c: Conn, id: string) {
  const r = await one(
    sql`select * from entries where id=${z.uuid().parse(id)} and kind='inquiry' for update`,
    c,
  )
  check(r, 'Request unavailable', 404)
  return r
}
export async function answerRequest(b: Row, u: Row) {
  await db.transaction(async (c) => {
    const r = await locked(c, b.id)
    const d = r.data
    if (b.action === 'staff') {
      check(rights(u.role).schedule, 'Access denied', 403)
      check(d.state === 'Requested', 'Request already handled')
      const scope = z.string().trim().min(3).max(800).parse(b.scope)
      const fee = z.int().min(0).max(10000000).parse(b.fee)
      const state = b.op === 'declineRequest' ? 'Declined' : 'Quoted'
      await edit(c, r.id, { scope, fee, state })
      await notify(c, r, d.service + ' · ' + state + '. See Services for details.')
    } else {
      check(r.uid === u.id, 'Access denied', 403)
      const accept = b.action === 'acceptQuote'
      check(d.state === 'Quoted' || (!accept && d.state === 'Requested'), 'Request already handled')
      await edit(c, r.id, { state: accept ? 'Accepted' : 'Withdrawn' })
    }
    await record(c, 'audit', u.id, { op: b.op || b.action, target: r.id })
  })
  return {}
}
export async function convertRequest(c: Conn, key: string, d: Row, series: string) {
  const r = await locked(c, key)
  check(
    r.data.state === 'Accepted' &&
      r.uid === d.uid &&
      d.fee === r.data.fee &&
      d.service === r.data.service &&
      d.site === r.data.site &&
      d.phone === r.data.phone &&
      d.count === 1,
    'Check the accepted quote or refresh',
  )
  await edit(c, r.id, { state: 'Booked', series })
}
