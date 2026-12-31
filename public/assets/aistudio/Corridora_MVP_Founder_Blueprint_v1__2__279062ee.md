---
title: "CORRIDORA"
subtitle: "MVP Founder Build Blueprint — Product, Engineering & Pilot Operations"
author: "Corridora Founding Team"
date: "30 December 2026"
---

\newpage

**Version:** 1.0  
**Product:** Corridor 1 mobility pilot  
**Status:** Founder working specification + unverified starter implementation  
**Prepared for:** Corridora founding team

---

## How to use this document

This is the master product, engineering and operating specification for the first Corridora MVP. It combines the product strategy and PRD, system architecture, data model/API reference, supervised pilot runbook, safety/privacy controls, decision register, roadmap and release acceptance checklist. The companion project README gives exact local setup commands. The `docs/` directory contains the same material as separate working documents.

**Implementation status:** the new codebase and documentation were authored from the inspected repository and founder requirements. Dependency installation timed out in the authoring environment. The new code has not been typechecked, built, tested against PostgreSQL or exercised in a browser here. Do not represent this package as deployment-ready until the verification and live-pilot gates in this document pass.

**Source integrity:** the uploaded ZIP contains the earlier 35-entry React/Vite prototype. A pasted engineering summary describes a later revision with additional modules and tests, but those files were not present in the ZIP. The ZIP was treated as implementation evidence; the pasted summary was treated as product intent.

**Founder recommendation in one sentence:** build a dependable reservation-to-boarding loop for one real corridor and one operator before building payments, AI, multi-city infrastructure or government analytics.

## Document contents

1. **01 — Product strategy and MVP PRD:** wedge, keep/remove/defer decisions, roles, user journeys, acceptance criteria, fare policy and pilot experiment.
2. **02 — System architecture:** stack, modular monolith, transactional invariants, authentication, state machines, privacy, offline behaviour, reliability and deployment.
3. **03 — Data model and API:** entity schema, role permissions, endpoint contracts, request/response expectations and known API gaps.
4. **04 — Pilot operations runbook:** onboarding, preflight checks, daily opening, reservation and boarding procedures, exception handling, incident escalation and closeout.
5. **05 — Safety, privacy and controls:** passenger safety boundaries, consent, data minimisation, retention, Nigerian data protection considerations and security controls.
6. **06 — Decisions, roadmap and release acceptance:** decision log, milestones, test plan, launch gates, risks, founder questions and go/no-go criteria.

---

# 01 — Corridora product strategy and MVP PRD

**Version:** 1.0  
**Date:** 30 December 2026  
**Status:** Founder working specification; decisions requiring field validation are identified below.  
**Product:** Corridora — Corridor 1 mobility pilot  

## 1. Executive decision

Corridora should not attempt to launch as an all-in-one transport super-app. The ambition can be broad; the first product must be narrow. The MVP should prove one operational loop on one real corridor, using existing vehicles and transport operators:

1. A commuter selects an approved boarding point and destination.
2. Corridora presents the nearest or earliest real scheduled departures, with honest location freshness and seat availability.
3. The commuter reserves one seat and receives a short-lived-use boarding credential (four-digit PIN; PIN is not a payment credential).
4. The assigned driver sees the pickup request, accepts it, and receives only the location the commuter intentionally shares for that booking.
5. The driver verifies the PIN before marking the passenger boarded.
6. Dispatch sees the booking, vehicle, driver and trip state and can coordinate exceptions.
7. The driver closes the trip; the passenger's active pass is cleared into a completed state.

This is the smallest product that tests whether Corridora can improve certainty, accountability and coordination in an existing transport supply network. The objective of the first release is not to prove that Corridora can become a national platform. It is to prove that real operators will post reliable departures, commuters will reserve them, and drivers/dispatchers will consistently complete the workflow.

**Founder decision:** keep the Corridora brand provisionally; preserve the best interaction patterns from the uploaded prototype; rebuild the transaction and operating logic from the beginning as a modular monolith; pilot one corridor with one operator first. Add a second operator only after the first one completes the process reliably.

## 2. Founder thesis

### 2.1 Problem hypothesis

Urban transport users often have weak information about which vehicle is actually available, where it will board, whether a seat exists, who is driving, how much the trip costs, and what happens when something goes wrong. Operators and drivers often manage service through paper, phone calls, informal queues and personal relationships. Dispatchers have limited shared visibility across the operating day.

These are hypotheses to validate on the ground, not universal statements about every Nigerian route or operator. Corridora must map the actual existing process before asking partners to change it.

### 2.2 Product thesis

A shared, accurate operating record for departures, vehicles, drivers, reservations, boarding and incidents can create value before a city adopts a large public transport platform. Corridora should win through daily operational reliability, trusted supply relationships and high-quality network data—not through the number of screens or the amount of AI in the product.

### 2.3 Long-term ambition vs first wedge

- **Long-term company:** mobility operating infrastructure for African cities.
- **Initial product wedge:** reliable discovery, reservation and boarding for a small number of scheduled shared-transport departures.
- **Initial buyer/partner:** an existing route operator or terminal-linked operator with a dispatcher who can own the daily service board.
- **Initial users:** commuters, drivers and dispatcher/operator staff.
- **Government relationship:** engage authorities for lawful stop/terminal access, safety and interoperability. Do not assume government adoption, exclusive control, or forced lock-in.

“All customers” is a valid ecosystem ambition but not a valid first acquisition plan. The launch sequence is operator-led and corridor-specific; commuters are acquired against departures that the operator can actually deliver.

## 3. What to keep, remove and defer

### 3.1 Keep in the MVP

| Keep | Reason | MVP treatment |
|---|---|---|
| Corridora identity and dark-navy/electric-cyan visual system | Recognisable starting point; avoids wasting time on premature rebrand | Keep provisionally; trademark and domain clearance remains outstanding |
| Commuter map-first entry | Fastest way to understand a corridor | Keep, but map pins must be labelled as unverified until surveyed |
| Pickup and destination selection | Core journey intent | Keep; only approved boarding/alighting points in live mode |
| Three closest/earliest departures | Focused choice without a catalogue | Keep; ranking must distinguish live vehicle distance from stop distance and departure-time fallback |
| Seat reservation | Core commercial action | Keep; server-side transaction and idempotency required |
| Four-digit boarding PIN | Low-friction verification for drivers | Keep; cryptographically generated and store only a keyed digest |
| Driver pickup request and acceptance | Connects commuter and supply | Keep; persisted in backend and shown in app polling |
| Consented pickup-location sharing | Reduces search friction | Keep as one-time/foreground location sharing; no hidden background tracking |
| Driver trip status | Makes service progress visible | Keep with controlled state transitions |
| Dispatch service board | Makes supply real | Keep scheduling, driver/vehicle assignment and booking overview |
| Stop policy | Prevents unsupported curbside pickup | Keep as audited human workflow, not legal automation |
| Basic incident record | Creates an accountable record | Keep; prominently state that it is not emergency response |
| PostgreSQL-backed records and audit events | Foundation for trustworthy operations | Keep |

### 3.2 Remove from the current MVP

| Remove | Why |
|---|---|
| Browser-only wallet and top-up | Client-side balances are not money; create financial and trust risk |
| Paystack Inline callback crediting | A browser callback alone is not payment verification |
| 5%/95% split and 15% margin assumptions | Conflicting, unvalidated financial rules; there is no actual settlement ledger in the uploaded prototype |
| Mock payout recipients, bank data and “settled” labels | Can falsely imply a real payout occurred; remove all realistic-looking sample bank details |
| Credit score, credit access and pass-credit logic | Not needed to test whether scheduled rides and reservations work |
| Rewards, sponsorship, ad inventory, stop sponsor drawers | Distract from the first transaction loop |
| Parcel micro-drop and corporate pass | Different jobs, buyers and operations; revisit only after the core network works |
| Investor brief, fleet bankability and B2B contract widgets | Internal business development material, not commuter MVP functionality |
| Fake QR-code graphic | Not a standards-compliant QR code; a PIN is adequate for the first supervised pilot |
| Petrol/CNG savings projections | Requires verified fleet, fuel and operating-cost data; not a booking prerequisite |
| Simulated vehicle GPS and fixed ETA in any live mode | Misrepresents service reliability; keep only in an explicitly labelled demo fixture if needed |
| AI dispatch agent with mutation rights | Premature and unsafe before reliable live data and human operating rules exist |
| “One-Chance Shield” as a promise or assurance | Technology cannot guarantee physical safety or eliminate criminal risk |

