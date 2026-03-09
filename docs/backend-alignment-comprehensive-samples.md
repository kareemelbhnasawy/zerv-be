# Backend Alignment API Samples (Comprehensive)

Last updated: 2026-02-26

This document covers aligned backend contracts and sample payloads/responses for frontend integration.

## Conventions

- Base URL in local: `http://localhost:5000`
- Some frontend clients call through proxy (`/api/proxy/...`), but backend route paths below are raw backend routes.
- Admin endpoints require JWT (`Authorization: Bearer <token>`).
- Date-time fields are ISO-8601 UTC in responses.

---

## 1) Register Wizard Completion

### POST `/admin/onboarding/complete`

Completes wizard data atomically and supports temp-ID mapping + idempotency.

Headers:

```http
Authorization: Bearer <admin_jwt>
Idempotency-Key: onboarding-20260226-001
Content-Type: application/json
```

Request body (sample):

```json
{
  "businessProfile": {
    "name": "Luxe Spa",
    "slug": "luxe-spa",
    "timezone": "Africa/Cairo",
    "description": "Spa and wellness center",
    "acceptsOnlineBooking": true,
    "mobileOnly": false
  },
  "branches": [
    {
      "tempId": "b1",
      "name": "Downtown Branch",
      "addressLine1": "20 Thawra Street",
      "city": "Cairo",
      "country": "EG",
      "formattedAddress": "20 Thawra Street, Cairo, Egypt",
      "placeId": "ChIJ-abc123",
      "phone": "+201234567890",
      "email": "downtown@luxe.com",
      "timezone": "Africa/Cairo",
      "isMainBranch": true,
      "latitude": 30.0444,
      "longitude": 31.2357,
      "workingHours": {
        "monday": { "open": "10:00", "close": "20:00", "isOpen": true }
      }
    }
  ],
  "workingHours": {
    "monday": { "open": "10:00", "close": "20:00", "isOpen": true },
    "tuesday": { "open": "10:00", "close": "20:00", "isOpen": true }
  },
  "rooms": [
    {
      "tempId": "r1",
      "name": "VIP Suite",
      "branchRef": "b1",
      "capacity": 2,
      "amenities": ["AC", "Shower"]
    }
  ],
  "services": [
    {
      "tempId": "s1",
      "name": "Deep Tissue Massage",
      "description": "60-minute session",
      "price": 120,
      "duration": 60,
      "categoryRef": "cat-4",
      "branchRefs": ["b1"],
      "staffRefs": ["st1"],
      "roomRefs": ["r1"],
      "taxRate": "custom",
      "customTaxRate": 7.5,
      "depositPercentage": 20,
      "variants": [
        { "name": "Express", "duration": 45, "price": 95 }
      ]
    }
  ],
  "staff": [
    {
      "tempId": "st1",
      "name": "Emma Dynamic",
      "role": "Therapist",
      "branchRefs": ["b1"],
      "serviceRefs": ["s1"],
      "bookingMode": "DYNAMIC",
      "workingHours": {
        "monday": {
          "isWorking": true,
          "shifts": [{ "start": "10:00", "end": "18:00" }]
        }
      }
    }
  ],
  "legal": {
    "acceptTerms": true,
    "acceptPrivacy": true,
    "marketingOptIn": false
  }
}
```

Success response (sample):

```json
{
  "businessId": "cmm2...",
  "completedAt": "2026-02-26T00:20:18.221Z",
  "mapping": {
    "branches": { "b1": "cmm2branch123" },
    "staff": { "st1": "cmm2staff456" },
    "services": { "s1": "cmm2service789" },
    "rooms": { "r1": "cmm2room321" }
  },
  "entities": {
    "branches": [{ "id": "cmm2branch123", "name": "Downtown Branch" }],
    "staff": [{ "id": "cmm2staff456", "name": "Emma Dynamic" }],
    "services": [{ "id": "cmm2service789", "name": "Deep Tissue Massage" }],
    "rooms": [{ "id": "cmm2room321", "name": "VIP Suite" }]
  }
}
```

Idempotency replay response (same key + same payload):

```json
{
  "businessId": "cmm2...",
  "completedAt": "2026-02-26T00:20:18.221Z",
  "mapping": { "branches": { "b1": "cmm2branch123" }, "staff": {}, "services": {}, "rooms": {} },
  "entities": { "branches": [], "staff": [], "services": [], "rooms": [] },
  "idempotencyReplay": true
}
```

Idempotency mismatch (same key + different payload):

```json
{
  "statusCode": 409,
  "message": "Idempotency-Key was already used with a different payload"
}
```

Validation error (invalid ref):

```json
{
  "statusCode": 400,
  "message": "Onboarding validation failed",
  "errors": [
    {
      "path": "services[0].roomRefs",
      "message": "Room reference \"r999\" does not exist"
    }
  ]
}
```

