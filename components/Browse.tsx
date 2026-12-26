'use client'
import { useState } from 'react'
import { Heart, Plus, Search, SlidersHorizontal, Star, Leaf, ArrowLeft, ArrowRight } from 'lucide-react'
import { DEPARTMENTS, COMBO_BUNDLES, fmtCurrency as money } from '@/lib/constants'
import { quote, isFood, isPlant, Row, Product } from '@/lib/shop'
import { useShop, pname, Empty } from './ui'
const translations: Row = {
  'Fruit Saplings': 'ফলের চারা',
  'Vegetable Seedlings': 'সবজির চারা',
  'Herbs & Medicinal Plants': 'ভেষজ ও ঔষধি গাছ',
  'Ornamental Plants': 'শোভাবর্ধক গাছ',
  'Tree Saplings': 'বৃক্ষের চারা',
  'Vegetable Seeds': 'সবজির বীজ',
  'Flower Seeds': 'ফুলের বীজ',
  'Fruit Seeds': 'ফলের বীজ',
  'Herb Seeds': 'ভেষজ বীজ',
  'Seed Starting Kits': 'বীজতলা কিট',
  'Mineral Fertilizers': 'খনিজ সার',
  'Compost & Potting Mix': 'কম্পোস্ট ও মাটির মিশ্রণ',
  'Plant Treatments': 'গাছের ওষুধ',
  'Pest Control': 'পোকা দমন',
  'Disease Control': 'রোগ দমন',
  'Traps & Nets': 'ফাঁদ ও জাল',
  Sprayers: 'স্প্রেয়ার',
  'Protective Gear': 'সুরক্ষা সামগ্রী',
  'Grow Bags': 'গ্রো ব্যাগ',
  'Seedling Trays': 'চারা ট্রে',
  'Raised Beds': 'উঁচু বেড',
  'Plant Stands': 'গাছের স্ট্যান্ড',
  Trellises: 'মাচা',
  'Shade Structures': 'ছাউনি',
  Irrigation: 'সেচ',
  Drainage: 'নিষ্কাশন',
  'Roof Protection': 'ছাদের সুরক্ষা',
  'Garden Decor': 'বাগান সজ্জা',
  'Indoor Plants': 'ঘরের গাছ',
  'Flowering Plants': 'ফুলের গাছ',
  'Organic Fertilizers': 'জৈব সার',
  'Liquid Plant Foods': 'তরল সার',
  'Soil & Boosters': 'মাটি ও পুষ্টি',
  Pots: 'টব',
  Tools: 'সরঞ্জাম',
  Low: 'স্বল্প আলো',
  'Bright indirect': 'পরোক্ষ উজ্জ্বল আলো',
  'Full sun': 'পূর্ণ রোদ',
  Easy: 'সহজ',
  Moderate: 'মাঝারি',
  Advanced: 'বিশেষ যত্ন',
  Small: 'ছোট',
  Medium: 'মাঝারি',
  Large: 'বড়',
  Indoor: 'ঘরের গাছ',
  Flowering: 'ফুলের গাছ',
  Vegetable: 'সবজি',
}
const lights = ['Low', 'Bright indirect', 'Full sun'],
  efforts = ['Easy', 'Moderate', 'Advanced'],
  sizes = ['Small', 'Medium', 'Large']
