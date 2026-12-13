# Public launch runbook

This runbook defines the evidence required before LockStock can accept public
self-service payments. Complete every item for the exact release commit and
store the evidence with the release record.

> **Warning:** This runbook is a release procedure, not evidence that the
> production services are configured. Keep public paid onboarding disabled
> until the release owner records a passing result for every required item.

## Legal and customer communication

You must publish approved final text at `/privacy` and `/terms` before launch.
Replace every unresolved item in `docs/privacy-policy.md` and
`docs/terms-of-service.md` with the actual legal entity, SIREN or SIRET,
registered address, contacts, effective date, data processors, retention
periods, cookie choices, taxes, refund policy, and support commitments.

The footer on the landing, pricing, about, and contact pages links to these
routes. The security reporting route is `/security`; it directs reporters to
the contact form without claiming a security certification or an unpublished
response commitment. Verify the links in both English and French before
release.

## Production configuration

Configure and verify the following production settings before accepting a
payment:

- Deploy the release commit to the production domain with HTTPS enabled.
- Set `APP_URL` to the canonical HTTPS origin. Never use a preview URL.
- Configure Supabase production URL, publishable key, service-role key, and
  the production `/payment` redirect allow-list entry.
- Verify the Resend API key, sender domain, and `EMAIL_FROM` identity with a
  real invitation email.
- Configure all six live `STRIPE_PRICE_*` values, `STRIPE_SECRET_KEY`,
  `STRIPE_WEBHOOK_SECRET`, and `STRIPE_PORTAL_CONFIGURATION_ID`.
- Configure Stripe Tax registrations and the Customer Portal according to
  `docs/billing-setup.md`.
- Create the signed production webhook at
  `https://YOUR_DOMAIN/api/billing/webhook` and subscribe it to every event
  listed in `docs/billing-setup.md`.
- Set `OBSERVABILITY_ENDPOINT` to the Better Stack Telemetry source URL and
  store `OBSERVABILITY_BEARER_TOKEN` as a sensitive Vercel environment variable.
  The authenticated transport sends a fixed error label, a correlation ID,
  the route template, the HTTP method, and the route type.

> **Warning:** The service-role key and Stripe secrets must never use a
> `NEXT_PUBLIC_` variable or appear in browser code.

## Release verification

Run the following checks from the exact release commit before deployment. They
verify application behavior, generated database types, and database access
control against a disposable local Supabase project.

```powershell
npm.cmd run audit:prod
npm.cmd run verify
npm.cmd run test:db
npm.cmd run db:types:check
```

After production deployment, use a real Stripe test customer to verify these
customer-visible flows in sequence:

1. Sign up, confirm email, and create a workspace.
2. Start a trial, then verify its Starter entitlement and end date.
3. Complete monthly and annual checkout.
4. Upgrade, schedule a downgrade, cancel, and reactivate a subscription.
5. Trigger a failed renewal and verify the seven-day grace period followed by
   read-only access.
6. Replay a Stripe webhook and verify that billing state changes only once.
7. Send and accept an invitation, then confirm that another workspace remains
   inaccessible.
8. Submit the contact form and verify delivery plus a 429 response after the
   configured rate limit.

## Durable public rate limits

The database-backed limiter applies the following shared limits across all
application instances. It hashes the combined client IP and account subject
before storing it and fails closed with `503` if the durable store is not
available.

| Endpoint | Scope | Limit | Window | Exhaustion response |
| --- | --- | ---: | --- | --- |
| Contact form | `contact` | 5 requests | 15 minutes | `429` and `Retry-After` |
| Checkout session | `billing_checkout` | 10 requests | 15 minutes | `429` and `Retry-After` |
| Start trial | `billing_trial` | 3 requests | 24 hours | `429` and `Retry-After` |

The `consume_public_rate_limit` database function is a `SECURITY DEFINER`
function. Only `service_role` can execute it. Do not grant it to `anon`,
`authenticated`, or `PUBLIC`.

## Operations and recovery

Assign a named owner and an escalation backup for support, billing
reconciliation, backups, incidents, and releases. Record their contacts in
the approved legal and support material.

Before launch, configure uptime monitoring for `/api/health`, server-error
alerts through `OBSERVABILITY_ENDPOINT`, and alert routing to the on-call
owner. Perform and record one restore drill using the production backup method.
The drill must restore a non-production copy, confirm tenant isolation, and
document the recovery time and data-loss window.

