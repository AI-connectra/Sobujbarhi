'use client'
import { createContext, useContext, useState, useRef, useEffect, ReactNode, FormEvent } from 'react'
import { X, Upload, Printer } from 'lucide-react'
import { Product, Row } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
export const Shop = createContext<Row>({})
export const useShop = () => useContext(Shop)
export const bnNames: Row = {
  'p-101': 'মনস্টেরা ডেলিসিওসা',
  'p-102': 'গোল্ডেন স্নেক প্ল্যান্ট',
  'p-103': 'সুগন্ধি বেলি',
  'p-201': 'জৈব কেঁচো সার',
  'p-202': 'তরল সামুদ্রিক শৈবাল সার',
  'p-203': 'নিম খৈল ও কোকোপিট মিশ্রণ',
}
export const pname = (p: Product, bn: boolean) => (bn ? p.details.bn || bnNames[p.id] || p.name : p.name)
export async function request(path: string, body?: Row | FormData) {
  const opt: RequestInit = body
    ? {
        method: 'POST',
        ...(body instanceof FormData
          ? { body }
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      }
    : {}
  const r = await fetch(path, { ...opt, cache: 'no-store' })
  const v = await r.json().catch(() => ({}))
  if (!r.ok) throw Error(v.error?.message || v.error || v.message || 'Request failed')
  return v
}
export const api = (b: Row) => request('/api/shop', b)
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <div className="spread dialogHead">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        <div className="stack pad">{children}</div>
      </div>
    </dialog>
  )
}
export function fields(e: FormEvent<HTMLFormElement>) {
  e.preventDefault()
  const data: Row = Object.fromEntries(new FormData(e.currentTarget))
  for (const el of Array.from(e.currentTarget.elements) as HTMLInputElement[]) {
    if (el.name && el.type === 'number') data[el.name] = Number(el.value)
    if (el.name && el.type === 'checkbox') data[el.name] = el.checked
  }
  return data
}
export function Field({
  label,
  n,
  v = '',
  type = 'text',
  opts,
  optional = false,
  min,
  max,
  placeholder,
  auto,
}: {
  label: string
  n: string
  v?: any
  type?: string
  opts?: (string | [string, string])[]
  optional?: boolean
  min?: number
  max?: number
  placeholder?: string
  auto?: string
}) {
  const attrs = { name: n, required: !optional, defaultValue: v, placeholder, autoComplete: auto }
  return (
    <label>
      {label}
      {opts ? (
        <select {...attrs}>
          {opts.map((x) =>
            Array.isArray(x) ? (
              <option key={x[0]} value={x[0]}>
                {x[1]}
              </option>
            ) : (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
      ) : type === 'area' ? (
        <textarea {...attrs} />
      ) : (
        <input {...attrs} type={type} min={min} max={max} />
      )}
    </label>
  )
}
export function UploadPhoto({ done, pub = false }: { done: (url: string) => void; pub?: boolean }) {
  const { run, t } = useShop()
  const [src, set] = useState('')
  return (
    <div className="row">
      {src && <img className="thumb" src={src} alt="Uploaded" />}
      <label className="btn light">
        <Upload size={16} />
        {t('Upload photo', 'ছবি দিন')}
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (!f) return
            const d = new FormData()
            d.set('file', f)
            d.set('purpose', pub ? 'product' : 'private')
            run(async () => {
              const r = await request('/api/photo', d)
              set(r.src)
              done(r.src)
            })
          }}
        />
      </label>
      <small>JPG / PNG / WebP · 4 MB</small>
    </div>
  )
}
export function Receipt({ order: o, packing = false }: { order: Row; packing?: boolean }) {
  const { data, t } = useShop()
  return (
    <article className="printable stack">
      <h2>{data.settings.store_name}</h2>
      <strong>
        {packing ? 'Packing slip' : t('Invoice', 'চালান')} · {o.id}
      </strong>
      <div>
        {new Date(o.created_at).toLocaleDateString('en-GB')} · {o.status} · {o.paid}
      </div>
      <div>
        {o.customer_name} · {o.phone}
        <br />
        {o.address} · {o.delivery_zone}
      </div>
      {o.items.map((i: Row, n: number) => (
        <div key={n} className="spread line">
          <span>
            {i.qty} × {i.name} {i.unit}
          </span>
          {!packing && money(i.qty * i.price)}
        </div>
      ))}
      {!packing && (
        <>
          <div>
            {t('Subtotal', 'উপমোট')} {money(o.subtotal)} · {t('Savings', 'ছাড়')} {money(o.discount)} ·{' '}
            {t('Delivery', 'ডেলিভারি')} {money(o.delivery_fee)}
          </div>
          <strong>
            {o.payment_method} · {money(o.total)}
          </strong>
        </>
      )}
      <DownloadPDF id={o.id} packing={packing} />
      <button className="btn noPrint" onClick={() => window.print()}>
        <Printer size={16} />
        {t('Print / Save PDF', 'প্রিন্ট / পিডিএফ')}
      </button>
    </article>
  )
}
export function Empty({ show }: { show: boolean }) {
  const { t } = useShop()
  return show ? <p className="empty">{t('Nothing here yet.', 'এখনো কিছু নেই।')}</p> : null
}
export function DownloadPDF({
  id,
  token = '',
  packing = false,
}: {
  id: string
  token?: string
  packing?: boolean
}) {
  const { t } = useShop()
  return (
    <form className="noPrint" method="post" action="/api/invoice">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="kind" value={packing ? 'packing' : 'invoice'} />
      <button className="btn light">
        {packing ? 'Download packing slip' : t('Download invoice', 'চালান ডাউনলোড')} · PDF
      </button>
    </form>
  )
}