### 3.3 Defer to later releases

- Segment-level inventory and wave/overflow reassignment.
- Segment-based fare calculation, fare quote expiry and configurable no-show grace windows.
- Automated refunds and operator settlement.
- Real payment collection after regulated-provider and ledger design is complete.
- Push notifications when the app is closed.
- Durable offline event outbox with conflict resolution and idempotent sync.
- Standards-based QR verification, if driver research shows PIN is insufficient.
- Driver/vehicle self-service onboarding and document-review workspace.
- Operator, terminal and authority-specific portals beyond the minimal dispatch view.
- Multi-corridor/multi-city expansion, GTFS/SIRI and government analytics.
- Predictive dispatch, demand forecasts, AI assistants and predictive maintenance.

A deferred feature should not be added merely because it sounds like infrastructure. It should be triggered by measured workflow failure or a signed customer requirement.

## 4. MVP scope

### 4.1 Included roles

**Commuter**
- Sign in by phone OTP.
- Choose pickup and destination from the configured corridor.
- Optionally share current location.
- See a small set of real departures, seat availability and fare.
- Reserve a seat.
- View booking status and PIN.
- Share or update pickup location while the booking is active.
- Cancel before boarding under the pilot's stated cancellation policy.
- See a clear “pay operator directly” message; Corridora does not process payment in this MVP.

**Driver**
- Sign in using a pre-provisioned account during the controlled trial.
- View assigned trips and pickup requests.
- Accept a pickup request.
- View approved boarding point and optional rider-shared pin.
- Verify the four-digit PIN before boarding.
- Share foreground GPS while the trip is active.
- Move the trip through scheduled, boarding, in-progress and completed.
- Report an incident or operational issue.

**Dispatcher / operator admin**
- Sign in using a pre-provisioned role.
- Publish a departure by selecting a registered vehicle, assigned driver, route endpoints, time and fare.
- View upcoming departures and active reservations.
- View pickup and boarding state.
- Review or update stop approval flags only when supported by an external field record and explicit human authorization.
- Coordinate cancellations, disruptions and support through documented phone/radio/operations channels where the MVP has no workflow.

### 4.2 Excluded roles

No dedicated passenger support console, terminal manager portal, government authority portal, fleet owner portal or Corridora super-admin console in release 1.0. For the closed pilot, these duties are performed by named staff using the dispatcher account and documented manual procedures. That is a temporary operating model, not a long-term permission design.

## 5. Main user journeys

### 5.1 Commuter: discover and reserve

1. Open Corridora and enter phone number.
2. Verify the one-time code.
3. Land on the corridor map and booking form.
4. Choose pickup and destination from valid stops.
5. Optionally tap “Use my current location.” The browser asks permission. Corridora does not silently collect location.
6. Tap “Find available rides.”
7. App shows up to three matching departures. Distance is straight-line distance to a fresh vehicle GPS location where available; otherwise to the known boarding-stop pin. When coordinates are missing, results fall back to departure ordering and show that location is unavailable.
8. The commuter sees vehicle label, plate/registration, driver display name, departure, seats remaining, fare and distance basis.
9. Tap “Reserve seat.” Server validates route, stop permissions, capacity and trip status in a database transaction.
10. The server reserves one seat, creates a random four-digit PIN and sends an in-app request notification to the assigned driver.
11. The commuter sees the pass: route, seat, PIN, vehicle, driver and status. The location is shared with the driver only if the commuter elected to share it.
12. The driver accepts; the pass updates by polling.
13. Driver verifies the PIN and marks the commuter boarded.
14. Driver closes the trip. The booking moves to completed and the commuter can book again.

### 5.2 Driver: accept and board

1. Driver signs in.
2. Driver sees assigned trip(s) and pickup requests.
3. Driver opens a request and checks the passenger's selected approved boarding point.
4. If the commuter shared GPS, driver can open the supplied map link. The GPS point is a helpful location hint, not authorization to stop on a roadside or unsafe/unapproved location.
5. Driver taps “Accept pickup.” The passenger is notified.
6. At the approved boarding point, driver asks for the passenger PIN.
7. Driver enters the PIN. Server checks it against a keyed digest, rate-limits attempts and locks after five failures.
8. Only successful verification changes booking to boarded.
9. Driver uses the trip controls to start and complete the trip.

### 5.3 Dispatch: publish and supervise

1. Dispatcher signs in.
2. Dispatcher chooses a registered active vehicle, driver, route endpoints, departure time and fare.
3. The API verifies that the driver and vehicle belong to the same operator organization. In live mode, it must also verify driver/vehicle verification and approved route endpoints.
4. Departure becomes visible to commuters.
5. Dispatcher monitors reservations and trip state.
6. Dispatcher handles exceptions using the runbook; the MVP records core states but does not automate recovery, refunds or emergency support.

## 6. Product rules and acceptance criteria

| ID | Rule | Acceptance test |
|---|---|---|
| PR-01 | Only active trips are discoverable | Cancelled/completed trips never appear as bookable |
| PR-02 | Pickup precedes destination | Reverse or same-stop journey is rejected server-side |
| PR-03 | Chosen stops lie within trip route bounds | A passenger cannot book a stop outside the scheduled trip |
| PR-04 | Live booking requires approved pickup and alighting points | Unapproved selected stop makes trip unavailable and POST is rejected |
| PR-05 | One seat cannot be sold twice on a trip | Concurrent booking test never yields duplicate active seat numbers |
| PR-06 | Client retry cannot duplicate the same reservation | Same passenger/idempotency key returns original booking; client recovers PIN securely |
| PR-07 | PIN is not stored in plaintext | Database contains HMAC digest; raw PIN is returned once and can be reissued under limits |
| PR-08 | Only assigned driver can accept/board | Requests from another driver return forbidden/not found |
| PR-09 | Driver must accept before boarding verification | PIN endpoint rejects a request not yet accepted |
| PR-10 | Five incorrect PIN attempts lock the PIN | Further attempts fail until controlled reset/reissue |
| PR-11 | Location requires an affirmative action | No location is sent merely by opening the app |
| PR-12 | Driver location is shown as fresh/stale/unavailable | No stale coordinate is called “live” |
| PR-13 | Completed trip clears the active pass | Completed booking leaves the active booking list |
| PR-14 | Fare collection is outside Corridora | UI and operator script explicitly state no in-app payment is taken |
| PR-15 | Incident form is not emergency dispatch | UI and API response state that emergency contact must be made separately |

## 7. Fare, payment and commercial rules

For the first MVP, fares are configured per departure and stored in integer minor units (kobo) with NGN currency. There is no dynamic segment pricing, wallet, card payment, cash collection ledger, platform commission or automatic payout.

The operator determines and communicates the fare. The commuter pays the operator through the partner's agreed pilot process (for example, cash or operator-owned POS/transfer) and the operator is responsible for issuing any receipt. Corridora can compare app reservations with the operator's manually maintained departure/collection sheet during the pilot, but must not label a reservation as “paid” unless a verified payment record exists. The starter app currently stores the fare with the booking but does not record payment.

The former 15% margin assumption and the former 5%/95% payout split are not adopted. They conflict and are not supported by a validated pricing or settlement design. Decide any Corridora fee only after interviewing operators, measuring service costs and getting relevant legal/payment advice.

## 8. Safety and trust product requirements

The MVP can improve traceability, but it cannot guarantee a safe journey. It should:

- Only publish departures using manually verified drivers and vehicles.
- Show vehicle identification and assigned driver to the commuter before boarding.
- Require a documented booking and PIN at boarding.
- Use approved pickup and alighting points only.
- Let commuters intentionally share their trip pickup location with the assigned driver.
- Maintain an incident record tied to the trip and, if relevant, booking.
- Provide named human support and an escalation plan during the pilot.
- Minimise access to commuter phone number and location.

Do not claim that the application prevents “one chance,” robbery, assault, road crashes or other physical harm. Do not add a “shield,” “verified safe,” insurance coverage, emergency dispatch or silent-duress feature until the underlying human process, partner obligations, reliability, escalation and liability have been designed and verified. Any future safety feature must be reviewed with transport operators, legal/safety specialists and affected users.

## 9. Corridor 1 data and deployment decision

