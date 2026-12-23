# Provider configuration and launch checks

Start with a separate database, no live credentials, and HTTPS for callbacks. The connection indicators in Admin / Settings report configuration presence. A successful provider test still needs to be performed with your accounts.

## Payments

**Cash on delivery** works without external keys. Confirm delivery, match the amount against the collection record, then mark it collected. A pending order is excluded from collected sales.

**bKash and Nagad** are available only when enabled on the hosted merchant account. New checkout requests cannot submit a wallet transaction ID to authorize a purchase. Historic direct transfers remain in the order desk for staff reconciliation. Check the sender, reference and amount in the merchant ledger before recording a historic payment.

**Hosted online payments** use [SSLCOMMERZ](https://developer.sslcommerz.com/doc/v4/). The channels offered at checkout depend on the merchant account. Confirm wallet availability with the provider. The app does not directly query either wallet's ledger.

1. Set `SSLCOMMERZ_ID` and `SSLCOMMERZ_PASSWORD` for the sandbox. Set `SSLCOMMERZ_MODE=sandbox` and use a public HTTPS staging origin.
2. In the merchant panel, configure the IPN listener as `https://your-domain.example/api/payment?ipn=1`. Allow POST callbacks to `/api/payment`. The app requests a gateway session after creating the order.
3. Test payment success, failure, cancellation, duplicate IPN, delayed confirmation and mismatched amounts. Check the dashboard after the browser returns. Submitted order data alone never authorizes settlement. The server calls the validation endpoint and checks order ID, amount, currency, status and bank reference. A late payment or a risk level other than an explicit zero goes to Review. Staff must check the merchant record before releasing a flagged order.
4. Sandbox transactions appear as Test and cannot be fulfilled. Pending unpaid online reservations and test orders expire on the scheduled run after two hours. Verify release of stock. Reconcile any late receipt with the merchant before issuing a refund.
5. Switch to live credentials and `SSLCOMMERZ_MODE=live` only after verifying the live account and callback settings. Do not reuse a sandbox database for production.

## Bookings and messages

- **Steadfast** uses `STEADFAST_KEY` and `STEADFAST_SECRET`. Booking is an explicit action on a processing order. Confirm the shipping address and COD amount first. If the request times out, check the courier dashboard for the invoice before retrying. Attach an existing tracking code when required. Sync looks up the invoice and displays the reported courier status. Staff confirm shop fulfillment separately. Manual tracking works without keys.
- **Twilio SMS** uses `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and an SMS-capable `TWILIO_FROM`. Confirm that your sender is enabled for Bangladesh. Customers opt into order texts at checkout and scheduled care texts in Profile. Test using a number you control. Submitted means the provider accepted the request. Review failed or interrupted deliveries with the provider. The customer inbox remains available without SMS.
- **WhatsApp** uses the shop number in international digits, beginning with 880. The customer opens the chat and decides whether to send the message. This feature requires no automated messaging credential.
- **Plant.id** uses `PLANT_ID_KEY` for consented health assessments. Review [Kindwise's handbook](https://www.kindwise.com/handbook), account limits and terms before enabling this service. Only the selected photo is sent for automated assessment. Inform customers about the provider's data handling. Human review remains available without an API key.
- **Product media** uses PostgreSQL by default. To offload future public catalog uploads, connect a public Vercel Blob store and set `BLOB_READ_WRITE_TOKEN`. Private plant and claim photos remain in PostgreSQL. A review photo becomes public only after moderation. Accepted uploads are PNG, JPEG or WebP up to 4 MB and 32 megapixels. The server resizes and re-encodes them. Plan storage quotas and a cleanup policy for unused uploads.

## Scheduled processing

Run an HTTPS GET against `/api/cron` with the header `Authorization: Bearer <CRON_SECRET>`. Vercel Cron can use the configured secret. For another scheduler, keep it in the scheduler's secret store. Use a fresh, high-entropy value for each environment.

The job expires pending online reservations, adds due reminders to customer inboxes, creates due COD subscription orders, drains up to ten queued SMS messages per run and clears expired rate counters. Check scheduler logs and the staff inbox. Subscription orders are binding orders in the store. Only enable automation after testing consent, stock, pricing limits and pause/resume behavior with sample data.

## Before accepting orders

- Check the old deployment and its public API routes are retired. Confirm a signed-out user receives no order list, customer contact data, private images or staff content.
- Test the account registration flow, verify staff identities out of band and grant only the necessary role. Use unique owner credentials, HTTPS, trusted proxy headers, edge rate limits, log redaction and backups. Configure a verified account-recovery process for your business.
- Set real contact numbers, delivery-zone definitions, product variants, stock, cost prices, merchant configuration and discounts. Check courier coverage and the payout destination with the owner. Review the business's payment, privacy, return and delivery policies before launch.
- Try a complete checkout, cancellation, delivery, receipt, refund, claim and a photo-based support request. Review the invoice print preview. Ensure private tracking codes are sent only to the correct buyer. Confirm the currency and stock values against your records.
- For larger order volumes, add pagination to staff lists, move heavy scheduled work to a queue, cap media retention and monitor provider errors. The included screens target one small nursery. The staff desk and system-level messages are in English. Core customer controls and starter product descriptions support English and Bangla. New catalog translations are entered by staff.