### Alert and incident workflow

Use this workflow when Better Stack sends an alert or a customer reports a
problem. Keep the primary and backup contacts available to the release owner
and route uptime and server-error alerts to the people assigned to respond.

#### Monitoring signals

Start with the signal that matches the symptom. Each check covers a specific
part of the service.

| Signal | What to check | Where to look |
| --- | --- | --- |
| Uptime alert | `/api/health` expects HTTP 200 every three minutes. A passing result confirms application liveness. Check sign-in, database access, stock writes, and billing separately. | [Better Stack uptime monitor](https://incidents.betterstack.com/team/t653449/monitors/5413928) · [Production health endpoint](https://lockstockapp.com/api/health) |
| Server-error alert | Better Stack receives unhandled Next.js server errors. Use the event time, route template, and correlation ID to find the corresponding Vercel logs. Investigate customer reports of handled errors even when Better Stack has no alert. | [Better Stack incidents](https://incidents.betterstack.com/team/t653449/incidents) · [LockStock in Vercel](https://vercel.com/rusdevelopers-projects/lockstock) |
| Backup freshness | The Windows task **LockStock database backup** runs at 03:17 Paris time. It signals Better Stack after GitHub accepts the encrypted archive. Better Stack emails the team if the next daily signal is more than two hours late. Compare the latest release with the last heartbeat. If the archive is missing, check the task result, Docker Desktop, and the Supabase and GitHub CLI sessions. After fixing the failure, run the task again and verify the new release and heartbeat. | [Backup heartbeat](https://incidents.betterstack.com/team/t653449/heartbeats/565536) · [Encrypted backup releases](https://github.com/rusdeveloper/lockstock-backups/releases) |

#### First 10 minutes

Acknowledge and assess the incident before making production changes.

1. Select **Acknowledge** in Better Stack. Create an incident manually if a
   customer report was the first signal. Record the first-observed time with
   its time zone, the symptom, known impact, the available correlation ID, and
   who's responding. Contact the backup responder if you need help. See the
   [Better Stack incident workflow](https://betterstack.com/docs/uptime/working-with-incidents/).
2. Confirm the affected operation. Open the production site and `/api/health`,
   then check the reported scenario using a read or a test workspace. If a
   write appeared to fail, check whether it reached the database before
   retrying it.
3. Check Vercel production logs around the first failure and compare the time
   with the latest deployment. Filter by route, time, and correlation ID when
   available. For widespread failures, check the status of the affected
   providers. [Vercel runtime logs](https://vercel.com/docs/logs/runtime) ·
   [Vercel status](https://www.vercel-status.com/) ·
   [Supabase status](https://status.supabase.com/) ·
   [Stripe status](https://status.stripe.com/)
4. Pause public onboarding when checkout, entitlement updates, workspace
   isolation, or alert delivery is affected. For a customer-facing incident,
   tell affected customers which operation is impacted and when to expect the
   next update. Keep credentials and customer records in restricted systems.

#### Response by scenario

Use the affected operation to select a mitigation and a recovery check.

| Scenario | Response | Verify recovery |
| --- | --- | --- |
| Site unavailable or widespread HTTP 5xx | If a release introduced the failure, confirm that the previous deployment can use the current database schema and configuration. Then use [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback). If a provider outage explains the symptoms, monitor the provider and keep affected customers updated. | Check the domain and `/api/health`, then test sign-in and the affected customer flow. |
| Stock receipt, consumption, or transfer fails | Find the failed request in Vercel. Check whether the movement or receipt committed. If it did, refresh the data and reconcile the result. Retry the write only after confirming it didn't commit. | Run the operation in a test workspace and verify the resulting balance and movement history. Check for duplicate writes. |
| Sign-in, invitation, or email failure | Identify the failing step with a test account. Check basic sign-in, Google OAuth, or email delivery as applicable. Compare the Vercel logs with Supabase Auth logs or the email provider's delivery status. | Complete the whole affected flow through to the intended workspace or inbox. |
| Stripe shows a payment but the workspace lacks access | Compare the Stripe event, webhook delivery, and LockStock entitlements. Avoid asking the customer to pay again. Follow the [billing runbook](billing-setup.md) for controlled replay, and reconcile before resuming checkout. | Confirm the subscription and entitlements agree. Verify that replaying the same event leaves the billing state unchanged. |
| Data missing or visible across workspaces | Treat this as critical. Limit the affected access or writes and preserve relevant incident evidence. For lost data, select a backup from before the incident, restore it in a separate environment, and reconcile it with the current database. Identify records written after the snapshot before making any production changes. | Check the recovered data, workspace isolation, roles, and the affected operation before restoring access. See the [backup and recovery instructions](https://github.com/rusdeveloper/lockstock-backups). |

For a restore drill, use a non-production environment. Record the selected
recovery point, elapsed time, verified isolation, gaps, and who will address
them. Keep the incident open while affected data or access is uncertain.

#### Incident closure

Select **Resolve** after the affected workflow passes, the resulting data is
reconciled, and the service stays stable through the observation window. For
an availability incident, use three consecutive passing monitor checks as a
starting point. For stock, billing, or permissions, verify the actual operation
and its persisted result before closing.

In the final incident comment, record the start and end times, affected
users or operations, the cause if known, what restored service, and who owns
the follow-up. If the cause is unknown, open a follow-up investigation. Link
the incident to any related deployment, ticket, or recovery record.

### Evidence register

Complete this table in the release record. Replace every `TBD` value before
enabling live Stripe keys or public onboarding.

| Gate | Required evidence | Owner | Backup | Status | Link or identifier |
| --- | --- | --- | --- | --- | --- |
| Legal approval | Counsel-approved, versioned Terms and Privacy Policy | TBD | TBD | Not started | TBD |
| Deployment | Release SHA, production URL, and HTTPS redirect check | TBD | TBD | Not started | TBD |
| Supabase | Migration state, Auth redirects, SMTP delivery result | TBD | TBD | Not started | TBD |
| Stripe | Live price IDs, portal ID, webhook event delivery | TBD | TBD | Not started | TBD |
| Monitoring | Uptime monitor and received error alert | LockStock Better Stack team | TBD | Email delivery verified with a synthetic error | December 13 checks below |
| Recovery | Dated non-production restore-drill record | TBD | TBD | Production logical backup restored in isolation | December 13 checks below |
| Live acceptance | Customer-flow checklist and Stripe event IDs | TBD | TBD | Not started | TBD |
| Go/no-go | Signed release decision and release SHA | TBD | TBD | Not started | TBD |

#### Monitoring and recovery checks on December 13, 2026

The Better Stack uptime monitor checks `/api/health` every three minutes and
expects HTTP 200. This route checks application liveness. The team receives
email for downtime. The separate Better Stack Telemetry alert started incident
`1067506329` from a synthetic server-error event. The account owner's inbox
received the incident email. Production error reports use a dedicated HTTPS
source with `OBSERVABILITY_ENDPOINT` and the sensitive
`OBSERVABILITY_BEARER_TOKEN`. This transport sends the route template, method,
route type, correlation ID, and a fixed error label.

In a disposable environment, an unhandled Next.js route error reached a
local HTTP receiver without request credentials, query parameters, or raw
error text. The logical dump and restore took 4.9 seconds. The drill verified
row fingerprints in the application and Auth schemas, isolation between two
workspaces, and restricted function privileges. The verifier removed the
temporary environment afterward.

The production Supabase backup listing returned no physical backup and
reported PITR disabled. A separate logical backup job now writes encrypted
archives of `public` and `auth` to a private GitHub repository. The December 13
archive was downloaded from storage, verified against its SHA-256 digest,
and restored in an isolated container without network access. Production and
restored counts matched for users, workspaces, materials, movements, purchase
orders, and audit events. A member could read their workspace's materials and
could not read another workspace's materials or execute the public rate-limit
function. The database restore step took under one second for this snapshot.
End-to-end recovery time still depends on obtaining the age identity,
preparing the recovery environment, and reconnecting the application.

Use the hosting platform rollback action to return application code to the
previous release. Apply database migrations only through the reviewed
production GitHub environment, and do not roll back a migration by restoring a
database snapshot without validating customer billing and inventory data.

## Next steps

Complete the evidence record, obtain legal approval, and have the release owner
sign off on every section before enabling live Stripe keys or public onboarding.