The uploaded source repository contains 10 named anchor stops with coordinates. It does not contain the 27 sub-stops described in the founder's pasted engineering note. The new seed includes the 10 carried-forward anchors plus a separate Kugbo Bus Terminal record. The legacy coordinates have not been independently surveyed. Kugbo currently has no coordinates, and boarding/alighting are false.

A News Agency of Nigeria report dated 24 December 2026 said the FCTA planned 24-hour Kugbo operations from 27 December and intended to consolidate informal roadside parks on the AYA–Nyanya–Karu axis at the terminal. It also reported 21 operators had subscribed. Treat this as evidence of a public policy/operational announcement, not proof of exact bay access, current opening status, operator participation or enforcement in the field. Corridora must visit the facility and confirm these details with the terminal operator, FCT Transport Secretariat and the specific partner operator before enabling any stop. [1]

**Release rule:** keep demo mode on until the stop register and all actual pickup bays are field-verified and approved. In live mode, unapproved legacy roadside points remain unavailable. Do not use the app to route commuters to a roadside location just because it appears on a map.

## 10. Pilot hypothesis and experiment design

### Core hypothesis

If an operator publishes accurate scheduled departures and drivers respond to pickup requests, commuters will value being able to see a real vehicle, reserve a seat and know the correct boarding point enough to use the service repeatedly.

### First experiment

- One corridor segment and one operator.
- Two to five real vehicles and their assigned drivers.
- One named dispatcher who is accountable for the service board.
- One or more field-verified approved boarding points.
- 20–50 invited commuters for a supervised alpha.
- 7–14 days of observed use, including peak and off-peak trips.

These are proposed planning numbers, not evidence of market demand. Do not onboard more supply than the dispatcher can supervise and the operator can reliably schedule.

### Questions the pilot must answer

1. Do operators post accurate departures before they leave?
2. Do drivers actually accept pickup requests in the app, or do they prefer phone/WhatsApp?
3. Are commuters willing to choose from designated boarding points rather than ask for arbitrary curbside pickup?
4. Does reservation reduce uncertainty, or does the passenger's main need remain walk-up frequency?
5. Are no-shows, cancellations and seat conflicts frequent enough to justify a formal policy?
6. Does location sharing help drivers find passengers without encouraging unsafe roadside stops?
7. Can the operator make enough margin with the agreed fare and process to keep supply on the network?

### Pilot metrics

Measure a baseline first; targets below are directional decision gates, not current performance:

- Departure accuracy: scheduled vs actual departure time.
- Supply quality: share of published trips that actually depart.
- Booking funnel: search → view → reserve.
- Fulfilment: reservation → driver accepted → boarded → completed.
- Driver response latency: reservation to accept time.
- Passenger wait time at approved stop.
- Cancellation and no-show rates, with reason codes collected manually at first.
- Seat utilisation per trip.
- Repeat commuter usage within 7 and 14 days.
- Operator willingness to keep publishing trips without Corridora staff doing it for them.
- Support incidents per 100 completed journeys.

Do not declare product-market fit from downloads, waitlist size or map views. Evidence is repeated use and operator retention with reliable fulfilment and positive unit economics.

## 11. Product release gates

- **Gate 0 — Demo:** seeded local data, test accounts, no real journeys or money.
- **Gate 1 — Supervised alpha:** staff and invited users; verified vehicles/drivers/stops; manual fare collection; support person on duty; SMS provider and production security controls ready.
- **Gate 2 — Closed corridor pilot:** repeatable daily operating process, service agreements, incident process, monitoring, privacy/legal sign-off, reliable booking fulfilment.
- **Gate 3 — Commercial rollout:** pricing and operator economics validated, refunds/settlement model specified if Corridora handles funds, formal security and compliance review, support capacity, multi-operator tenancy tested.

No gate is passed by changing `DEMO_MODE` alone. A code flag cannot verify real-world readiness.

## Reference

[1] News Agency of Nigeria, “FCTA clamps down on roadside parks as Kugbo terminal begins operation Dec. 27,” 24 December 2026. The article reports an announced 27 December start and stated FCTA intentions; it is not independent confirmation of current bay access or operating conditions. https://nannews.ng/fcta-clamps-down-on-roadside-parks-as-kugbo-terminal-begins-operation-dec-27/


---

# 02 — Corridora MVP system architecture

**Version:** 1.0 · **Date:** 30 December 2026 · **Status:** Proposed architecture for the controlled MVP.

## 1. Architecture objective

Build a reliable, understandable transaction system for one corridor without paying the operational cost of premature microservices. The system should be easy for a small engineering team to operate, support deterministic booking and boarding, and preserve a clean path to future network infrastructure.

## 2. Stack

| Layer | MVP choice | Reason / notes |
|---|---|---|
| Passenger/driver/dispatch UI | React 18, TypeScript, Vite | Shared codebase; fast iteration; mobile-responsive web app |
| Map | Leaflet 1.9.x via React-Leaflet; OpenStreetMap tile endpoint for local evaluation | No simulated bus movement; production tile provider must be selected |
| API | Node.js + Express 4 + TypeScript | One modular API process for MVP; use domain/service boundaries |
| Database | PostgreSQL 16 | Transactional truth for users, stops, trips, bookings, locations, notifications and audit |
| Geospatial calculations | Haversine helper for MVP | Straight-line distance only; use PostGIS/road routing later if needed |
| Authentication | Phone OTP, HMAC-signed short-lived bearer token in starter | Development OTP only; replace minimal token implementation with vetted auth/session provider before public use |
| Notifications | Database notification rows + polling | Works when app is open; no push delivery yet |
| Local development | Docker Compose + npm workspaces | Repeatable developer setup |

Do not add Redis, Kafka, Kubernetes, multiple microservices, or an AI service to this release. Add infrastructure only when measured scale, reliability or integration requirements justify it.

## 3. High-level architecture

```text
Commuter / Driver / Dispatch browser clients
                  |
                  | HTTPS + JSON API
                  v
          Corridora API (Express)
                  |
       +----------+-----------+
       |          |           |
   Identity   Mobility &    Operations
   / Access   Registry      / Booking
       |          |           |
       +----------+-----------+
                  |
            PostgreSQL 16
       +----------+-----------+
       |          |           |
    Records   Notifications  Audit Events
```

The API is the authority for booking state, seat inventory, PIN validation and trip transitions. The browser may render a proposed action but must never be the source of truth for a seat, payment, driver acceptance or completed trip.

## 4. Modular monolith boundaries

Even though the starter currently has a small number of source files, organise the code into these domains as the product grows:

1. **Identity and access:** phone identity, OTP challenges, user status, roles, organisation membership, session expiry and account recovery.
2. **Organisations:** Corridora platform, operator, future terminal partner; organisation-scoped resources.
3. **Mobility registry:** corridor, stops, stop sequence, location, terminal/feeder/restricted classification and boarding/alighting permissions.
4. **Fleet:** vehicle, capacity, registration, verification and status.
5. **Driver management:** driver profile, licence verification, organisation assignment and active/suspended state.
6. **Scheduling:** trips/departures, driver and vehicle assignment, route endpoints, departure time, fare and publication status.
7. **Booking:** passenger request, idempotency, trip lock, seat allocation, cancel and booking lifecycle.
8. **Boarding:** PIN digest, acceptance, failed attempts, lock and board event.
9. **Location:** commuter consent, rider location, vehicle location, freshness and retention.
10. **Notifications:** persisted in-app events and delivery status.
11. **Safety/incidents:** trip-linked report and human investigation status.
12. **Audit:** append-only record of critical changes.

Do not split these into separate network services until a team or infrastructure boundary requires independent scaling or deployment.

## 5. Backend invariants

### 5.1 Booking transaction

The booking API executes in a database transaction:

1. Check passenger + idempotency key for an existing booking.
2. Lock the trip row (`SELECT ... FOR UPDATE`).
3. Confirm trip is published and accepting bookings.
4. Confirm pickup/destination are in the corridor, ordered correctly and inside the scheduled trip bounds.
5. In live mode, confirm selected pickup and alighting points are approved.
6. Read active reservations and allocate the lowest free seat.
7. Create booking with secure PIN digest.
8. Create driver notification.
9. Add audit event.
10. Commit and return booking + raw PIN once.

A unique partial index on `(trip_id, seat_number)` for active booking states is a second line of defence. The trip-row lock serialises seat allocation for that trip; the index detects programming errors or unexpected race conditions.

### 5.2 Idempotency

