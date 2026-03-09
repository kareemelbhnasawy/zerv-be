# Website + Business Requirements (Client, Admin, Branches)  
**Version:** 1.0  
**Date:** 2026-02-28  
**Purpose:** Single source-of-truth requirements and scenario matrix for Bookly/Zerv web platform.

---

## 1) Product Scope

This document covers end-to-end behavior for:
- Public client website (`/business`, `/business/by-slug/:slug`, booking flow)
- Customer account flow (OTP/verification, booking history)
- Business admin portal (services, branches, staff, assets, bookings, settings, scheduling)
- Super admin governance (business approvals and change requests)
- Cross-cutting contracts (media, email, search, pagination, status mapping, branch ownership)

Out of scope:
- Coupons and wishlist (explicitly excluded)
- Calendar template localStorage parity details (excluded by request)

---

## 2) Personas and Access

| Persona | Auth | Key Capabilities |
|---|---|---|
| Guest | No | Browse businesses, view business details, create guest booking, join waitlist |
| User (Client) | JWT USER | Book, view/cancel/reschedule own bookings, reviews |
| Business Admin | JWT ADMIN | Manage business data, branches, staff/assets/services, bookings, settings, scheduling, waitlist ops |
| Super Admin | JWT SUPER_ADMIN | Approve/reject businesses and change requests, global governance |

Access rules:
- Public read endpoints must not require JWT.
- Admin endpoints enforce business ownership on every write.
- Super admin endpoints are isolated from admin endpoints.

---

## 3) Core Domain Model

Main entities:
- `Business`: identity, slug, approval status, logo/cover, timezone/language
- `Branch`: branch-scoped location and operations, active/inactive state
- `Resource`: `STAFF` or `ASSET` (rooms/equipment), booking mode, service links
- `Service`: catalog item with pricing, duration, tax, optional variants and operational metadata
- `Booking`: appointment/session join with status/payment/customer details
- `Session`: fixed/static slot definitions with capacity
- `Schedule`, `Break`, `Exception`, `TimeOff`, `Reservation`: availability model
- `BusinessSettings`: scheduling/booking/payment/notifications/customer/calendar/branding
- `WaitlistEntry`: slot-level waitlist queue
- `AssetFile`: media library object

Branch scoping invariant:
- Staff and assets are branch-scoped.
- Service availability must be validated against selected branch and assigned resources.

---

## 4) Business Lifecycle Requirements

### 4.1 Business Registration

Endpoint:
- `POST /business/register`

Requirements:
- Creates business shell + owner/admin account.
- Newly created business defaults to `approved=false`.
- Verification email must be sent (SES configured and valid).

### 4.2 Business Approval

Endpoints:
- `POST /superadmin/business/approve`
- `POST /superadmin/business/approve-request`

Requirements:
- Unapproved businesses must not appear in public discovery/listing.
- Super admin action must be auditable and deterministic.

### 4.3 Onboarding Completion

Endpoint:
- `POST /admin/onboarding/complete`

Requirements:
- Accept full wizard payload (business profile, branches, staff, services, rooms/assets, legal).
- Support temp ID cross-references from FE and return real ID mapping.
- Atomic transaction behavior or explicit per-item validation errors with paths.
- Support idempotency via `Idempotency-Key`.

---

## 5) Public Discovery + Business Detail Requirements

Endpoints:
- `GET /business`
- `GET /business/by-slug/:slug`
- `GET /business/:id/booking-settings`

Public listing requirements:
- Only approved businesses are returned.
- Filtering supports category, price range, search, and pagination.
- Deterministic sorting and stable pagination metadata.

Business detail requirements:
- Return complete, render-ready payload:
  - business info (`name`, `slug`, `description`, `logoUrl`, `coverImageUrl`, `publicUrl`)
  - `branches[]` with `resources[]`
  - `services[]`
  - `reviews[]`
- `branches[].resources[]` must include:
  - `id`, `name`, `type`, `branchId`, `isActive`, `bookingMode`
  - for `STAFF`, include `services[]` (at minimum service IDs)

