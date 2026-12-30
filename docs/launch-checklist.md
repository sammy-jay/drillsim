# Launch checklist

Work through this before taking the first payment, and again after any change of host or domain.
Run `npm run check:prod` on the production environment: it checks most of the settings below without printing any secret.

## 1. Domain and email deliverability

Email (sign-up confirmation, password reset, receipts of deletion, contact-form messages) is sent through Resend.

1. Buy the domain and point it at the host.
2. In Resend, add the domain. Use a subdomain for sending, such as `mail.yourdomain.com`, so your main domain's reputation is kept separate.
3. Add the DNS records Resend shows you, at your DNS provider:
   - **SPF**: a `TXT` record that authorises Resend to send for the domain. If the domain already has an SPF record (for example for Google Workspace), merge the two into **one** record. Two SPF records break both.
   - **DKIM**: the `TXT` or `CNAME` records Resend gives you. They sign every email.
   - **MX** for the sending subdomain, if Resend asks for it (it handles bounces).
4. Add a **DMARC** record at `_dmarc.yourdomain.com`:
   - Start with `v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com` and leave it for two to four weeks. The reports show who is sending as your domain.
   - When only Resend and your own mailbox appear, tighten it to `p=quarantine`, then later to `p=reject`.
5. Wait for Resend to show the domain as verified.
6. Set the production environment:
   - `RESEND_API_KEY`
   - `EMAIL_FROM`, e.g. `DrillSim <no-reply@mail.yourdomain.com>`
   - `CONTACT_EMAIL`, a mailbox someone reads every working day
7. Test the emails:
   - Sign up with a Gmail address and with an Outlook address, and check that the email arrives in the **inbox**, not spam.
   - In Gmail, open the email and use "Show original": SPF, DKIM and DMARC should all say `PASS`.
   - Send a password reset and a contact-form message the same way.

## 2. Production settings

| Setting | What to set |
|---|---|
| `APP_URL` | `https://yourdomain.com`, with no trailing slash. It is used in emails, payment returns and certificate links. Set it **before** `npm run build`: the HTTPS security headers (HSTS) are fixed at build time. |
| `SESSION_SECRET` | A new random value of 48 characters or more. Generate it with `openssl rand -base64 48`. Never reuse the development one. Changing it signs everyone out. |
| `MONGODB_URI` | The production cluster, with a database user that only has access to this database. |
| `PAYWALL_ENABLED` | Set it to `true` when Pro should be required. Until then, everything is free to everyone. |
| `COMPANY_LEGAL_NAME`, `COMPANY_ADDRESS` | The registered company name and address. They are shown in the terms and privacy policy. |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | Optional. Your domain as added in Plausible, for privacy-friendly analytics with no cookie banner. |
| `ADMIN_EMAILS` | Your own address (comma-separate several). These accounts can open the admin dashboard at `/admin` once the address is confirmed in the app. |
| `DEV_COUNTRY` | Leave it unset in production. |

Also:

- Read the terms, privacy policy and refund policy with a lawyer. Then update `LEGAL_UPDATED` in [src/lib/site/company.ts](../src/lib/site/company.ts).
- If you use Plausible, add a line about it to the privacy policy.

## 3. Payments

### Stripe (US dollars)

1. Check that Stripe supports a business in your country. **It does not onboard Nigerian businesses directly.** The options are:
   - a company registered in a supported country, for example through Stripe Atlas (US) or a UK company;
   - a different provider for international cards.
2. Switch the dashboard to live mode, then create the Pro product with monthly and yearly prices.
   - Set `STRIPE_SECRET_KEY` to the `sk_live_…` key.
   - Set `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`.
3. Add the webhook `https://yourdomain.com/api/webhooks/stripe` with the events listed in the README, then set `STRIPE_WEBHOOK_SECRET`.
4. Turn on the Customer Portal (cancel, update the card, see invoices).

### Paystack (naira)

1. Complete the business verification and switch to live keys.
   - Set `PAYSTACK_SECRET_KEY` to the `sk_live_…` key.
   - Set `PAYSTACK_PLAN_PRO_MONTHLY` and `PAYSTACK_PLAN_PRO_YEARLY` to the live plan codes.
2. Set the webhook URL to `https://yourdomain.com/api/webhooks/paystack`.

### Live test, with your own card

Do this for each provider:

1. Buy Pro monthly. Check that Pro turns on straight away and that the receipt arrives.
2. Open "Manage billing" and cancel. Check that Pro stays on until the end of the period.
3. Refund the payment from the provider's dashboard, following the steps in the refund policy. Then check:
   - the refund appears on your statement;
   - the subscription is cancelled;
   - the account drops to Free at the end of the period.