---

## 2) Scheduling Exceptions (Holiday Hours / Overrides)

### POST `/admin/scheduling/exceptions`

Create business-wide, branch-level, or resource-level exception.

Business-wide request:

```json
{
  "date": "2026-04-10",
  "reason": "Eid Holiday",
  "isAvailable": false
}
```

Branch override request:

```json
{
  "date": "2026-04-10",
  "branchId": "branch-id",
  "reason": "Branch opens half-day",
  "startTime": "12:00",
  "endTime": "18:00",
  "isAvailable": true
}
```

Resource override request:

```json
{
  "date": "2026-04-10",
  "resourceId": "staff-or-room-resource-id",
  "reason": "Doctor unavailable",
  "isAvailable": false
}
```

### PATCH `/admin/scheduling/exceptions/:id`

Request:

```json
{
  "resourceId": "resource-id",
  "reason": "Updated rule",
  "isAvailable": false
}
```

Response sample:

```json
{
  "id": "exception-id",
  "date": "2026-04-10T00:00:00.000Z",
  "startTime": null,
  "endTime": null,
  "reason": "Updated rule",
  "isAvailable": false,
  "resourceId": "resource-id",
  "branchId": null,
  "scope": "RESOURCE",
  "precedence": 3
}
```

### GET `/admin/scheduling/exceptions?branchId=&resourceId=&includeBusinessWide=true`

Response entries include normalized fields:

```json
[
  {
    "id": "...",
    "date": "2026-04-10T00:00:00.000Z",
    "scope": "BUSINESS",
    "precedence": 1
  },
  {
    "id": "...",
    "date": "2026-04-10T00:00:00.000Z",
    "scope": "BRANCH",
    "precedence": 2
  },
  {
    "id": "...",
    "date": "2026-04-10T00:00:00.000Z",
    "scope": "RESOURCE",
    "precedence": 3
  }
]
```

### DELETE `/admin/scheduling/exceptions/:id`

Response sample:

```json
{
  "id": "exception-id",
  "scope": "BUSINESS",
  "precedence": 1,
  "message": "Business-wide exception deleted successfully"
}
```

---

## 3) Staff Time Off

### POST `/admin/scheduling/time-off`

Request:

```json
{
  "staffId": "staff-resource-id",
  "branchId": "branch-id",
  "startTime": "2026-03-12T09:00:00.000Z",
  "endTime": "2026-03-12T17:00:00.000Z",
  "allDay": false,
  "reason": "Vacation",
  "note": "Family trip",
  "approvalStatus": "PENDING",
  "rejectOverlaps": true
}
```

Response:

```json
{
  "id": "timeoff-id",
  "businessId": "business-id",
  "branchId": "branch-id",
  "staffId": "staff-resource-id",
  "startTime": "2026-03-12T09:00:00.000Z",
  "endTime": "2026-03-12T17:00:00.000Z",
  "allDay": false,
  "reason": "Vacation",
  "note": "Family trip",
  "approvalStatus": "PENDING",
  "createdAt": "2026-02-26T01:01:00.000Z",
  "updatedAt": "2026-02-26T01:01:00.000Z"
}
```

Overlap rejection sample:

```json
{
  "statusCode": 400,
  "message": "Overlapping time-off entry already exists"
}
```

### GET `/admin/scheduling/time-off?branchId=...&fromDate=2026-03-01&toDate=2026-03-31`

Response sample:

```json
[
  {
    "id": "timeoff-id",
    "staff": { "id": "staff-resource-id", "name": "Emma Dynamic", "branchId": "branch-id" },
    "branch": { "id": "branch-id", "name": "Downtown Branch" },
    "startTime": "2026-03-12T09:00:00.000Z",
    "endTime": "2026-03-12T17:00:00.000Z",
    "approvalStatus": "APPROVED"
  }
]
```

### PATCH `/admin/scheduling/time-off/:id`

Request:

```json
{
  "approvalStatus": "APPROVED",
  "note": "Approved by manager"
}
```

Response: updated entity.

### DELETE `/admin/scheduling/time-off/:id`

Response: deleted entity.

---

## 4) Time Reservations

### POST `/admin/scheduling/reservations`

Request:

```json
{
  "branchId": "branch-id",
  "startTime": "2026-03-13T09:00:00.000Z",
  "endTime": "2026-03-13T12:00:00.000Z",
  "staffIds": ["staff-resource-id"],
  "roomIds": ["room-resource-id"],
  "reason": "Internal training",
  "note": "Block for onboarding",
  "rejectOverlaps": true
}
```

Response:

