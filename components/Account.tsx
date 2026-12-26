'use client'
import { MyVisits } from './Work'
import { useState } from 'react'
import { Row, today, isFood, Product, tier } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
import { useShop, Dialog, Field, fields, Receipt, UploadPhoto, request, pname, Empty } from './ui'
import { Address, Pay, localStatus } from './Cart'
export default function Account() {
  const { me, t, profile, view, run, mutate, go, data, bn } = useShop()
  const [tab, set] = useState(['garden', 'services'].includes(view) ? view : 'orders'),
    [form, open] = useState<Row>(),
    [photo, upload] = useState('')
  const entries = (kind: string) => profile.entries.filter((e: Row) => e.kind === kind)
  function close() {
    open(undefined)
    upload('')
  }
  const [month, changeMonth] = useState(today().slice(0, 7))
  const garden = entries('garden'),
    plans = entries('plan'),
    cases = entries('case')
  const links = [
    ['orders', t('Orders', 'অর্ডার')],
    ['services', t('Services', 'ছাদবাগান সেবা')],
    ['garden', t('My garden', 'বাগান')],
    ['plans', t('Subscriptions', 'সাবস্ক্রিপশন')],
    ['cases', t('Plant health', 'গাছের স্বাস্থ্য')],
    ['details', t('Profile & rewards', 'প্রোফাইল ও পুরস্কার')],
    ['inbox', t('Updates', 'বার্তা')],
  ]
  const titles: Row = {
    review: t('Leave a review', 'মতামত দিন'),
    claim: t('Damage or return', 'ক্ষতি বা ফেরত'),
    garden: t('Plant schedule', 'যত্নের সময়সূচি'),
    case: t('Ask the nursery', 'পরামর্শ নিন'),
    plan: t('Recurring delivery', 'নিয়মিত ডেলিভারি'),
    address: t('Add address', 'ঠিকানা যোগ করুন'),
    receipt: t('Order details', 'অর্ডার বিস্তারিত'),
  }
  const tasks = [
    ['water', t('Water', 'পানি')],
    ['feed', t('Feed', 'সার')],
    ['repot', t('Repot', 'টব বদল')],
  ]
  return (
    <section className="section stack">
      <div className="spread">
        <div>
          <span className="eyebrow">
            {tier(me.points)} · {me.points} {t('points', 'পয়েন্ট')}
          </span>
          <h2>{me.name}</h2>
        </div>
        <button
          className="link"
          onClick={() =>
            run(async () => {
              await request('/api/auth/sign-out', {})
              try {
                sessionStorage.removeItem('vr_last')
                sessionStorage.removeItem('vr_checkout')
                localStorage.setItem('vr_logout', String(Date.now()))
              } finally {
                location.replace('/')
              }
            })
          }
        >
          {t('Sign out', 'লগ আউট')}
        </button>
      </div>
      <div className="tabs">
        {links.map(([k, v]) => (
          <button className={tab === k ? 'selected' : ''} key={k} onClick={() => set(k)}>
            {v}
          </button>
        ))}
      </div>
      {tab === 'services' && <MyVisits />}
      {tab === 'orders' && (
        <>
          <Empty show={!profile.orders.length} />
          {profile.orders.map((o: Row) => (
            <article className="box stack" key={o.id}>
              <div className="spread">
                <h3>{o.id}</h3>
                <span className="chip">
                  {t(o.status, localStatus[o.status] || o.status)} ·{' '}
                  {t(o.paid, localStatus[o.paid] || o.paid)}
                </span>
              </div>
              <small>
                {o.address} · {money(o.total)} · {o.payment_method}
              </small>
              {o.tracking || o.extra.tracking ? (
                <b>
                  {o.extra.tracking} · {o.extra.courierStatus}
                </b>
              ) : null}
              {o.items.map((i: Row, j: number) => (
                <div className="spread" key={j}>
                  {i.qty} × {i.name}
                  {o.status === 'Delivered' &&
                    !entries('review').some((e: Row) => e.data.product === i.productId) && (
                      <button
                        className="link"
                        onClick={() => open({ action: 'review', product: i.productId, order: o.id })}
                      >
                        {titles.review}
                      </button>
                    )}
                </div>
              ))}
              <div className="row">
                <button className="btn light" onClick={() => open({ action: 'receipt', order: o })}>
                  {t('Invoice', 'চালান')}
                </button>
                {o.paid === 'Awaiting' && <Pay token={o.token} />}
                {o.status === 'Pending' && (
                  <button
                    className="link"
                    onClick={() =>
                      confirm(t('Cancel order?', 'অর্ডার বাতিল করবেন?')) &&
                      mutate({ action: 'order', op: 'cancel', id: o.id })
                    }
                  >
                    {t('Cancel', 'বাতিল')}
                  </button>
                )}
                {o.status === 'Delivered' &&
                  !entries('claim').some((e: Row) => e.data.order === o.id) && (
                    <button className="link" onClick={() => open({ action: 'claim', order: o.id })}>
                      {titles.claim}
                    </button>
                  )}
              </div>
              {entries('claim')
                .filter((e: Row) => e.data.order === o.id)
                .map((e: Row) => (
                  <p key={e.id}>
                    {e.data.state} · {e.data.answer}
                  </p>
                ))}
            </article>
          ))}
        </>
      )}
      {tab === 'garden' && (
        <>
          <div className="spread">
            <p>
              {t(
                'Delivered plants appear here. Adjust intervals to suit each plant.',
                'ডেলিভারির পর গাছ এখানে দেখা যাবে। প্রয়োজন অনুযায়ী সময় ঠিক করুন।',
              )}
            </p>
            <button className="btn" onClick={() => open({ action: 'garden' })}>
              {t('Add plant', 'গাছ যোগ করুন')}
            </button>
          </div>
          {!!garden.length && (
            <section className="box stack">
              <div className="spread">
                <h3>{t('Care calendar', 'যত্নের ক্যালেন্ডার')}</h3>
                <input
                  aria-label={t('Month', 'মাস')}
                  type="month"
                  value={month}
                  onChange={(e) => changeMonth(e.target.value || today().slice(0, 7))}
                />
              </div>
              <small>
                {t('Next scheduled checks and overdue tasks', 'পরবর্তী যত্নের তারিখ ও বাকি কাজ')}
              </small>
              {(() => {
                const agenda = garden
                  .flatMap(({ data: d, id }: Row) =>
                    tasks.map(([key, label]) => ({
                      id,
                      key,
                      label,
                      name: d.name,
                      date: d[key + 'Due'],
                    })),
                  )
                  .filter(
                    (a: Row) =>
                      a.date?.startsWith(month) || (month === today().slice(0, 7) && a.date < today()),
                  )
                  .sort((a: Row, b: Row) => a.date.localeCompare(b.date))
                return agenda.length ? (
                  agenda.map((a: Row) => (
                    <div className="spread line" key={a.id + a.key}>
                      <time className={a.date <= today() ? 'warn' : ''}>{a.date}</time>
                      <b>{a.name}</b>
                      <span>{a.label}</span>
                    </div>
                  ))
                ) : (
                  <p>{t('No upcoming checks this month', 'এই মাসে নির্ধারিত কাজ নেই')}</p>
                )
              })()}
            </section>
          )}
          <div className="grid three">
            {garden.map(({ data: d, id }: Row) => (
              <article className="box stack" key={id}>
                <h3>{d.name}</h3>
                <p>{d.care}</p>
                {tasks.map(([k, v]) => (
                  <div key={k} className="spread line">
                    <div>
                      <b>{v}</b>
                      <small className={d[k + 'Due'] <= today() ? 'warn' : ''}>{d[k + 'Due']}</small>
                    </div>
                    <button
                      className="btn light"
                      onClick={() => mutate({ action: 'done', task: k, id })}
                    >
                      {t('Done', 'সম্পন্ন')}
                    </button>
                  </div>
                ))}
                <div className="spread">
                  <button className="link" onClick={() => open({ action: 'garden', id, d })}>
                    {t('Edit schedule', 'সময় বদলান')}
                  </button>
                  <button onClick={() => confirm('Remove?') && mutate({ action: 'remove', id })}>
                    {t('Remove', 'মুছুন')}
                  </button>
                </div>
              </article>
            ))}
          </div>
          <button className="link" onClick={() => go('tools')}>
            {t('Go to feeding calculator', 'সারের হিসাব করুন')}
          </button>
        </>
      )}
      {tab === 'cases' && (
        <>
          <button className="btn" onClick={() => open({ action: 'case' })}>
            {titles.case}
          </button>
          <p>
            {t(
              'Submit a plant photo for human review. Automated suggestions are estimates.',
              'বিশেষজ্ঞের মতামতের জন্য গাছের ছবি দিন। স্বয়ংক্রিয় ফলাফল আনুমানিক।',
            )}
          </p>
          {cases.map(({ data: d, id }: Row) => (
            <div key={id} className="box stack">
              <img className="thumb" src={d.photo} alt="Plant" />
              <b>
                {d.text} · {d.state}
              </b>
              {d.ai && <small>Plant.id · {d.ai}</small>}
              <p>{d.answer}</p>
            </div>
          ))}
        </>
      )}
      {tab === 'plans' && (
        <>
          <button className="btn" onClick={() => open({ action: 'plan' })}>
            {titles.plan}
          </button>
          <p>
            {t(
              'Fertilizer orders are placed automatically with payment on delivery. Pause anytime.',
              'নিয়মিত সারের অর্ডার স্বয়ংক্রিয়ভাবে হবে। ডেলিভারির সময় মূল্য দিন। যেকোনো সময় বন্ধ করুন।',
            )}
          </p>
          {plans.map(({ id, data: d }: Row) => (
            <div className="box spread" key={id}>
              <div>
                <h3>
                  {d.title} × {d.qty}
                </h3>
                <p>
                  {d.address} · {money(d.cap)} · {d.enabled ? d.next : d.problem || t('Paused', 'বন্ধ')}
                </p>
              </div>
              <button className="btn light" onClick={() => mutate({ action: 'toggle', id })}>
                {d.enabled ? t('Pause', 'বন্ধ') : t('Resume', 'আবার চালু')}
              </button>
            </div>
          ))}
        </>
      )}
      {tab === 'details' && (
        <div className="split">
          <div className="box stack">
            <h3>{t('Address book', 'ঠিকানার তালিকা')}</h3>
            <small>
              {me.email} · ID {me.id}
            </small>
            {entries('address').map(({ data: d, id }: Row) => (
              <div className="spread line" key={id}>
                {d.name} · {d.address}{' '}
                <button onClick={() => mutate({ action: 'remove', id })}>{t('Remove', 'মুছুন')}</button>
              </div>
            ))}
            <button className="btn light" onClick={() => open({ action: 'address' })}>
              {titles.address}
            </button>
            <form className="stack" onSubmit={(e) => mutate({ ...fields(e), action: 'profile' })}>
              <Field label={t('Mobile', 'ফোন')} n="phone" v={me.phone} />
              {data.services.sms && (
                <label className="row">
                  <input type="checkbox" name="sms" defaultChecked={me.sms} />
                  {t('Text me reminders', 'বার্তা চাই')}
                </label>
              )}
              <button className="btn">{t('Save', 'সংরক্ষণ')}</button>
            </form>
          </div>
          <div className="box stack tint">
            <h3>
              {tier(me.points)} · {me.points} {t('points', 'পয়েন্ট')}
            </h3>
            <p>
              {t(
                'Earn 1 point per ৳50 on paid deliveries. Silver at 150 points saves 2%, Gold at 500 saves 5%. The better of your tier or coupon applies.',
                'প্রতি ৫০ টাকায় ১ পয়েন্ট। ১৫০ পয়েন্টে ২% এবং ৫০০ পয়েন্টে ৫% ছাড়। কুপন ও সদস্য ছাড়ের মধ্যে বড়টি কার্যকর।',
              )}
            </p>
            <p>
              {t(
                'Invite a friend. Both earn 50 points on their first paid delivery.',
                'বন্ধুর প্রথম সফল কেনাকাটায় দুজনই ৫০ পয়েন্ট পাবেন।',
              )}
            </p>
            <code>
              {location.origin}/?ref={me.code}
            </code>
            {!me.referred_by && !profile.orders.length && (
              <form className="stack" onSubmit={(e) => mutate({ ...fields(e), action: 'refer' })}>
                <Field n="code" label={t('Invitation code', 'আমন্ত্রণ কোড')} />
                <button className="btn">{t('Apply', 'প্রয়োগ')}</button>
              </form>
            )}
          </div>
        </div>
      )}
      {tab === 'inbox' && (
        <>
          <Empty show={!profile.messages.length} />
          {profile.messages.map((m: Row, i: number) => (
            <div className="box spread" key={i}>
              {m.body}
              <small>{new Date(m.created).toLocaleString()}</small>
            </div>
          ))}
        </>
      )}
      {form && (
        <Dialog title={titles[form.action]} close={close}>
          {form.action === 'receipt' ? (
            <Receipt order={form.order} />
          ) : (
            <form
              className="stack"
              onSubmit={(e) => mutate({ ...form, d: undefined, ...fields(e), photo }, close)}
            >
              {['address', 'plan'].includes(form.action) && <Address />}
              {form.action === 'garden' && (
                <>
                  <Field n="name" label={t('Plant name', 'গাছের নাম')} v={form.d?.name} />
                  <Field
                    n="care"
                    label={t('Care notes', 'যত্নের তথ্য')}
                    type="area"
                    optional
                    v={form.d?.care}
                  />
                  {tasks.map(([n, l], i) => (
                    <Field
                      n={n}
                      key={n}
                      type="number"
                      min={1}
                      label={l + ' · ' + t('days from today', 'আজ থেকে দিন')}
                      v={form.d?.[n] || [7, 30, 365][i]}
                    />
                  ))}
                </>
              )}
              {form.action === 'plan' && (
                <>
                  <Field
                    n="product"
                    label={t('Plant food', 'সার')}
                    opts={data.products
                      .filter(isFood)
                      .map((p: Product) => [p.id, pname(p, bn) + ' · ' + money(p.price)])}
                  />
                  <div className="pair">
                    <Field type="number" n="qty" label={t('Quantity', 'সংখ্যা')} min={1} max={10} v={1} />
                    <Field
                      n="days"
                      label={t('Every (days)', 'প্রতি (দিন)')}
                      opts={['14', '30', '60']}
                      v="30"
                    />
                  </div>
                  <Field
                    type="number"
                    n="cap"
                    label={t('Price limit including delivery (৳)', 'ডেলিভারি সহ সর্বোচ্চ মূল্য')}
                    min={1}
                  />
                  <label className="row">
                    <input type="checkbox" required name="consent" />
                    {t('I authorize recurring cash-on-delivery orders.', 'আমি নিয়মিত অর্ডারে সম্মত।')}
                  </label>
                </>
              )}
              {form.action === 'review' && (
                <Field n="rating" label={t('Stars', 'তারকা')} type="number" min={1} max={5} v={5} />
              )}
              {['review', 'case', 'claim'].includes(form.action) && (
                <>
                  <Field n="text" label={t('Details', 'বিস্তারিত')} type="area" />
                  <UploadPhoto done={upload} />
                  <small>
                    {form.action === 'review'
                      ? t(
                          'Optional image. Published reviews and images are public.',
                          'ছবি ঐচ্ছিক। প্রকাশিত মতামত ও ছবি সবাই দেখবে।',
                        )
                      : t('A private photo is required.', 'ব্যক্তিগত ছবি আবশ্যক।')}
                  </small>
                </>
              )}
              {form.action === 'case' && data.services.ai && (
                <label className="row">
                  <input name="consent" type="checkbox" />
                  {t(
                    'Also send this photo to Plant.id for automated suggestions',
                    'পরামর্শের জন্য Plant.id-তে ছবি পাঠান',
                  )}
                </label>
              )}
              <button className="btn">{t('Save', 'সংরক্ষণ')}</button>
            </form>
          )}
        </Dialog>
      )}
    </section>
  )
}