4. Delete the test account from the Account page. Check that the subscription is cancelled at the provider.

## 4. Team licences

- Sell them by invoice (bank transfer or purchase order) at the prices in [src/lib/billing/plans.ts](../src/lib/billing/plans.ts). Those prices are suggestions: change them there, and the pricing page, the calculator, the contact page and the one-pager all follow.
- Once the payment arrives, grant the licence on the workspace's page in the admin dashboard (`/admin/workspaces`): seats, end date and the invoice reference. `npm run licence -- grant <workspace-id> <seats> <YYYY-MM-DD> [invoice reference]` does the same from a terminal, and `npm run licence -- list` shows the current ones.
- Keep a record of each invoice, its seats and its end date. Put a reminder 30 days before each renewal.

## 5. Backups

- **MongoDB Atlas**: on a paid tier (M10 or above), turn on Cloud Backup with point-in-time restore. Keep daily snapshots for at least 7 days and weekly ones for 4 weeks. The free M0 tier has no backups, so do not launch on it.
- **Other hosting**: run a nightly `mongodump --uri "$MONGODB_URI" --gzip --archive=drillsim-$(date +%F).gz` and copy the file off the server, for example to object storage with a 30-day lifecycle.
- **Restore test**: restore one backup into a scratch database before launch, and again every quarter. A backup that has never been restored is not a backup.

## 6. Monitoring

- **Uptime**: add a monitor in UptimeRobot, Better Stack or similar.
  - Check `https://yourdomain.com/api/health` every 1 to 5 minutes, with email or SMS alerts.
  - It returns 200 when the site and the database are up, and 503 when the database is not reachable.
- **Errors**: server errors and errors from visitors' browsers are logged in the database. Repeats are counted on one entry.
  - Read them on `/admin/errors`, or with `npm run errors` for the last 7 days (`npm run errors 30 --stack` for 30 days with stack traces).
  - Look at them daily for the first two weeks, then weekly.
- **Analytics**: Plausible, if it is configured. Watch where visitors drop off between the landing page, registration, the first lesson and checkout.

## 7. Before every release

```
npm test                 # unit tests: content structure, scoring, exports, billing maths
npm run test:e2e         # browser tests (needs E2E_MONGODB_URI, a database the tests may wipe)
npm run lint
npm run build
npm run check:prod       # on the production environment
npm audit --omit=dev
```

## 8. Support plan

The support address is `CONTACT_EMAIL`. Contact-form messages are also saved, and appear on `/admin/messages` where you mark them handled.

Most requests below can be handled from the admin dashboard (`/admin`). Every change made there is recorded on `/admin/audit`.

| | Target |
|---|---|
| First reply, individual customers | 1 working day |
| First reply, team-licence customers | 4 working hours |
| Site down or nobody can log in | Look at it as soon as the uptime alert arrives |
| Payment problems | 1 working day: check the provider's dashboard before replying |

### Common requests

- **"I didn't get the confirmation or reset email."**
  1. Ask them to check spam.
  2. Look at the Resend logs for that address.
  3. They can send the confirmation again from the banner in the app, or you can resend it (or mark the address confirmed) from their page in `/admin/users`.
  4. For a reset, "Send password reset link" on their admin page. If email isn't working, it shows the link for you to pass on.
- **"Please refund me."** Follow the refund policy, refund from the provider's dashboard, and reply with the date the refund was made.
- **"Delete my account / my data."**
  - They can do it themselves on the Account page.
  - If they can't log in, confirm that the request comes from the account's email address, then delete it from their page in `/admin/users`.
  - Reply within 30 days at most.
- **"My certificate shows the wrong name."** They change the name on the Account page, open Certificates again, and the certificate updates. Its ID stays the same.
- **"Add seats / move a seat to a new starter."**
  - Seats go by the order people joined the workspace. Removing someone frees their seat.
  - For extra seats, invoice the difference, then update the seat count on the workspace's admin page.
- **"The workspace owner has left the company."** On the workspace's admin page, make another member the owner. The old owner stays on as an admin, and you can then remove them.
- **Abuse, chargebacks or a shared login.** Suspend the account from its admin page, with a reason. It is signed out at once and can't sign in or reset its password until you restore it.
- **Pilot or reviewer access.** Grant complimentary Pro with an end date from the person's admin page. It ends on its own.
- **Content error reported.** Thank them, check it with the reviewer, fix it, and note it in the review sheet (`npm run content:review`).

Keep a short log of each request (date, topic, time to first reply). It shows which help pages or product fixes are worth making.