```json
{
  "id": "reservation-id",
  "businessId": "business-id",
  "branchId": "branch-id",
  "startTime": "2026-03-13T09:00:00.000Z",
  "endTime": "2026-03-13T12:00:00.000Z",
  "staffIds": ["staff-resource-id"],
  "roomIds": ["room-resource-id"],
  "reason": "Internal training",
  "note": "Block for onboarding",
  "rejectOverlaps": true,
  "createdByAdminId": "admin-id"
}
```

Overlap rejection sample:

```json
{
  "statusCode": 400,
  "message": "Overlapping reservation exists for one or more selected staff/rooms"
}
```

### GET `/admin/scheduling/reservations?branchId=...&fromDate=2026-03-01&toDate=2026-03-31`

Response sample:

```json
[
  {
    "id": "reservation-id",
    "branch": { "id": "branch-id", "name": "Downtown Branch" },
    "createdByAdmin": { "id": "admin-id", "name": "Spa Admin", "email": "spa-admin@bookly.com" },
    "staffIds": ["staff-resource-id"],
    "roomIds": ["room-resource-id"],
    "startTime": "2026-03-13T09:00:00.000Z",
    "endTime": "2026-03-13T12:00:00.000Z"
  }
]
```

### PATCH `/admin/scheduling/reservations/:id`

Request:

```json
{
  "reason": "Updated reason",
  "note": "Updated note",
  "staffIds": ["staff-resource-id-1", "staff-resource-id-2"]
}
```

Response: updated entity.

### DELETE `/admin/scheduling/reservations/:id`

Response: deleted entity.

---

## 5) Branch Status + Extended Branch Fields

### POST `/admin/branches`

Request:

```json
{
  "name": "Downtown Branch",
  "address": "20 Thawra Street, Cairo",
  "email": "downtown@luxe.com",
  "city": "Cairo",
  "country": "EG",
  "formattedAddress": "20 Thawra Street, Cairo, Egypt",
  "placeId": "ChIJ-abc123",
  "timezone": "Africa/Cairo",
  "workingHours": {
    "monday": { "open": "10:00", "close": "20:00", "isOpen": true }
  },
  "isActive": true,
  "mobile": "+201234567890",
  "latitude": 30.0444,
  "longitude": 31.2357,
  "serviceIds": ["service-id-1"]
}
```

Response includes persisted branch + `services` + `resources`.

### PATCH `/admin/branches`

Request:

```json
{
  "id": "branch-id",
  "timezone": "Europe/London",
  "city": "London",
  "country": "UK",
  "formattedAddress": "Updated address",
  "isActive": true
}
```

Response includes updated branch.

### PATCH `/admin/branches/:id/status`

Request:

```json
{ "isActive": false }
```

Response sample:

```json
{
  "id": "branch-id",
  "name": "Downtown Branch",
  "isActive": false
}
```

### GET `/admin/branches`

Response includes metadata fields and `staffIds` helper list per branch.

---

## 6) Service Advanced Operational Fields

### POST `/admin/services`

Request:

```json
{
  "name": "Express Facial",
  "description": "Quick facial",
  "location": "Downtown",
  "price": 80,
  "duration": 45,
  "bookingInterval": 20,
  "paddingTime": 5,
  "processingTime": 10,
  "parallelClients": 2,
  "clientSettings": {
    "requireNotes": true,
    "preForm": "skin_profile"
  },
  "branchIds": ["branch-id"],
  "categoryIds": ["category-id"]
}
```

Response includes those fields persisted.

### PATCH `/admin/services`

Request:

```json
{
  "id": "service-id",
  "bookingInterval": 15,
  "paddingTime": 3,
  "processingTime": 8,
  "parallelClients": 1,
  "clientSettings": {
    "requireNotes": false,
    "prepForm": true
  }
}
```

Response includes updated fields.

---

## 7) Service Addons

### Admin create addon: POST `/admin/services/:serviceId/addons`

Request:

```json
{
  "name": "Hot Stones",
  "description": "Add hot stones",
  "price": 15,
  "isActive": true
}
```

Response:

```json
{
  "id": "addon-id",
  "serviceId": "service-id",
  "name": "Hot Stones",
  "description": "Add hot stones",
  "price": 15,
  "isActive": true,
  "createdAt": "2026-02-26T01:20:00.000Z",
  "updatedAt": "2026-02-26T01:20:00.000Z"
}
```

### Admin list addons: GET `/admin/services/:serviceId/addons`

Returns active + inactive (admin list).

### Admin update addon: PATCH `/admin/services/addons/:addonId`

Request:

```json
{ "price": 18, "isActive": false }
```

### Admin delete addon: DELETE `/admin/services/addons/:addonId`

Response:

```json
{ "message": "Addon deleted successfully" }
```

### Public list addons: GET `/services/:id/addons`

Returns active addons only.

---

## 8) Booking Addons in Booking Creation

