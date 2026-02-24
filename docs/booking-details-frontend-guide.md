# Booking Details - Frontend Integration Guide

This guide covers the Booking Details modal functionality as shown in the UI mockups.

---

## Overview

The Booking Details modal allows admin staff to:
- View complete booking information
- Update booking status (Pending, Needs Confirmation, Confirmed, Attended, No Show)
- Update payment status (Unpaid, Paid)
- Add payment reference
- Star/mark important bookings
- Add internal business notes
- Cancel bookings

---

## Data Model

### Booking Interface
```typescript
interface Booking {
  id: string;
  
  // Customer info
  userId?: string;
  user?: User;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  
  // Service info
  serviceId: string;
  service: Service;
  branchId: string;
  branch: Branch;
  resourceId?: string;
  resource?: Resource;  // Staff member
  assetId?: string;
  asset?: Resource;     // Asset/room
  sessionId?: string;   // For STATIC mode
  session?: Session;
  
  // Timing
  startTime: string;    // ISO datetime
  endTime: string;      // ISO datetime
  
  // Status
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  paymentReference?: string;
  
  // Additional info
  partySize: number;
  notes?: string;           // Customer-facing notes
  businessNotes?: string;   // Internal staff-only notes
  isStarred: boolean;       // Marked as important
  isRequested: boolean;     // Client requested specific staff
  bookedBy: string;         // 'client' | 'admin'
  
  createdAt: string;
  updatedAt: string;
}

enum BookingStatus {
  PENDING = 'PENDING',
  NEEDS_CONFIRMATION = 'NEEDS_CONFIRMATION',
  CONFIRMED = 'CONFIRMED',
  ATTENDED = 'ATTENDED',
  CANCELLED = 'CANCELLED',
  COMPLETED = 'COMPLETED',
  NO_SHOW = 'NO_SHOW'
}

enum PaymentStatus {
  UNPAID = 'UNPAID',
  PAID = 'PAID',
  REFUNDED = 'REFUNDED',
  PARTIALLY_PAID = 'PARTIALLY_PAID'
}
```

---

## API Endpoints

### Get Booking Details
```bash
GET /admin/bookings/:id
Authorization: Bearer <admin_token>
```

**Response:**
```json
{
  "id": "cmlvp263s005qgpx8igkl1dyu",
  "userId": "user-123",
  "user": {
    "id": "user-123",
    "firstName": "Jane",
    "lastName": "Doe",
    "email": "jane@example.com",
    "mobile": "+1234567890"
  },
  "service": {
    "id": "service-123",
    "name": "Swedish Massage",
    "price": 150.00,
    "duration": 60
  },
  "resource": {
    "id": "staff-123",
    "name": "Sarah Jones",
    "type": "STAFF"
  },
  "branch": {
    "id": "branch-123",
    "name": "Downtown Spa"
  },
  "startTime": "2026-02-19T14:00:00.000Z",
  "endTime": "2026-02-19T15:00:00.000Z",
  "status": "ATTENDED",
  "paymentStatus": "PAID",
  "paymentMethod": "CARD",
  "paymentReference": "TXN-123456",
  "partySize": 1,
  "notes": "Customer prefers quiet room",
  "businessNotes": "VIP customer - priority service",
  "isStarred": true,
  "isRequested": true,
  "bookedBy": "client",
  "createdAt": "2026-02-15T10:30:00.000Z",
  "updatedAt": "2026-02-19T15:05:00.000Z"
}
```

### Update Booking Details
```bash
PATCH /admin/bookings/:id
Authorization: Bearer <admin_token>
Content-Type: application/json
```

**Request Body (all fields optional):**
```json
{
  "status": "ATTENDED",
  "paymentStatus": "PAID",
  "paymentReference": "TXN-123456",
  "paymentMethod": "CARD",
  "isStarred": true,
  "businessNotes": "VIP customer - priority service",
  "notes": "Customer prefers quiet room"
}
```

**Response:** Full updated booking object (same as GET response)

### Update Status Only (Quick Update)
```bash
PATCH /admin/bookings/:id/status
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "status": "CONFIRMED"
}
```

### Cancel Booking
```bash
PATCH /admin/bookings/:id
Authorization: Bearer <admin_token>
Content-Type: application/json

{
  "status": "CANCELLED"
}
```

Or use the delete endpoint to remove completely:
```bash
DELETE /admin/bookings/:id
Authorization: Bearer <admin_token>
```

---

## UI Implementation

### Booking Details Modal Layout

