# DrillSim — Drilling Engineering Simulation Suite

Interactive drilling-engineering simulations and design tools built with Next.js 16, React 19, TypeScript and Tailwind CSS v4. Everything runs in the browser in oilfield units (ft, ppg, psi, gpm, bbl) — hover or focus any unit symbol to see what it means and how it converts.

## Modules

| Route | Module | Highlights |
| --- | --- | --- |
| `/` | Landing page | Public marketing page with features, learning paths, regional pricing and FAQ; `/pricing` has the full plan comparison |
| `/login`, `/register` | Accounts | Email + password sign-up and log-in; every app route requires an account |
| `/dashboard` | Dashboard | Module overview shown after signing in |
| `/account`, `/billing` | Account & billing | Profile, password, sign out everywhere; Pro checkout and billing management |
| `/learn` | Learning Center | 8 learning paths, 23 courses and 94 illustrated lessons — from the oil & gas value chain to killing a well — with worked examples, inline checks, lesson quizzes (incl. calculations), course exams, a 139-term glossary, spaced-repetition flashcards, XP levels, badges and printable path certificates. Progress is saved to the signed-in account |
| `/field` | Field Life 3D | A live 3D campaign from seismic survey to the end of production, onshore (land rig + EPF), on the shelf (jack-up + FPSO) or in deepwater (semi-sub + subsea tree + FPSO). Up to four wells from one cellar: vertical, horizontal, deviated and a water injector, with the rig skidding between slots. Downhole problems with real ways out: washouts, twist-offs, junk, pack-offs and differential sticking, solved with jars, overshot, washover, magnet, junk basket, mills, freeing pills, or a plug-back or cased-hole window sidetrack, weighed against the economic fishing limit. A trainer throws any of them at you on demand. Analog driller's gauges, a scrolling rig recorder and a true-scale well path. Mud log with d-exponent and gas, kill sheet, MSE, lag and flow-out readouts, IPR/VLP nodal chart, live process flow diagram with flaring and CO₂. Procedural sound, weather with waiting-on-weather downtime, draggable and minimisable panels, photo mode and screenshots. Campaigns auto-save to the account and can be resumed |
| `/simulator` | Live Rig Simulator | Real-time drilling with WOB/RPM/flow/MW controls, Bourgoyne-Young ROP, bit wear, auto connections, lag-tracked gas, kicks, losses, shut-in and an automated Wait & Weight kill, d-exponent mud log, three scenarios |
| `/well-control` | Well Control & Kill Sheet | KMW, ICP/FCP, MAASP, influx type, step-down schedule, single-bubble Boyle's-law kill simulation comparing Wait & Weight vs Driller's |
| `/hydraulics` | Drilling Hydraulics | API RP 13D power-law losses, bit hydraulics (TFA, HSI, jet velocity, impact), ECD, flow sweep, nozzle optimization |
| `/trajectory` | Well Trajectory | J / S / horizontal planners, minimum-curvature surveys, editable survey table, orbitable 3D view, section/plan/DLS |
| `/well-plot` | Well Plotter | Enter or paste MD / Inc / Azi (+ optional TVD, VSec, N/S, E/W) to draw a true-scale well diagram with casing, formation tops and targets; plan, 3D, inclination and DLS views; QC of entered values against minimum curvature; CSV export |
| `/torque-drag` | Torque & Drag | Johancsik soft-string model, broomstick plot, axial force & torque profiles, sinusoidal/helical buckling |
| `/casing` | Casing Design | Burst / collapse / tension load lines, design factors, API biaxial collapse, grade screening |
| `/pore-pressure` | Pore Pressure & Frac Gradient | Synthetic sonic log, Eaton pore pressure and fracture gradient, mud window, bottom-up casing seats |
| `/cementing` | Cementing | Lead/tail volumes, sacks, mix water, displacement, animated job with U-tube pressure |
| `/reports` | Daily Drilling Reports | Three annotated example DDRs from a training well (drilling, casing & cement, kick & kill), a section-by-section reading guide, writing rules, abbreviations, IADC codes and dull grading, plus a guided editor that saves your own reports in the browser and prints to PDF |
| `/volumes` | Volumes & Capacities | Pump output, string/annular volumes, strokes & lag, AV, trip-tank fill, slug design |
| `/drillstring` | Drill String & BHA | Buoyancy, BHA length, neutral point, MOP, tension profile |
| `/rop` | ROP Optimizer | Bourgoyne-Young model, bit-wear economics, WOB × RPM cost-per-foot map, MSE |
| `/toolbox` | Toolbox | Oilfield ↔ SI unit converter and searchable formula reference |