Supported on:

- `POST /admin/bookings`
- `POST /bookings/guest`
- `POST /bookings` (USER auth)

Request sample:

```json
{
  "serviceId": "service-id",
  "branchId": "branch-id",
  "startTime": "2026-03-20T14:00:00.000Z",
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+201234567890",
  "staffId": "no-preference",
  "roomId": "",
  "addons": [
    { "addonId": "addon-id-1", "quantity": 2 },
    { "addonId": "addon-id-2", "quantity": 1 }
  ]
}
```

Booking response sample (enriched):

```json
{
  "id": "booking-id",
  "bookingReference": "BK-ABC12345",
  "appointmentStatus": "confirmed",
  "paymentStatus": "unpaid",
  "staffId": "staff-resource-id",
  "staffName": "Emma Dynamic",
  "roomId": "room-resource-id",
  "roomName": "VIP Suite",
  "sessionId": null,
  "partySize": 1,
  "addons": [
    {
      "id": "booking-addon-id-1",
      "addonId": "addon-id-1",
      "name": "Hot Stones",
      "quantity": 2,
      "unitPrice": 15,
      "totalPrice": 30
    },
    {
      "id": "booking-addon-id-2",
      "addonId": "addon-id-2",
      "name": "Aromatherapy",
      "quantity": 1,
      "unitPrice": 10,
      "totalPrice": 10
    }
  ],
  "addonsTotal": 40
}
```

Addon validation error sample:

```json
{
  "statusCode": 400,
  "message": "One or more selected addons are invalid for the selected service"
}
```

---

## 9) Remaining Settings Tabs (Dedicated Endpoints)

Admin endpoints:

- `PATCH /admin/settings/calendar`
- `PATCH /admin/settings/branding`
- `PATCH /admin/settings/customer`

Business endpoints (same payloads):

- `PATCH /business/settings/calendar`
- `PATCH /business/settings/branding`
- `PATCH /business/settings/customer`

### PATCH `/business/settings/calendar` sample

```json
{
  "weekendDays": ["sunday"]
}
```

Response sample (full normalized settings object):

```json
{
  "businessId": "business-id",
  "calendarSettings": {
    "weekendDays": ["sunday"]
  }
}
```

### PATCH `/business/settings/branding` sample

```json
{
  "brandName": "Luxe Spa",
  "primaryColor": "#112233",
  "logo": "asset-file-id"
}
```

### PATCH `/business/settings/customer` sample

```json
{
  "requirePhone": true,
  "requireEmail": true,
  "guestCheckout": true
}
```

---

## 10) Already Aligned (Quick Contract Pointers)

### Booking mode transition (staff/assets)

- `GET /admin/staff/:id/booking-mode-status`
- `GET /admin/assets/:id/booking-mode-status`
- `PATCH /admin/staff`
- `PATCH /admin/assets`
- `DELETE /admin/staff/:id/booking-mode-transition`
- `DELETE /admin/assets/:id/booking-mode-transition`

Canonical status response:

```json
{
  "currentBookingMode": "DYNAMIC",
  "pendingBookingMode": "STATIC",
  "effectiveDate": "2026-03-02T14:30:00.000Z",
  "latestExistingBookingEnd": "2026-03-02T14:30:00.000Z",
  "hasFutureBookings": true,
  "canApplyImmediately": false
}
```

### Waitlist

- `POST /waitlist/join`
- `POST /waitlist/leave`
- `GET /waitlist`
- `POST /waitlist/notify`

Join sample:

```json
{
  "serviceId": "service-id",
  "branchId": "branch-id",
  "slotStart": "2026-03-20T14:00:00.000Z",
  "resourceId": "optional-resource-id",
  "customerName": "John Doe",
  "customerEmail": "john@example.com",
  "customerPhone": "+201234567890",
  "partySize": 1,
  "notes": "Call me if available"
}
```

---

## 11) Common Error Patterns

Validation (`400`) sample:

```json
{
  "statusCode": 400,
  "message": "Overlapping reservation exists for one or more selected staff/rooms"
}
```

Not found (`404`) sample:

```json
{
  "statusCode": 404,
  "message": "Reservation entry not found"
}
```

Conflict (`409`) sample:

```json
{
  "statusCode": 409,
  "message": "Idempotency-Key was already used with a different payload"
}
```

---

## 12) FE Integration Notes

- For exception rendering, use `precedence` and `scope` directly.
- For branch toggles, call status endpoint and treat inactive branches as non-bookable.
- For booking forms, pass `addons[]` only if selected; backend safely handles empty/omitted.
- For onboarding retries, always re-use same `Idempotency-Key` for same payload.
- For list/details/edit consistency, consume enriched booking shape (`addons`, `addonsTotal`, payment mapping fields, resolved staff/room names).
