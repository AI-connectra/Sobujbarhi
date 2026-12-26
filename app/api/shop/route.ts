import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { catalog, user, one, error, origin, limit, safeOrder } from '@/lib/server'
import { check } from '@/lib/shop'
import { changeOrder, place, resume } from '@/lib/orders'
import { memberAction, dashboard } from '@/lib/members'
import { admin, staffAction } from '@/lib/staff'
export const dynamic = 'force-dynamic'
const json = (v: unknown) => Response.json(v, { headers: { 'Cache-Control': 'private, no-store' } })
export async function GET(r: Request) {
  try {
    const key = new URL(r.url).searchParams.get('view')
    if (key === 'catalog') return json(await catalog())
    const u = await user(r)
    if (!u && key === 'staff') return Response.json({ error: 'Sign in required' }, { status: 401 })
    if (!u) return json({ me: null })
    if (key === 'staff') return json(await admin(u))
    return json(await dashboard(u))
  } catch (e) {
    return error(e)
  }
}
export async function POST(r: Request) {
  try {
    origin(r)
    check(
      r.headers.get('content-type')?.includes('application/json') &&
        Number(r.headers.get('content-length') || 0) < 80000,
      'Invalid request',
    )
    const b = await r.json()
    if (b.action === 'track' || b.action === 'resume') {
      await limit(r, 'track', 18)
      const token = z.uuid().parse(b.token)
      const o = await one(sql`select * from orders where token=${token}`)
      check(o && (!o.uid || (await user(r))?.id === o.uid), 'Tracking key not found', 404)
      if (b.action === 'resume') return json(await resume(o))
      return json(safeOrder(o))
    }
    const u = await user(r)
    if (b.action === 'checkout') {
      await limit(r, 'order', 10, u?.id)
      return json(await place(b, u))
    }
    check(u, 'Please sign in', 401)
    await limit(r, 'account', 80, u.id)
    if (b.action === 'staff') return json(await staffAction(b, u))
    if (b.action === 'order') return json(await changeOrder(b, u))
    if (b.action === 'inquiry') await limit(r, 'inquiry', 5, u.id)
    if (b.action === 'case') await limit(r, 'diagnosis', 4, u.id)
    return json(await memberAction(b, u))
  } catch (e) {
    return error(e)
  }
}