Critical FE contract:
- Staff chooser in booking modal filters by:
  - selected `branchId`
  - selected `serviceId` linked on staff
  - `isActive=true`

---

## 6) Booking and Availability Requirements

### 6.1 Booking Modes

Supported modes:
- `DYNAMIC` (flexible time slots)
- `STATIC` (fixed sessions)

Transition contract endpoints:
- `GET /admin/staff/:id/booking-mode-status`
- `GET /admin/assets/:id/booking-mode-status`
- `PATCH /admin/staff`
- `PATCH /admin/assets`
- `DELETE /admin/staff/:id/booking-mode-transition`
- `DELETE /admin/assets/:id/booking-mode-transition`

Canonical status payload must include:
- `currentBookingMode`
- `pendingBookingMode`
- `effectiveDate` (ISO UTC)
- `latestExistingBookingEnd`
- `hasFutureBookings`
- `canApplyImmediately`

Transition rules:
- No future bookings: apply immediately.
- Future bookings exist: schedule transition after latest booking end.
- Delete transition only if pending and not yet effective.

### 6.2 Auto Assignment (No Preference)

Backend must treat as auto-assign intent:
- `staffId`: omitted, `null`, empty string, or `"no-preference"`
- `roomId/resourceId`: omitted, `null`, empty string

Required behavior:
- Resolve staff/room server-side at create/update.
- Return resolved values (`staffId`, `staffName`, `roomId/resourceId`, `roomName`).
- If no assignment possible: return `409` or `422` with clear reason.

### 6.3 Guest and Auth Booking

Requirements:
- Guest booking flow is allowed for businesses with guest checkout enabled.
- Booking creation must accept customer-entered details (name/email/phone) without account fetch.
- API must validate service/branch/time/resource ownership and conflicts.

### 6.4 Booking Read Contract

Admin booking responses should include:
- `bookingReference`
- appointment status + payment status/method
- `paymentReference` and/or `instapayReference`
- `customerName`, `customerPhone`, `customerEmail`
- `staffId/staffName`
- `resourceId/roomId` and display name
- `sessionId` for static bookings
- `partySize`
- `matchedFields` for search hits (recommended)

### 6.5 Status and Payment Mapping

Frontend enums:
- `AppointmentStatus`: `confirmed | pending | attended | cancelled | need_confirm | no_show`
- `PaymentStatus`: `paid | unpaid | need_confirm`
- `PaymentMethod`: `bank_transfer | cash_on_arrival | card_on_arrival | online_payment | instapay`

Mapping requirements:
- `COMPLETED -> attended`
- `NO_SHOW -> no_show`
- Preserve unknown-safe behavior.
- Instapay + unpaid should support `need_confirm` path.

---

## 7) Scheduling Requirements

### 7.1 Working Schedules

Endpoints exist for schedule CRUD and reads in admin scheduling module.

Requirements:
- Resource-level and branch-level schedules support dynamic/static availability calculations.
- Split shifts must be representable.

### 7.2 Exceptions / Holiday Hours

Endpoint group:
- `/admin/scheduling/exceptions`

Scope support:
- Business-wide exception
- Branch-level override
- Resource-level override

Precedence:
1. Resource override
2. Branch override
3. Business-wide holiday
4. Recurring schedule

### 7.3 Time Off + Reservation Blocks

Endpoint group:
- `/admin/scheduling/time-off`
- `/admin/scheduling/reservations`

Requirements:
- Full CRUD persistence.
- Branch/date-range listing for conflict checks.
- Overlap validation (configurable reject behavior).
- Ownership checks for referenced staff/assets.

---

## 8) Session/Fixed Capacity Requirements

Required endpoint:
- `GET /admin/sessions/by-date-with-stats` (or equivalent by-date endpoint with aggregates)

Aggregates must be authoritative and not page-slice dependent:
- `totalCapacity`
- `bookedCount`
- `attendedCount`
- `noShowCount`
- `pendingCount`
- `confirmedCount`

