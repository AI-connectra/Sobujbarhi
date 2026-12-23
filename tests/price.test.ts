import { test, expect } from 'vitest'
import { quote, Product, matchesPayment, nextStates, later } from '../lib/shop'
import { COMBO_BUNDLES } from '../lib/constants'
const products = ['p-101', 'p-103', 'p-201', 'p-202', 'p-203'].map(
  (id, i) =>
    ({
      id,
      name: id,
      category: i < 2 ? 'Indoor Plants' : 'Organic Fertilizers',
      stock: 2,
      price: [1250, 520, 320, 490, 380][i],
    }) as Product,
)
const settings = { fee: 70, free_delivery_threshold: 1500 }
const line = (productId: string, bundle?: string) => ({ productId, bundle, qty: 1 })
test.each(COMBO_BUNDLES)('checkout matches $title', (b) => {
  const q = quote(
    b.productIds.map((p) => line(p, b.id)),
    products,
    settings,
    [],
  )
  expect(q.subtotal - q.discount).toBe([1590, 750, 1050][COMBO_BUNDLES.indexOf(b)])
  expect(q.fee).toBe(b.id === 'bundle-indoor' ? 0 : 70)
})
test('partial and unknown combos rejected', () => {
  expect(() => quote([line('p-101', 'bundle-indoor')], products, settings, [])).toThrow()
  expect(() => quote([line('p-101', 'custom-x')], products, settings, [])).toThrow()
  expect(() => quote([line('p-101', 'x')], products, settings, [])).toThrow()
})
test('aggregate repeated items', () => {
  expect(() => quote(Array(3).fill(line('p-101')), products, settings, [])).toThrow()
})
test('coupon, loyalty and shipping', () => {
  const q = quote(
    [line('p-101'), line('p-201')],
    products,
    settings,
    [{ enabled: true, code: 'SAVE', percent: 10 }],
    'save',
    500,
    80,
  )
  expect(q.total).toBe(1403)
  expect(q.percent).toBe(10)
  expect(() => quote([line('p-101')], products, settings, [], '', 5, 10)).toThrow()
})
test('do not ship unverified or cancelled orders', () => {
  expect(nextStates({ status: 'Pending', paid: 'Unverified' })).toEqual(['Cancelled'])
  expect(nextStates({ status: 'Cancelled', paid: 'Paid' })).toEqual([])
})
test('online receipt requires a validated exact match', () => {
  const order = { id: 'a', total: 340, payment_method: 'Online' }
  const v = { tran_id: 'a', amount: '340.00', currency: 'BDT', bank_tran_id: 'ref', status: 'VALIDATED' }
  expect(matchesPayment(order, v)).toBe(true)
  for (const x of [
    { amount: '33' },
    { currency: 'USD' },
    { status: 'FAILED' },
    { tran_id: 'b' },
    { bank_tran_id: '' },
  ])
    expect(matchesPayment(order, { ...v, ...x })).toBe(false)
})
test('calendar boundary', () => expect(later(7, '2026-12-28')).toBe('2027-01-04'))
test('flash sale uses the better price and respects dates', () => {
  const coupons = [
    { enabled: true, auto: true, percent: 12 },
    { enabled: true, auto: true, percent: 60, end: '2000-01-01' },
  ]
  expect(quote([line('p-101')], products, settings, coupons, '', 500).discount).toBe(150)
})
test('custom set needs one plant and an accessory', () => {
  const q = quote([line('p-103', 'custom-1'), line('p-201', 'custom-1')], products, settings, [])
  expect(q.bundleDiscount).toBe(42)
  expect(() =>
    quote(
      [line('p-101', 'custom-1'), line('p-103', 'custom-1'), line('p-201', 'custom-1')],
      products,
      settings,
      [],
    ),
  ).toThrow()
})

import { balances } from '../lib/finance'
test('separate paid deliveries, pending orders, refunds, test payments and repeat buyers', () => {
  const sale = { status: 'Delivered', paid: 'Paid', total: 100, uid: 'member' }
  expect(
    balances([
      sale,
      sale,
      { ...sale, status: 'Pending', paid: 'Due' },
      { ...sale, status: 'Processing' },
      { ...sale, paid: 'Due' },
      { ...sale, status: 'Cancelled', paid: 'Refund due' },
      { ...sale, paid: 'Refunded' },
      { ...sale, extra: { sandbox: true } },
    ]),
  ).toEqual({ collected: 200, pending: 100, prepaid: 100, outstanding: 100, refunds: 100, repeat: 1 })
})