The client creates one UUID idempotency key per booking attempt and reuses it across uncertain retries. The database enforces uniqueness for `(passenger_user_id, idempotency_key)`. If a booking was created but the response was lost, the client must recover the active booking and request PIN reissue under the reissue rules, rather than creating a second reservation.

Future financial actions must each have a separately scoped idempotency key and idempotent ledger write. Do not infer payment success from a successful browser navigation.

### 5.3 PIN handling

- Generate with a cryptographically secure random-number generator.
- Store an HMAC digest bound to the booking ID using a server-held secret.
- Compare in constant time.
- Do not log the PIN.
- Return the raw PIN only at booking/reissue time.
- Limit retries; lock after five failures.
- Reissue only to the booking owner, with a cooldown; old digest is replaced.
- Driver must own the assigned trip and accept the booking before PIN verification.

A four-digit PIN is a low-friction pilot control, not a high-assurance identity factor. It should be combined with visible vehicle/driver confirmation and observed operating procedures.

## 6. Authentication and roles

### Current starter

- Development OTP is a static code in a process-local map with short expiry and attempt counter.
- Passenger account is created on first successful OTP login.
- Driver and operator-admin users are seeded and have fixed demo roles.
- A minimal HMAC-signed token carries user ID, phone, display name, role, organisation and expiry.
- UI stores the session token in `sessionStorage`.

### Before a live/public pilot

- Integrate a production SMS OTP service with abuse protection, resend cooldown, device/session policy and phone ownership challenge.
- Use a vetted JWT/OIDC or managed identity/session implementation; include issuer/audience, key rotation, revocation strategy, short access token and refresh-token controls.
- Do not accept role changes from the client.
- Build an explicit invitation/onboarding and manual verification workflow for drivers, vehicles and operator staff.
- Add role + organisation checks to every API route and integration test them.
- Introduce platform-admin permission separately from operator-admin. Operator users must not be able to change global stop policy or inspect another operator's PII.

## 7. Data model

The initial schema contains:

- `organizations`: operator/platform records.
- `users`: phone, display name, role, organisation and active state.
- `corridors`: city/country/corridor identifier.
- `stops`: corridor, sequence, coordinates, terminal type and permissions.
- `vehicles`: organisation, registration, capacity and verification state.
- `driver_profiles`: driver verification state.
- `trips`: scheduled departure, vehicle, driver, route bounds, fare, status and publication state.
- `bookings`: passenger, trip, seat, pickup/destination, PIN digest, location consent/data and state.
- `vehicle_locations`: latest driver-reported location and timestamp.
- `notifications`: recipient, event, content and read state.
- `incidents`: trip-linked operational report.
- `audit_events`: append-only critical activity record.

All timestamps are stored as `TIMESTAMPTZ`. Monetary amounts are integer minor units; API/UI converts to naira for display. Use explicit currency codes. Do not use JavaScript floating-point values as a ledger source of truth.

## 8. Trip and booking state machines

### Trip

```text
scheduled -> boarding -> in_progress -> completed
      \-----------------> cancelled (future controlled workflow)
```

Only the assigned driver may advance the current pilot trip state. Future versions should let dispatch cancel/disrupt trips and require explicit reason codes and passenger notifications.

### Booking

```text
requested -> driver_accepted -> boarded -> completed
     |               |
     +-------------> cancelled
```

The schema also reserves `no_show` for future policy work. The MVP does not implement a no-show timer, penalty or automated refund. A completed trip marks its boarded bookings completed so the commuter can book another trip.

## 9. Location and freshness

### Passenger location

- Request location only after an explicit button tap or action.
- Send location only when the user books or chooses “share/update location.”
- Show the user that the location is shared with the assigned driver.
- Calculate a simple 150 m proximity flag only when both the stop pin and rider coordinates exist.
- If GPS is outside the boarding zone, direct the commuter to the approved boarding point; do not change the stop or authorize a roadside pickup.

### Driver location

- Foreground browser geolocation only while the driver uses the relevant screen.
- Store the most recent point and timestamp; a point older than two minutes is not labelled fresh in the API.
- Do not claim background tracking or continuous availability.
- Make accuracy/freshness explicit; allow manual directions to the approved stop.

### Later geospatial work

After field survey, consider PostGIS for corridor geometry, geofences and spatial indexes. For route ETAs, use a routing/traffic provider or empirically measured travel times; straight-line distance is not road distance and is not an ETA.

## 10. Notifications and realtime

Notifications are persisted in the database and polled by active app sessions. This is acceptable for an internal demo but not equivalent to push notifications. A driver with the tab closed will not receive an operating-system alert. Before live service, select one or more supported delivery channels (push, SMS, voice/call escalation) and define fallback behaviour for failed delivery.

A reservation must remain persisted even when notification delivery fails. The dispatcher must see unacknowledged requests and the operator needs a phone/radio fallback procedure.

## 11. Offline strategy

The booking MVP is online-first. This is deliberate: accepting a booking while disconnected without a central reservation authority can create duplicate seats and conflicting trip states. Offline support should begin with read-only cached manifests/stops and explicit stale labels. Do not queue a booking, PIN verification, payment, refund or trip transition and show it as successful until the server confirms it.

A later outbox requires: event ID, actor, organisation, device ID, event type, entity ID, created-at, schema version, idempotency key, retry count, last error and server acknowledgement. Conflicts require a human resolution workflow and immutable audit trail.

## 12. Security and reliability baseline

- HTTPS only outside localhost.
- Helmet security headers; strict CORS allowlist.
- Request body size limit and rate limits.
- Strong independent secrets; never commit `.env`.
- Principle of least privilege and organisation-scoped queries.
- Prepared SQL statements.
- PIN HMAC and timing-safe comparison.
- Append-only audit events for booking, boarding, stop-policy and trip changes.
- Database backups, restore test, retention policy and incident response.
- Monitoring of API errors, DB health, request latency and notification backlog.
- Error responses must not expose internal stack traces or secrets.

The starter is not yet a security-reviewed deployment. Its simple auth-token implementation and limited test coverage must be replaced/reviewed before public use.

## 13. Performance and non-functional targets

Provisional pilot targets to validate, not current measured metrics:

- Typical API read latency p95 below 500 ms under pilot load.
- Booking write p95 below 1.5 seconds excluding network/provider latency.
- No duplicate active seat on a trip.
- No PIN plaintext at rest or in logs.
- No booking success displayed before database commit.
- 99.5% service availability during scheduled pilot service windows, measured rather than advertised.
- A tested backup/restore path with a documented recovery objective.

## 14. Deployment topology

For a controlled pilot, deploy one web frontend, one API service and one managed PostgreSQL instance in a single region appropriate to the operating context. Keep DB private, use TLS, store secrets in a managed secrets service, enable logs/metrics, daily backups and restore testing. Do not run a production database on a developer laptop or expose Postgres to the public internet.

Suggested environments:

- `local`: sample data, DEMO_MODE true.
- `staging`: synthetic accounts/data, SMS sandbox, payment disabled.
- `pilot`: real operator/users, DEMO_MODE false, verified stops, SMS provider, monitoring, manual fare process.

The `DEMO_MODE` feature flag is a test bypass, not a security boundary. Production must not trust the flag alone; live-mode assertions must be covered by automated tests and protected deployment configuration.


---

# 03 — Corridora data model and API reference

**Version:** 1.0 · **Date:** 30 December 2026

## 1. API conventions

- Base path: `/api` (version prefix `/api/v1` should be introduced before a stable public API contract is offered to third parties).
- Content type: `application/json`.
- Authentication: `Authorization: Bearer <token>` for all routes except health and OTP request/verify.
- IDs: UUID strings.
- Time: ISO-8601 values; database stores UTC-aware timestamps.
- Currency: NGN; amounts in database are integer kobo (`fare_minor`).
- Errors: `{ "error": "Human-readable error" }` with appropriate 4xx/5xx status.
- Mutating requests should use idempotency keys where a retry could create a duplicate business event.

## 2. Roles

| Role | Allowed responsibility |
|---|---|
| `passenger` | Discover trips, reserve/cancel own booking, share own location, see own pass, report against own trip |
| `driver` | See own assigned trips, accept own pickups, verify PIN for own assigned trip, share own vehicle GPS, update own trip status, report an incident on own trip |
| `dispatcher` | Schedule trips and view operating data for own organisation |
| `operator_admin` | Dispatcher permissions plus controlled operator-level administrative actions |

