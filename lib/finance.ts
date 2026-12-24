import type { Row } from './shop'

export function balances(orders: Row[]) {
  const totals = { pending: 0, prepaid: 0, outstanding: 0, refunds: 0, collected: 0, repeat: 0 }
  const counts = new Map<string, number>()
  for (const o of orders) {
    if (o.extra?.sandbox) continue
    if (o.status === 'Cancelled') {
      if (o.paid === 'Refund due') totals.refunds += o.total
      continue
    }
    if (o.status === 'Delivered') {
      if (o.paid === 'Paid') {
        totals.collected += o.total
        if (o.uid) counts.set(o.uid, (counts.get(o.uid) || 0) + 1)
      } else if (o.paid === 'Due') totals.outstanding += o.total
    } else if (o.paid === 'Paid') totals.prepaid += o.total
    else if (['Awaiting', 'Due', 'Unverified'].includes(o.paid)) totals.pending += o.total
  }
  totals.repeat = [...counts.values()].filter((n) => n > 1).length
  return totals
}
