import { check, Row, matchesPayment } from './shop'
import { services, env, one, db, notify } from './server'
import { sql } from 'drizzle-orm'

async function remote(url: string, opts: RequestInit = {}) {
  const r = await fetch(url, {
    ...opts,
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
    cache: 'no-store',
  })
  check(r.ok, 'Service unavailable. Check the provider dashboard before retrying.', 502)
  return r.json()
}
const base = () =>
  services().sandbox ? 'https://sandbox.sslcommerz.com' : 'https://securepay.sslcommerz.com'
const merchant = () => ({ store_id: env.SSLCOMMERZ_ID!, store_passwd: env.SSLCOMMERZ_PASSWORD! })
export async function paymentLink(o: Row) {
  check(services().online, 'Online payment not configured')
  const url = new URL('/api/payment', env.BETTER_AUTH_URL).href
  const params = new URLSearchParams({
    ...merchant(),
    total_amount: String(o.total),
    currency: 'BDT',
    tran_id: o.id,
    success_url: url,
    fail_url: url,
    cancel_url: url,
    ipn_url: url + '?ipn=1',
    cus_name: o.customer_name,
    cus_email: o.extra.email,
    cus_add1: o.address,
    cus_city: o.extra.city,
    cus_country: 'Bangladesh',
    cus_phone: o.phone,
    shipping_method: 'Courier',
    ship_name: o.customer_name,
    ship_add1: o.address,
    ship_city: o.extra.city,
    ship_country: 'Bangladesh',
    ship_postcode: o.extra.postcode,
    num_of_item: String(o.items.reduce((s: number, i: Row) => s + i.qty, 0)),
    product_name: 'Nursery order',
    product_category: 'Gardening',
    product_profile: 'general',
  })
  const r = await remote(base() + '/gwprocess/v4/api.php', { method: 'POST', body: params })
  check(
    r.status === 'SUCCESS' && r.GatewayPageURL && new URL(r.GatewayPageURL).origin === base(),
    'Payment session could not start',
    502,
  )
  return r.GatewayPageURL
}
export async function validatePayment(val: string) {
  check(services().online && /^[a-zA-Z0-9_-]{1,80}$/.test(val), 'Invalid payment notification')
  const v = await remote(
    base() +
      '/validator/api/validationserverAPI.php?' +
      new URLSearchParams({ ...merchant(), val_id: val, format: 'json' }),
  )
  check(
    typeof v.tran_id === 'string' && ['VALID', 'VALIDATED'].includes(v.status),
    'Payment not verified',
  )
  return db.transaction(async (c) => {
    const o = await one(sql`select * from orders where id=${v.tran_id} for update`, c)
    check(o && matchesPayment(o, v) && o.extra.sandbox === services().sandbox, 'Payment mismatch')
    if (o.ref) {
      check(o.ref === v.bank_tran_id, 'Duplicate reference')
      return o.paid
    }
    const paid =
      o.status === 'Cancelled' || ![0, '0'].includes(v.risk_level)
        ? 'Review'
        : services().sandbox
          ? 'Test'
          : 'Paid'
    await c.execute(
      sql`update orders set paid=${paid},ref=${v.bank_tran_id},extra=extra||${JSON.stringify({ channel: String(v.card_type || 'Hosted').slice(0, 60) })}::jsonb where id=${o.id}`,
    )
    await notify(c, o, o.id + ' · ' + paid)
    return paid
  })
}
export async function courier(o: Row, track: boolean) {
  check(services().courier, 'Connect Steadfast first')
  const headers = {
    'Api-Key': env.STEADFAST_KEY!,
    'Secret-Key': env.STEADFAST_SECRET!,
    'Content-Type': 'application/json',
  }
  const root = 'https://portal.packzy.com/api/v1/'
  if (track) {
    const r = await remote(root + 'status_by_invoice/' + encodeURIComponent(o.id), { headers })
    check(r.delivery_status, 'No courier update yet')
    return { courierStatus: r.delivery_status }
  }
  const r = await remote(root + 'create_order', {
    headers,
    method: 'POST',
    body: JSON.stringify({
      invoice: o.id,
      recipient_name: o.customer_name,
      recipient_phone: o.phone,
      recipient_address: o.address,
      cod_amount: o.paid === 'Paid' ? 0 : o.total,
    }),
  })
  check(r.consignment?.tracking_code, 'Check your Steadfast account for this invoice')
  return { tracking: r.consignment.tracking_code, courierStatus: r.consignment.status }
}
export async function sendSms(phone: string, body: string) {
  check(services().sms, 'SMS unavailable')
  await remote(
    'https://api.twilio.com/2010-04-01/Accounts/' + env.TWILIO_ACCOUNT_SID + '/Messages.json',
    {
      method: 'POST',
      headers: {
        Authorization:
          'Basic ' +
          Buffer.from(env.TWILIO_ACCOUNT_SID + ':' + env.TWILIO_AUTH_TOKEN).toString('base64'),
      },
      body: new URLSearchParams({ To: '+88' + phone, From: env.TWILIO_FROM!, Body: body }),
    },
  )
}
export async function assess(photo: Buffer) {
  check(services().ai, 'Plant health API unavailable')
  const r = await remote('https://api.plant.id/v3/health_assessment', {
    method: 'POST',
    headers: { 'Api-Key': env.PLANT_ID_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ images: [photo.toString('base64')] }),
  })
  if (!r.result?.is_plant?.binary) return 'No clear plant detected'
  if (r.result?.is_healthy?.binary) return 'No clear issue detected'
  return (
    r.result?.disease?.suggestions
      ?.slice(0, 3)
      .map((i: Row) => i.name + ' ' + Math.round(i.probability * 100) + '%')
      .join(', ') || 'Inconclusive'
  )
}