Use case:
- FE session summaries like `9/11 Attended` must always reflect full dataset.

---

## 9) Waitlist Requirements

Endpoints:
- `POST /waitlist/join`
- `POST /waitlist/leave`
- `GET /waitlist` (admin business scope)
- `POST /waitlist/notify`

Requirements:
- Join supports slot-level queue by branch/service/time.
- Duplicate active entry prevention per contact+slot.
- Leave validates contact ownership (email/phone match).
- Notify supports by entry ID or next-in-slot batch.
- Status transitions are deterministic (`active`, `notified`, `left`, `expired`, `booked`).

---

## 10) Settings Requirements

### 10.1 Scheduling Settings (`PATCH /business/settings/scheduling`)

Required fields:
- `overbookingType: 'percentage' | 'fixed'` (default `percentage`)
- `overbookingFixedCount: number` (default `0`)
- `enableWaitlist: boolean` (default `false`)

### 10.2 Booking Policies (`PATCH /business/settings/booking-policies`)

Required field:
- `noShowPolicy.restrictAfterCount: number` (default `3`, min `1`)

### 10.3 Notification Settings (`PATCH /business/settings/notifications`)

Required shape:
- `newBookingAlert: { email, sms, push }`
- `cancellationAlert: { email, sms, push }`
- `customerReminders: { enabled, beforeHours[] }`
- `staffNotifications: boolean`
- `dailyDigest: { enabled, time, recipients[] }`

### 10.4 Payment Settings (`PATCH /business/settings/payment`)

Required fields:
- `requireDeposit: boolean`
- `depositPercentage: number (0-100)`
- `acceptedPaymentMethods: string[]`
- `taxRate: number (0-100)`
- `taxInclusive: boolean`

### 10.5 Service Tax Model (`POST/PATCH /admin/services`)

Required fields:
- `taxRate`: add `'custom'` to enum
- `customTaxRate`: `0-100` used when `taxRate='custom'`

---

## 11) Branch + Staff + Service + Room Requirements

Branch requirements:
- Persisted `isActive` toggle.
- Optional guard to prevent deactivating last active branch.
- Support extended branch metadata if product needs it (`email`, `city`, `country`, `timezone`, `workingHours`, `placeId`, etc.).

Staff requirements:
- Branch-scoped assignment.
- Service link matrix for booking eligibility.
- Active state included in read contracts.

Asset/Room requirements:
- Branch-scoped and service-linkable.
- Active state and booking mode support.

---

## 12) Search, Pagination, and Consistency

### 12.1 Admin Bookings Search

Endpoint:
- `GET /admin/bookings?search=...`

Search fields:
- booking id/reference
- customer name
- customer phone
- customer email
- staff name
- service name

Must coexist with:
- `fromDate`, `toDate`
- branch/staff/status filters
- pagination

### 12.2 Pagination Metadata

All list endpoints should provide:
- `total`
- `page`
- `pageSize`
- `hasNext`

Requirements:
- stable deterministic sorting (recommended default `startTime ASC` for bookings)
- counts/search computed on full dataset, not current page slice

---

## 13) Email and OTP Requirements

Email service:
- AWS SES integration required in configured environments.
- Must send real emails for:
  - user/admin verification
  - OTP
  - booking confirmation (customer)
  - booking alert (business/admin)

Branding:
- Use brand logo and color styling consistently.
- Email logo source precedence:
  1. `MAIL_LOGO_URL`
  2. `MAIL_LOGO_ASSET_ID` via `/media-lib/public/:id`
  3. local base64 fallback

Compatibility:
- Avoid client-host-only URLs (for example `localhost`) in outbound email assets.

---

## 14) Media/Branding Requirements

Media library:
- Signed upload flow for authenticated users/admins.
- Public stable read endpoint for selected system assets when needed by emails/public pages.

Business identity:
- `logo` and `coverImage` IDs must resolve to usable URLs (`logoUrl`, `coverImageUrl`) in read responses.
- Demo/seed data should include realistic media assets (not unusable placeholder dimensions).

---