A later platform administrator role is required for global stop governance, platform-wide support and operator approvals. The current one-operator demo combines the dispatch and stop-approval controls for convenience; do not treat that as the final multi-tenant permission model.

## 3. Main schema details

### `organizations`
`id`, `name`, `org_type` (`platform`, `operator`, `terminal_partner`), `active`, `created_at`.

### `users`
`id`, `organization_id`, `phone_e164`, `display_name`, `role`, `active`, `created_at`.

### `corridors`
`id`, `slug`, `name`, `city`, `country_code`, `active`.

### `stops`
`id`, `corridor_id`, `stop_code`, `name`, `sequence_no`, `latitude`, `longitude`, `hub_type`, `terminal_approved`, `boarding_allowed`, `alighting_allowed`, `approval_note`, `active`.

`hub_type` is one of `terminal`, `feeder`, `restricted`. `terminal_approved` and boarding/alighting flags are separate so a stop being called a terminal does not automatically make it legally or operationally bookable.

### `vehicles`
`id`, `organization_id`, `registration_number`, `public_label`, `make_model`, `capacity`, `status`, `vin_last6`, `verified_at`, `created_at`.

### `driver_profiles`
`user_id`, `license_last6`, `verification_status`, `verified_at`.

### `trips`
`id`, `corridor_id`, `organization_id`, `vehicle_id`, `driver_user_id`, `origin_stop_id`, `destination_stop_id`, `departure_at`, `status`, `fare_minor`, `currency`, `published`, `created_at`.

### `bookings`
`id`, `trip_id`, `passenger_user_id`, `idempotency_key`, `seat_number`, `pickup_stop_id`, `destination_stop_id`, optional rider coordinates and shared-at, `pickup_zone_status`, `pin_digest`, failed attempts/lock/reissue timestamps, `status`, fare snapshot and timestamps.

### `vehicle_locations`
One latest location per vehicle for the MVP: `vehicle_id`, `trip_id`, latitude/longitude, accuracy and `recorded_at`. A history table may be required for investigations and analytics, but location retention must be proportionate and privacy-reviewed.

### `notifications`
`id`, recipient, optional booking, event type, title/body, read-at and created-at.

### `incidents`
`id`, trip, optional booking, reporter, type, description, status and timestamps.

### `audit_events`
Append-oriented business event record: actor, organisation, entity, action, optional idempotency key, metadata JSON and timestamp. The MVP intentionally exposes no general update/delete API for the audit record.

## 4. Endpoint reference

### Health

`GET /health` — service health and database connectivity. Not an uptime guarantee.

### Authentication

`POST /api/auth/otp/request`

Request: `{ "phone": "+2348012345678" }`

Response in local development includes `developmentCode`. This field must never be returned in production. Production mode returns an error until an SMS provider is configured.

`POST /api/auth/otp/verify`

Request: `{ "phone": "+2348012345678", "code": "246810" }`

Response: `{ "token": "…", "user": { ... } }`.

### Mobility discovery

`GET /api/stops`

Returns active corridor stop records and `demoMode`. The starter currently returns all active stops; clients should label restricted stops clearly. Live passenger choices must be constrained to approved boarding/alighting stops.

`GET /api/trips/nearby?pickupStopId=<uuid>&destinationStopId=<uuid>&lat=<number>&lng=<number>`

Returns matching published trips, seats available, fare, vehicle and driver display information, distance, location freshness, bookability and demo flags. If location is missing, the API does not invent a distance. The UI displays at most three departures.

### Booking

`POST /api/bookings`

Headers: `Idempotency-Key: <UUID>`.

Request:

```json
{
  "tripId": "<uuid>",
  "pickupStopId": "<uuid>",
  "destinationStopId": "<uuid>",
  "riderLatitude": 9.0,
  "riderLongitude": 7.5
}
```

Coordinates are optional and should be included only after user consent. Response includes a booking and a raw `boardingPin` only when newly issued. A duplicate request returns the original booking with `pinRecoveryRequired`; the client can use the reissue endpoint.

`GET /api/bookings/mine` — active bookings for the signed-in passenger.

`POST /api/bookings/:id/location` — update location for the passenger's active booking. Request: `{ "latitude": 9.0, "longitude": 7.5 }`.

`POST /api/bookings/:id/cancel` — cancel the passenger's own pre-boarding booking; seat becomes available again. No refund is processed because Corridora does not collect the fare.

`POST /api/bookings/:id/reissue-pin` — replace the PIN for the passenger's own active booking; 60-second reissue cooldown.

### Driver

`GET /api/driver/assignments` — assigned active trips and their bookings.

`POST /api/driver/bookings/:id/accept` — assigned driver accepts a pickup.

`POST /api/driver/bookings/:id/board` — request `{ "pin": "1234" }`; only the assigned driver can submit and only after accepting.

`POST /api/driver/location` — request `{ "latitude": 9.0, "longitude": 7.5, "accuracyM": 25 }` for a current assigned trip.

`POST /api/driver/trips/:id/status` — request one of `boarding`, `in_progress`, `completed` in the permitted order. Completing the trip moves boarded bookings to completed.

### Dispatch

`GET /api/dispatch/overview` — trips, stop policies and active reservations for the operator account.

`GET /api/dispatch/drivers-and-vehicles` — active vehicles and drivers for the operator account.

`POST /api/dispatch/trips` — create/publish future departure. Request:

```json
{
  "vehicleId": "<uuid>",
  "driverUserId": "<uuid>",
  "originStopId": "<uuid>",
  "destinationStopId": "<uuid>",
  "departureAt": "2026-12-31T08:00:00.000Z",
  "fareNaira": 1500
}
```

`POST /api/dispatch/stops/:id/approval` — update stop terminal, boarding, alighting and hub-type flags with a human-entered approval note. This is a high-risk control: production must require the correct platform authority, documentary evidence, dual control where appropriate and audit review.

### Incidents

`POST /api/incidents` — request `{ "tripId": "<uuid>", "bookingId": "<uuid>", "incidentType": "service_issue", "description": "..." }`. Reporter must be related to the trip as passenger, assigned driver or same-organisation dispatcher. This creates a record only; it does not contact emergency services.

### Notifications

`GET /api/notifications` — latest notifications for the signed-in user.

`POST /api/notifications/:id/read` — mark own notification read.

## 5. API gaps before stable v1

- Introduce `/api/v1` and a formal OpenAPI specification.
- Validate all request bodies with a schema library; return field-level errors.
- Add pagination/cursors to dispatch and trip lists.
- Add rate limits by authenticated user, phone, IP and sensitive action.
- Add signed push/SMS delivery and delivery receipts.
- Add operator/vehicle/driver onboarding and verification endpoints/workflows.
- Add platform-admin vs operator-admin separation.
- Add cancellation reason and policy records.
- Add service disruption, breakdown, reassignment and no-show workflows with human approval and immutable audit.
- Add full audit read/query access for authorized support personnel.
- Add integration and contract tests for every endpoint and permission boundary.


---

# 04 — Corridora supervised pilot operations runbook

**Version:** 1.0 · **Date:** 30 December 2026

## 1. Purpose

This runbook governs how the first live Corridor 1 alpha should be operated. The app is a coordination tool; service delivery still depends on people, vehicles, lawful boarding locations and a clear fallback process.

## 2. Preconditions: do not launch until every item is signed off

### Operator and commercial
- [ ] Operator identity and authorised signatory confirmed.
- [ ] Written pilot agreement signed, including route, vehicles, drivers, fare, operating hours, service responsibilities, data use, complaint handling and incident cooperation.
- [ ] Named operations lead and dispatcher assigned for every pilot service window.
- [ ] Agreed fare collection method documented. Corridora does not collect or hold fares in this MVP.
- [ ] Passenger cancellation and no-show rules communicated in plain language; the app does not enforce no-show fees.

### Vehicles and drivers
- [ ] Registration/ownership or lawful operating authority checked.
- [ ] Vehicle capacity and seat numbering physically matched to the app.
- [ ] Vehicle roadworthiness/insurance/permit checks completed by qualified/authorised personnel.
- [ ] Driver identity and applicable licence/credentials reviewed by authorised personnel.
- [ ] Driver assigned to the correct operator and vehicle.
- [ ] Driver trained on app, location permission, PIN process, incident process and no-phone-while-driving policy.

