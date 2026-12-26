'use client'
import { useState } from 'react'
import { Sprout, House, Shovel } from 'lucide-react'
import { SERVICE_MENU, fmtCurrency as money } from '@/lib/constants'
import { today, Row } from '@/lib/shop'
import { Field, fields, useShop } from './ui'

export function PublicServices() {
  const { t } = useShop()
  return (
    <section className="stack">
      <h2>{t('Garden services', 'বাগান সেবা')}</h2>
      <div className="grid three">
        {[
          [
            Sprout,
            t('Garden advice', 'বাগানের পরামর্শ'),
            t(
              'Get help choosing plants, identifying problems or planning your garden.',
              'গাছ নির্বাচন, সমস্যা ও বাগান পরিকল্পনায় সহায়তা নিন।',
            ),
          ],
          [
            House,
            t('Rooftop installation', 'ছাদবাগান তৈরি'),
            t(
              'Request a site survey, layout, raised beds, trellises, shade, irrigation or drainage.',
              'ছাদ পরিদর্শন, নকশা, বেড, মাচা, ছায়া, সেচ ও নিষ্কাশনের জন্য অনুরোধ করুন।',
            ),
          ],
          [
            Shovel,
            t('Ongoing care', 'নিয়মিত পরিচর্যা'),
            t(
              'Arrange pruning, repotting and regular maintenance visits.',
              'ডাল ছাঁটাই, টব বদল ও নিয়মিত পরিচর্যার ব্যবস্থা করুন।',
            ),
          ],
        ].map(([Icon, title, body]: any) => (
          <article key={title} className="box stack">
            <Icon size={26} />
            <h3>{title}</h3>
            <p>{body}</p>
          </article>
        ))}
      </div>
      <p>
        {t(
          'Sign in or create a customer account to request a quote and track visits.',
          'খরচ জানতে ও সেবার সময়সূচি দেখতে লগইন করুন বা গ্রাহক অ্যাকাউন্ট খুলুন।',
        )}
      </p>
    </section>
  )
}

