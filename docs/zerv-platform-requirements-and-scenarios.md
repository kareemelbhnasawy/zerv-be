# Zerv Platform Requirements And Scenario Specification

Version: 1.0  
Scope date: 2026-02-28  
Applies to: Customer web flow + Business dashboard flow (multi-branch)

## 1) Product Purpose
Zerv is a two-sided booking platform:
- Customer side: discover businesses, browse services, and book appointments.
- Business side: manage branches, resources (staff/rooms/assets), schedules, services, bookings, payments, and settings.

Primary objective:
- Ensure booking outcomes are reliable, availability is accurate, and data persists across sessions/devices.

## 2) Roles And Access

### 2.1 Customer (guest/authenticated)
- Can browse categories/businesses/services.
- Can book (guest or logged in).
- Can view/edit profile, bookings, favorites.
- Can join/leave waitlist when slots are unavailable.

### 2.2 Business Admin
- Owns one business with one or more branches.
- Manages staff, rooms/assets, services, schedules, bookings, settings.
- Can notify waitlist entries and transition booking modes.

### 2.3 Staff/Resource (operational entities)
- Not a direct web role in this spec.
- Used by booking engine for availability and assignment.

### 2.4 Super Admin (optional governance)
- Approvals and platform-level operations where configured.

## 3) Core Domain Model
- Business
- Branch
- Resource
  - STAFF
  - ASSET (ROOM/EQUIPMENT/etc.)
- Service
- Service Category
- Session (fixed/static schedule unit)
- Booking
- WaitlistEntry
- ScheduleException (resource/branch/business-wide)
- Settings (booking, scheduling, notification, payment, calendar, branding, customer)

Key invariants:
- Every booking belongs to one business + branch + service.
- Staff/room assignment must belong to the same branch and support the service.
- Availability must be validated at booking submit time (not only at display time).

## 4) End-To-End Business Journeys

## 4.1 Business Onboarding
Required outcomes:
- Business profile persisted.
- Branches persisted (single or multiple).
- Working hours persisted.
- Services persisted and linked to branches/resources.
- Staff persisted and linked to branches/services.
- Rooms/assets persisted and linked to branches/services.
- Legal consents persisted.

Behavior:
- Minimal `/business/register` creates account/business shell.
- Full onboarding completion persists wizard payload transactionally via `/admin/onboarding/complete`.
- Supports temp IDs and mapping replacement.
- Supports idempotency key replay safety.

## 4.2 Daily Business Operations
- Calendar loads by branch/resource/date.
- Booking drawer supports create/edit/reschedule/cancel.
- Availability source must be backend live availability (no silent fallback for booking confirmation).
- Fixed/Flex transitions are queued or immediate based on future bookings.
- Waitlist list/notify flows available for full slots.

## 4.3 Customer Booking Journey
1. Discover business/service.
2. Select branch + service + (optional) staff preference.
3. Select available time.
4. Enter details.
5. Confirm booking or join waitlist.
6. Receive confirmation (UI + notification/email).

Reliability rule:
- Selected slot must be revalidated on submit.
- If stale, return user to slot selection with clear message.

## 5) Functional Requirements By Module

## 5.1 Customer: Landing, Search, Business Details
- Category list visible and mobile-friendly.
- Search supports business/service discovery.
- Business details route resolves by slug (`/business/by-slug/:slug`).
- Business logo/cover should display from resolved URL fields (e.g., `logoUrl`, `coverImageUrl`).
- Desktop/mobile nav actions route correctly (appointments/favorites/profile).

## 5.2 Customer: Booking Modal
- Supports multi-service selection and ordering.
- Staff list filtered by:
  - selected branch
  - selected service linkage
  - active staff only
- Availability fetched from backend for selected service/branch/date/(optional staff).
- Show only returned available slots for booking.
- If no slots, allow waitlist path.
- Submit performs fresh availability check before create booking.
- If conflict response occurs, clear stale slot and return to booking step.

## 5.3 Customer: Waitlist
- Join waitlist when no slots exist.
- Leave waitlist by entry + matching contact.
- Admin notify supported from business side.
- Statuses: ACTIVE, NOTIFIED, LEFT, EXPIRED, BOOKED.

## 5.4 Customer: Profile
- Stats (bookings/favorites/rating) must come from backend, not static placeholders.
- Bookings/favorites tabs must reflect real user data.

## 5.5 Business: Calendar + Appointments
- Day/week views for resources.
- Appointment drawer optimized for high-volume static/fixed sessions.
- Status vocabulary: Attended/No-show/Confirmed/Pending, etc.
- Payment reference visible where required.
- Week overflow uses popover list, not forced navigation.

## 5.6 Business: Staff/Rooms/Resources
- Staff and room add/edit dialogs centered and consistent.
- Staff booking mode labels: Fixed/Flex terminology.
- Transition dialog must explain impact and effective timing.
- Room/session UI should show capacity in fixed mode.
- Resource filtering should exclude unusable entries (e.g., capacity zero where applicable).

## 5.7 Business: Branches
- Branch editor supports step flow with clear selected-step styling.
- Persist branch metadata fields:
  - email/city/country/formattedAddress/placeId/timezone/workingHours/isActive
- Branch active/inactive status persisted and enforced in booking availability.

## 5.8 Business: Services/Categories
- Categories panel should be clear and stable.
- Services list and dashboard counters scoped to business-owned services only.
- "Uncategorized" display mapped to "Other" where desired in UI language.
- Service editor supports tax/customTax/deposit and operational timing fields.

