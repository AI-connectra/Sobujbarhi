# Verdant Root 5.0
 
**Roof garden upgrade** · See [SERVICES.md](SERVICES.md) for migration 005, team setup, booking, payments and limitations.

**Upgrading an existing store?** Read [the V5 cutover and operations guide](OPERATIONS.md) first. It covers opening stock, supplier reconciliation, journal entries, PDF invoices, exports and media.

A nursery storefront for Bangladesh, with a customer garden, recurring orders and a staff workspace. The project uses Next.js 16, React 19, TypeScript, Better Auth, PostgreSQL with Drizzle, Zod and Recharts. Fonts and the original nursery photographs are bundled.

## First run

Use Node 22.18 or newer and a dedicated PostgreSQL database. Node 24 was used during development. A Neon branch works well for staging.

1. Extract the project and open the folder containing `package.json`.
2. Install the locked dependencies and create the local environment file.

```sh
npm ci
cp .env.example .env.local
node -e "for(let i=0;i<2;i++)console.log(require('node:crypto').randomBytes(40).toString('hex'))"
```

3. Put your database connection string in `DATABASE_URL`. Use the two different random values for `BETTER_AUTH_SECRET` and `CRON_SECRET`. For local use, keep `BETTER_AUTH_URL=http://localhost:3000`. The browser origin must match it exactly. Keep all credentials server-side.
4. Initialize the database. This runs Better Auth migrations followed by the numbered shop migrations. No migration runs on storefront requests.

```sh
npm run db:init
```

5. Create the first owner before opening the store to public registration. Use a new email address. In Bash, the following prompts keep the password out of your command history.

```bash
read -r -p "New owner email " OWNER_EMAIL
read -rs -p "New owner password (14+ characters) " OWNER_PASSWORD
export OWNER_EMAIL OWNER_PASSWORD
npm run db:admin
unset OWNER_EMAIL OWNER_PASSWORD
npm run dev
```

