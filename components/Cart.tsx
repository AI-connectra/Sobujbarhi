'use client'
import { DownloadPDF } from './ui'
import { useState } from 'react'
import { Trash2, ArrowRight } from 'lucide-react'
import { Field, fields, api, Dialog, useShop, pname, Empty } from './ui'
import { Product, Row, quote, Line } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
export const localStatus: Row = {
  Pending: 'অপেক্ষমাণ',
  Processing: 'প্রস্তুত হচ্ছে',
  Shipped: 'পাঠানো হয়েছে',
  Delivered: 'পৌঁছেছে',
  Cancelled: 'বাতিল',
  Due: 'বাকি',
  Paid: 'পরিশোধিত',
  Unverified: 'যাচাই বাকি',
  Awaiting: 'পেমেন্ট বাকি',
  Review: 'যাচাই চলছে',
  'Refund due': 'ফেরত বাকি',
  Refunded: 'ফেরত সম্পন্ন',
  Void: 'বাতিল',
}
export function Address({ zone, onZone }: { zone?: string; onZone?: (v: string) => void }) {
  const { profile, t, me } = useShop()
  const [sel, set] = useState('')
  const entries = profile.entries?.filter((e: Row) => e.kind === 'address') || []
  const a = entries.find((e: Row) => e.id === sel)?.data
  return (
    <>
      {!!entries.length && (
        <select
          aria-label="Address book"
          value={sel}
          onChange={(e) => {
            set(e.target.value)
            onZone?.(entries.find((x: Row) => x.id === e.target.value)?.data.zone || 'Inside City')
          }}
        >
          <option value="">{t('Enter new address', 'নতুন ঠিকানা')}</option>
          {entries.map((e: Row) => (
            <option key={e.id} value={e.id}>
              {e.data.name} · {e.data.address}
            </option>
          ))}
        </select>
      )}
      <div className="stack" key={sel}>
        <div className="pair">
          <Field n="name" label={t('Full name', 'নাম')} v={a?.name || me?.name} />
          <Field n="phone" type="tel" label={t('Mobile', 'মোবাইল')} v={a?.phone || me?.phone} />
        </div>
        <Field
          n="address"
          label={t('Full delivery address', 'সম্পূর্ণ ঠিকানা')}
          v={a?.address}
          type="area"
        />
        <label>
          {t('Delivery zone', 'ডেলিভারি এলাকা')}
          <select
            name="zone"
            {...(onZone
              ? { value: zone, onChange: (e: any) => onZone(e.target.value) }
              : { defaultValue: a?.zone })}
          >
            <option value="Inside City">{t('Inside City', 'শহরের ভিতরে')}</option>
            <option value="Outside City">{t('Outside City', 'শহরের বাইরে')}</option>
          </select>
        </label>
      </div>
    </>
  )
}
export function Cart() {
  const { data, cart, t, bn, update, setModal, run, me, refresh, busy, save, saved } = useShop()
  const [zone, Z] = useState('Inside City'),
    [method, M] = useState('Cash on Delivery'),
    [code, C] = useState(''),
    [points, P] = useState(0),
    [step, S] = useState(false),
    [receipt, R] = useState<Row>()
  const s = data.settings,
    fee = zone === 'Inside City' ? s.inside_city_fee : s.outside_city_fee
  let q: ReturnType<typeof quote> | undefined, err
  try {
    q = quote(cart, data.products, { ...s, fee }, data.coupons, code, me?.points || 0, points)
  } catch (e: any) {
    err = e.message
  }
  const methods = data.services.online ? ['Cash on Delivery', 'Online'] : ['Cash on Delivery']
  function remove(i: number, l: Line) {
    update(cart.filter((x: Line, j: number) => (l.bundle ? x.bundle !== l.bundle : i !== j)))
    P(0)
  }
  return (
    <Dialog
      title={
        receipt
          ? t('Order received', 'অর্ডার গৃহীত')
          : step
            ? t('Checkout', 'চেকআউট')
            : t('Shopping bag', 'ব্যাগ')
      }
      close={() => setModal('')}
    >
      {receipt ? (
        <Confirmation v={receipt} />
      ) : (
        <>
          {!step &&
            cart.map((l: Line, i: number) => {
              const p = data.products.find((p: Product) => p.id === l.productId)
              return (
                <div className="row line" key={i}>
                  {p && <img className="thumb" alt={p.name} src={p.image} />}
                  <div className="grow">
                    <b>{p ? pname(p, bn) : t('Unavailable', 'অনুপলব্ধ')}</b>
                    <small>
                      {l.bundle ? 'Combo · ' : ''}
                      {p?.unit} · {money(p?.price * l.qty)}
                    </small>
                  </div>
                  {!l.bundle && (
                    <div className="counter">
                      {[-1, 1].map((d) => (
                        <button
                          key={d}
                          onClick={() => {
                            P(0)
                            if (l.qty + d <= 0) remove(i, l)
                            else
                              update(
                                cart.map((x: Line, j: number) =>
                                  j === i ? { ...x, qty: x.qty + d } : x,
                                ),
                              )
                          }}
                        >
                          {d < 0 ? '−' : '+'}
                        </button>
                      ))}
                      <span>{l.qty}</span>
                    </div>
                  )}
                  <button aria-label="Remove" onClick={() => remove(i, l)}>
                    <Trash2 size={17} />
                  </button>
                </div>
              )
            })}
          <Empty show={!cart.length} />
          {!!cart.length && (
            <form
              className="stack"
              onSubmit={(e) => {
                const form = fields(e)
                if (!step) {
                  S(true)
                  return
                }
                run(async () => {
                  const token = saved('vr_checkout', null) || crypto.randomUUID()
                  save('vr_checkout', token)
                  const v = await api({
                    ...form,
                    action: 'checkout',
                    zone,
                    code,
                    points,
                    method,
                    token,
                    total: q?.total,
                    lines: cart,
                  })
                  save('vr_last', v.token)
                  R(v)
                  update([])
                  await refresh()
                })
              }}
            >
              {step ? (
                <>
                  <Address zone={zone} onZone={Z} />
                  <label>
                    {t('Payment method', 'পেমেন্ট পদ্ধতি')}
                    <select value={method} onChange={(e) => M(e.target.value)}>
                      {methods.map((m) => (
                        <option key={m} value={m}>
                          {m === 'Online'
                            ? 'SSLCOMMERZ ' + (data.services.sandbox ? '· TEST' : '')
                            : m === 'Cash on Delivery'
                              ? t(m, 'ক্যাশ অন ডেলিভারি')
                              : m}
                        </option>
                      ))}
                    </select>
                  </label>
                  {method === 'Online' && (
                    <>
                      <small>
                        {t(
                          'Select bKash or Nagad if available in the hosted checkout. Only verified payments are accepted.',
                          'পেমেন্ট পেজে বিকাশ বা নগদ থাকলে নির্বাচন করুন। শুধু যাচাইকৃত পেমেন্ট গ্রহণ করা হবে।',
                        )}
                      </small>
                      <Field n="email" type="email" label={t('Email', 'ইমেইল')} v={me?.email} />
                      <div className="pair">
                        <Field n="city" label={t('City', 'শহর')} />
                        <Field n="postcode" label={t('Postcode', 'পোস্টকোড')} />
                      </div>
                    </>
                  )}
                  {data.services.sms && (
                    <label className="row">
                      <input name="sms" type="checkbox" />
                      {t('Text me order updates', 'এসএমএস চাই')}
                    </label>
                  )}
                </>
              ) : (
                <>
                  <label>
                    {t('Promo code', 'প্রোমো কোড')}
                    <input
                      value={code}
                      onChange={(e) => {
                        P(0)
                        C(e.target.value.toUpperCase().trim())
                      }}
                      placeholder={data.coupons[0]?.code || ''}
                    />
                  </label>
                  {me?.points > 0 && (
                    <label>
                      {t(
                        'Redeem points · 1 point = ৳1, up to 20%',
                        'পয়েন্ট ব্যবহার · ১ পয়েন্ট = ৳১, সর্বোচ্চ ২০%',
                      )}
                      <input type="number" min="0" value={points} onChange={(e) => P(+e.target.value)} />
                    </label>
                  )}
                </>
              )}
              {!step && q && (
                <p>
                  {q.fee === 0
                    ? t('Free delivery unlocked', 'ফ্রি ডেলিভারি')
                    : t(
                        'Add ' +
                          money(s.free_delivery_threshold - q.total + q.fee) +
                          ' for free delivery',
                        'ফ্রি ডেলিভারির জন্য আরও ' +
                          money(s.free_delivery_threshold - q.total + q.fee) +
                          ' কিনুন',
                      )}
                </p>
              )}
              {err && <p role="alert">{err}</p>}
              {q && (
                <div className="box stack">
                  {[
                    [t('Subtotal', 'উপমোট'), q.subtotal],
                    [t('Combo savings', 'কম্বো ছাড়'), -q.bundleDiscount],
                    [t('Best offer', 'ছাড়') + ' (' + q.percent + '%)', -q.promo],
                    [t('Points', 'পয়েন্ট'), -points],
                    [t('Delivery', 'ডেলিভারি'), q.fee],
                    [t('Total', 'মোট'), q.total],
                  ].map(([label, value], i) => (
                    <div className="spread" key={i}>
                      {label}
                      <b>{money(+value)}</b>
                    </div>
                  ))}
                </div>
              )}
              {step && (
                <button className="link" type="button" onClick={() => S(false)}>
                  {t('Back to bag', 'ব্যাগে ফিরুন')}
                </button>
              )}
              <button className="btn" disabled={busy || !q}>
                {step ? t('Place order', 'অর্ডার করুন') : t('Checkout', 'চেকআউট')}
                <ArrowRight size={17} />
              </button>
            </form>
          )}
        </>
      )}
    </Dialog>
  )
}
export function Pay({ token }: { token: string }) {
  const { t, run } = useShop()
  return (
    <button
      className="btn"
      onClick={() =>
        run(async () => {
          location.assign((await api({ action: 'resume', token })).url)
        })
      }
    >
      {t('Continue to secure payment', 'পেমেন্ট করুন')}
    </button>
  )
}
function Confirmation({ v }: { v: Row }) {
  const { t, setModal } = useShop()
  return (
    <>
      <h3>{v.order.id}</h3>
      <b>
        {money(v.order.total)} · {t(v.order.paid, localStatus[v.order.paid] || v.order.paid)}
      </b>
      <p>
        {t(
          'Keep this key private. Account orders also require sign-in.',
          'কোডটি গোপন রাখুন। অ্যাকাউন্টের অর্ডার দেখতে লগইন করুন।',
        )}
      </p>
      <code>{v.token}</code>
      <button
        className="link"
        onClick={async (e) => {
          const b = e.currentTarget
          try {
            await navigator.clipboard.writeText(v.token)
            b.textContent = t('Copied', 'কপি হয়েছে')
          } catch {
            b.textContent = t('Select the key above to copy', 'উপরের কোডটি কপি করুন')
          }
        }}
      >
        {t('Copy key', 'কোড কপি করুন')}
      </button>
      <DownloadPDF id={v.order.id} token={v.token} />
      {v.order.paid === 'Awaiting' && <Pay token={v.token} />}
      <button className="btn light" onClick={() => setModal('track')}>
        {t('Track order', 'অর্ডার দেখুন')}
      </button>
    </>
  )
}
export function Tracking() {
  const { t, setModal, run, saved } = useShop()
  const [o, set] = useState<Row>()
  return (
    <Dialog title={t('Track order', 'অর্ডার দেখুন')} close={() => setModal('')}>
      <form
        className="stack"
        onSubmit={(e) => {
          const { token } = fields(e)
          run(async () => set({ ...(await api({ action: 'track', token })), token }))
        }}
      >
        <Field
          n="token"
          label={t('Private tracking key', 'ব্যক্তিগত ট্র্যাকিং কোড')}
          v={saved('vr_last', '')}
        />
        <button className="btn">{t('Look up order', 'খুঁজুন')}</button>
      </form>
      {o && (
        <div className="box stack">
          <b>{o.id}</b>
          <h3>
            {t(o.status, localStatus[o.status] || o.status)} · {t(o.paid, localStatus[o.paid] || o.paid)}
          </h3>
          {o.items.map((i: Row, j: number) => (
            <span key={j}>
              {i.qty} × {i.name}
            </span>
          ))}
          <strong>{money(o.total)}</strong>
          {o.tracking && (
            <p>
              {o.tracking} · {o.courierStatus}
            </p>
          )}
          <DownloadPDF id={o.id} token={o.token} />
          {o.paid === 'Awaiting' && <Pay token={o.token} />}
        </div>
      )}
    </Dialog>
  )
}
