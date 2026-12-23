import { drizzle } from 'drizzle-orm/node-postgres'
import { sql, SQL } from 'drizzle-orm'
import { auth, pool, requireConfig } from './auth'
import { check, rights, Row, ShopError, active } from './shop'
import { ZodError } from 'zod'
import { createHash } from 'node:crypto'
export const db = drizzle(pool)
export type Conn = Pick<typeof db, 'execute'>
export async function rows(q: SQL, c: Conn = db): Promise<Row[]> {
  return (await c.execute(q)).rows
}
export async function one(q: SQL, c: Conn = db) {
  return (await rows(q, c))[0]
}
export async function record(c: Conn, kind: string, uid: string | null, d: Row) {
  return one(
    sql`insert into entries(kind,uid,data) values(${kind},${uid},${JSON.stringify(d)}::jsonb) returning *`,
    c,
  )
}
export async function edit(c: Conn, id: string, d: Row) {
  await c.execute(sql`update entries set data=data||${JSON.stringify(d)}::jsonb where id=${id}`)
}
export async function limit(req: Request, action: string, max = 45, uid = '') {
  const ip =
    req.headers.get('x-vercel-forwarded-for') ||
    req.headers.get('x-real-ip') ||
    req.headers.get('x-forwarded-for')?.split(',').pop() ||
    'local'
  const k = createHash('sha256').update([ip, uid, action].join(':')).digest('hex')
  const x = await one(
    sql`insert into limits values(${k},1,now()+interval '1 minute') on conflict(k) do update set n=case when limits.expires<=now() then 1 else limits.n+1 end,expires=case when limits.expires<=now() then now()+interval '1 minute' else limits.expires end returning n`,
  )
  check(x.n <= max, 'Please wait a minute and try again', 429)
}
export function origin(r: Request) {
  requireConfig()
  check(r.headers.get('origin') === new URL(process.env.BETTER_AUTH_URL!).origin, 'Origin mismatch', 403)
}
export async function user(r: Request) {
  const u = (await auth().api.getSession({ headers: r.headers }))?.user
  if (!u) return null
  let m = await one(sql`select * from members where id=${u.id}`)
  if (!m)
    m = await one(
      sql`insert into members(id) values(${u.id}) on conflict(id) do update set id=excluded.id returning *`,
    )
  return {
    ...m,
    id: u.id,
    name: u.name,
    email: u.email,
    role: String(m.role),
    points: Number(m.points),
    access: rights(m.role),
  }
}
export function error(e: any) {
  let status = 500,
    message = 'Could not complete request. Try again.'
  if (e instanceof ShopError) {
    status = e.status
    message = e.message
  } else if (e instanceof ZodError) {
    status = 400
    message = e.issues[0].path.join('.') + ' · ' + e.issues[0].message
  } else if (e.code === '23505' || e.cause?.code === '23505') {
    status = 409
    message = 'That record already exists.'
  } else console.error('Store operation failed', e.code || e.cause?.code || e.name)
  return Response.json({ error: message }, { status })
}
export const env = process.env
export const services = () => ({
  online: !!(
    env.SSLCOMMERZ_ID &&
    env.SSLCOMMERZ_PASSWORD &&
    env.BETTER_AUTH_URL?.startsWith('https://') &&
    ['sandbox', 'live'].includes(env.SSLCOMMERZ_MODE || '')
  ),
  sandbox: env.SSLCOMMERZ_MODE !== 'live',
  courier: !!(env.STEADFAST_KEY && env.STEADFAST_SECRET),
  sms: !!(env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM),
  ai: !!env.PLANT_ID_KEY,
  blob: !!env.BLOB_READ_WRITE_TOKEN,
})
export async function catalog() {
  requireConfig()
  const [settings, products, coupons, reviews] = await Promise.all([
    one(
      sql`select store_name,inside_city_fee,outside_city_fee,free_delivery_threshold,whatsapp_number from store_settings where id=1`,
    ),
    rows(
      sql`select id,name,category,unit,stock,price,description,care,tag,image,details from products where not archived order by created_at,id`,
    ),
    rows(sql`select data from entries where kind='coupon' order by created desc`),
    rows(
      sql`select id,data from entries where kind='review' and data->>'state'='Published' order by created desc limit 500`,
    ),
  ])
  return {
    settings,
    products,
    coupons: coupons.map((x) => x.data).filter(active),
    reviews,
    services: services(),
  }
}
export async function notify(c: Conn, o: Row, msg: string) {
  if (!o.uid && !o.extra?.sms) return
  await c.execute(
    sql`insert into messages(uid,phone,body,state) values(${o.uid || null},${o.extra?.sms ? o.phone : null},${msg},${o.extra?.sms ? 'Queued' : 'Inbox'})`,
  )
}
export function safeOrder(o: Row) {
  const {
    id,
    status,
    paid,
    total,
    subtotal,
    discount,
    delivery_fee,
    created_at,
    payment_method,
    items,
    extra,
  } = o
  return {
    id,
    status,
    paid,
    total,
    subtotal,
    discount,
    delivery_fee,
    created_at,
    payment_method,
    items: items.map(({ cost, ...i }: Row) => i),
    tracking: extra.tracking,
    courierStatus: extra.courierStatus,
  }
}