## 5.9 Business: Settings
- Dedicated save flows for:
  - scheduling
  - booking-policies
  - notifications
  - payment
  - calendar
  - branding
  - customer
- No-show threshold validation.
- Overbooking mode supports percentage/fixed.
- Notification channels include push for cancellation alerts.

## 5.10 Auth And Session Routing
- 401/expired token handling:
  - Dashboard/private business flows -> redirect to `/en/login`
  - Customer flows -> redirect to `/en/customer/login`
- 403 handling remains authorization-specific (not auth-expired redirect rule).

## 6) Booking Engine Rules (Critical)

## 6.1 Availability Contract
Availability endpoint must represent free slots at request time for given:
- serviceId
- branchId
- date
- optional resourceId (staff/room)

## 6.2 Submit-Time Protection
- Booking create must enforce final conflict checks server-side.
- Frontend must always revalidate before create request.
- Conflict response should include actionable message.

## 6.3 Race Condition Handling
- If slot becomes unavailable between selection and submit:
  - frontend clears selected slot
  - returns user to slot step
  - prompts re-selection

Optional hardening:
- Slot hold/token reservation to reduce race windows.

## 6.4 Booking Mode
- Flex (dynamic): rolling time-slot availability by service duration/interval.
- Fixed (static): session-based capacity bookings.
- Mode transition:
  - immediate if no future bookings
  - queued with effective date if future bookings exist
  - cancel transition endpoint supported where pending

## 7) Notification And Email Requirements
- Booking confirmation email with:
  - business branding (logo/colors)
  - service/date/time/staff/branch/reference
  - payment summary and instructions
- OTP email template with:
  - Zerv branding
  - clear action and expiration
  - consistent style across auth surfaces
- Waitlist notification events for admin/customer flows.

## 8) Scenario Catalog (Primary QA Matrix)

Each scenario includes actor, preconditions, expected result.

1. Guest books available slot with no staff preference -> booking success.
2. Guest books available slot with exact staff -> booking success.
3. Logged-in customer books available slot -> booking success linked to account.
4. Availability returns empty -> waitlist option displayed.
5. Join waitlist without contact and no userId -> blocked with validation.
6. Join waitlist with email only -> success.
7. Leave waitlist with mismatched contact -> blocked.
8. Slot selected then taken by another user before submit -> user returned to slot step.
9. Availability request fails -> booking progression blocked until refetch.
10. Business toggles staff mode Flex->Fixed with future bookings -> pending transition with effective date.
11. Business toggles mode with no future bookings -> immediate apply.
12. Business cancels pending transition -> status reverts pending mode to null.
13. Staff filtered by service+branch in customer modal -> only valid staff shown.
14. Branch set inactive -> bookings for branch blocked.
15. Branch editor saves workingHours/timezone/address metadata -> persisted and reload-safe.
16. Service with `taxRate=custom` and missing `customTaxRate` -> validation error.
17. Service with operational fields updates -> persisted and returned.
18. Dashboard service count for business -> only business services counted.
19. Profile stats for customer with no bookings/favorites -> shows 0/0.
20. 401 in dashboard API call -> redirects to `/en/login`.
21. 401 in customer flow API call -> redirects to `/en/customer/login`.
22. Business details by old ID in slug endpoint -> not found; slug route should be used.
23. Business details image URL present (`logoUrl`) -> image loads in UI.
24. Calendar new appointment uses live availability -> no local-only phantom slots.
25. Week overflow +N click -> opens list popover and can open selected booking.
26. Fixed session stats endpoint used -> displays attended/total and status counts correctly.
27. Notification settings save with push channel -> persisted.
28. Payment settings save with accepted methods/tax/deposit -> persisted.
29. No-show policy restrictAfterCount < 1 -> validation error.
30. Register wizard completion replay with same idempotency key/payload -> replay success, no duplicates.

## 9) Non-Functional Requirements
- Data integrity: no local-only writes for persisted business operations.
- Consistency: frontend and backend terminology must align (Fixed/Flex, Attended).
- Performance: availability interactions should be responsive on mobile.
- Resilience: graceful error states for network/API failures.
- Observability: log booking conflicts, waitlist operations, transition operations.
- Security: role-protected admin endpoints; JWT enforcement.

## 10) Deferred/Out Of Scope (Current)
- Coupon system integration.
- Wishlist feature integration.
- Calendar templates cross-device sync (explicitly deferred).

## 11) Backend Alignment Checklist (Current + Future)

Already required and expected:
- Accurate `/bookings/availability` by service/branch/resource/date.
- Conflict-safe booking create with clear 409 semantics.
- Waitlist CRUD + notify + listing.
- Booking mode status/transition endpoints for staff/assets.
- Dedicated settings patch endpoints (all tabs in use).
- Full onboarding completion endpoint with mapping/idempotency.

Recommended future hardening:
- Slot hold/token model:
  - availability returns `slotToken` + TTL
  - create booking consumes token atomically
- Standardized error codes (machine-readable) in addition to messages.
- Idempotency support for booking create to protect against retry duplicates.

## 12) Acceptance Definition
The system is accepted when:
- All critical booking paths persist correctly and no stale-slot booking reaches confirmation.
- Business operational changes persist across reloads and devices.
- Role-based unauthorized handling is deterministic and route-correct.
- Customer-facing and business-facing key metrics are sourced from backend, not static placeholders.
- Scenario catalog pass rate is 100% for P0/P1 paths.