```
┌────────────────────────────────────────────────────────────────┐
│ Booking Details                                           ✕    │
├────────────────────────────────────────────────────────────────┤
│ cmlvp263s005qgpx8igkl1dyu                                      │
│                                                                │
│ Jane Doe                                                       │
│ jane@example.com                                               │
│                                                                │
│ Swedish Massage                                                │
│ Thu, Feb 19 • 2:00 PM - 3:00 PM                               │
│ with Sarah Jones • 60 min                                      │
│                                                                │
│ $150.00                                                        │
│                                                                │
│ ┌──────────┐ ┌──────┐ ┌────────────┐ ┌─────────┐              │
│ │ Attended │ │ Paid │ │ ❤ Requested│ │⭐ Starred│              │
│ └──────────┘ └──────┘ └────────────┘ └─────────┘              │
│                                                                │
│ ─────────────── UPDATE STATUS ──────────────────               │
│                                                                │
│ Booking Status                                                 │
│ ┌─────────────────────────────────────────────────────┐       │
│ │ Attended                                         ▼  │       │
│ └─────────────────────────────────────────────────────┘       │
│                                                                │
│ Payment                              Reference                 │
│ ┌────────────────────┐               ┌────────────────────┐   │
│ │ Paid            ▼  │               │ TXN-123456         │   │
│ └────────────────────┘               └────────────────────┘   │
│                                                                │
│ ⭐ Star this booking                                           │
│                                                                │
│ Business Notes                                                 │
│ ┌─────────────────────────────────────────────────────┐       │
│ │ VIP customer - priority service                      │       │
│ │                                                      │       │
│ └─────────────────────────────────────────────────────┘       │
│ Internal notes - only visible to staff                         │
│                                                                │
│ Total                                              $150.00     │
│                                                                │
│ ┌───────────────┐                    ┌───────┐ ┌─────────────┐│
│ │ Cancel Booking│                    │ Close │ │Update Status││
│ └───────────────┘                    └───────┘ └─────────────┘│
└────────────────────────────────────────────────────────────────┘
```

### Status Badges

Display these status badges based on booking state:

| Badge | Condition | Color |
|-------|-----------|-------|
| Attended | `status === 'ATTENDED'` | Green |
| Confirmed | `status === 'CONFIRMED'` | Blue |
| Pending | `status === 'PENDING'` | Yellow |
| Needs Confirmation | `status === 'NEEDS_CONFIRMATION'` | Orange |
| No Show | `status === 'NO_SHOW'` | Red |
| Cancelled | `status === 'CANCELLED'` | Gray |
| Completed | `status === 'COMPLETED'` | Green |
| Paid | `paymentStatus === 'PAID'` | Green outline |
| Unpaid | `paymentStatus === 'UNPAID'` | Red outline |
| Requested | `isRequested === true` | Pink with heart |
| Starred | `isStarred === true` | Yellow with star |

### Booking Status Dropdown Options

```typescript
const bookingStatusOptions = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'NEEDS_CONFIRMATION', label: 'Needs Confirmation' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'ATTENDED', label: 'Attended' },
  { value: 'NO_SHOW', label: 'No Show' },
];

// Note: CANCELLED and COMPLETED are typically set via specific actions,
// not from the dropdown
```

### Payment Status Dropdown Options

```typescript
const paymentStatusOptions = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAID', label: 'Paid' },
  { value: 'REFUNDED', label: 'Refunded' },
  { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
];
```

---

## React Implementation Example

