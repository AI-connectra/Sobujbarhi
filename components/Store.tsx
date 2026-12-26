'use client'
import { PublicServices } from './Requests'
import { useState, useEffect, useRef } from 'react'
import dynamic from 'next/dynamic'
import {
  ShoppingBag,
  UserRound,
  ArrowRight,
  Truck,
  Heart,
  MessageCircle,
  Check,
  Leaf,
  Menu,
  X,
} from 'lucide-react'
import { Shop, request, api, Dialog, Field, fields } from './ui'
import { Product, Row, Line, check, quote } from '@/lib/shop'
import { fmtCurrency as money } from '@/lib/constants'
import { Catalog, Details, Combos, Tools } from './Browse'
import { Cart, Tracking } from './Cart'
const Account = dynamic(() => import('./Account'))
const Admin = dynamic(() => import('./Admin'))
const storage = (k: string) => (['vr_last', 'vr_checkout'].includes(k) ? sessionStorage : localStorage)
const saved = (key: string, fallback: any) => {
  try {
    return JSON.parse(storage(key).getItem(key) || 'null') ?? fallback
  } catch {
    return fallback
  }
}
function save(k: string, v: unknown) {
  try {
    storage(k).setItem(k, JSON.stringify(v))
  } catch {}
}
export default function Store({ initial, selected }: { initial: Row; selected?: string }) {
  const [data, setData] = useState(initial),
    [profile, setProfile] = useState<Row>({}),
    [staff, setStaff] = useState<Row>({})
  const [view, setView] = useState(selected ? 'detail' : 'home'),
    [modal, setModal] = useState(''),
    [bn, lang] = useState(false),
    [menu, toggle] = useState(false)
  const [wish, setWish] = useState<string[]>([]),
    [cart, setCart] = useState<Line[]>([]),
    [busy, setBusy] = useState(false),
    [msg, setMsg] = useState(''),
    [issue, setIssue] = useState('')
  const timeout = useRef<any>(undefined),
    lock = useRef(false)
  const me = profile.me,
    s = data.settings,
    t = (en: string, ba: string) => (bn ? ba : en)
  function toast(v: string) {
    clearTimeout(timeout.current)
    setMsg(v)
    timeout.current = setTimeout(() => setMsg(''), 3000)
  }
  async function run(fn: () => Promise<any>, ok?: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setIssue('')
    try {
      await fn()
      if (ok) toast(ok)
    } catch (e: any) {
      setIssue(e.message || 'Try again')
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function refresh(admin = false) {
    const [d, p] = await Promise.all([request('/api/shop?view=catalog'), request('/api/shop')])
    setData(d)
    setProfile(p)
    if (admin && p.me?.role !== 'Customer' && p.me) setStaff(await request('/api/shop?view=staff'))
    else if (!p.me || p.me.role === 'Customer') setStaff({})
  }
  function mutate(b: Row, after?: () => void) {
    return run(
      async () => {
        await api(b)
        await refresh(view === 'staff')
        after?.()
      },
      t('Saved', 'সংরক্ষিত'),
    )
  }
  useEffect(() => {
    try {
      localStorage.removeItem('vr_last')
      localStorage.removeItem('vr_checkout')
    } catch {}
    const reset = (e: StorageEvent) => {
      if (e.key === 'vr_logout') location.replace('/')
    }
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener('storage', reset)
    window.addEventListener('pageshow', restore)
    lang(saved('vr_bn', false))
    setWish(saved('vr_wish', []))
    setCart(saved('vr_cart', []))
    request('/api/shop')
      .then(setProfile)
      .catch((e) => setIssue(e.message))
    const url = new URL(location.href)
    if (url.searchParams.has('payment')) {
      setModal('track')
      history.replaceState(null, '', '/')
    }
    if (url.searchParams.has('ref')) save('ref', url.searchParams.get('ref'))
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production')
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    function back() {
      location.reload()
    }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('storage', reset)
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = bn ? 'bn' : 'en'
  }, [bn])
  function go(page: string, section = '') {
    setModal('')
    toggle(false)
    setIssue('')
    if (page === 'staff') {
      run(async () => {
        const v = await request('/api/shop?view=staff')
        check(v.orders, 'Sign in again')
        setStaff(v)
        setView('staff')
      })
    } else setView(page)
    if (location.pathname !== '/') history.pushState(null, '', '/')
    setTimeout(() => {
      if (section) document.getElementById(section)?.scrollIntoView({ behavior: 'smooth' })
      else window.scrollTo(0, 0)
    }, 60)
  }
  function update(next: Line[]) {
    setCart(next)
    save('vr_cart', next)
    save('vr_checkout', null)
  }
  function add(lines: Line[], open = true) {
    const next = [...cart, ...lines]
    try {
      quote(next, data.products, { ...s, fee: 0 }, [])
      update(next)
      if (open) setModal('cart')
      else toast(t('Added to bag', 'ব্যাগে যোগ করা হয়েছে'))
    } catch (e: any) {
      setIssue(e.message)
    }
  }
  function favorite(id: string) {
    const w = wish.includes(id) ? wish.filter((k) => k !== id) : [...wish, id]
    setWish(w)
    save('vr_wish', w)
  }
  const ctx = {
    t,
    bn,
    data,
    profile,
    me,
    staff,
    modal,
    setModal,
    go,
    view,
    wish,
    favorite,
    add,
    cart,
    update,
    busy,
    run,
    mutate,
    refresh,
    toast,
    save,
    saved,
    setIssue,
  }
  const campaign = data.coupons.find((c: Row) => c.auto) || data.coupons[0]
  const nav = [
    ['home', t('Shop', 'দোকান'), 'shop'],
    ['services', t('Garden services', 'বাগান সেবা')],
    ['home', t('Combos', 'কম্বো'), 'combos'],
    ['tools', t('Plant care', 'পরিচর্যা')],
    ['garden', t('My garden', 'বাগান')],
  ]
  const product = data.products.find((p: Product) => p.id === selected)
  const whatsapp = s.whatsapp_number && !s.whatsapp_number.endsWith('0000000')
  return (
    <Shop.Provider value={ctx}>
      <div className="announcement">
        <div className="wrap spread">
          <span>
            <Truck size={15} /> {t('Free delivery from', 'ফ্রি ডেলিভারি শুরু')}{' '}
            {money(s.free_delivery_threshold)}{' '}
            {campaign && (
              <b className="hideSmall">
                {' '}
                · {campaign.banner} · {campaign.auto ? t('Automatic', 'স্বয়ংক্রিয়') : campaign.code} −
                {campaign.percent}%
              </b>
            )}
          </span>
          <div className="row">
            <button onClick={() => setModal('track')}>{t('Track order', 'অর্ডার দেখুন')}</button>
            <button
              onClick={() => {
                lang(!bn)
                save('vr_bn', !bn)
              }}
            >
              {bn ? 'English' : 'বাংলা'}
            </button>
          </div>
        </div>
      </div>
      <header>
        <div className="wrap spread">
          <button className="brand" onClick={() => go('home')}>
            <img src="/leaf.svg" alt="" />
            {s.store_name}
          </button>
          <nav className={menu ? 'open' : ''}>
            {nav.map(([v, label, anchor]) => (
              <button key={label} onClick={() => go(v, anchor)}>
                {label}
              </button>
            ))}
            {me && me.role !== 'Customer' && <button onClick={() => go('staff')}>Admin</button>}
          </nav>
          <div className="row actions">
            <button aria-label="Wishlist" className="icon" onClick={() => go('wish')}>
              <Heart fill={wish.length ? 'currentColor' : 'none'} />
            </button>
            <button
              aria-label="Account"
              className="icon"
              onClick={() => (me ? go('account') : setModal('login'))}
            >
              <UserRound />
              {me && <i />}
            </button>
            <button className="btn" aria-label="Shopping bag" onClick={() => setModal('cart')}>
              <ShoppingBag size={17} />
              <span className="hideSmall">{t('Bag', 'ব্যাগ')}</span>
              {cart.reduce((s, l) => s + l.qty, 0)}
            </button>
            <button className="icon mobile" aria-label="Menu" onClick={() => toggle(!menu)}>
              {menu ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        {view === 'home' && (
          <>
            <section className="hero">
              <div className="heroText">
                <div className="eyebrow">
                  <Leaf size={16} />
                  {t('Garden shop & services', 'বাগানের পণ্য ও সেবা')}
                </div>
                <h1>
                  {t('Grow a little', 'ঘরে আনুন')}
                  <br />
                  <em>{t('greener.', 'আরও সবুজ।')}</em>
                </h1>
                <p>
                  {t(
                    'Shop seeds, saplings, tools and plant care supplies. Get advice or request a quote for a rooftop garden.',
                    'বীজ, চারা, সার ও সরঞ্জাম কিনুন। বাগানের পরামর্শ নিন বা ছাদবাগান তৈরির খরচ জেনে নিন।',
                  )}
                </p>
                <div className="row">
                  <button className="btn" onClick={() => go('home', 'shop')}>
                    {t('Shop collection', 'কেনাকাটা করুন')}
                    <ArrowRight size={18} />
                  </button>
                  <button className="link" onClick={() => go('services')}>
                    {t('Request a service', 'সেবার অনুরোধ করুন')}
                  </button>
                </div>
              </div>
              <div className="scene">
                <img
                  fetchPriority="high"
                  src="/images/hero-nursery.jpg"
                  alt="Sunlit shelves of nursery plants"
                />
                <div className="stamp">
                  <Leaf size={28} />
                  <span>
                    Verdant
                    <br />
                    Root
                  </span>
                </div>
              </div>
            </section>
            <Catalog />
            <Combos />
          </>
        )}
        {view === 'wish' && <Catalog savedOnly />}
        {view === 'detail' && product && <Details p={product} />}
        {view === 'tools' && <Tools />}
        {['account', 'garden', 'services'].includes(view) &&
          (me ? (
            <Account key={view} />
          ) : (
            <section className="section">
              {view === 'services' && <PublicServices />}
              <Auth />
            </section>
          ))}
        {view === 'staff' && me && staff.orders && <Admin />}
      </main>
      <footer>
        <div className="wrap spread">
          <span className="brand">
            <img src="/leaf.svg" alt="" />
            {s.store_name}
          </span>
          <button onClick={() => go('tools')}>{t('Plant care & dosage', 'যত্ন ও সার')}</button>
          <button onClick={() => setModal('track')}>{t('Track order', 'অর্ডার দেখুন')}</button>
          {whatsapp && (
            <a
              className="quickOrder"
              aria-label="WhatsApp"
              target="_blank"
              rel="noopener noreferrer"
              href={
                'https://wa.me/' +
                s.whatsapp_number +
                '?text=' +
                encodeURIComponent(
                  'Hello ' +
                    s.store_name +
                    '! I have a question about ' +
                    (view === 'detail' ? product?.name : 'your nursery'),
                )
              }
            >
              <MessageCircle size={19} /> <span className="hideSmall">WhatsApp</span>
            </a>
          )}
        </div>
      </footer>
      {modal === 'login' && (
        <Dialog title={t('Your account', 'আপনার অ্যাকাউন্ট')} close={() => setModal('')}>
          <Auth />
        </Dialog>
      )}
      {modal === 'cart' && <Cart />}
      {modal === 'track' && <Tracking />}
      {issue && (
        <Dialog title={t('Please check', 'আবার দেখুন')} close={() => setIssue('')}>
          <p role="alert">{issue}</p>
          <button className="btn" onClick={() => setIssue('')}>
            OK
          </button>
        </Dialog>
      )}
      {busy && <div className="loader" role="progressbar" />}
      {msg && (
        <div className="toast" role="status">
          <Check size={16} />
          {msg}
        </div>
      )}
    </Shop.Provider>
  )
}
import { useShop } from './ui'
function Auth() {
  const { run, refresh, go, t, saved, view, busy } = useShop()
  const [newUser, set] = useState(false)
  return (
    <form
      className="stack narrow"
      onSubmit={(e) => {
        const { ref, ...body } = fields(e)
        run(async () => {
          await request('/api/auth/' + (newUser ? 'sign-up' : 'sign-in') + '/email', body)
          await refresh()
          go(['garden', 'services'].includes(view) ? view : 'account')
          if (ref) {
            await api({ action: 'refer', code: ref })
            await refresh()
          }
        })
      }}
    >
      <h2>{newUser ? t('Join Verdant Root', 'নিবন্ধন') : t('Welcome back', 'স্বাগতম')}</h2>
      {newUser && <Field n="name" label={t('Name', 'নাম')} />}
      <Field n="email" label={t('Email', 'ইমেইল')} type="email" auto="email" />
      <Field
        n="password"
        label={t('Password · 10+ characters', 'পাসওয়ার্ড · ১০+ অক্ষর')}
        type="password"
        auto={newUser ? 'new-password' : 'current-password'}
      />
      {newUser && (
        <Field
          n="ref"
          label={t('Referral code (optional)', 'রেফারেল কোড')}
          optional
          v={saved('ref', '')}
        />
      )}
      <button className="btn" disabled={busy}>
        {newUser ? t('Create account', 'নিবন্ধন করুন') : t('Sign in', 'লগ ইন')}
      </button>
      <button type="button" className="link" onClick={() => set(!newUser)}>
        {newUser ? t('Already a member? Sign in', 'লগ ইন') : t('Create an account', 'নতুন অ্যাকাউন্ট')}
      </button>
    </form>
  )
}
