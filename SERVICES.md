# Sobujbarhi | Roof garden operations

## Upgrade an existing store

1. Back up PostgreSQL and restore a copy for testing. Keep credentials outside the ZIP. Follow README.md for Node, database and environment configuration. Keep the existing owner.
2. Run `npm ci` and `npm run db:init` on the test copy. Migration 005 adds visits, workdays and payroll. It leaves existing retail orders, accounts, garden reminders and subscriptions intact. No past service contracts are inferred.
3. Run `npm run check`, `npm test`, `npm run build` and `npm start`. Verify the example below with test users. Use the optional database tests in README.md only against an empty, freshly initialized, disposable local database.
4. Pause writes, back up production again, apply the same migrations and deploy the tested build together. Check staff access and balances before reopening. If rollback is needed, restore the matched application and backup together and reconcile subsequent transactions.

## First booking

1. Have staff and customers register. In **Admin → Customers**, the owner verifies each staff account and assigns one role. Staff sign back in after role changes. Assign at least one Technician. Reassign or close outstanding work before removing a technician.
2. In **Admin → Services → Schedule a service**, choose a registered customer or enter an offline name and mobile number. Offline jobs remain staff-only. Search by mobile number to see repeated offline business. An account link cannot be added retroactively in this version.
3. For example, enter Roof garden maintenance, the address, a technician, 09:00, 90 minutes, ৳1,500 per visit, 6 visits and Monthly. This creates six appointments worth ৳9,000 if all six are completed. The customer can see them under **Account → Services**. Use a separate booking for installation or another service at the same address.
4. Each visit is independent. Filter by Today, Overdue or Next 7 days. Search by name, phone, service, technician or visit ID. Use Clear filters for full history. Refresh before dispatch. A scheduling conflict or absence on any date blocks the whole series. Monthly visits use the original day or the last available day of a shorter month.
5. After the visit, enter a customer-visible report and add materials in whole inventory units. Completion consumes FIFO lots and charges cost of sales. A stock shortage rolls back the entire completion. Record unused items by leaving them off the form. Do not enter a second inventory adjustment.
6. Completion recognizes the fee as service income and a receivable. Under **Services → Unpaid**, recording ৳500 cash leaves ৳1,000 due. The remaining balance can be recorded later. Use **Accounting** for combined results. Overview remains a retail estimate. Visit IDs connect journal entries and batch movements. Do not double-post receipts or payroll in Expenses.
7. Under **HR**, record attendance or leave and review by month. Reassign scheduled jobs before entering leave. Re-enter a date to update attendance. Salary records represent cash already paid, one per worker per month. The journal records the expense on the entry date.

## Access and limits

The owner controls roles. Managers run operations and can see accounting, including salary journal postings. HR and Owner maintain the staff register, attendance and pay history. Accountants see financial reports, service balances and receipts and can enter expenses. Coordinators schedule and close visits. Technicians see assigned visits and material availability without visit prices. Inventory and Delivery retain their existing duties.

Times use Dhaka local time. Staff can book up to 52 visits per series. A visit has one technician and cannot cross midnight. Rescheduling and cancellation apply to one visit. Linked accounts receive inbox updates. No automatic SMS reminders, travel time, online service payment, service PDF invoices, refunds, tax calculations or payroll deductions are included. Confirm quantities and payments before saving. A manual journal correction alone does not update visit balances or payroll records.

## Selling products and taking service requests

Use **Admin → Inventory** to add products. The six departments cover 35 categories. Each pack size, variety or model can have its own SKU, stock, photograph, unit cost and selling price. Give variants the same group name to link them on the product page. SKU is a searchable label, so check uniqueness yourself. Select N/A for plant-specific attributes on equipment. Replace the default photo with the correct product image before saving.

- Sell seeds by packet, with variety and seed count in Specifications. Use the description for storage or supplier information.
- List saplings individually by variety, height and pot size. Use the stock count for sellable units.
- Use Plant protection for plant treatments, traps and nets. Check applicable product approvals and label requirements before offering treatments. This software does not verify approvals or track expiry automatically.
- Sell pots, grow bags, tools, irrigation parts, stands and garden structures individually. Quote installation work separately. Avoid charging again for supplies included in a service price.

The starter store retains its original sample catalog. New departments remain empty until you list stock. Review all sample items before going live.

Customers choose **Garden services** and sign in. They submit an address, phone, preferred date, approximate area and job description. In **Admin → Services → Service requests**, a coordinator, manager or owner can quote one visit or decline with a reason. Explain included materials, labor, exclusions and any site survey in the response. Use a zero price for a free visit. The customer accepts or withdraws in **Account → Services**. Refresh the staff view, then assign a technician and time to the accepted quote. A failed booking keeps the accepted quote available. A booked request records conversion, while each visit shows its own current status.

For a multi-stage installation, quote a survey first and agree subsequent work separately. Use Schedule a service for recurring maintenance. The request form does not approve structural changes or calculate roof capacity. Arrange appropriate site assessments before committing to installation. Online chat, automatic project estimates and installment contracts are outside this release.