## Getting started

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build
npm run lint
```

## Project layout

```
src/
  app/
    (marketing)/       landing page and pricing
    (auth)/            login and register
    (app)/             signed-in app: dashboard, modules, learning, account, billing
    actions/           server actions (auth, account, billing)
    api/               user-data sync, checkout returns, Stripe and Paystack webhooks
  proxy.ts             optimistic route protection
  components/
    charts/            XYChart (crosshair, table view, depth mode), Gauge, Heatmap, Trajectory3D
    modules/           one client component per engineering module
    sim/               live simulator UI, store and formation column
    field/             Field Life HUD and panels; engine/ holds the three.js world, rigs, facilities, traffic and the Web Audio soundscape
    shell/             sidebar, mobile nav, theme toggle
    ui/                panels, fields, stats, tables
  lib/
    auth/              sessions, password hashing, data access layer
    billing/           plans, Stripe, Paystack, paywall
    calc/              pure engineering calculations (hydraulics, well control, casing, …)
    learn/             curriculum content (content/*.ts), catalog, glossary and progress model
    sim/               rig simulator engine and scenarios
    field/             Field Life campaign model (geology, tasks, drilling and production physics) and its save format
```

The calculation libraries in `src/lib/calc` are framework-free TypeScript and can be reused or tested on their own.

## Accounts, progress and payments

Copy `.env.example` to `.env.local` and fill it in. Every variable is described there.

**Accounts.** Accounts need `MONGODB_URI` and `SESSION_SECRET` (32+ characters).
- Passwords are hashed with scrypt.
- The session is a signed, HTTP-only cookie lasting 30 days.
- `src/proxy.ts` sends signed-out visitors to `/login`. Every page, action and route that needs the user re-checks the session through the data access layer (`src/lib/auth/dal.ts`).
- Changing the password, or choosing "sign out of all devices", ends every other session.

**Saved progress.** The app still works from browser storage, so it is instant and works offline. `UserDataSync` copies that data to and from the account (`/api/user-data`). It covers:
- lesson progress, quiz and exam scores, and flashcards (merged across devices, so nothing is lost)
- saved drilling reports, Well Plotter data and the Field Life campaign with personal bests (the latest change wins)

If someone else signs in on the same browser, the previous account's local data is cleared first.

**Payments.** The provider depends on the visitor's country:
- **Nigeria** pays in naira through **Paystack**.
- **Everyone else** pays in US dollars through **Stripe**.

The country comes from the host's geo header (`x-vercel-ip-country`, `cf-ipcountry` or `cloudfront-viewer-country`). If there is none, the country on the user's profile is used. Locally, set `DEV_COUNTRY=NG` to test Paystack.

Display prices live in `src/lib/billing/plans.ts` and must match the provider dashboards.

To set up Stripe:
1. Create a "Pro" product with a monthly and a yearly recurring price in USD.
2. Set `STRIPE_PRICE_PRO_MONTHLY` and `STRIPE_PRICE_PRO_YEARLY`.
3. Enable the Customer Portal.
4. Add a webhook to `/api/webhooks/stripe` for these events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid` and `invoice.payment_failed`.
5. For local testing, run `stripe listen --forward-to localhost:3000/api/webhooks/stripe`.

To set up Paystack:
1. Create monthly and annual NGN plans.
2. Set `PAYSTACK_PLAN_PRO_MONTHLY` and `PAYSTACK_PLAN_PRO_YEARLY`.
3. Set the webhook URL to `/api/webhooks/paystack`.

Both checkouts also confirm the payment on return, so Pro turns on straight away even if the webhook arrives late.

**Paywall.** The paywall is off by default, so everything is free. Set `PAYWALL_ENABLED=true` and rebuild to require Pro for:
- Intermediate and Advanced lessons
- course exams
- certificates

The gate is server-side page gating. Course content is still bundled for the client, so move lesson bodies behind a server fetch before relying on it to protect paid content.

## Disclaimer

DrillSim is an educational tool. Models are simplified and catalog data is representative; verify against company standards and manufacturer data before any operational use.
