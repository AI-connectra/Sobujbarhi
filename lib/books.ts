import type { Row } from './shop'
export const groups = {
  Assets: [
    'Cash',
    'Receivables',
    'Inventory',
    'Reserved stock',
    'Supplier advances',
    'Supplier credits',
    'Equipment',
  ],
  Liabilities: ['Payables', 'Customer deposits', 'Loans', 'Tax payable'],
  Equity: ['Opening equity', 'Capital', 'Drawings'],
  Income: ['Sales', 'Service income', 'Other income'],
  Expenses: [
    'Sales returns',
    'Cost of sales',
    'Damage',
    'Stock adjustments',
    'Shipping',
    'Operating expenses',
    'Interest',
    'Tax expense',
  ],
}
export const accounts = Object.values(groups).flat()
export const localDay = (s: string) => new Date(Date.parse(s) + 21600000).toISOString().slice(0, 10)
export const within = (d: string, from: string, to: string) => (!from || d >= from) && (!to || d <= to)
export const due = (d: Row) => (d.qty - (d.returned || 0)) * d.unitCost - d.paid + (d.recovered || 0)
export function statements(journal: Row[], from: string, to: string) {
  const end = journal.filter((j) => !to || j.day <= to)
  const period = end.filter((j) => !from || j.day >= from)
  const sum = (list: Row[], a: string, side: string) =>
    list.reduce((s, j) => s + (j[side] === a ? j.amount : 0), 0)
  const net = (list: Row[], a: string) => sum(list, a, 'debit') - sum(list, a, 'credit')
  const total = (list: Row[], keys: string[]) => keys.reduce((s, k) => s + net(list, k), 0)
  const profit = (list: Row[]) => -total(list, [...groups.Income, ...groups.Expenses])
  const liabilities = -total(end, groups.Liabilities),
    equity = -total(end, groups.Equity) + profit(end)
  const opening = net(end, 'Cash') - net(period, 'Cash')
  const movement = (type: string) =>
    period.reduce((s, j) => {
      const cash = j.debit === 'Cash' ? j.amount : j.credit === 'Cash' ? -j.amount : 0
      const other = j.debit === 'Cash' ? j.credit : j.debit
      const group =
        other === 'Equipment'
          ? 'Investing'
          : [...groups.Equity, 'Loans'].includes(other)
            ? 'Financing'
            : 'Operating'
      return s + (group === type ? cash : 0)
    }, 0)
  const trial = accounts.map((a) => [a, Math.max(0, net(end, a)), Math.max(0, -net(end, a))])
  return {
    'Income statement': [
      ['Account', 'BDT'],
      ...groups.Income.map((a) => [a, -net(period, a)]),
      ...groups.Expenses.map((a) => [a, -net(period, a)]),
      ['Net profit', profit(period)],
    ],
    'Balance sheet': [
      ['Account', 'BDT'],
      ...groups.Assets.map((a) => [a, net(end, a)]),
      ['Total assets', total(end, groups.Assets)],
      ...groups.Liabilities.map((a) => [a, -net(end, a)]),
      ['Total liabilities', liabilities],
      ...groups.Equity.map((a) => [a, -net(end, a)]),
      ['Accumulated earnings', profit(end)],
      ['Total equity', equity],
      ['Liabilities and equity', liabilities + equity],
    ],
    'Cash flow': [
      ['Activity', 'BDT'],
      ['Opening cash', opening],
      ...['Operating', 'Investing', 'Financing'].map((a) => [a, movement(a)]),
      ['Closing cash', net(end, 'Cash')],
    ],
    'Trial balance': [
      ['Account', 'Debit', 'Credit'],
      ...trial,
      ['Totals', ...[1, 2].map((k) => trial.reduce((s, r) => s + Number(r[k]), 0))],
    ],
    Journal: [
      ['Date', 'Debit', 'Credit', 'BDT', 'Reference', 'Entry'],
      ...period.map((j) => [j.day, j.debit, j.credit, j.amount, j.memo, j.id]),
    ],
  }
}
