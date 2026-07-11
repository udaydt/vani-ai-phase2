# Phino AI — India Telecom Compliance (TRAI / DLT) Runbook

> **Status:** runbook for the external regulatory work that must happen before Phino AI
> dials real volume in India. This is operational guidance, **not legal advice** —
> validate every step with a telecom-compliance lawyer and with your terminating
> carrier (Vobiz) before going live.
>
> Owner: _Phino AI compliance lead_. Start the registrations early — entity/header
> approval has multi-week external lead time.

---

## 1. What regime applies to us

Phino AI places **outbound AI voice calls** to consumers. In India this is a
**commercial communication** governed by TRAI's **TCCCPR 2018** (Telecom Commercial
Communications Customer Preference Regulations), enforced through the access
providers' **DLT** (Distributed Ledger Technology) platforms and the **DND/NCPR**
(National Customer Preference Register) scrubbing system.

Two things commonly get conflated:
- **DLT registration** (entity + headers + consent + content templates) — the
  blockchain-based registration every commercial sender must complete on each
  operator's DLT portal (Jio, Airtel, Vi, BSNL).
- **DND / NCPR scrubbing** — checking destination numbers against the do-not-disturb
  preference register before dialing promotional traffic.

Call **category** drives the rules:
| Category | Examples | Constraints |
|---|---|---|
| **Promotional** | sales, marketing, offers | consent required; DND scrubbing; restricted time-window; promotional number series |
| **Transactional / Service** | OTP, order updates, appointment confirmations | existing-relationship basis; lighter DND rules; still header-registered |

**Action:** classify each campaign as promotional vs service in writing; the
controls below differ by category.

---

## 2. Registration checklist (external — you perform these)

Do these on **each access provider's DLT portal** (registration is per-operator):

1. **Entity (PE) registration** — register the legal business entity with PAN/GST
   and authorised-signatory KYC. Yields a **Entity ID**. _(Lead time: days–weeks.)_
2. **Telemarketer / sender linkage** — link the entity to your terminating carrier /
   registered telemarketer (RTM). Confirm with **Vobiz** how they expect outbound
   voice headers to be registered and whether they act as your RTM.
3. **Header (CLI) registration** — register each **Caller ID number** you dial from.
   Promotional vs transactional headers are registered separately. Only registered
   headers may originate traffic. _(Map directly to Phino's **Caller IDs**.)_
4. **Consent template registration** — register the wording + scope of the consent
   you collect from consumers, and keep an auditable consent record per number.
5. **Content / call-script template registration** — where required (esp. pre-recorded
   / standardized scripts), register the script template and use the approved
   variable slots.
6. **DND / NCPR scrubbing access** — arrange periodic scrubbing of promotional lists
   against the preference register (via the operator / an approved scrubbing service).

Keep a **registration register** (entity IDs, header IDs, template IDs, approval
dates, renewal dates) — auditors and the carrier will ask for it.

---

## 3. In-product controls (built — what Phino provides)

These platform features support the obligations above; they do **not** replace the
external registrations:

| Obligation | Phino feature | Where |
|---|---|---|
| **Recording disclosure / consent at call start** | Per-agent **Recording disclosure** spoken before the first message on recorded calls | Agent builder → "Recording disclosure"; worker `session.say(disclosure)` ([agent/app/worker.py](../agent/app/worker.py)); evidence flag `Call.consent_disclosed` |
| **Honor opt-outs / DND at dial time** | Per-workspace **DNC list** enforced at dial time (test call → `409`, dialer suppresses) + **auto opt-out** when a caller asks to be removed (post-call `do_not_call` → DNC) | [server/app/dnc.py](../server/app/dnc.py), [server/app/post_call.py](../server/app/post_call.py) |
| **Calling-time window** | Per-campaign quiet-hours window (IST by default) | `Campaign.quiet_start_hour/quiet_end_hour`, [server/app/dialer.py](../server/app/dialer.py) |
| **Registered-header origination** | **Caller IDs** are explicit, per-workspace, trunk-bound | `/dashboard/caller-ids` |
| **Destination allowlist** | Restrict dialable country codes | `DIALABLE_COUNTRY_CODES` |
| **Data minimization / retention** | Recording + transcript retention sweeper; on-demand **right-to-deletion** (erase recording + transcript + mask numbers) | [server/app/retention.py](../server/app/retention.py), `POST /api/calls/{id}/erase` |
| **Consent record** | DNC reason + consent-disclosed flag + call audit events | `DncEntry.reason`, `Call.consent_disclosed`, `call_events` |

**Recommended production settings**
- Configure a non-empty **Recording disclosure** on every agent that runs on
  recorded calls (a recorded call without disclosure should be treated as
  non-compliant — consider a publish-time check before GA).
- Set DND/quiet-hours per the operator's promotional window for promotional
  campaigns.
- Set retention windows: `RECORDING_RETENTION_DAYS`, `TRANSCRIPT_RETENTION_DAYS`,
  `PII_REDACT_AFTER_DAYS` to your data-retention policy.
- Restrict `DIALABLE_COUNTRY_CODES=91` until international dialing is intentionally
  enabled.

---

## 4. What stays manual / external

- The **DLT registrations** themselves (§2) — performed by your compliance lead on
  operator portals; cannot be automated by Phino.
- **DND/NCPR scrubbing runs** for promotional lists — schedule before each campaign.
- **Carrier agreement (Vobiz)** — confirm header registration flow, allowed call
  categories, concurrency, CLI presentation, and any pre-recorded-call restrictions.
- **Consumer consent acquisition** — collected by the customer (workspace owner)
  before uploading a contact list; Phino records and enforces opt-outs but is not the
  consent-of-record system.
- **Periodic renewals** — entity/header/template approvals expire; track renewal dates.

---

## 5. Go-live gate (pre-GA checklist)

- [ ] Entity registered on all target operators' DLT portals
- [ ] Every production Caller ID header registered (promotional/transactional as used)
- [ ] Consent + content templates registered and referenced in scripts
- [ ] DND/NCPR scrubbing process in place for promotional campaigns
- [ ] Vobiz outbound voice compliance confirmed in writing
- [ ] Recording disclosure configured on all recorded-call agents
- [ ] Retention windows configured to policy
- [ ] Registration register maintained with renewal reminders
- [ ] Legal sign-off on call categorization + scripts

---

_Last updated: 2026-06-20. Pair with [security-pentest-readiness.md](./security-pentest-readiness.md)._