### Corridor and stops
- [ ] Every route point field-visited and exact safe boarding/alighting bay recorded.
- [ ] Written/recorded basis for access to each terminal or stop retained.
- [ ] Terminal operator and relevant authority position confirmed.
- [ ] Stop coordinate, sequence and signage checked by two people.
- [ ] Unsafe or ambiguous stop disabled in the app.
- [ ] The 27 sub-stops in the founder's stated intended corridor are obtained, reconciled and assessed; they are not in the uploaded source ZIP or current seed.
- [ ] Kugbo access, terminal bay, on-site operator process, boarding rules and actual operating status verified in person; do not rely on a news announcement alone.

### Technology and data
- [ ] DEMO_MODE is false in pilot environment.
- [ ] Production SMS OTP is configured and tested; no static OTP returned to the browser.
- [ ] Driver and vehicle verification data completed.
- [ ] Security review and test of role/organisation access completed.
- [ ] HTTPS, secrets manager, database backups, restore test, logs, monitoring and incident-response contacts active.
- [ ] Data privacy notice, lawful basis/consent flows, retention rules and processor agreements approved.
- [ ] Browser and handset compatibility tested on the actual devices used by drivers and commuters.
- [ ] Map-tile provider usage terms reviewed for public service.

## 3. Suggested alpha size and cadence

Start with one operator and two to five vehicles, one dispatcher, named drivers and 20–50 invited commuters. Run 7–14 days, including peak and off-peak periods. These are recommended trial parameters, not market facts. Expand only when the operator can maintain accurate departures without Corridora staff manually correcting every record.

## 4. Daily opening checklist

Dispatcher:
1. Sign in and confirm the correct date, corridor and operator.
2. Confirm each assigned driver and vehicle is present and eligible.
3. Confirm the approved boarding point is operating and safe for the current shift.
4. Publish only trips the operator is committed to run.
5. Check departure time, route, fare and capacity before publishing.
6. Confirm driver app is open and polling; use phone/radio fallback if not.
7. Verify a test notification/booking in staging or run a controlled production smoke test without creating a passenger obligation.
8. Record any stop closure, traffic disruption or terminal restriction before releasing trips.

Driver:
1. Confirm assigned vehicle and trip.
2. Check that vehicle identification in the app matches the actual vehicle.
3. Keep app available and location enabled only for the service process described to the driver.
4. Do not accept an unapproved roadside pickup because a commuter GPS point appears nearby.
5. Do not attempt to read or interact with the app while driving; stop safely first.

## 5. Reservation and boarding procedure

1. Commuter reserves using the app.
2. Dispatcher watches for unaccepted reservations. The driver gets an in-app notification while the driver app is open.
3. Driver accepts the pickup. If not accepted within the operator's agreed response window, dispatcher calls the driver.
4. Commuter travels to the approved boarding point. If commuter shares a GPS point outside the approved zone, driver directs them to the authorised bay.
5. Driver asks the commuter to present the PIN; do not ask them to send it through a public group chat.
6. Driver verifies the PIN. Failed attempts are logged and the PIN locks after five failures. Dispatch handles recovery; driver must not manually override it.
7. Driver marks trip boarding/in-progress/completed in the app at the corresponding real event.
8. Operator collects fare using the agreed direct-to-operator method and follows its receipt process.
9. Dispatcher reconciles app bookings against actual boardings and the operator's fare sheet at end of shift.

## 6. Exceptions and fallback

| Situation | Immediate action | App treatment / later follow-up |
|---|---|---|
| Driver does not accept | Dispatcher calls assigned driver; do not assume passenger has a confirmed pickup until accepted | Keep booking visible as requested; cancel/reassign manually under operator policy; record reason |
| Driver/vehicle mismatch | Do not board; contact dispatcher | Suspend trip; verify correct driver/vehicle before any new departure |
| PIN fails repeatedly | Stop attempts after lock; call dispatcher | Use controlled PIN reissue or cancel/rebook; never mark boarded manually without logged authority |
| GPS unavailable | Use approved stop name/signage and driver phone call | Booking remains valid; no GPS should be required to board |
| Passenger GPS is outside safe/approved area | Direct passenger to approved point | No roadside reroute; record support note if needed |
| App/network unavailable | Use controlled paper/phone manifest; dispatcher records each manual event and later reconciles it | Do not tell commuter a seat is digitally confirmed unless the server confirmed it; do not backfill duplicate reservations blindly |
| Vehicle breakdown | Driver stops safely, contacts dispatch/operator | Human dispatch arranges replacement; MVP has no automatic reassignment/refund logic |
| Trip cancelled | Dispatcher/driver contacts all affected passengers | App currently lacks full dispatch cancellation UX; mark in operations log and cancel bookings through controlled support procedure/API only after confirming data integrity |
| Safety incident or immediate danger | Prioritise people, contact local emergency responders/operator's emergency chain as appropriate | App incident form is not an emergency channel; preserve trip data and report through named lead |
| Stop closed or enforcement action | Stop boarding at that location; follow authority/terminal instruction | Dispatcher disables stop and contacts affected commuters; do not redirect to unapproved kerbside locations |

## 7. Incident management

Name one incident lead and one backup. For any complaint involving injury, threat, harassment, theft, vehicle safety or alleged misconduct:

1. Prioritise immediate physical safety and contact appropriate emergency services where necessary.
2. Notify the operator incident lead and Corridora incident lead.
3. Preserve trip ID, driver/vehicle assignment, reservation, relevant timestamps and voluntarily supplied evidence.
4. Restrict access to evidence to named investigators.
5. Do not make public promises, blame a passenger/driver or claim the app prevented harm.
6. Record findings and corrective actions; notify affected people through the appropriate channel.
7. Escalate any personal-data breach through the privacy incident plan.

The product's incident form only creates a database record. It does not dispatch responders or guarantee response time.

## 8. End-of-shift reconciliation

Dispatcher/operator lead should compare:
- Published trips vs trips that departed.
- Bookings vs accepted pickup requests.
- Bookings vs PIN-verified boardings.
- Boarded bookings vs completed trips.
- Direct fare collection sheet vs actual boardings.
- Cancelled/no-show cases and reasons.
- Driver/vehicle substitutions and any mismatch.
- Incidents, stop-policy changes and support contacts.

Resolve discrepancies with a documented note and named owner. Do not make a data correction that erases the original event; use an adjustment/audit entry when that mechanism is implemented.

## 9. Weekly review

Review with the operator and selected commuters:
- Which trips were most reliable?
- Which stops were confusing or unsafe?
- Did the reservation workflow fit existing queue/dispatch behaviour?
- How often did drivers see/accept requests promptly?
- Why did people cancel or fail to board?
- Did GPS sharing help, or did it create pressure to stop outside approved points?
- What is the operator's net incremental work and benefit?
- What is the repeated-use rate?

End the pilot or revise the workflow if it increases passenger risk, creates unreliable promises, or adds more work for drivers/dispatch than the operator can sustain.


---

# 05 — Corridora safety, privacy and operational controls

**Version:** 1.0 · **Date:** 30 December 2026 · **Status:** Product/engineering control baseline; requires Nigerian legal and operational review before live use.

## 1. Design posture

Corridora handles information that can reveal a person's movements and travel patterns. It must collect the minimum necessary data, make location sharing visible and controllable, restrict access, and never imply that digital verification makes a journey inherently safe.

The Nigeria Data Protection Act 2023 applies to personal-data processing by organisations operating in Nigeria and includes principles/lawful-basis, consent, data-subject rights, security, integrity, confidentiality and breach provisions. Section 39 requires appropriate technical and organisational measures proportionate to the data and risks; section 40 includes breach notification requirements, including a 72-hour notification to the Commission for a breach likely to create risk to individuals' rights and freedoms. Obtain legal advice on the organisation's exact obligations, including any applicable registration or data-controller/data-processor status. [2]

## 2. Data inventory and proposed purpose

