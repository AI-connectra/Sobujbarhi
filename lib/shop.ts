import { COMBO_BUNDLES, FERTILIZER_CATEGORIES, PLANT_CATEGORIES } from './constants'
export type Row = Record<string, any>
export type Product = {
  id: string
  name: string
  stock: number
  price: number
  category: string
  unit: string
  image: string
  description: string
  care: string
  tag: string
  details: Row
  cost?: number
  archived?: boolean
}
export type Line = { productId: string; qty: number; bundle?: string }
export class ShopError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function check(condition: any, message: string, status = 400): asserts condition {
  if (!condition) throw new ShopError(message, status)
}
export const today = () => new Date(Date.now() + 21600000).toISOString().slice(0, 10)
export const later = (days: number, date = today()) =>
  new Date(Date.parse(date) + 86400000 * days).toISOString().slice(0, 10)
export const isPlant = (p: Product) => PLANT_CATEGORIES.includes(p.category)
export const isFood = (p: Product) => FERTILIZER_CATEGORIES.includes(p.category)
export const active = (d: Row) =>
  d.enabled && (!d.start || d.start <= today()) && (!d.end || d.end >= today())
export const tier = (points: number) => (points >= 500 ? 'Gold' : points >= 150 ? 'Silver' : 'Leaf')
export function quote(
  lines: Line[],
  products: Product[],
  settings: Row,
  coupons: Row[],
  code = '',
  points = 0,
  redeem = 0,
) {
  const quantities = new Map<string, number>(),
    groups = new Map<string, Map<string, number>>()
  const items = lines.map((l) => {
    const p = products.find((p) => p.id === l.productId && !p.archived)
    check(p, 'Item no longer available')
    check(Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 100, 'Invalid quantity')
    const n = (quantities.get(p.id) || 0) + l.qty
    check(n <= p.stock, 'Insufficient stock · ' + p.name)
    quantities.set(p.id, n)
    if (l.bundle) {
      const group = groups.get(l.bundle) || new Map()
      group.set(p.id, (group.get(p.id) || 0) + l.qty)
      groups.set(l.bundle, group)
    }
    return {
      ...l,
      name: p.name,
      unit: p.unit,
      price: p.price,
      category: p.category,
      cost: p.cost || 0,
      care: p.care,
    }
  })
  const subtotal = items.reduce((a, b) => a + b.price * b.qty, 0)
  let bundleDiscount = 0
  for (const [id, group] of groups) {
    const b = COMBO_BUNDLES.find((b) => b.id === id)
    const value = items.filter((i) => i.bundle === id).reduce((s, i) => s + i.price * i.qty, 0)
    if (id.startsWith('custom-')) {
      const pick = products.filter((p) => group.has(p.id))
      check(
        pick.filter(isPlant).length === 1 &&
          pick.some((p) => !isPlant(p)) &&
          group.size <= 4 &&
          [...group.values()].every((q) => q === 1),
        'Choose one plant and at least one accessory',
      )
      bundleDiscount += Math.round(value * 0.05)
    } else {
      check(
        b &&
          group.size === b.productIds.length &&
          b.productIds.every((p) => group.get(p) === group.get(b.productIds[0])),
        'Incomplete combo',
      )
      bundleDiscount += Math.min(value, b.discountAmount * group.get(b.productIds[0])!)
    }
  }
  const c = code ? coupons.find((c) => c.code === code.trim().toUpperCase() && active(c)) : null
  check(!code || c, 'Invalid or expired coupon')
  const flash = coupons
    .filter((c) => c.auto && active(c))
    .reduce((best, c) => Math.max(best, c.percent), 0)
  const percent = Math.max(c?.percent || 0, points >= 500 ? 5 : points >= 150 ? 2 : 0, flash)
  const promo = Math.round(((subtotal - bundleDiscount) * percent) / 100)
  const maxRedeem = Math.min(points, Math.floor((subtotal - bundleDiscount - promo) * 0.2))
  check(Number.isInteger(redeem) && redeem >= 0 && redeem <= maxRedeem, 'Too many points')
  const discount = bundleDiscount + promo + redeem,
    net = subtotal - discount
  const fee = !items.length || net >= settings.free_delivery_threshold ? 0 : settings.fee
  return {
    items,
    subtotal,
    bundleDiscount,
    percent,
    promo,
    redeem,
    maxRedeem,
    discount,
    fee,
    total: net + fee,
  }
}
export function nextStates(o: Row) {
  if (['Cancelled', 'Delivered'].includes(o.status)) return []
  if (o.paid === 'Review') return []
  const next: Row = { Pending: 'Processing', Processing: 'Shipped', Shipped: 'Delivered' }
  return [
    ...(o.paid === 'Paid' || o.payment_method === 'Cash on Delivery' ? [next[o.status]] : []),
    ...(!o.extra?.tracking && o.status !== 'Shipped' ? ['Cancelled'] : []),
  ]
}
export function matchesPayment(o: Row, v: Row) {
  return (
    ['VALID', 'VALIDATED'].includes(v.status) &&
    v.tran_id === o.id &&
    Number(v.amount) === o.total &&
    v.currency === 'BDT' &&
    typeof v.bank_tran_id === 'string' &&
    !!v.bank_tran_id.trim() &&
    o.payment_method === 'Online'
  )
}
export const roles = [
  'Customer',
  'Manager',
  'Inventory',
  'Delivery',
  'HR',
  'Accountant',
  'Coordinator',
  'Technician',
]
export function rights(role: string) {
  const manage = ['Owner', 'Manager'].includes(role)
  return {
    manage,
    hr: role === 'Owner' || role === 'HR',
    books: manage || role === 'Accountant',
    schedule: manage || role === 'Coordinator',
    field: role === 'Technician',
    stock: manage || role === 'Inventory',
    ship: manage || role === 'Delivery',
    owner: role === 'Owner',
  }
}