## 15) Domain and Linking Requirements

Public domain standard:
- `zerv.app/{slug}`

Requirements:
- Business public URL generation uses `zerv.app`.
- Email templates and generated links align with the same domain strategy.

---

## 16) Scenario Matrix (Expected Outcomes)

| Scenario | Preconditions | Action | Expected Result |
|---|---|---|---|
| Guest books dynamic service | Business approved, service+branch active, guest checkout enabled | Submit booking with customer info | Booking created, conflict-validated, assignment resolved |
| Guest selects no-preference staff/room | Staff/room auto assignment supported | Send `staffId='no-preference'`, `roomId=''` | Backend assigns and returns resolved staff/room |
| Service has no linked active staff in branch | Branch selected, service selected | Request availability or booking | Empty staff options with clear reason or alternative assignment model |
| Static session booking | Resource/service in `STATIC` mode with active session | Book session | `sessionId` stored and capacity enforced by session |
| Booking mode change with future bookings | Existing future bookings for resource | Patch booking mode | Pending transition created with future effective date |
| Cancel pending transition | Pending transition not yet effective | Delete transition endpoint | Pending transition removed; current mode unchanged |
| Business-wide holiday | Exception created without branch/resource | Query availability | Branch/resource closed unless overridden by higher precedence |
| Branch override on holiday | Branch exception exists on same date | Query branch availability | Branch behavior follows branch rule |
| Resource override on holiday | Resource exception exists | Query resource availability | Resource behavior follows resource rule |
| Search booking by phone/reference/service | Admin has many bookings | `GET /admin/bookings?search=...` | Correct subset returned, pagination intact, optional `matchedFields` |
| Waitlist join duplicate | Existing active entry same slot/contact | Join again | Conflict error (`already on waitlist`) |
| Waitlist notify next | Active entries in slot | Notify endpoint | Entries transition to notified with deterministic order |
| Payment status instapay unpaid | Booking with `instapay` + `unpaid` | Create/update booking | Supports `need_confirm` recommendation path |
| New business registration | Register payload valid | Register | Business created as unapproved; verification email sent |
| Super admin approval | Pending business exists | Approve endpoint | Business becomes publicly discoverable |

---

## 17) Validation and Error Contract Requirements

Error consistency:
- `400` validation errors (with field path when possible)
- `404` missing entity
- `409` business conflict or overlap conflicts
- `422` semantic validation where applicable

All datetime fields:
- ISO-8601 UTC in API responses.

PATCH behavior:
- Prefer returning normalized updated entity (not ambiguous partial fragments).

Ownership:
- Every admin write validates business ownership for referenced branch/service/resource/booking entities.

---

## 18) Acceptance Checklist (Sign-off)

Use this for release verification:
- [ ] Public business detail includes branch resources and staff-service links.
- [ ] Guest booking works end-to-end with customer-entered identity.
- [ ] No-preference auto assignment resolves correctly and returns assigned entities.
- [ ] Static session stats endpoint returns authoritative counts.
- [ ] Booking search supports full required fields + filters + pagination.
- [ ] Payment/status enums are aligned and safely mapped.
- [ ] Holiday precedence works (resource > branch > business-wide > recurring).
- [ ] Time-off and reservation CRUD persist and enforce overlap rules.
- [ ] Waitlist join/leave/list/notify works with deterministic state transitions.
- [ ] Business settings endpoints persist scheduling/policy/payment/notification fields.
- [ ] Verification + OTP + booking emails send with production-accessible logo.
- [ ] Super admin approval gates public visibility.

---

## 19) Future Enhancements (Prepared/Optional)

Lower-priority but planned:
- Service variants extension rules and pricing controls
- Per-service deposits overriding global setting
- Weekend day configuration in calendar settings
- OTP mobile verification step reactivation with rate limiting/expiry semantics
- Dedicated public booking-options endpoint:
  - `GET /business/:slug/booking-options?branchId=&serviceId=`
  - returns authoritative `bookingModel`, `staffOptions`, `assetOptions`, `canAutoAssign`