| Data | Why the MVP needs it | Access | Proposed retention posture |
|---|---|---|---|
| Phone number | Sign-in and direct service contact | User, authorised support, assigned operator staff only as needed | Retain while account/service records require; define deletion/anonymisation schedule with counsel |
| Display name | Passenger/driver recognition | Relevant trip participants and dispatcher | Retain only as long as account/operations need |
| Vehicle plate/label | Identify actual vehicle | Commuter with a booking, driver, dispatcher | Operational record retention under policy |
| Driver name and verification state | Identify assigned supply | Commuter with booking, dispatcher | Retain only to support service and legal obligations |
| Selected stops and trip times | Fulfil and audit a journey | Passenger, assigned driver, dispatcher | Retain under a defined transport-record schedule |
| Passenger GPS point | Help assigned driver find user around a pickup | Assigned driver and restricted dispatch support | Keep only for defined short period; delete/aggregate when no longer needed unless an incident/legal hold exists |
| Vehicle GPS point | Show freshness/proximity during active trip | Commuter with active trip and operator dispatch | Avoid unnecessary historical tracking; define retention and access before launch |
| Incident details | Safety/service investigation | Named incident lead and strictly limited investigators | Retain by policy and legal-hold rules |
| Audit events | Accountability and security investigation | Restricted admin/security role | Retain under approved audit schedule |

The current starter does not implement a full retention engine or deletion workflow. The proposed retention periods must be decided before launch and published accurately.

## 3. Location consent rules

- Do not request location on first page load.
- Explain why location is requested.
- Request it after an explicit action such as “Use my current location” or “Share/update location.”
- The commuter should know that the booking's assigned driver can see the shared point.
- Do not expose passenger coordinates to other commuters or unrelated drivers.
- Do not silently track passengers in the background.
- The current driver location flow is foreground-only; do not describe it as always-on or real-time background tracking.
- When location is not shared or unavailable, use approved stop names and direct communication.
- Do not let a GPS point override stop approval.

## 4. Safety workflow controls

1. Driver and vehicle records must be verified outside the application by authorised human staff before a live trip.
2. The display name/vehicle ID shown to a commuter must match the vehicle at the stop.
3. The driver must be the assigned driver for the trip.
4. A booking must be accepted before PIN verification.
5. PIN attempts are limited to five; a locked PIN requires dispatch support.
6. Approved boarding/alighting points must be documented.
7. Incident reports must tie to a valid trip and an authorised reporter relationship.
8. A named human team must answer passenger support requests during the pilot.
9. Service outages require a controlled fallback manifest and reconciliation procedure.

### Explicitly not promised

Corridora does not guarantee that a driver is harmless, that a vehicle cannot be substituted, that a passenger cannot be targeted, that route risk is eliminated, that police/emergency services will respond, or that every incident will be prevented or resolved. The app improves identification and traceability; it does not replace physical safeguards, operator discipline, terminal security, enforcement or emergency response.

## 5. Access control

Minimum access design for a real multi-operator service:

- Passenger: own profile and bookings only.
- Driver: assigned trips and only passengers on those trips.
- Operator dispatcher: trips, drivers, vehicles and bookings for their organisation.
- Operator admin: organisation management and approved staff administration.
- Corridora platform admin: global registry and stop-governance actions, with strict audit and dual approval for sensitive changes.
- Incident investigator: access only to cases assigned to them.
- Support agent: minimum masked information needed to resolve a request.

