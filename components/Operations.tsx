'use client'
import { useState } from 'react'
import { accounts, statements, due, localDay, within } from '@/lib/books'
import { Row, today, later } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
import { Field, useShop, request, fields } from './ui'
import { saveReport } from '@/lib/download'
export function Range({ range, set }: { range: string[]; set: (v: string[]) => void }) {
  const [from, to] = range
  return (
    <div className="box row">
      <label>
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => set([e.target.value, to])}
        />
      </label>
      <label>
        Through
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => set([from, e.target.value])}
        />
      </label>
      <button className="btn light" onClick={() => set([later(-29), today()])}>
        Last 30 days
      </button>
      <button className="link" onClick={() => set(['', ''])}>
        All dates
      </button>
      {from && to && from > to && <b role="alert">Check date range</b>}
    </div>
  )
}
export function Downloads({
  tables,
  range,
  preview = false,
}: {
  tables: Record<string, any[][]>
  range: string[]
  preview?: boolean
}) {
  const [name, N] = useState(Object.keys(tables)[0])
  const key = tables[name] ? name : Object.keys(tables)[0]
  const rows = tables[key]
  const exportFile = (excel: boolean) =>
    saveReport(tables, key, excel, (range[0] || 'start') + ' to ' + (range[1] || 'latest'))
  return (
    <div className="box stack" style={{ minWidth: 0 }}>
      <div className="row">
        <select aria-label="Report" value={key} onChange={(e) => N(e.target.value)}>
          {Object.keys(tables).map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button className="btn light" onClick={() => exportFile(false)}>
          CSV · selected
        </button>
        <button className="btn" onClick={() => exportFile(true)}>
          Excel · all sheets
        </button>
      </div>
      {preview && (
        <div className="ledger">
          <table>
            <thead>
              <tr>
                {rows[0].map((v) => (
                  <th key={v}>{v}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(1).map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{typeof v === 'number' ? v.toLocaleString('en-IN') : v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
export function Accounting({ range, submit }: { range: string[]; submit: any }) {
  const { staff, me } = useShop()
  return (
    <>
      <h3>Books · BDT</h3>
      <p>
        Income, cash flows and journal entries use posting dates. Balance sheet and trial balance show
        cumulative balances through the end date. Expenses appear as deductions.
      </p>
      <Downloads range={range} tables={statements(staff.journal, range[0], range[1])} preview />
      {me.access.owner && (
        <details className="box">
          <summary>Post a journal entry</summary>
          <p>
            Use this for opening cash, capital, loans and corrections. Record stock, payments and
            purchases through their own tabs to avoid duplicate entries.
          </p>
          <form className="row" onSubmit={submit('journal')}>
            <Field n="date" type="date" label="Posting date" v={today()} />
            <Field n="debit" label="Debit" opts={accounts} />
            <Field n="credit" label="Credit" opts={accounts} v="Capital" />
            <Field n="amount" label="BDT" type="number" min={1} />
            <Field n="memo" label="Reference or explanation" />
            <button className="btn">Post entry</button>
          </form>
        </details>
      )}
    </>
  )
}
export function Returns({ po, submit }: { po: Row; submit: any }) {
  const { staff } = useShop(),
    d = po.data
  const opening = staff.lots.find((l: Row) => l.opening && l.product === d.product && l.remaining > 0)
  const available = staff.lots.find((l: Row) => l.purchase === po.id)?.remaining || 0
  return (
    <details>
      <summary>
        Supplier returns · {d.returned || 0} returned · {available} available
      </summary>
      {opening && staff.owner && d.returned === undefined && (
        <form className="stack" onSubmit={submit('identify', { id: po.id, product: d.product })}>
          <p>
            Match remaining units to this original purchase once. This splits the opening lot and updates
            its valuation.
          </p>
          <Field
            n="qty"
            type="number"
            label="Verified units"
            min={1}
            max={Math.min(d.qty, opening.remaining)}
          />
          <Field n="date" label="Original receipt date" type="date" />
          <label className="row">
            <input name="checked" type="checkbox" required />I verified the receipt and current count.
          </label>
          <button className="btn light">Assign opening units</button>
        </form>
      )}
      {available > 0 && (
        <form className="row" onSubmit={submit('return', { id: po.id })}>
          <Field n="qty" label="Units to return" type="number" min={1} max={available} />
          <Field n="reason" label="Return reason or reference" />
          <button className="btn light">Return stock</button>
        </form>
      )}
      {due(d) < 0 && (
        <form className="row" onSubmit={submit('recover', { id: po.id })}>
          <Field n="amount" label="Refund received" type="number" min={1} max={-due(d)} />
          <Field n="reason" label="Receipt reference" />
          <button className="btn light">Record supplier refund</button>
        </form>
      )}
      {staff.entries
        .filter((e: Row) => e.kind === 'return' && e.data.purchase === po.id)
        .map(({ id, created, data: r }: Row) => (
          <p key={id}>
            {localDay(created)} · {r.reason} ·{' '}
            {r.recovered ? 'Received ' + money(r.recovered) : r.qty + ' units · ' + money(r.value)}
          </p>
        ))}
    </details>
  )
}
export function Lots({ submit }: { submit: any }) {
  const { staff } = useShop()
  const [filter, F] = useState(''),
    [all, A] = useState(false)
  const rows = staff.lots
    .map((l: Row) => ({ ...l, name: staff.products.find((p: Row) => p.id === l.product)?.name }))
    .filter(
      (l: Row) =>
        (all || l.remaining) &&
        [l.name, l.id, l.batch].join(' ').toLowerCase().includes(filter.toLowerCase()),
    )
  return (
    <>
      <h3>FIFO batches</h3>
      <p>
        Oldest receipts are used first. A cancellation restores the original units. Filter by product,
        batch or lot number.
      </p>
      <div className="row">
        <input
          aria-label="Find batch"
          value={filter}
          onChange={(e) => F(e.target.value)}
          placeholder="Find batch"
        />
        <label className="row">
          <input type="checkbox" checked={all} onChange={(e) => A(e.target.checked)} />
          Include depleted lots
        </label>
      </div>
      <Downloads
        range={['', '']}
        tables={{
          'Current lots': [
            ['Lot', 'Received', 'Product', 'Batch', 'Units in', 'Available', 'Unit cost', 'Value'],
            ...rows.map((l: Row) => [
              l.id,
              localDay(l.received),
              l.name,
              l.batch,
              l.units,
              l.remaining,
              l.cost,
              l.remaining * l.cost,
            ]),
          ],
        }}
      />
      {rows.map((l: Row) => (
        <details className="box" key={l.id}>
          <summary>
            #{l.id} · {l.name} · {l.batch} · {l.remaining}/{l.units} left · {money(l.remaining * l.cost)}
          </summary>
          <p>
            {localDay(l.received)} · {money(l.cost)} per unit
          </p>
          {l.opening && staff.owner && l.units === l.remaining && (
            <form className="row" onSubmit={submit('openingCost', { product: l.product })}>
              <Field type="number" label="Opening unit cost" min={0} n="cost" v={l.cost} />
              <button className="btn light">Update opening valuation</button>
            </form>
          )}
          {l.remaining > 0 && (
            <form
              className="row"
              onSubmit={submit('adjust', {
                product: l.product,
                lot: l.id,
                batch: l.batch,
                reason: 'Damage',
              })}
            >
              <Field type="number" label="Damage (negative units)" n="qty" min={-l.remaining} max={-1} />
              <button className="btn light">Record damage</button>
            </form>
          )}
          {staff.entries
            .filter((e: Row) => e.kind === 'movement')
            .map((e: Row) => {
              const part = e.data.parts?.find((a: Row) => a.id === l.id)
              return part ? (
                <p key={e.id}>
                  {localDay(e.created)} · {e.data.reason} · {(Math.sign(e.data.qty) || 1) * part.qty}
                </p>
              ) : null
            })}
        </details>
      ))}
    </>
  )
}
export function Media({ submit }: { submit: any }) {
  const { staff, run, refresh, mutate, busy } = useShop()
  const [folder, F] = useState('Unfiled'),
    [selected, S] = useState<string[]>([]),
    [message, M] = useState('')
  const names = staff.folders.map((r: Row) => r.name)
  const pics = staff.photos.filter((p: Row) => p.folder === folder)
  return (
    <>
      <h3>Product library</h3>
      <form className="row" onSubmit={submit('folder')}>
        <Field n="name" label="New folder" />
        <button className="btn light">Create folder</button>
      </form>
      <div className="box row">
        <label>
          Current folder
          <select
            disabled={busy}
            value={folder}
            onChange={(e) => {
              F(e.target.value)
              S([])
              M('')
            }}
          >
            {names.map((n: string) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Upload product photos · up to 15
          <input
            type="file"
            multiple
            disabled={busy}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              if (!files.length) return
              if (files.length > 15) return M('Select up to 15 photos at once.')
              run(async () => {
                const failed: string[] = []
                for (const [i, file] of files.entries()) {
                  M('Uploading ' + (i + 1) + ' / ' + files.length)
                  const body = new FormData()
                  body.set('file', file)
                  body.set('purpose', 'product')
                  body.set('folder', folder)
                  try {
                    await request('/api/photo', body)
                  } catch (err: any) {
                    failed.push(file.name + ' · ' + err.message)
                  }
                }
                M(files.length - failed.length + ' uploaded. ' + failed.join(' · '))
                await refresh(true)
              })
            }}
          />
        </label>
      </div>
      <small role="status">
        {message || 'Public catalog only. JPG, PNG or WebP up to 4 MB each. Assign photos in Inventory.'}
      </small>
      {selected.length > 0 && (
        <form
          className="row"
          onSubmit={(e) =>
            mutate({ action: 'staff', op: 'move', ids: selected, ...fields(e) }, () => S([]))
          }
        >
          <Field n="folder" label="Move to" opts={names} />
          <button className="btn">Move {selected.length}</button>
        </form>
      )}
      <div className="grid four">
        {pics.map((p: Row) => (
          <label className="box stack" key={p.id}>
            <img
              loading="lazy"
              style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 12 }}
              alt={p.filename}
              src={'/api/photo?id=' + p.id}
            />
            <span className="row" style={{ overflowWrap: 'anywhere' }}>
              <input
                type="checkbox"
                checked={selected.includes(p.id)}
                onChange={(e) =>
                  S(e.target.checked ? [...selected, p.id] : selected.filter((id) => id !== p.id))
                }
              />
              {p.filename}
            </span>
          </label>
        ))}
      </div>
    </>
  )
}