function Info({ d }: { d: Row }) {
  const { t } = useShop()
  const service = SERVICE_MENU.find(([s]) => s === d.service)
  return (
    <div className="stack">
      <div className="spread">
        <h3>{t(d.service, service?.[1] || d.service)}</h3>
        <b>{d.state}</b>
      </div>
      <p>
        {d.site} · {d.phone}
        {!!d.area && ' · ' + d.area + ' ft²'}
        {d.preferred && ' · ' + t('Preferred', 'পছন্দের তারিখ') + ' ' + d.preferred}
      </p>
      <p>{d.brief}</p>
      {d.scope && (
        <div className="box tint">
          {d.state !== 'Declined' && (
            <strong>
              {money(d.fee)} · {t('One visit', 'একবার সেবা')}
            </strong>
          )}
          <p>{d.scope}</p>
        </div>
      )}
    </div>
  )
}
export function CustomerRequests() {
  const { me, t, profile, mutate, busy } = useShop()
  if (me.role !== 'Customer') return null
  return (
    <>
      <form
        className="box stack"
        onSubmit={(e) => {
          const form = e.currentTarget
          mutate({ ...fields(e), action: 'inquiry' }, () => form.reset())
        }}
      >
        <h3>{t('Request a garden service', 'বাগান সেবার অনুরোধ করুন')}</h3>
        <p>
          {t(
            'Describe the job for a quote. We confirm the visit after you accept the price.',
            'কাজের বিবরণ দিন। খরচ অনুমোদন করলে আমরা সেবার সময় নিশ্চিত করব।',
          )}
        </p>
        <div className="grid">
          <Field
            n="service"
            label={t('Service', 'সেবা')}
            opts={SERVICE_MENU.map(([en, bn]) => [en, t(en, bn)])}
          />
          <Field n="phone" label={t('Mobile', 'মোবাইল')} v={me.phone || ''} />
          <Field n="site" label={t('Garden address', 'বাগানের ঠিকানা')} />
          <Field
            n="area"
            type="number"
            min={0}
            optional
            label={t('Area in sq ft (optional)', 'আয়তন বর্গফুটে (ঐচ্ছিক)')}
          />
          <Field
            n="preferred"
            type="date"
            optional
            label={t('Preferred date (optional)', 'পছন্দের তারিখ (ঐচ্ছিক)')}
          />
          <Field
            n="brief"
            type="area"
            label={t('What do you need?', 'কী ধরনের কাজ প্রয়োজন?')}
            placeholder={t(
              'Describe the site, plants, budget or problem',
              'জায়গা, গাছ, বাজেট বা সমস্যা লিখুন',
            )}
          />
        </div>
        <button className="btn" disabled={busy}>
          {t('Request quote', 'খরচ জানতে চাই')}
        </button>
      </form>
      {profile.entries
        .filter((r: Row) => r.kind === 'inquiry')
        .map(({ id, data: d }: Row) => (
          <article className="box stack" key={id}>
            <Info d={d} />
            <div className="row">
              {d.state === 'Quoted' && (
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(t('Accept quote for ', 'মূল্য অনুমোদন করবেন? ') + money(d.fee) + '?'))
                      mutate({ action: 'acceptQuote', id })
                  }}
                >
                  {t('Accept quote', 'অনুমোদন করুন')}
                </button>
              )}
              {['Quoted', 'Requested'].includes(d.state) && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => mutate({ action: 'withdrawRequest', id })}
                >
                  {t('Withdraw request', 'অনুরোধ বাতিল')}
                </button>
              )}
            </div>
          </article>
        ))}
    </>
  )
}
export function StaffRequests() {
  const { staff, mutate, busy } = useShop()
  const [all, set] = useState(false)
  const active = staff.inquiries.filter((r: Row) =>
    ['Requested', 'Accepted', 'Quoted'].includes(r.data.state),
  )
  const techs = staff.team.filter((r: Row) => r.role === 'Technician')
  return (
    <details className="box">
      <summary>Service requests · {active.length} open</summary>
      <div className="stack">
        <label className="row">
          <input type="checkbox" checked={all} onChange={(e) => set(e.target.checked)} />
          Include closed requests
        </label>
        {(all ? staff.inquiries : active).map(({ id, uid, name, email, data: d }: Row) => (
          <article className="box stack" key={id}>
            <b>
              {name} · {email}
            </b>
            <Info d={d} />
            {d.state === 'Requested' && (
              <form
                className="stack"
                onSubmit={(e) => {
                  const data = fields(e)
                  mutate({ ...data, action: 'staff', op: data.decision, id })
                }}
              >
                <Field
                  n="decision"
                  label="Response"
                  opts={[
                    ['quoteService', 'Quote one visit'],
                    ['declineRequest', 'Decline with reason'],
                  ]}
                />
                <Field n="scope" type="area" label="Work included, exclusions or reason" />
                <Field
                  n="fee"
                  type="number"
                  min={0}
                  label="Total price · ৳ (0 to decline or offer free advice)"
                />
                <button className="btn" disabled={busy}>
                  Send response
                </button>
              </form>
            )}
            {d.state === 'Accepted' &&
              (techs.length ? (
                <form
                  className="row"
                  onSubmit={(e) =>
                    mutate({
                      ...fields(e),
                      action: 'staff',
                      op: 'book',
                      uid,
                      inquiry: id,
                      site: d.site,
                      service: d.service,
                      phone: d.phone,
                      fee: d.fee,
                      count: 1,
                      repeat: 'Monthly',
                    })
                  }
                >
                  <Field
                    n="tech"
                    label="Technician"
                    opts={techs.map((r: Row) => [r.id, r.name + ' · ' + r.email])}
                  />
                  <Field
                    n="day"
                    type="date"
                    v={d.preferred >= today() ? d.preferred : today()}
                    label="Visit date"
                  />
                  <Field n="time" type="time" v="09:00" label="Start · Dhaka" />
                  <Field n="duration" type="number" min={15} max={720} v={60} label="Minutes" />
                  <Field
                    n="instructions"
                    type="area"
                    label="Crew instructions"
                    v={d.scope.slice(0, 500)}
                  />
                  <button className="btn" disabled={busy}>
                    Book accepted quote
                  </button>
                </form>
              ) : (
                <p>Assign a Technician role in Customers to schedule this job.</p>
              ))}
          </article>
        ))}
      </div>
    </details>
  )
}