Open [the local store](http://localhost:3000). Sign in through the person icon. **Admin** appears in the navigation for staff. On a small screen, open the menu. Public registration creates customers only. The old shared admin password is unused. There is no default password or owner in the archive.

## Upgrading from v3

1. Back up PostgreSQL, then test on a separate copy. Use the existing database schema and run `npm ci` and `npm run db:init`. Keep the existing owner. Follow the V5 migration and opening-balance steps in OPERATIONS.md.
2. Reconcile pending direct transfers in Orders. New orders use cash on delivery or hosted payment. Tell customers to stop sending funds to old wallet numbers. Confirm bKash and Nagad availability on the merchant account before advertising them. Follow [INTEGRATIONS.md](INTEGRATIONS.md).
3. Deploy the full build and retire older endpoints. Use HTTPS outside localhost. Rotate the authentication secret at cutover to invalidate old cookies, and require staff to sign back in. Current sessions use a rolling 12-hour lifetime. Changing a role invalidates that user's sessions.
4. Keep a copy of each guest key before upgrading. The new app clears legacy tracking keys from persistent browser storage. The current tab stores the latest key until the tab closes or the user signs out. Account tracking and payment resumption also require the buyer's login.

## Upgrading a v2 store

- Start on a backup or isolated branch. Stop the old deployment from accepting writes during the final cutover. Retire the old public order endpoints before reopening. If v2 contained real orders, review your access logs and data exposure separately.
- Point the script at the copied v2 database and run `npm run db:init`. Compare product counts, on-hand quantities, delivery settings, two or three order totals and customer records. Rerunning the numbered migrations is safe. Seed products are inserted only for a fresh, empty catalog on the first migration.
- Existing orders remain unassigned guest orders. Staff can recover their private tracking keys in Orders after confirming customer identity. Registration never links legacy orders by phone. A legacy mobile transaction stays unverified. Reconcile earlier receipts manually, including delivered COD orders. Historical orders lack purchase costs. Legacy cancellations do not retroactively change stock.
- Review all existing product claims, fertilizer directions, care intervals, images, prices, costs and contact details. For a new store, the six starter products, numbers and GREEN10 offer are examples. Configure the shop before accepting orders.
- Deploy the entire application together. For rollback, restore the backup into an isolated database and reconcile any later orders before switching traffic.

## Where to find each feature

| Location | What to do |
| --- | --- |
| Shop | Search, sort or filter by light, size, maintenance, stock and price. Select a product for its gallery, size choices, care, reviews and related products. The heart and bag persist on this device. |
| Combos | Choose one of the three curated packs or select exactly one plant and up to three non-plant items for 5% off. The cart and server share the same quote function. A preset combo is removed together. |
| Plant care | Match plants to a room, estimate fertilizer quantities and read seasonal notes. The calculator covers the three starter feeds. Confirm label directions before use. |
| My garden | Delivered plants appear for account orders. Use the month picker to view the next check for each task. The current month includes overdue checks. Add other plants, change the three reminder intervals and mark tasks done. Editing a schedule starts new intervals from today. |
| Account | Manage addresses, referral codes and reminders. Open an order for a printable invoice. Download a generated PDF or print from the browser. Delivered orders unlock reviews and damage claims. |
| Plant health | Submit a private photo to the nursery. The optional Plant.id analysis requires consent. A staff member reviews the case and posts an answer. |
| Subscriptions | Authorize recurring COD fertilizer orders every 14, 30 or 60 days. Set a maximum including delivery. A price above the limit or insufficient stock pauses the plan. The first order falls after one interval. Pausing and resuming restarts that interval. |
| Admin / Overview | Compare delivered, paid sales with estimated profit by day, week or month. Separate open unpaid orders, prepayments, delivered cash due and pending refunds. Check low stock and payments requiring review. |
| Admin / Inventory | Create or edit products, upload photos and select the cover. Give separate stock items the same variant group for size choices. Use the Pots or Tools category for accessories. Archiving preserves history. |
| Suppliers | Create suppliers and batch purchases. Record advances and subsequent payments. Receiving a purchase increases stock and sets the latest unit cost. Log damaged units as a negative adjustment. |
| Orders | Record payment verification, courier costs and tracking codes. Move orders through processing, shipped and delivered. Print invoices or packing slips. Check the payment record separately from fulfillment. |
| Customers | Identify repeat buyers by two or more paid deliveries, review account purchases, add private notes and manage staff. Verify a person's exact account ID with them before granting rights. Email verification and automated password recovery are not configured. |
| Inbox | Publish or hide verified reviews. Reply to plant cases. Approve or decline a damage claim, then record a replacement or a completed full refund. Check delivery notification history. |
| Campaigns | Add coupons or automatic flash sales with start and end dates in Bangladesh time. Active codes are public. A shopper receives the highest applicable coupon, automatic offer or member percentage after bundle savings. |
| Settings | Review integrations. The owner controls delivery fees and contact details. Server credentials enable hosted payments. |

## Staff access

| Role | Access |
| --- | --- |
| Customer | Own profile, purchases, claims, subscriptions, garden and cases |
| Delivery | Active shipment addresses, booking and fulfillment, packing slips |
| Inventory | Catalog, images, stock adjustments, supplier orders and receiving |
| HR | Staff directory, attendance, leave and cash salary records |
| Accountant | Financial reports, operating expenses and service receipts |
| Technician | Assigned visits, work reports and material usage |
| Coordinator | Customer scheduling, rescheduling and visit completion |
| Manager | Operations, payments, supplier balances, reporting, campaigns and case review |
| Owner | Manager permissions plus HR, staff assignment and store settings |

The owner creates staff by assigning a role to a registered account under Customers. Change the role to Customer to remove staff access. Recheck role changes in a new session. Staff access is enforced on API requests.

## Pricing, points and financial controls

- All amounts are whole BDT. A private tracking key grants a limited order view. Guests should store it privately. Signed-in customers can also retrieve orders from their account. The latest tracking key is kept in tab session storage. Clear site data when using a shared computer.
- The app checks stock and totals again inside a transaction. Cart items have no stock hold until order placement. Pending cancellations restore inventory and redeemed points once. A booked shipment requires coordination with the courier.
- Customers earn one point per ৳50 of delivered, collected value. Both parties earn 50 points after the invited account's first paid delivery. A balance of 150 gives 2% off and 500 gives 5% off. Each redeemed point is ৳1, limited to 20% after other discounts. A full claim refund reverses ordinary earned points and restores redeemed points. Referral bonuses remain.
- Delivered revenue includes delivery fees. Estimated profit deducts delivered product costs, recorded shipping charges, damage and operating expenses. Periods use order creation dates for sales, with later changes reflected in that period. New orders use FIFO costs from their assigned lots. Initial costs are zero until entered. Avoid double counting stock costs as operating expenses.
- Money transfers, courier charges, cash collection, supplier payments and refunds must be checked against external receipts. Recording a refund or supplier payment in the desk does not move money. Record replacement inventory manually. The separate Accounting tab uses double-entry postings. Tax calculations and regulatory filings are outside the application.

## Deployment

Use the project root on Vercel or another Node host with PostgreSQL connectivity. Set the real HTTPS origin in `BETTER_AUTH_URL` and keep server environment values out of client bundles. For Neon, use a direct connection for migrations and a pooled connection for the running site. Apply migrations before serving traffic. Use separate secrets, databases and credentials for staging and production.

```sh
npm run check
npm test
npm run build
npm start
```

The included `vercel.json` requests a job every ten minutes. Check your hosting plan's schedule limits. If needed, remove the Vercel schedule and use an external scheduler with the same protected endpoint. Configure it before enabling subscriptions, online checkout or SMS. See [INTEGRATIONS.md](INTEGRATIONS.md) for provider setup and launch checks.

## Testing

Use a disposable, seeded database for browser tests. They create accounts and place real database orders. Leave live provider credentials unset. Start the production server on localhost port 3000 and run the following in another terminal.

```sh
npx playwright install chromium
npm run test:e2e
```

Set `E2E_OWNER_EMAIL` and `E2E_OWNER_PASSWORD` to the disposable owner's credentials to include staff and order lifecycle tests. The tests expect the starter catalog, stock and delivery fees. The suite covers independent customer sessions, pricing, order privacy, duplicate submissions, stock contention, fulfillment, reviews and claims. The source includes no working test credentials.

The optional database suite creates orders and runs the scheduler. Only enable it with a disposable, freshly seeded database on localhost, exported DATABASE_URL, BETTER_AUTH_URL and BETTER_AUTH_SECRET, and no real service keys. Run `VR_DISPOSABLE_DB=yes npm test` in Bash. It simulates provider responses for valid, mismatched, repeated, high-risk and late transactions. It also checks concurrent subscription and reminder jobs. Browser tests may wait a minute for the registration rate limit.

## Project map

- `app` contains server-rendered pages, product metadata, sitemap, PWA manifest and API routes.
- `components` contains storefront, bag, member and administration views.
- `lib/shop.ts` holds shared pricing and state rules. Server modules handle authentication, order transactions, customer and staff actions, external services and scheduled work.
- `db/migrations` contains the original schema and additive migrations. `scripts` handles setup and owner creation.
- `public` holds the original nursery photos, app icons and an offline fallback. Checkout and account functions require a connection.
- `tests` and `e2e` contain Vitest and Playwright suites.