function Card({ p }: { p: Product }) {
  const { t, bn, data, add, favorite, wish } = useShop()
  const reviews = data.reviews.filter((r: Row) => r.data.product === p.id)
  const url = '/products/' + encodeURIComponent(p.id)
  return (
    <article className="card">
      <div className="picture">
        <a href={url}>
          <img src={p.image} alt={p.name} loading="lazy" />
        </a>
        <button className="icon fav" aria-label={'Save ' + p.name} onClick={() => favorite(p.id)}>
          <Heart size={18} fill={wish.includes(p.id) ? 'currentColor' : 'none'} />
        </button>
        {p.stock <= 8 && (
          <span className="badge">
            {p.stock ? t('Only ' + p.stock + ' left', 'আর আছে ' + p.stock) : t('Sold out', 'শেষ')}
          </span>
        )}
      </div>
      <div className="row sub">
        {p.unit}
        {reviews.length > 0 && (
          <span>
            <Star size={13} fill="currentColor" />{' '}
            {(reviews.reduce((s: number, r: Row) => s + r.data.rating, 0) / reviews.length).toFixed(1)}
          </span>
        )}
      </div>
      <h3>
        <a href={url}>{pname(p, bn)}</a>
      </h3>
      <div className="spread">
        <strong>{money(p.price)}</strong>
        <button
          className="icon plus"
          aria-label={'Add ' + p.name}
          disabled={!p.stock}
          onClick={() => add([{ productId: p.id, qty: 1 }])}
        >
          <Plus size={20} />
        </button>
      </div>
    </article>
  )
}
function Grid({ items }: { items: Product[] }) {
  return (
    <div className="grid products">
      {items.map((p) => (
        <Card key={p.id} p={p} />
      ))}
    </div>
  )
}
export function Catalog({ savedOnly = false }) {
  const { t, bn, wish, data } = useShop()
  const [search, set] = useState(''),
    [cat, category] = useState('All'),
    [filters, show] = useState(false),
    [f, change] = useState<Row>({})
  const [department, choose] = useState('All')
  const current = DEPARTMENTS.find((d) => d.name === department)
  const categories = [['All', 'সব'], ...DEPARTMENTS.map((d) => [d.name, d.bn])]
  const list = data.products.filter(
    (p: Product) =>
      (!savedOnly || wish.includes(p.id)) &&
      (!current || current.items.includes(p.category)) &&
      (cat === 'All' || p.category === cat) &&
      [p.name, p.details.bn, p.details.spec, p.details.sku, p.category, translations[p.category], p.tag]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()) &&
      ['light', 'size', 'effort'].every((k) => !f[k] || p.details[k] === f[k]) &&
      (!f.max || p.price <= +f.max) &&
      (!f.available || p.stock),
  )
  if (f.sort)
    list.sort((a: Product, b: Product) =>
      f.sort === 'A–Z'
        ? a.name.localeCompare(b.name)
        : (a.price - b.price) * (f.sort === '৳ ↑' ? 1 : -1),
    )
  return (
    <section className="section" id="shop">
      <div className="spread">
        <h2>
          {savedOnly ? t('Saved items', 'পছন্দের তালিকা') : t('Shop the nursery', 'নার্সারি থেকে কিনুন')}
        </h2>
        <div className="row controls">
          <div className="search">
            <Search size={18} />
            <input
              aria-label="Search"
              value={search}
              onChange={(e) => set(e.target.value)}
              placeholder={t('Search plants & more', 'গাছ খুঁজুন')}
            />
          </div>
          <button className="btn outline" onClick={() => show(!filters)}>
            <SlidersHorizontal size={16} />
            {t('Filters', 'ফিল্টার')}
            {Object.values(f).some(Boolean) && ' •'}
          </button>
        </div>
      </div>
      <div className="tabs">
        {categories.map(([k, v]) => (
          <button
            className={department === k ? 'selected' : ''}
            key={k}
            onClick={() => {
              choose(k)
              category('All')
              change({ ...f, light: '', effort: '', size: '' })
            }}
          >
            {t(k, v)}
          </button>
        ))}
      </div>
      {current && (
        <div className="row box">
          <label>
            {t('Category', 'বিভাগ')}
            <select value={cat} onChange={(e) => category(e.target.value)}>
              <option value="All">{t('All', 'সব')}</option>
              {current.items.map((item) => (
                <option key={item} value={item}>
                  {t(item, translations[item] || item)}
                </option>
              ))}
            </select>
          </label>
          <strong>
            {list.length} {t('products', 'টি পণ্য')}
          </strong>
        </div>
      )}
      {filters && (
        <div className="row box">
          {[
            ['light', t('Light', 'আলো'), lights],
            ['size', t('Size', 'আকার'), sizes],
            ['effort', t('Care', 'যত্ন'), efforts],
            ['sort', t('Sort', 'সাজান'), ['৳ ↑', '৳ ↓', 'A–Z']],
          ].map(([k, label, list]: any) => (
            <label key={k}>
              {label}
              <select value={f[k] || ''} onChange={(e) => change({ ...f, [k]: e.target.value })}>
                <option value="">{t('Any', 'সব')}</option>
                {list.map((x: string) => (
                  <option key={x} value={x}>
                    {t(x, translations[x] || x)}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            {t('Max price', 'সর্বোচ্চ মূল্য')}
            <input
              type="number"
              min="0"
              value={f.max || ''}
              onChange={(e) => change({ ...f, max: e.target.value })}
            />
          </label>
          <label className="row">
            <input
              type="checkbox"
              checked={!!f.available}
              onChange={(e) => change({ ...f, available: e.target.checked })}
            />
            {t('In stock', 'মজুত আছে')}
          </label>
          <button
            className="link"
            onClick={() => {
              change({})
              set('')
              choose('All')
              category('All')
            }}
          >
            {t('Reset', 'রিসেট')}
          </button>
        </div>
      )}
      <Grid items={list} />
      <Empty show={!list.length} />
    </section>
  )
}
export function Details({ p }: { p: Product }) {
  const { data, t, bn, go, add } = useShop()
  const [photo, set] = useState(p.image)
  const images = [...new Set<string>([p.image, ...(p.details.photos || [])])]
  const group =
    p.details.group && data.products.filter((r: Product) => r.details.group === p.details.group)
  const reviews = data.reviews.filter((r: Row) => r.data.product === p.id)
  return (
    <section className="section stack">
      <button className="link" onClick={() => go('home', 'shop')}>
        <ArrowLeft size={16} />
        {t('Back to shop', 'দোকানে ফিরুন')}
      </button>
      <div className="split">
        <div>
          <img className="detailImage" src={photo} alt={p.name} />
          <div className="row">
            {images.map((x) => (
              <button key={x} onClick={() => set(x)}>
                <img className="thumb" src={x} alt={p.name} />
              </button>
            ))}
          </div>
        </div>
        <div className="stack">
          <span className="eyebrow">
            {t(p.category, translations[p.category] || p.category)} / {p.unit}
          </span>
          <h1>{pname(p, bn)}</h1>
          <h3>
            {money(p.price)} · {p.stock} {t('in stock', 'মজুত')}
          </h3>
          {group && (
            <div className="row">
              {group.map((r: Product) => (
                <a
                  key={r.id}
                  className={'btn ' + (p.id !== r.id ? 'outline' : '')}
                  href={'/products/' + encodeURIComponent(r.id)}
                >
                  {r.unit}
                </a>
              ))}
            </div>
          )}
          {p.details.sku && <small>SKU · {p.details.sku}</small>}
          {p.details.spec && <strong>{p.details.spec}</strong>}
          <p>{(bn && p.details.bnDesc) || p.description}</p>
          <strong>
            {bn && p.details.light && isPlant(p)
              ? [p.details.light, p.details.effort].map((k) => translations[k]).join(' · ')
              : p.tag}
          </strong>
          <p className="box">
            {(bn && p.details.bnCare) ||
              p.care ||
              t('Ask the nursery for care advice.', 'পরিচর্যার জন্য যোগাযোগ করুন।')}
          </p>
          <button className="btn" disabled={!p.stock} onClick={() => add([{ productId: p.id, qty: 1 }])}>
            {t('Add to bag', 'ব্যাগে যোগ করুন')} <Plus size={16} />
          </button>
          {isFood(p) && (
            <button className="link" onClick={() => go('account')}>
              {t('Set up recurring delivery in your account', 'নিয়মিত ডেলিভারি চালু করুন')}
            </button>
          )}
        </div>
      </div>
      <h2>
        {t('Verified reviews', 'ক্রেতার মতামত')} ({reviews.length})
      </h2>
      {reviews.map(({ id, data: d }: Row) => (
        <article className="box" key={id}>
          <b>
            {d.author} · {'★'.repeat(d.rating)}
          </b>
          <p>{d.text}</p>
          {d.photo && (
            <a href={d.photo} target="_blank">
              <img className="thumb" src={d.photo} alt="Review" />
            </a>
          )}
        </article>
      ))}
      <h2>{t('Pairs well with', 'সঙ্গে নিতে পারেন')}</h2>
      <Grid
        items={data.products.filter((r: Product) => r.stock && isPlant(r) !== isPlant(p)).slice(0, 4)}
      />
    </section>
  )
}
export function Combos() {
  const { data, t, bn, add } = useShop()
  const [ids, set] = useState<string[]>([])
  const options: Product[] = data.products.filter((p: Product) => p.stock)
  const picks = options.filter((p) => ids.includes(p.id))
  return (
    <section className="section stack" id="combos">
      <span className="eyebrow">
        <Leaf size={16} />
        {t('Plant pairings', 'একসাথে নিন')}
      </span>
      <h2>{t('Better together', 'সাশ্রয়ী কম্বো')}</h2>
      <div className="grid three">
        {COMBO_BUNDLES.map((b, j) => {
          const items = options.filter((p) => b.productIds.includes(p.id))
          if (items.length !== b.productIds.length) return null
          const lines = b.productIds.map((productId) => ({ productId, qty: 1, bundle: b.id }))
          const offer = quote(lines, items, { fee: 0 }, [])
          if (!offer.total) return null
          return (
            <article className="box stack" key={b.id}>
              <div className="row">
                {items.map((p) => (
                  <img className="thumb" key={p.id} src={p.image} alt={p.name} />
                ))}
              </div>
              <h3>{t(b.title, ['ঘরের বাগান', 'বারান্দার ফুল', 'জৈব পুষ্টি ত্রয়ী'][j])}</h3>
              <p>{items.map((p) => pname(p, bn)).join(' + ')}</p>
              <div className="spread">
                <strong>
                  {money(offer.total)} <del>{money(offer.subtotal)}</del>
                </strong>
                <button className="btn" onClick={() => add(lines)}>
                  {t('Add combo', 'কম্বো নিন')}
                </button>
              </div>
            </article>
          )
        })}
      </div>
      <details className="box">
        <summary>{t('Build your own combo · Save 5%', 'নিজের কম্বো তৈরি করুন · ৫% ছাড়')}</summary>
        <p>
          {t(
            'Choose a plant and at least one pot, soil or feed. Up to four items.',
            'একটি গাছ ও অন্তত একটি টব, মাটি বা সার নিন। সর্বোচ্চ চারটি পণ্য।',
          )}
        </p>
        <div className="stack">
          {options.map((p) => (
            <label className="row" key={p.id}>
              <input
                type="checkbox"
                checked={ids.includes(p.id)}
                disabled={ids.length >= 4 && !ids.includes(p.id)}
                onChange={(e) => set(e.target.checked ? [...ids, p.id] : ids.filter((k) => k !== p.id))}
              />
              {pname(p, bn)} · {money(p.price)}
            </label>
          ))}
          <button
            className="btn"
            disabled={picks.filter(isPlant).length !== 1 || !picks.some((p) => !isPlant(p))}
            onClick={() => {
              const bundle = 'custom-' + crypto.randomUUID()
              add(ids.map((productId) => ({ productId, bundle, qty: 1 })))
              set([])
            }}
          >
            {t('Add my combo', 'নির্বাচন যোগ করুন')} ·{' '}
            {money(Math.floor((picks.reduce((s, p) => s + p.price, 0) * 95 + 49) / 100))}
          </button>
        </div>
      </details>
    </section>
  )
}
export function Tools() {
  const { data, t, add, bn, go } = useShop()
  const [light, L] = useState('Low'),
    [effort, E] = useState('Easy'),
    [size, S] = useState('Small'),
    [inch, I] = useState(8),
    [feed, F] = useState('p-202'),
    [type, T] = useState('Indoor')
  const matches = data.products
    .filter((p: Product) => isPlant(p) && p.stock)
    .map((p: Product) => ({
      p,
      score:
        (p.details.light === light ? 4 : 0) +
        (p.details.effort === effort ? 2 : 0) +
        (p.details.size === size ? 1 : 0),
    }))
    .sort((a: Row, b: Row) => b.score - a.score)
  const product = data.products.find((p: Product) => p.id === feed)
  const liters = Math.max(0.5, +(inch * 0.12).toFixed(1))
  const dose =
    feed === 'p-202'
      ? 5 * liters + ' ml / ' + liters + ' L'
      : feed === 'p-201'
        ? Math.round(inch * 18 * (type === 'Indoor' ? 1 : type === 'Flowering' ? 1.25 : 1.4)) + ' g'
        : (inch * 0.15).toFixed(1) + ' cups'
  return (
    <section className="section stack">
      <h2>{t('Find your plant', 'পছন্দের গাছ খুঁজুন')}</h2>
      <div className="row">
        {[
          [t('Room light', 'আলো'), lights, light, L],
          [t('Care level', 'যত্ন'), efforts, effort, E],
          [t('Space', 'জায়গা'), sizes, size, S],
        ].map(([label, list, val, set]: any) => (
          <label key={label}>
            {label}
            <select value={val} onChange={(e) => set(e.target.value)}>
              {list.map((x: string) => (
                <option key={x} value={x}>
                  {t(x, translations[x] || x)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <p>{t('Closest matches, prioritizing light.', 'আলোর চাহিদা অনুযায়ী নিকটতম ফলাফল।')}</p>
      <Grid items={matches.slice(0, 3).map((x: Row) => x.p)} />
      <div className="split">
        <div className="box stack">
          <h2>{t('Feeding calculator', 'সারের হিসাব')}</h2>
          <label>
            {t('Plant type', 'গাছের ধরন')}
            <select value={type} onChange={(e) => T(e.target.value)}>
              {['Indoor', 'Flowering', 'Vegetable'].map((x) => (
                <option key={x} value={x}>
                  {t(x, translations[x] || x)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Pot diameter', 'টবের ব্যাস')} · {inch}″
            <input type="range" min={4} max={16} value={inch} onChange={(e) => I(+e.target.value)} />
          </label>
          <select aria-label="Fertilizer" value={feed} onChange={(e) => F(e.target.value)}>
            {data.products
              .filter((p: Product) => ['p-201', 'p-202', 'p-203'].includes(p.id))
              .map((p: Product) => (
                <option key={p.id} value={p.id}>
                  {pname(p, bn)}
                </option>
              ))}
          </select>
          {product && (
            <>
              <strong>{dose}</strong>
              <small>
                {t('Estimate only. Follow the product label.', 'আনুমানিক। পণ্যের লেবেল অনুসরণ করুন।')}
              </small>
              <p>{(bn && product.details.bnCare) || product.care}</p>
              <small>
                {t('Check again in ', 'আবার পরীক্ষা করুন ')}
                {feed === 'p-202' ? 14 : feed === 'p-201' ? (type === 'Indoor' ? 28 : 21) : 45}{' '}
                {t('days', 'দিন পরে')}
              </small>
              <button
                disabled={!product.stock}
                className="btn"
                onClick={() => add([{ productId: feed, qty: 1 }])}
              >
                {t('Add to bag', 'ব্যাগে যোগ করুন')}
              </button>
            </>
          )}
        </div>
        <div className="box stack tint">
          <h2>{t('Bangladesh garden notes', 'বাংলাদেশের মৌসুমি যত্ন')}</h2>
          {[
            [
              t('March–May · Heat', 'মার্চ–মে · গরম'),
              t(
                'Check pot moisture early. Move sensitive foliage away from harsh afternoon sun.',
                'সকালে মাটির আর্দ্রতা দেখুন। দুপুরের তীব্র রোদ থেকে কোমল পাতা সরিয়ে নিন।',
              ),
            ],
            [
              t('June–September · Monsoon', 'জুন–সেপ্টেম্বর · বর্ষা'),
              t(
                'Clear pot drainage holes and empty saucers after rain.',
                'টবের ছিদ্র পরিষ্কার রাখুন। বৃষ্টির পর জমা পানি সরান।',
              ),
            ],
            [
              t('October–February · Cooler months', 'অক্টোবর–ফেব্রুয়ারি · শীতল সময়'),
              t(
                'Check soil before watering. Keep tropical plants away from cold drafts.',
                'পানি দেওয়ার আগে মাটি দেখুন। ঠান্ডা বাতাস থেকে গাছ দূরে রাখুন।',
              ),
            ],
          ].map(([h, p]) => (
            <div key={h}>
              <h3>{h}</h3>
              <p>{p}</p>
            </div>
          ))}
          <button className="link" onClick={() => go('garden')}>
            {t('Ask about a plant photo', 'গাছের ছবি দিয়ে পরামর্শ নিন')} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}
