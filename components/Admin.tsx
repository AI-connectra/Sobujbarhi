'use client'
import { ServiceDesk, People } from './Work'
import { due, within } from '@/lib/books'
import { Accounting, Range, Returns, Media, Lots, Downloads } from './Operations'
import { balances } from '@/lib/finance'
import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { ALL_CATEGORIES, STUDIO_IMAGES, fmtCurrency as money } from '@/lib/constants'
import { Row, nextStates, roles, today } from '@/lib/shop'
import { useShop, Dialog, Receipt, fields, Field, UploadPhoto, Empty } from './ui'
const sum = (rows: Row[], fn: (r: Row) => number) => rows.reduce((s, e) => s + fn(e), 0)
const date = (s: string) => new Date(Date.parse(s) + 21600000).toISOString().slice(0, 10)
function reports(orders: Row[], entries: Row[], period: string) {
  const bucket = (d: string) => {
    if (period === 'Month') return d.slice(0, 7)
    if (period === 'Day') return d
    const x = new Date(d)
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7))
    return x.toISOString().slice(0, 10)
  }
  const stats: Row = {}
  function row(d: string) {
    const label = bucket(d)
    return (stats[label] ??= { label, sales: 0, profit: 0 })
  }
  for (const o of orders) {
    if (o.extra.sandbox) continue
    const r = row(date(o.created_at))
    if (o.status === 'Delivered' && o.paid === 'Paid') {
      r.sales += o.total
      r.profit += o.total
    }
    if (o.status === 'Delivered')
      r.profit -= o.extra.fifoCost ?? sum(o.items, (i) => (i.cost || 0) * i.qty)
    r.profit -= o.shipping_cost || 0
  }
  for (const e of entries) {
    if (e.kind === 'expense') row(e.data.date).profit -= e.data.amount
    if (e.kind === 'movement' && e.data.loss) row(date(e.created)).profit -= e.data.loss
  }
  return Object.values(stats).sort((a, b) => a.label.localeCompare(b.label))
}
function Overview({ range }: { range: string[] }) {
  const {
    staff: { orders: all, products, entries: history },
  } = useShop()
  const [p, set] = useState('Day')
  const matches = (day: string) => within(day, range[0], range[1])
  const orders = all.filter((o: Row) => !o.extra.sandbox && matches(date(o.created_at)))
  const entries = history.filter((e: Row) =>
    matches(e.kind === 'expense' ? e.data.date : date(e.created)),
  )
  const summary = balances(orders)
  const r = reports(orders, entries, p)
  const risk = orders.filter((o: Row) => ['Review', 'Refund due', 'Unverified'].includes(o.paid))
  return (
    <>
      <div className="grid four">
        {[
          ['Collected, delivered', money(summary.collected)],
          ['Est. net profit', money(sum(r, (e) => e.profit))],
          [
            'Open orders',
            orders.filter((o: Row) => !['Cancelled', 'Delivered'].includes(o.status)).length,
          ],
          ['Payment review', risk.length],
          ['Open · unpaid', money(summary.pending)],
          ['Prepaid · awaiting delivery', money(summary.prepaid)],
          ['Delivered · cash due', money(summary.outstanding)],
          ['Refunds due', money(summary.refunds)],
        ].map(([k, v]) => (
          <div className="box" key={k}>
            <small>{k}</small>
            <h2>{v}</h2>
          </div>
        ))}
      </div>
      <div className="box stack">
        <div className="spread">
          <h3>Delivered sales and estimated profit · ৳</h3>
          <select aria-label="Reporting period" value={p} onChange={(e) => set(e.target.value)}>
            {['Day', 'Week', 'Month'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        {!!r.length ? (
          <ResponsiveContainer width="100%" height={245}>
            <BarChart data={range.some(Boolean) ? r : r.slice(-12)}>
              <CartesianGrid vertical={false} stroke="#e4e7df" />
              <XAxis dataKey="label" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip />
              <Bar name="Sales" dataKey="sales" fill="#215945" />
              <Bar name="Profit" dataKey="profit" fill="#c97853" />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p>Sales will appear here after your first order.</p>
        )}
        <small>
          Retail orders only. See Accounting for service income and payroll. By order date · All selected
          periods, or the latest 12 when unfiltered. Includes delivery charges. Enter purchase costs,
          courier bills and expenses for accurate estimates. Missing costs count as zero. Unpaid
          deliveries still incur costs.
        </small>
      </div>
      <div className="box stack">
        <h3>Report downloads</h3>
        <Downloads
          range={range}
          tables={{
            Sales: [
              ['Period', 'Collected sales', 'Estimated profit'],
              ...r.map((x) => [x.label, x.sales, x.profit]),
            ],
            Orders: [
              ['Order', 'Date', 'Status', 'Payment', 'Total', 'Shipping cost'],
              ...orders.map((o: Row) => [
                o.id,
                date(o.created_at),
                o.status,
                o.paid,
                o.total,
                o.shipping_cost,
              ]),
            ],
            Expenses: [
              ['Date', 'Description', 'BDT'],
              ...entries
                .filter((e: Row) => e.kind === 'expense')
                .map((e: Row) => [e.data.date, e.data.description, e.data.amount]),
            ],
            Movements: [
              ['Date', 'Product', 'Reason', 'Batch', 'Change', 'Balance', 'Cost'],
              ...entries
                .filter((e: Row) => e.kind === 'movement')
                .map((e: Row) => [
                  date(e.created),
                  e.data.name,
                  e.data.reason,
                  e.data.batch,
                  e.data.qty,
                  e.data.stock,
                  e.data.value ?? '',
                ]),
            ],
            Purchases: [
              ['Created', 'Batch', 'Product', 'Units', 'Returned', 'Paid', 'Refund received', 'Net due'],
              ...entries
                .filter((e: Row) => e.kind === 'purchase')
                .map(({ data: d, created }: Row) => [
                  date(created),
                  d.batch,
                  d.product,
                  d.qty,
                  d.returned || 0,
                  d.paid,
                  d.recovered || 0,
                  due(d),
                ]),
            ],
          }}
        />
        <h3>Current low stock</h3>
        {products
          .filter((p: Row) => !p.archived && p.stock <= 8)
          .map((p: Row) => (
            <div className="spread" key={p.id}>
              {p.name}
              <b>{p.stock} left</b>
            </div>
          ))}
      </div>
    </>
  )
}
function ProductForm({ p = {}, close }: { p?: Row; close: () => void }) {
  const { staff, mutate } = useShop(),
    d = p.details || {}
  const [pics, set] = useState<string[]>([
    p.image || STUDIO_IMAGES[0].src,
    ...(d.photos || []).filter((x: string) => x !== p.image),
  ])
  const imgs = new Set<string>([
    ...pics,
    ...STUDIO_IMAGES.map((x) => x.src),
    ...staff.photos.map((a: Row) => '/api/photo?id=' + a.id),
  ])
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        const { sku, spec, group, size, light, effort, bn, bnDesc, bnCare, ...f } = fields(e)
        mutate(
          {
            ...f,
            op: 'product',
            id: p.id,
            action: 'staff',
            details: {
              sku,
              spec,
              group,
              size,
              light,
              effort,
              bn,
              bnDesc,
              bnCare,
              photos: pics.slice(1),
            },
            image: pics[0],
          },
          close,
        )
      }}
    >
      <div className="pair">
        <Field n="name" label="Product name" v={p.name} />
        <Field n="bn" label="বাংলা নাম" v={d.bn} optional />
        <Field n="category" label="Category" v={p.category} opts={ALL_CATEGORIES.slice(1)} />
        <Field n="sku" label="SKU or model" optional v={d.sku} />
        <Field
          n="spec"
          label="Specifications"
          optional
          placeholder="Variety, seed count, material or dimensions"
          v={d.spec}
        />
        <Field n="unit" label="Selling unit" placeholder="e.g. 20 seeds, one sapling, 2 kg" v={p.unit} />
        <Field n="group" label="Shared variant group" placeholder="e.g. jasmine" optional v={d.group} />
        <Field n="size" label="Size" opts={['Small', 'Medium', 'Large', 'N/A']} v={d.size} />
        <Field
          n="light"
          label="Light"
          opts={['Low', 'Bright indirect', 'Full sun', 'N/A']}
          v={d.light}
        />
        <Field
          n="effort"
          label="Maintenance"
          opts={['Easy', 'Moderate', 'Advanced', 'N/A']}
          v={d.effort}
        />
        <Field n="price" type="number" min={1} label="Sale price" v={p.price} />
        <Field n="cost" type="number" min={0} label="Unit cost" v={p.cost} />
        {!p.id && <Field n="stock" type="number" min={0} label="Opening stock" v={0} />}
        <Field n="tag" label="Short tag" v={p.tag} optional />
        <Field n="description" label="Description" type="area" v={p.description} />
        <Field n="bnDesc" label="বিবরণ" type="area" v={d.bnDesc} optional />
        <Field n="care" label="Care, use or label instructions" type="area" v={p.care} optional />
        <Field n="bnCare" label="পরিচর্যা" type="area" v={d.bnCare} optional />
      </div>
      <strong>Gallery · first selection is the cover</strong>
      <div className="row">
        {[...imgs].map((url) => (
          <button
            key={url}
            type="button"
            onClick={() => set(pics.includes(url) ? pics.filter((x) => x !== url) : [...pics, url])}
          >
            <img
              className={'thumb ' + (pics.includes(url) ? 'pick' : '')}
              src={url}
              alt="Product choice"
            />
            {pics.includes(url) ? pics.indexOf(url) + 1 : ''}
          </button>
        ))}
      </div>
      <UploadPhoto pub done={(url) => set([...pics, url])} />
      <button className="btn" disabled={!pics.length || pics.length > 9}>
        Save product
      </button>
    </form>
  )
}
function Orders() {
  const { staff, me, data, mutate } = useShop()
  const [term, T] = useState(''),
    [status, S] = useState(''),
    [receipt, R] = useState<Row>()
  const items = staff.orders.filter(
    (o: Row) =>
      (!status || o.status === status) &&
      [o.phone, o.id, o.customer_name, o.paid].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  const change = (o: Row, op: string, d: Row = {}) => mutate({ ...d, id: o.id, action: 'order', op })
  return (
    <>
      <div className="row">
        <input
          aria-label="Search orders"
          placeholder="Order, phone or payment"
          value={term}
          onChange={(e) => T(e.target.value)}
        />
        <select value={status} onChange={(e) => S(e.target.value)} aria-label="Status">
          <option value="">All orders</option>
          {['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      <Empty show={!items.length} />
      {items.map((o: Row) => (
        <details key={o.id} className="box">
          <summary>
            {o.id} · {o.customer_name} · {money(o.total)} · {o.status} / {o.paid}
          </summary>
          <div className="stack">
            <p>
              {date(o.created_at)} · {o.phone} · {o.address} · {o.delivery_zone}
            </p>
            {me.access.manage && o.token && (
              <details>
                <summary>Private tracking key</summary>
                <code>{o.token}</code>
              </details>
            )}
            {o.items.map((i: Row, n: number) => (
              <b key={n}>
                {i.qty} × {i.name} · {i.unit}
              </b>
            ))}
            <span>
              {o.payment_method} {o.extra.channel} {o.payment_sender} · {o.payment_trx_id || o.ref}
            </span>
            <div className="row">
              {me.access.manage && (
                <button className="btn light" onClick={() => R({ o })}>
                  Invoice
                </button>
              )}
              <button className="btn light" onClick={() => R({ o, packing: true })}>
                Packing slip
              </button>
              {nextStates(o)
                .filter((s) => me.access.manage || s !== 'Cancelled')
                .map((s) => (
                  <button
                    key={s}
                    className="btn"
                    onClick={() =>
                      confirm('Set status to ' + s + '?') && change(o, 'state', { status: s })
                    }
                  >
                    {s}
                  </button>
                ))}
            </div>
            {me.access.manage && (
              <>
                {['Unverified', 'Review', 'Due'].includes(o.paid) &&
                  o.status !== 'Cancelled' &&
                  (o.payment_method !== 'Cash on Delivery' || o.status === 'Delivered') && (
                    <form className="row box" onSubmit={(e) => change(o, 'collect', fields(e))}>
                      {o.payment_method !== 'Cash on Delivery' && (
                        <Field n="reference" label="Merchant reference" />
                      )}
                      <Field n="amount" label="Amount received" type="number" />
                      <label className="row">
                        <input type="checkbox" required name="checked" />
                        Checked against receipt
                      </label>
                      <button className="btn">Record payment</button>
                    </form>
                  )}
                {o.status === 'Cancelled' && ['Refund due', 'Review'].includes(o.paid) && (
                  <form className="row" onSubmit={(e) => change(o, 'refund', fields(e))}>
                    <Field label="Refund receipt" n="reference" />
                    <label className="row">
                      <input required type="checkbox" name="checked" />
                      Money returned
                    </label>
                    <button className="btn">Record refund</button>
                  </form>
                )}
                <form className="row" onSubmit={(e) => change(o, 'cost', fields(e))}>
                  <Field
                    type="number"
                    n="cost"
                    label="Actual courier cost"
                    min={0}
                    v={o.shipping_cost}
                  />
                  <button className="btn light">Save cost</button>
                </form>
              </>
            )}
            {o.status === 'Processing' && !o.extra.tracking && (
              <div className="row">
                {data.services.courier && (
                  <button
                    className="btn"
                    onClick={() => confirm('Book a live Steadfast pickup?') && change(o, 'book')}
                  >
                    Book Steadfast
                  </button>
                )}
                <form className="row" onSubmit={(e) => change(o, 'manual', fields(e))}>
                  <Field n="tracking" label="Existing tracking code" />
                  <button className="btn light">Attach</button>
                </form>
              </div>
            )}
            {o.extra.tracking && (
              <div className="row">
                {o.extra.tracking} · {o.extra.courierStatus}
                {data.services.courier && (
                  <button className="link" onClick={() => change(o, 'track')}>
                    Sync Steadfast
                  </button>
                )}
              </div>
            )}
          </div>
        </details>
      ))}
      {receipt && (
        <Dialog title="Print" close={() => R(undefined)}>
          <Receipt order={receipt.o} packing={receipt.packing} />
        </Dialog>
      )}
    </>
  )
}
export default function Admin() {
  const { staff, me, mutate, refresh, run, data } = useShop()
  const { manage, stock, ship, owner, hr, books, schedule, field } = me.access
  const tabs = [
    ...(manage ? ['Overview'] : []),
    ...(schedule || field || books ? ['Services'] : []),
    ...(hr ? ['HR'] : []),
    ...(ship ? ['Orders'] : []),
    ...(stock ? ['Inventory', 'Batches', 'Suppliers', 'Media'] : []),
    ...(books ? ['Accounting', 'Expenses'] : []),
    ...(manage ? ['Customers', 'Inbox', 'Campaigns', 'Settings'] : []),
  ]
  const [range, setRange] = useState(['', ''])
  const [tab, set] = useState(tabs[0]),
    [edit, open] = useState<Row>(),
    [term, T] = useState('')
  const list = (k: string) => staff.entries.filter((e: Row) => e.kind === k)
  const products = staff.products,
    settings = data.settings
  const prod = (id: string) => products.find((p: Row) => p.id === id)?.name
  const ops = (op: string, b: Row = {}, fn?: () => void) => mutate({ ...b, action: 'staff', op }, fn)
  const submit =
    (op: string, d: Row = {}) =>
    (e: React.FormEvent<HTMLFormElement>) => {
      const form = e.currentTarget
      ops(op, { ...fields(e), ...d }, () => {
        if (op !== 'settings') form.reset()
      })
    }
  const suppliers = list('supplier'),
    purchases = list('purchase')
  const productOpts = products.map((p: Row) => [p.id, p.name + ' · ' + p.unit])
  return (
    <section className="section stack">
      <div className="spread">
        <h2>Nursery desk</h2>
        <button className="btn outline" onClick={() => run(() => refresh(true), 'Updated')}>
          Refresh · {me.role}
        </button>
      </div>
      <div className="tabs">
        {tabs.map((k) => (
          <button
            key={k}
            onClick={() => {
              set(k)
              T('')
            }}
            className={tab === k ? 'selected' : ''}
          >
            {k}
          </button>
        ))}
      </div>
      {['Overview', 'Accounting'].includes(tab) && <Range range={range} set={setRange} />}
      {tab === 'Services' && <ServiceDesk submit={submit} />}
      {tab === 'HR' && <People submit={submit} />}
      {tab === 'Overview' && <Overview range={range} />}
      {tab === 'Accounting' && <Accounting range={range} submit={submit} />}
      {tab === 'Batches' && <Lots submit={submit} />}
      {tab === 'Media' && <Media submit={submit} />}
      {tab === 'Orders' && <Orders />}
      {tab === 'Inventory' && (
        <>
          <div className="spread">
            <button className="btn" onClick={() => open({})}>
              Add product
            </button>
            <input placeholder="Filter catalog" value={term} onChange={(e) => T(e.target.value)} />
          </div>
          {products
            .filter((p: Row) => p.name.toLowerCase().includes(term.toLowerCase()))
            .map((p: Row) => (
              <article className="box spread" key={p.id}>
                <div className="row">
                  <img src={p.image} alt="" className="thumb" />
                  <div>
                    <h3>{p.name}</h3>
                    <small>
                      {p.unit} · {money(p.price)} · {p.stock} in stock ·{' '}
                      {p.archived ? 'Archived' : 'Active'}
                    </small>
                  </div>
                </div>
                <div className="row">
                  <button className="btn light" onClick={() => open(p)}>
                    Edit
                  </button>
                  <button onClick={() => ops('archive', { id: p.id })}>
                    {p.archived ? 'Restore' : 'Archive'}
                  </button>
                </div>
              </article>
            ))}
          <form className="box row" onSubmit={submit('adjust')}>
            <Field n="product" label="Stock adjustment" opts={productOpts} />
            <Field n="reason" label="Reason" opts={['Restock', 'Damage', 'Count correction']} />
            <Field n="qty" label="Change (+/−)" type="number" />
            <Field n="batch" label="Batch" optional />
            <button className="btn">Record</button>
          </form>
          <details className="box">
            <summary>Stock history</summary>
            {list('movement').map(({ id, data: d, created }: Row) => (
              <div className="spread line" key={id}>
                {date(created)} · {d.reason} · {d.batch}
                <b>
                  {d.name} · {d.qty} → {d.stock}
                </b>
              </div>
            ))}
          </details>
          {edit && (
            <Dialog title={edit.id ? 'Edit product' : 'New product'} close={() => open(undefined)} wide>
              <ProductForm p={edit} close={() => open(undefined)} />
            </Dialog>
          )}
        </>
      )}
      {tab === 'Suppliers' && (
        <>
          <form className="box row" onSubmit={submit('supplier')}>
            <Field label="Supplier" n="name" />
            <Field label="Mobile" n="phone" />
            <Field label="Notes" n="details" optional />
            <button className="btn">Add supplier</button>
          </form>
          {suppliers.map(({ id, data: d }: Row) => (
            <p key={id}>
              {d.name} · {d.phone} · {d.details} · Net due (negative means credit){' '}
              {money(
                sum(
                  purchases.filter((p: Row) => p.data.supplier === id),
                  (p: Row) => due(p.data),
                ),
              )}
            </p>
          ))}
          {!!suppliers.length && (
            <form className="box row" onSubmit={submit('purchase')}>
              <Field
                label="Supplier"
                n="supplier"
                opts={suppliers.map((e: Row) => [e.id, e.data.name])}
              />
              <Field label="Product" n="product" opts={productOpts} />
              <Field label="Batch" n="batch" />
              {['qty', 'unitCost', 'paid'].map((n, i) => (
                <Field
                  n={n}
                  type="number"
                  label={['Units', 'Unit cost', 'Advance'][i]}
                  key={n}
                  min={i ? 0 : 1}
                />
              ))}
              <button className="btn">Create purchase</button>
            </form>
          )}
          {purchases.map(({ id, data: d }: Row) => (
            <div className="box stack" key={id}>
              <h3>
                {d.qty} × {prod(d.product)} · {d.batch}
              </h3>
              <div className="spread">
                {suppliers.find((e: Row) => e.id === d.supplier)?.data.name} · Paid {money(d.paid)} /{' '}
                {money(d.qty * d.unitCost)} · {due(d) < 0 ? 'Credit' : 'Due'} {money(Math.abs(due(d)))}
                {!d.received ? (
                  <button className="btn" onClick={() => ops('receive', { id })}>
                    Receive stock
                  </button>
                ) : (
                  'Received'
                )}
              </div>
              {manage && d.received && <Returns po={{ id, data: d }} submit={submit} />}
              {manage && due(d) > 0 && (
                <form className="row" onSubmit={submit('pay', { id })}>
                  <Field max={due(d)} label="Additional payment" n="amount" type="number" min={1} />
                  <button className="btn light">Record payment</button>
                </form>
              )}
            </div>
          ))}
        </>
      )}
      {tab === 'Expenses' && (
        <>
          <form className="row box" onSubmit={submit('expense')}>
            <Field type="date" n="date" label="Date" v={today()} />
            <Field n="description" label="Operating expense" />
            <Field n="amount" type="number" label="Amount" />
            <button className="btn">Add expense</button>
          </form>
          {list('expense').map(({ data: d, id }: Row) => (
            <p key={id}>
              {d.date} · {d.description} · {money(d.amount)}
            </p>
          ))}
        </>
      )}
      {tab === 'Customers' && (
        <>
          <p>{balances(staff.orders).repeat} repeat customers with at least two paid deliveries</p>
          <input placeholder="Search customer" value={term} onChange={(e) => T(e.target.value)} />
          {staff.customers
            .filter((m: Row) => (m.name + m.email + m.phone).toLowerCase().includes(term.toLowerCase()))
            .map((m: Row) => {
              const orders = staff.orders.filter((o: Row) => o.uid === m.id)
              return (
                <details className="box" key={m.id}>
                  <summary>
                    {m.name} · {m.email} · {m.role} · {orders.length} orders ·{' '}
                    {staff.visits.filter((v: Row) => v.uid === m.id).length} visits{' '}
                    {balances(orders).repeat > 0 && '· Repeat customer'}
                  </summary>
                  <div className="stack">
                    <p>
                      {m.phone} · {m.id} · {m.points || 0} points
                    </p>
                    {owner && m.role !== 'Owner' && (
                      <form
                        className="row"
                        onSubmit={(e) => {
                          const f = fields(e)
                          if (confirm('Verified this account ID with the staff member?'))
                            ops('role', { uid: m.id, ...f })
                        }}
                      >
                        <Field n="role" label="Staff access" opts={roles} v={m.role} />
                        <button className="btn">Save role</button>
                      </form>
                    )}
                    {staff.visits
                      .filter((v: Row) => v.uid === m.id)
                      .map((v: Row) => (
                        <p key={v.id}>
                          {v.day} · {v.service} · {v.status} · {v.technician} · {v.site}
                        </p>
                      ))}
                    {orders.map((o: Row) => (
                      <p key={o.id}>
                        {o.id} · {o.status} · {money(o.total)}
                      </p>
                    ))}
                    {list('memo')
                      .filter((e: Row) => e.uid === m.id)
                      .map((e: Row) => (
                        <p key={e.id}>{e.data.text}</p>
                      ))}
                    <form className="row" onSubmit={submit('memo', { uid: m.id })}>
                      <Field n="text" label="Internal note" />
                      <button className="btn light">Save note</button>
                    </form>
                  </div>
                </details>
              )
            })}
        </>
      )}
      {tab === 'Inbox' && (
        <>
          {staff.entries
            .filter((e: Row) => ['case', 'review', 'claim'].includes(e.kind))
            .map(({ id, data: d, kind, uid }: Row) => (
              <article className="box stack" key={id}>
                <h3>
                  {kind} · {d.state} ·{' '}
                  {d.order || prod(d.product) || staff.customers.find((m: Row) => m.id === uid)?.name}
                </h3>
                <p>
                  {d.rating && d.rating + ' ★ · '}
                  {d.text} {d.ai && ' · AI suggestion · ' + d.ai}
                </p>
                {d.photo && (
                  <a target="_blank" href={d.photo}>
                    <img className="thumb" alt="Customer upload" src={d.photo} />
                  </a>
                )}
                <b>{d.answer}</b>
                {(kind !== 'claim' || ['Open', 'Approved'].includes(d.state)) && (
                  <form className="row" onSubmit={submit('resolve', { id })}>
                    <Field
                      n="state"
                      label="Decision"
                      opts={
                        kind === 'review'
                          ? ['Published', 'Hidden']
                          : kind === 'case'
                            ? ['Answered']
                            : d.state === 'Open'
                              ? ['Approved', 'Declined']
                              : ['Replaced', 'Refunded']
                      }
                    />
                    {kind !== 'review' && (
                      <Field
                        n="answer"
                        label={kind === 'case' ? 'Expert response' : 'Reply or refund receipt'}
                        optional={kind === 'claim'}
                      />
                    )}
                    <button className="btn">Save decision</button>
                  </form>
                )}
              </article>
            ))}
          <details className="box">
            <summary>Notification history</summary>
            {staff.messages.map((m: Row, i: number) => (
              <p key={i}>
                {m.body} · {m.state}
              </p>
            ))}
          </details>
          <details className="box">
            <summary>Recurring orders</summary>
            {list('plan').map((e: Row) => (
              <p key={e.id}>
                {e.data.name} · {e.data.title} · {e.data.enabled ? e.data.next : 'Paused'}
              </p>
            ))}
          </details>
        </>
      )}
      {tab === 'Campaigns' && (
        <>
          <form className="box row" onSubmit={submit('coupon')}>
            <Field label="Promo code" n="code" />
            <Field label="Discount %" n="percent" type="number" min={1} max={80} />
            <Field label="Campaign banner" n="banner" />
            <Field n="start" label="Start" type="date" optional />
            <Field n="end" label="Last day" type="date" optional />
            <label className="row">
              <input type="checkbox" name="auto" />
              Auto-apply flash sale
            </label>
            <button className="btn">Add campaign</button>
          </form>
          {list('coupon').map(({ id, data: d }: Row) => (
            <div className="spread box" key={id}>
              <b>
                {d.auto ? 'Flash sale · ' : ''}
                {d.code} · {d.percent}% · {d.banner}
              </b>
              <span>
                {d.start} – {d.end}
              </span>
              <button className="link" onClick={() => ops('campaign', { id })}>
                {d.enabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          ))}
        </>
      )}
      {tab === 'Settings' && (
        <div className="split">
          <form className="box stack" onSubmit={submit('settings')}>
            {Object.keys(settings).map((n) => (
              <Field
                n={n}
                key={n}
                label={n.replaceAll('_', ' ')}
                optional={n.includes('number')}
                type={typeof settings[n] === 'number' ? 'number' : 'text'}
                v={n.includes('number') && String(settings[n]).endsWith('000000') ? '' : settings[n]}
              />
            ))}
            <button className="btn" disabled={!owner}>
              {owner ? 'Save settings' : 'Owner access required'}
            </button>
          </form>
          <div className="box stack">
            <h3>Connections</h3>
            {Object.entries({
              online: 'SSLCOMMERZ',
              courier: 'Steadfast',
              sms: 'Twilio SMS',
              ai: 'Plant.id',
              blob: 'Vercel Blob',
            }).map(([k, n]) => (
              <div className="spread line" key={k}>
                {n}
                <b>
                  {data.services[k]
                    ? k === 'online' && data.services.sandbox
                      ? 'Sandbox'
                      : 'Configured'
                    : 'Setup needed'}
                </b>
              </div>
            ))}
            <small>
              Configuration indicates credentials are present. Verify each service before going live.
              Product photos use PostgreSQL when Blob is off.
            </small>
          </div>
        </div>
      )}
    </section>
  )
}