```tsx
import { useState, useEffect } from 'react';

interface BookingDetailsModalProps {
  bookingId: string;
  isOpen: boolean;
  onClose: () => void;
  onUpdate: () => void;
}

export function BookingDetailsModal({ 
  bookingId, 
  isOpen, 
  onClose,
  onUpdate 
}: BookingDetailsModalProps) {
  const [booking, setBooking] = useState<Booking | null>(null);
  const [formData, setFormData] = useState({
    status: '',
    paymentStatus: '',
    paymentReference: '',
    isStarred: false,
    businessNotes: '',
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen && bookingId) {
      fetchBookingDetails();
    }
  }, [isOpen, bookingId]);

  const fetchBookingDetails = async () => {
    const response = await fetch(`/admin/bookings/${bookingId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await response.json();
    setBooking(data);
    setFormData({
      status: data.status,
      paymentStatus: data.paymentStatus,
      paymentReference: data.paymentReference || '',
      isStarred: data.isStarred,
      businessNotes: data.businessNotes || '',
    });
  };

  const handleUpdateStatus = async () => {
    setLoading(true);
    try {
      await fetch(`/admin/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(formData),
      });
      onUpdate();
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    if (!confirm('Are you sure you want to cancel this booking?')) return;
    
    await fetch(`/admin/bookings/${bookingId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: 'CANCELLED' }),
    });
    onUpdate();
    onClose();
  };

  if (!booking) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <h2>Booking Details</h2>
      <p className="booking-id">{booking.id}</p>
      
      {/* Customer Info */}
      <div className="customer-info">
        <h3>{booking.user?.firstName} {booking.user?.lastName}</h3>
        <p>{booking.user?.email || booking.customerEmail}</p>
      </div>

      {/* Service Info */}
      <div className="service-info">
        <h4>{booking.service.name}</h4>
        <p>
          {formatDate(booking.startTime)} • {formatTime(booking.startTime)} - {formatTime(booking.endTime)}
        </p>
        <p>with {booking.resource?.name} • {booking.service.duration} min</p>
      </div>

      {/* Price */}
      <p className="price">${booking.service.price.toFixed(2)}</p>

      {/* Status Badges */}
      <div className="badges">
        <StatusBadge status={booking.status} />
        <PaymentBadge status={booking.paymentStatus} />
        {booking.isRequested && <Badge icon="❤️">Requested</Badge>}
        {booking.isStarred && <Badge icon="⭐">Starred</Badge>}
      </div>

      {/* Update Form */}
      <div className="update-section">
        <h4>UPDATE STATUS</h4>
        
        <Select
          label="Booking Status"
          value={formData.status}
          onChange={(e) => setFormData({ ...formData, status: e.target.value })}
          options={bookingStatusOptions}
        />

        <div className="row">
          <Select
            label="Payment"
            value={formData.paymentStatus}
            onChange={(e) => setFormData({ ...formData, paymentStatus: e.target.value })}
            options={paymentStatusOptions}
          />
          <Input
            label="Reference"
            value={formData.paymentReference}
            onChange={(e) => setFormData({ ...formData, paymentReference: e.target.value })}
            placeholder="TXN-123456"
          />
        </div>

        <Checkbox
          checked={formData.isStarred}
          onChange={(e) => setFormData({ ...formData, isStarred: e.target.checked })}
          label="⭐ Star this booking"
        />

        <Textarea
          label="Business Notes"
          value={formData.businessNotes}
          onChange={(e) => setFormData({ ...formData, businessNotes: e.target.value })}
          placeholder="Internal notes..."
          helperText="Internal notes - only visible to staff"
        />
      </div>

      {/* Total */}
      <div className="total">
        <span>Total</span>
        <span>${booking.service.price.toFixed(2)}</span>
      </div>

      {/* Actions */}
      <div className="actions">
        <Button variant="danger" onClick={handleCancelBooking}>
          Cancel Booking
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
        <Button variant="primary" onClick={handleUpdateStatus} loading={loading}>
          Update Status
        </Button>
      </div>
    </Modal>
  );
}
```

---

## Filter Bookings by Status

```bash
GET /admin/bookings?status=PENDING
GET /admin/bookings?status=CONFIRMED
GET /admin/bookings?status=ATTENDED
```

## Filter Starred Bookings

Currently, filtering by `isStarred` would need to be done client-side or you can request this as a feature enhancement.

---

## Testing Checklist

### Booking Details Modal
- [ ] Modal opens with correct booking data
- [ ] All status badges display correctly
- [ ] Booking status dropdown shows all options
- [ ] Payment status dropdown shows Unpaid/Paid options
- [ ] Payment reference field is editable
- [ ] Star checkbox toggles correctly
- [ ] Business notes textarea saves correctly
- [ ] "Update Status" saves all changes
- [ ] "Cancel Booking" changes status to CANCELLED
- [ ] "Close" dismisses modal without saving
- [ ] Loading state shows during save

### Status Transitions
- [ ] PENDING → CONFIRMED works
- [ ] CONFIRMED → ATTENDED works
- [ ] Any status → NO_SHOW works
- [ ] Any status → CANCELLED works

### Payment Status
- [ ] UNPAID → PAID works
- [ ] Payment reference saves with payment status
- [ ] PAID status shows green badge

### Starred/Important
- [ ] Can star a booking
- [ ] Can unstar a booking
- [ ] Starred badge appears when starred

### Business Notes
- [ ] Notes save correctly
- [ ] Notes persist after modal close/reopen
- [ ] Long notes display properly
