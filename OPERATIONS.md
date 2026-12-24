# Verdant Root 5 · Operations guide

## Cutover from V4

1. Take a database backup. Restore it to a separate test database. Configure the new project as described in README.md. Run `npm ci` followed by `npm run db:init` on that copy. Migration 004 creates stock lots, media folders, a double-entry journal and an order posting trigger. Reuse the existing owner.
2. Verify total units per SKU against the old inventory. Compare pending deposits, unpaid delivered COD, supplier advances and amounts payable with real receipts. Test a sale, a cancellation and a supplier return on the copy.
3. Stop old writes and scheduled jobs before applying the migration to production. Run the same initialization command against the backed-up production database. Deploy V5 before reopening. Never run V4 writers against V5 stock. A rollback requires the pre-migration database and reconciliation of subsequent writes.
4. Reconcile opening inventory and cash before selling. Re-enable scheduled jobs after the checks.

## Batches and returns

**Admin → Batches** shows available units, acquisition cost, stock value and movement history. Filter by SKU name, batch or lot number. Enable depleted lots to see sold-out stock. Record damage on the affected batch using a negative quantity. A negative inventory adjustment without a batch uses FIFO. A batch label selects the oldest available lots matching that label.

Existing on-hand stock enters one opening lot per SKU at its current recorded cost. Check zero costs on the starter catalog. An owner can set the opening cost on an untouched opening lot. Changing the default cost on the product affects future manual additions. It does not rewrite historical costs.

Where original receipts are available, open **Suppliers → Supplier returns** on a previously received V4 purchase. Confirm the count still on hand and the original receipt date. The owner can associate the remaining units once, adjusting inventory value against opening equity. Unidentified stock retains the migration date. Pre-V5 orders lack exact lot provenance. Cancelling one creates a new lot at the order's recorded cost where available.

Use **Suppliers** for purchases. Enter an advance if paid. Receiving creates a separate lot and applies the advance. New orders reserve the oldest lots by receipt timestamp, then lot ID. Cancellation restores the original allocations. Delivery transfers their exact cost to cost of sales. Book a return against the specific received purchase, enter a reason and quantity, and confirm any cash recovered separately. Returns reduce the invoice balance first. Excess value becomes a supplier credit for that purchase. Recording a refund does not move money.

## Books and reports

All amounts use whole BDT. Bangladesh dates include both endpoints. Use the same From and Through filters across Overview and Accounting. The all-dates chart shows the latest 12 active periods. A custom range charts all selected periods. The current low-stock list and batch balances are live snapshots.

| View | What it measures |
| --- | --- |
| Overview | Current paid-and-delivered sales grouped by original order date. Estimated profit also subtracts delivered costs, shipping, damage and operating expenses. |
| Income statement | Delivery-date sales including delivery charges, sales returns and expenses by posting date. Unpaid COD deliveries create receivables. Earlier customer payments create deposits until delivery. |
| Balance sheet | Cumulative assets, liabilities and equity through the selected end date. Reserved units remain an asset until delivered. |
| Cash flow | Opening cash, operating, investing and financing movements, and closing cash. Equipment is investing. Loans and equity transactions are financing. |
| Trial balance | Cumulative net debit and credit balances for each account. |
| Journal | Dated debit and credit pairs with amounts and references. Owners can post adjustments. Reverse a mistake with the opposite pair and reference the original entry. |

The journal begins at migration. Older completed sales and expenses remain available in Overview. Migration carries forward known inventory, reservations, outstanding supplier liabilities, advances, customer deposits and delivered COD amounts due. Enter independently verified opening balances for cash, equipment, debt and other missing accounts. For example, debit Cash and credit Opening equity for existing positive cash. Reconcile against your records before relying on statements.

The books assume cash settlement when operating expenses and courier charges are entered. Use supplier receipts for purchased stock. Manual restocks and count corrections post against Stock adjustments. Do not post an expense twice. Review transactions, taxes and closing balances with your accountant. The app does not calculate statutory taxes, automate depreciation, close periods or reconcile bank feeds.

**Exports** — Choose a report and select CSV for that table or Excel for every sheet in the current view. Overview exports sales, orders, expenses, movement history and purchases. Purchases are selected by creation date and display their current balances. Accounting exports five financial tables. Batches exports the filtered live lots. The order export excludes delivery addresses and payment identifiers.

## Invoices and media

- **Orders → Invoice or Packing slip → Download** generates a PDF on demand from the stored order. Customers can download from the order confirmation, tracking view or account. Guest-key PDFs omit personal details. Delivery staff may download active packing slips only. A PDF displays the current payment state. A pending invoice is not a payment receipt.
- **Media** is for public catalog files only. Create a folder, select it, and upload up to 15 photos per batch, each at most 4 MB. The upload limit is 15 per minute. Each file is processed separately and failed files are listed. Select thumbnails to move files between folders. Choose images in the Inventory product editor. Folder moves preserve existing product image URLs.
