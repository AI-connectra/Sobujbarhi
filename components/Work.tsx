'use client'
import { CustomerRequests, StaffRequests } from './Requests'
import { SERVICE_MENU } from '@/lib/constants'
import { useState, FormEventHandler } from 'react'
import { Row, today, later } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
import { Field, fields, useShop, Empty } from './ui'
type Props = { submit: (op: string, d?: Row) => FormEventHandler<HTMLFormElement> }
const clock = (m: number) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
const options = (team: Row[]): [string, string][] => team.map((t) => [t.id, t.name + ' · ' + t.email])
function Timing({ visit: v }: { visit?: Row }) {
  const { staff } = useShop()
  return (
    <>
      <Field
        n="tech"
        label="Technician"
        opts={options(staff.team.filter((t: Row) => t.role === 'Technician'))}
        v={v?.tech}
      />
      <Field n="day" label="Visit date" type="date" v={v?.day || today()} />
      <Field n="time" label="Start · Dhaka" type="time" v={v ? clock(v.slot) : '09:00'} />
      <Field n="duration" label="Minutes" type="number" min={15} max={720} v={v?.duration || 60} />
    </>
  )
}
function Booking() {
  const { staff, mutate, busy } = useShop()
  const [uid, set] = useState('')
  const client = staff.clients.find((c: Row) => c.id === uid)
  return (
    <details className="box">
      <summary>Schedule a service</summary>
      {!staff.team.some((t: Row) => t.role === 'Technician') ? (
        <p>Ask the owner to assign the Technician role in Customers before booking.</p>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            const form = e.currentTarget
            const data = fields(e)
            if (
              data.count > 1 &&
              !confirm('Book ' + data.count + ' visits for ' + money(data.fee * data.count) + ' total?')
            )
              return
            mutate({ ...data, uid, action: 'staff', op: 'book' }, () => {
              form.reset()
              set('')
              form.closest('details')!.open = false
            })
          }}
        >
          <div className="grid">
            <label>
              Customer account
              <select value={uid} onChange={(e) => set(e.target.value)}>
                <option value="">Offline customer</option>
                {staff.clients.map((c: Row) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.email}
                  </option>
                ))}
              </select>
            </label>
            {!uid && <Field n="customer" label="Customer name" />}
            <Field key={uid} n="phone" label="Contact number" v={client?.phone || ''} />
            <Field n="site" label="Garden address" placeholder="House, road, area and roof access" />
            <label>
              Service
              <input
                name="service"
                list="garden-services"
                required
                defaultValue="Roof garden maintenance"
              />
            </label>
            <datalist id="garden-services">
              {SERVICE_MENU.map(([x]) => (
                <option value={x} key={x} />
              ))}
            </datalist>
            <Field n="instructions" label="Crew instructions" optional />
            <Field n="fee" type="number" min={0} label="Fee per visit · ৳" />
            <Timing />
            <Field n="count" type="number" min={1} max={52} label="Visits · 1 for one-off" v={1} />
            <Field n="repeat" label="Repeat interval" opts={['Monthly', 'Weekly', 'Fortnightly']} />
          </div>
          <small>Only bookings linked to an account appear in the customer’s Services tab.</small>
          <button disabled={busy} className="btn">
            Save schedule
          </button>
        </form>
      )}
    </details>
  )
}
function Summary({ v }: { v: Row }) {
  return (
    <div className="stack">
      <div className="spread">
        <strong>
          {v.day} · {clock(v.slot)}–{clock(v.slot + v.duration)}
        </strong>
        <b
          style={{ color: v.status === 'Scheduled' && v.day < today() ? 'var(--clay)' : 'var(--green)' }}
        >
          {v.status === 'Scheduled' && v.day < today() ? 'Overdue' : v.status}
        </b>
      </div>
      <h3>{v.service}</h3>
      <p>
        {v.technician}
        {v.site && ' · ' + v.site}
      </p>
      {v.report && (
        <p>
          {v.closed && new Date(Date.parse(v.closed) + 21600000).toISOString().slice(0, 10)} · {v.report}
        </p>
      )}
      {v.fee != null && v.status !== 'Cancelled' && (
        <strong>
          {money(v.fee)}{' '}
          {v.status === 'Completed'
            ? ' · Paid ' + money(v.paid) + ' · Due ' + money(v.fee - v.paid)
            : 'per visit'}
        </strong>
      )}
    </div>
  )
}
export function MyVisits() {
  const { profile, t } = useShop()
  const all: Row[] = profile.visits
  return (
    <>
      <CustomerRequests />
      {['Scheduled', 'History'].map((k, i) => {
        const list = all.filter((v) => (v.status === 'Scheduled') === !i)
        return (
          <section className="stack" key={k}>
            <h3>
              {i
                ? t('Service history', 'সেবার ইতিহাস')
                : t('Scheduled visits · Dhaka time', 'নির্ধারিত সেবা · ঢাকা সময়')}
            </h3>
            <Empty show={!list.length} />
            {(i ? list.reverse() : list).map((v) => (
              <div className="box" key={v.id}>
                <Summary v={v} />
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}
function Visit({ v, submit }: Props & { v: Row }) {
  const { me, mutate, busy, staff } = useShop()
  const { schedule, field, books } = me.access
  const [count, set] = useState(0)
  const ref = { id: v.id, revision: v.revision }
  return (
    <article className="box stack">
      <div className="spread">
        <b>{v.customer}</b>
        {v.phone && <a href={'tel:' + v.phone}>{v.phone}</a>}
      </div>
      <Summary v={v} />
      <small>
        Visit #{v.id.slice(0, 8)} {v.instructions && ' · ' + v.instructions}
      </small>
      {v.status === 'Scheduled' && (
        <>
          {(field || schedule) && v.day <= today() && (
            <details>
              <summary>Complete visit</summary>
              <form
                className="stack"
                onSubmit={(e) => {
                  const d = fields(e)
                  const items = Array.from({ length: count }, (_, i) => ({
                    product: d['item' + i],
                    qty: d['qty' + i],
                  }))
                  if (confirm('Close this visit and deduct the listed materials?'))
                    mutate({ action: 'staff', op: 'finishVisit', ...ref, report: d.report, items })
                }}
              >
                <Field label="Work report · visible to customer" n="report" />
                {Array.from({ length: count }, (_, i) => (
                  <div className="row" key={i}>
                    <Field
                      label="Material"
                      n={'item' + i}
                      opts={staff.supplies.map((p: Row) => [
                        p.id,
                        p.name + ' · ' + p.stock + ' ' + p.unit,
                      ])}
                    />
                    <Field label="Used" n={'qty' + i} type="number" min={1} v={1} />
                  </div>
                ))}
                <div className="row">
                  {!!staff.supplies.length && count < 20 && (
                    <button type="button" className="link" onClick={() => set(count + 1)}>
                      + Material
                    </button>
                  )}
                  {!!count && (
                    <button type="button" className="link" onClick={() => set(count - 1)}>
                      Remove last
                    </button>
                  )}
                  <button disabled={busy} className="btn">
                    Mark complete
                  </button>
                </div>
              </form>
            </details>
          )}
          {schedule && (
            <details>
              <summary>Reschedule or cancel</summary>
              <form className="row" onSubmit={submit('moveVisit', ref)}>
                <Timing visit={v} />
                <button className="btn">Update visit</button>
              </form>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (confirm('Cancel this visit?')) submit('cancelVisit', ref)(e)
                }}
              >
                <Field n="report" label="Cancellation reason · visible to customer" />
                <button className="link">Cancel visit</button>
              </form>
            </details>
          )}
        </>
      )}
      {books && v.status === 'Completed' && v.fee > v.paid && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            if (confirm('Confirm cash received?')) submit('collect', ref)(e)
          }}
        >
          <Field
            n="amount"
            type="number"
            label="Cash received · ৳"
            min={1}
            max={v.fee - v.paid}
            v={v.fee - v.paid}
          />
          <button disabled={busy} className="btn">
            Record payment
          </button>
        </form>
      )}
    </article>
  )
}
export function ServiceDesk({ submit }: Props) {
  const { staff, me } = useShop()
  const [filter, set] = useState(me.role === 'Accountant' ? 'Unpaid' : 'Scheduled'),
    [term, search] = useState(''),
    [date, day] = useState('')
  const all: Row[] = staff.visits
  const open = all.filter((v) => v.status === 'Scheduled'),
    due = all.filter((v) => v.status === 'Completed' && v.fee > v.paid)
  const groups: Record<string, Row[]> = {
    Scheduled: open,
    Overdue: open.filter((v) => v.day < today()),
    Today: open.filter((v) => v.day === today()),
    'Next 7 days': open.filter((v) => v.day >= today() && v.day < later(7)),
    Completed: all.filter((v) => v.status === 'Completed').reverse(),
    Cancelled: all.filter((v) => v.status === 'Cancelled').reverse(),
    All: all,
  }
  if (me.access.books) groups.Unpaid = due
  const list = groups[filter].filter(
    (v) =>
      (!date || date === v.day) &&
      [v.customer, v.site, v.phone, v.technician, v.service, v.id]
        .join(' ')
        .toLowerCase()
        .includes(term.trim().toLowerCase()),
  )
  return (
    <>
      <div className="spread">
        <h3>Garden visits · Dhaka time</h3>
        {me.access.books && (
          <strong>Outstanding · {money(due.reduce((n, v) => n + v.fee - v.paid, 0))}</strong>
        )}
      </div>
      {me.access.schedule && (
        <>
          <StaffRequests />
          <Booking />
        </>
      )}
      <div className="row">
        <label>
          Show
          <select value={filter} onChange={(e) => set(e.target.value)}>
            {Object.entries(groups).map(([k, g]) => (
              <option value={k} key={k}>
                {k} ({g.length})
              </option>
            ))}
          </select>
        </label>
        <label>
          Find visits
          <input
            type="search"
            placeholder="Customer, phone, service or staff"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <label>
          Visit date
          <input type="date" value={date} onChange={(e) => day(e.target.value)} />
        </label>
        <button
          className="link"
          onClick={() => {
            day('')
            search('')
            set('All')
          }}
        >
          Clear filters
        </button>
      </div>
      <Empty show={!list.length} />
      {list.map((v) => (
        <Visit key={v.id + ':' + v.revision} v={v} submit={submit} />
      ))}
    </>
  )
}
export function People({ submit }: Props) {
  const { staff } = useShop()
  const [month, set] = useState(today().slice(0, 7))
  const opts = options(staff.team)
  return (
    <>
      <h3>Team · {opts.length}</h3>
      <p>
        The owner manages staff access in Customers. Record one attendance status per day and one cash
        salary payment per month.
      </p>
      <form className="box row" onSubmit={submit('attendance')}>
        <Field n="employee" label="Staff member" opts={opts} />
        <Field n="day" type="date" label="Date" v={today()} />
        <Field n="state" label="Attendance" opts={['Present', 'Absent', 'Leave']} />
        <button className="btn">Save attendance</button>
      </form>
      <form
        className="box row"
        onSubmit={(e) => {
          e.preventDefault()
          if (confirm('Confirm salary paid in cash? This posts an expense.')) submit('salary')(e)
        }}
      >
        <Field n="employee" label="Pay employee" opts={opts} />
        <Field n="period" label="Salary month" type="month" v={today().slice(0, 7)} />
        <Field n="amount" label="Paid · ৳" type="number" min={1} />
        <button className="btn">Record salary</button>
      </form>
      <label>
        Review month
        <input type="month" value={month} onChange={(e) => set(e.target.value)} />
      </label>
      {staff.team.map((m: Row) => (
        <div className="box" key={m.id}>
          <b>
            {m.name} · {m.role}
          </b>
          <p>{m.email}</p>
          <small>
            {staff.days
              .filter((w: Row) => w.employee === m.id && w.day.startsWith(month))
              .map((w: Row) => w.day.slice(8) + ' ' + w.state)
              .join(' · ') || 'No attendance recorded'}
          </small>
        </div>
      ))}
      <h3>Salary history</h3>
      {staff.payroll
        .filter((p: Row) => p.period.startsWith(month))
        .map((p: Row) => (
          <p key={p.employee + p.period}>
            {p.name} · {p.period.slice(0, 7)} · {money(p.amount)} paid on {p.paid_on}
          </p>
        ))}
    </>
  )
}