Test every endpoint for horizontal privilege escalation (changing another user's booking UUID, trip ID, organisation ID or notification ID). Frontend hiding is not access control.

## 6. Security controls required before public pilot

- HTTPS with managed certificates; secure cookies or a vetted token strategy.
- OTP provider with anti-enumeration, rate limits, device/IP risk controls, expiry and resend restrictions.
- Vetted authentication/session implementation and signing-key rotation.
- Secrets manager; unique secrets per environment.
- Encryption at rest for database/storage and TLS in transit.
- Database network isolation and least-privileged DB users.
- SQL parameterisation and schema validation.
- CORS allowlist, security headers, request-size limits, rate limiting and monitoring.
- Backups plus restore tests.
- Dependency vulnerability scanning and patch policy.
- Audit of permission changes, driver/vehicle verification, stop approvals, cancellations and incident access.
- Security testing of booking concurrency and PIN brute-force resistance.
- Incident-response plan for security and personal-data breaches.

## 7. Payments and financial safeguarding

No wallet or platform payment collection exists in the new MVP. Do not store card data, wallet balance, payout destination or bank account details in the browser. The operator collects fare through the agreed direct operator process.

When Corridora later handles a payment:
- Confirm the regulatory and provider responsibilities for the exact money flow.
- Use a licensed provider for regulated payment functions where required.
- Create a server-side payment intent before checkout.
- Verify payment on the server using provider APIs and authenticated webhooks.
- Use an immutable double-entry ledger with balanced debits and credits.
- Make webhook processing idempotent and resilient to retries.
- Reconcile provider settlement reports with the internal ledger and operator payables.
- Implement refund/reversal, chargeback, failed-payment and dispute workflows.
- Never credit a wallet merely because a browser callback says success.

Paystack's current webhook guidance requires validating the webhook signature against the raw request body; its newer `Paystack-Signature` format uses HMAC SHA512 and a timestamp tolerance, with constant-time comparison. Treat the provider's current documentation as the integration contract when payment work begins. [3]

## 8. Data-subject rights and privacy operations

Before live launch, write and publish a plain-language privacy notice describing:
- Who controls the data and how to contact them.
- What data is collected, for what purpose and on what lawful basis.
- When location is shared and who receives it.
- Which processors/providers receive data.
- How long data is retained.
- How a user accesses, corrects, objects to or requests deletion of personal data, subject to applicable legal retention requirements.
- How complaints and breaches are handled.
- Whether data is transferred outside Nigeria and the safeguards/basis for doing so.

Implement a request log for access/correction/deletion. Do not promise deletion of records that must lawfully be retained; instead restrict and explain retention. Conduct DPIA screening due to location tracking and safety-related data.

## 9. Data breach process

1. Staff member reports suspected breach to the named privacy/security lead immediately.
2. Contain compromised credentials/system, preserve evidence and record timeline.
3. Determine data types, affected people, likely harm, processors and jurisdictions.
4. Engage legal/privacy counsel and relevant processors.
5. Assess notification obligations and deadlines under the NDPA and any other applicable law.
6. Where required, notify the Nigeria Data Protection Commission and affected data subjects within applicable timelines; the Act specifies a 72-hour period for certain breaches likely to create risk to rights and freedoms.
7. Document remedial actions, user communications and lessons learned.

## 10. Stop governance

A stop being marked `terminal` or appearing in the map does not make it approved. Stop permissions require:
- exact GPS coordinate / bay and field photo or record;
- route sequence and boarding/alighting use;
- terminal/operator consent or authority basis;
- hours and restrictions;
- safe pedestrian access and accessibility considerations;
- responsible partner contact;
- approver identity and date;
- review/expiry date where approval can change.

For Abuja Corridor 1, the Kugbo public announcement provides context but must be followed by on-site verification. The database intentionally leaves Kugbo coordinates and boarding/alighting permissions unset.

## 11. Governance and review cadence

- Weekly access review during the pilot.
- Monthly review of admin roles and service providers.
- Quarterly data retention and privacy review.
- Security review before every major public release.
- Immediate review after safety incident, unauthorised access, lost phone, driver/vehicle substitution or stop-policy dispute.

## References

[2] Nigeria Data Protection Commission, *Nigeria Data Protection Act 2023*, especially sections 24–29, 34–40. https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf

[3] Paystack Developer Documentation, *Webhooks*. https://paystack.com/docs/payments/webhooks/


---

# 06 — Corridora decisions, roadmap and release acceptance

**Version:** 1.0 · **Date:** 30 December 2026

## 1. Decisions locked for MVP 1.0

| Decision | MVP choice | Rationale |
|---|---|---|
| Brand | Corridora, provisionally | Existing identity; clearance still required |
| Market | Abuja Corridor 1 pilot | Existing prototype and founder intent point to this corridor |
| Supply | Existing operators and vehicles | Asset-light; lower capital and maintenance burden |
| Customer strategy | Broad ecosystem over time, narrow corridor wedge now | Focused distribution and operational learning |
| Architecture | Modular monolith | Less operational overhead while retaining domain boundaries |
| Frontend | One React application with role-based views | Reuse design and reduce operational complexity |
| Backend | Express/TypeScript API | Simple server-owned business rules |
| Database | PostgreSQL | Transactional truth for reservations and trip state |
| Payment | No Corridora collection in MVP | Avoid unverified wallet/payment/settlement risk |
| Dispatch intelligence | Deterministic rules + human operator | Reliability before AI |
| Location | Explicit foreground consent | Minimise collection and avoid misleading tracking claims |
| Offline | Online-first booking | Avoid duplicate reservations / false confirmation |
| Safety | Verification, trip record, PIN, support and incident process | Practical traceability without unsupported safety promises |

## 2. What is carried forward from the uploaded prototype

- Corridor 1 concept and the named anchor stops.
- The commuter/driver/dispatch role model.
- Map-first, dark-navy/cyan design direction.
- Passenger pickup/destination selection and a short list of departures.
- Driver pickup handling and PIN idea.
- Dispatch scheduling and service visibility.

The prototype's local wallet, Paystack client-credit flow, simulated bus positions, fixed ETA, mock settlement, fuel economics, fake QR representation and broad feature drawers are not carried forward as production behaviour.

## 3. Repository discrepancy register

A user-pasted engineering summary describes a later Gemini-generated revision with onboarding gates, 27 sub-stops, 28–33 tests, IndexedDB audit/ledger logic, offline sync drawer, dispatch copilot and a gated shield module. These files and tests were not present in the ZIP uploaded for the source audit. The uploaded ZIP was treated as the source of truth for implementation findings. The described later revision is treated only as user-supplied product intent until its actual repository is provided and inspected.

## 4. Roadmap

### Phase 0 — Demo and founder validation

- Run this starter locally in DEMO_MODE.
- Demonstrate passenger, driver and dispatch loop with seeded accounts.
- Fix all static type/build/runtime issues discovered during local verification.
- Test on actual low-cost Android devices and mobile networks.
- Conduct structured interviews with operators, dispatchers, drivers and commuters.
- Verify all route data and the 27 missing sub-stops.

### Phase 1 — Supervised alpha readiness

- Production OTP and account lifecycle.
- Operator, driver and vehicle onboarding/verification.
- Stop governance and proof-of-approval process.
- Full tenant-scope testing and permissions review.
- Push/SMS fallback, support workflow and operations dashboard.
- Production monitoring, backup/restore and incident response.
- Privacy notice, DPIA screening, legal and operating agreements.
- Fare collection remains with operator; establish reconciliation process.

### Phase 2 — Closed corridor pilot

- One operator, two to five vehicles initially.
- Real departures with accurate schedules and approved stops.
- 20–50 invited commuters.
- Measure demand, acceptance, boarding, completion, wait time, repeat use and operator workload.
- Fix the top two operational failure modes before adding supply.

### Phase 3 — Repeatability and second operator

- Prove daily departure accuracy and operator adoption.
- Add second operator only after access boundaries and resource ownership are tested.
- Improve cancellation, disruption, no-show and service recovery workflows.
- Add robust notifications and controlled offline read-only manifests if field evidence warrants it.
- Validate fare and operator unit economics.

### Phase 4 — Payments and clearing (only when justified)

- Define payment product and legal/provider roles.
- Server-side payment intent and verified webhook.
- Double-entry ledger, operator payable and settlement reconciliation.
- Refund, reversal, failed transaction and dispute workflows.
- Reconciliation dashboard and audit controls.

### Phase 5 — Network infrastructure

- Operator/terminal APIs and controlled interoperability.
- Multi-corridor registry and route scheduling.
- Analytics from reliable operational records.
- GTFS/GTFS-Realtime or relevant standards if partner demand exists.
- Forecasting/AI as recommendations with human approval; no autonomous money or safety action.
- Institutional integrations only when they solve a validated partner problem.

## 5. Test strategy

### Unit tests

- Haversine distance for identical and known-distance points.
- Seat selection for available, full and edge capacity cases.
- PIN format, HMAC binding and wrong-booking rejection.
- State transition invariants.
- Idempotency behaviour.

### API integration tests

- OTP expiry, attempt limits, disabled production development OTP.
- Passenger cannot access another passenger's booking.
- Driver cannot see or board a booking assigned to another driver.
- Dispatcher cannot inspect another operator's bookings or vehicles.
- A passenger cannot book a route in the wrong direction or outside trip bounds.
- Unapproved stops cannot be booked in live mode.
- Two concurrent requests cannot reserve the same last seat.
- A repeated idempotency key creates one booking only.
- PIN cannot be verified before driver acceptance; five failures lock it.
- Only assigned driver advances trip state.
- Completing a trip moves boarded bookings to completed.
- Incident reporter must be related to the trip.
- Stop approval action creates audit record and requires authorised role.

### Web/E2E tests

- 390 px width and desktop layout.
- Passenger sign-in, search, location permission denied/allowed, booking, PIN and cancellation.
- Driver accepts and boards.
- Dispatch creates trip, sees booking and closes trip lifecycle.
- Active booking restoration after page refresh.
- Driver app closed / notification polling failure fallback.
- No horizontal overflow, keyboard navigation, focus states and readable colour contrast.

### Operational simulation

- Driver phone loses data.
- Passenger loses data after submit.
- Duplicate taps/retries.
- Vehicle or driver unavailable.
- Stop becomes unavailable.
- Booking cancelled near departure.
- Passenger fails to arrive.
- Trip breakdown and incident handling.

## 6. Release checklist

### Product
- [ ] One primary corridor and service window agreed.
- [ ] Fare and collection method disclosed.
- [ ] Pickup points are approved and visible to operator/commuter.
- [ ] Cancellation and support policy published.
- [ ] No unsupported ETA, payment or safety claims.

### Engineering
- [ ] `npm install` succeeds with lockfile committed.
- [ ] Typecheck passes.
- [ ] Unit tests pass.
- [ ] API integration and concurrency tests pass.
- [ ] Production build passes.
- [ ] Browser tests pass on desktop and 390 px mobile.
- [ ] Security review and dependency scan complete.
- [ ] Secrets and environment separation verified.
- [ ] Backups and restore tested.
- [ ] Logs and alerts configured.

### Operations/legal
- [ ] Operator agreement and roles signed.
- [ ] Drivers/vehicles manually verified.
- [ ] Stop approvals documented.
- [ ] NDPA/privacy notice and DPIA screening completed.
- [ ] Emergency and incident escalation chain tested.
- [ ] SMS provider and support contact live.
- [ ] Pilot users consent and understand what is and is not guaranteed.

## 7. Risks and mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Operators do not keep schedules accurate | Commuter trust collapses if a published trip is fictitious/late | One accountable dispatcher; publish only committed departures; measure schedule accuracy |
| Drivers ignore digital pickup requests | App does not alter the real workflow | Train drivers, make request handling simple, establish phone fallback, measure response time |
| Stops/terminal rules differ on the ground | A map pin does not grant boarding rights | Field verify each bay and document authority/operator approval |
| Passengers expect arbitrary door-to-door pickup | Can create safety and dispatch chaos | Clearly state approved boarding points and location-pin limitations |
| Weak connectivity | Notifications and status updates may be delayed | Online-first booking; paper/phone fallback with reconciliation; later offline manifest |
| Personal location data exposed | Could create privacy and safety harms | Explicit opt-in, scoped access, short retention, monitoring and incident response |
| False safety assurance | Creates dangerous reliance and liability | No “safe ride” guarantee; verify supply and maintain human escalation |
| Financial model not proven | A take rate may make operator adoption unattractive | Start with operator-collected fare; measure economics before charging |
| Premature complexity | Increases cost and reduces reliability | Modular monolith, narrow scope, postpone AI/wallet/marketplace features |
| Demo fixtures used for real service | Real people could rely on fictitious trips | Persistent DEMO_MODE warnings; verified live data gate; separate environments |

## 8. Founder operating cadence

**Daily during alpha:** review bookings, missed trips, driver acceptance, incidents, user feedback and data integrity with the operator.

**Weekly:** decide one product change from observed evidence, not a long wish list. Review operator value and commuter repeat use.

**Every two weeks:** make an explicit continue / change / stop decision for the pilot hypothesis. Do not add another corridor until supply, booking fulfilment, support and privacy controls are repeatable.

## 9. Founder questions that remain open

These are not reasons to delay the demo, but they must be answered before live deployment:

1. Which operator is the first design partner and who is accountable for daily dispatch?
2. Does the actual operator schedule departures or dispatch vehicles from a queue?
3. Which precise terminal bays and intermediate points are permitted for boarding and alighting?
4. Are commuters reserving seats before arriving, or do they prefer to join a queue and book at the stop?
5. Who collects the fare, at what point, and how does the operator confirm payment?
6. What happens if a driver rejects a pickup or the vehicle is full/late/broken down?
7. What data can be shared with the terminal operator or authority, and on what lawful basis?
8. Who answers the phone when a commuter is stranded or a safety incident occurs?

The MVP should answer these with evidence rather than hide the uncertainty behind product features.
