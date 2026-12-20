# Smart Campus Cafeteria | Technical Requirements Document (TRD)

**Source:** Smart_Campus_Cafeteria_PRD.md (Version 1.0, scope frozen, PRD exercise only)  
**Refinement:** Smart_Campus_Cafeteria_PRD_Refinement.md  
**Status:** Pre-authorization design artifact  
**Build authorization:** NONE — Per PRD §1, "No development is authorized at this stage."  
**Purpose:** This TRD specifies how the system would be built *if and when* the pilot is authorized. It is a planning document only; it does not authorize, fund, or schedule any development.

---

## 1. Goals and non-goals

### Goals
- Deliver a phone-browser student status page (QR/link, no sign-in) showing four signals: order-wait range, pickup-wait range, seating-busy flag, menu item availability.
- Deliver a simple authorized staff view to update seating, item availability, and counter state.
- Handle stale/expired data independently per signal with clear "unavailable" / "not recently checked" / "not recently confirmed" messages.
- Never show a misleading zero-minute wait for a closed counter.

### Non-goals (explicitly out of scope per PRD)
- Ordering, payments, reservations, live seat tracking, individual order tracking.
- Cameras, automated crowd detection, AI predictions, push alerts, app installs.
- Billing integration.
- Any change to cafeteria seating policy.
- Development prior to pilot sign-off.

---

## 2. System architecture (high-level)

```
┌─────────────┐      HTTPS         ┌──────────────────┐
│  Student    │ ◄─────────────────► │  Public API      │
│  (phone,    │   read-only JSON   │  (student view)  │
│   no sign-in)│                    └────────┬─────────┘
└─────────────┘                             │
                                            │
┌─────────────┐      HTTPS         ┌────────▼─────────┐
│   Staff     │ ◄─────────────────► │  Staff API       │
│  (authorized│   read + write JSON│  (staff view)    │
│   view)     │                    └────────┬─────────┘
└─────────────┘                             │
                                            ▼
                                    ┌───────────────┐
                                    │  State store  │
                                    │ (signals +    │
                                    │  timestamps)  │
                                    └───────────────┘
```

**Deployment model (pre-authorization recommendation):**
- A single lightweight backend service or serverless function host for the API.
- A simple key-value / document store (or single structured JSON store) holding the current value, update timestamp, and TTL for each signal.
- Static frontend for the student page (QR-linked URL); simple server-rendered or static staff page behind authentication.
- No databases for orders, customers, or seat-level data — per PRD scope.

---

## 3. Data model

### 3.1 Signals (one row per signal type)

| Field | Type | Description |
|-------|------|-------------|
| signal_id | string | e.g., `order_wait`, `pickup_wait`, `seating`, `counter_state` |
| current_value | string/JSON | Last staff-saved value (range text, "busy"/"not_busy", "open"/"closed") |
| updated_at | timestamp | When staff last successfully saved |
| ttl_seconds | integer | Freshness window for this signal type |
| min_samples | integer | (wait signals only) minimum recent samples to display a range |

### 3.2 Wait observations (pilot sampling)

| Field | Type | Description |
|-------|------|-------------|
| observation_id | string | Unique ID |
| wait_type | enum | `order_wait` \| `pickup_wait` |
| minutes | number | Observed wait duration |
| recorded_at | timestamp | When the pilot observer recorded it |

*Note: Observations are aggregated into ranges by the backend; no individual order or student is tracked.*

### 3.3 Menu items

| Field | Type | Description |
|-------|------|-------------|
| item_id | string | e.g., `veg_meal_01` |
| name | string | Display name |
| status | enum | `available` \| `running_low` \| `sold_out` \| `not_recently_confirmed` |
| updated_at | timestamp | Last staff confirmation |

### 3.4 Staff audit (optional, minimal)

| Field | Type | Description |
|-------|------|-------------|
| event_id | string | Unique ID |
| staff_id | string | Authorized staff identifier |
| action | string | e.g., `toggle_seating`, `update_item`, `mark_closed` |
| target | string | Signal or item affected |
| created_at | timestamp | When the action occurred |

*Note: No student names, contact details, or order data are stored.*

---

## 4. API specification

### 4.1 Public student API (read-only, no auth)

**GET /api/signals**  
Returns all four signals with freshness evaluation.

Response:
```json
{
  "counter_state": "open",
  "order_wait": {
    "display": "2–4 min",
    "updated_at": "2026-12-20T12:30:00Z",
    "status": "fresh"
  },
  "pickup_wait": {
    "display": "10–15 min",
    "updated_at": "2026-12-20T12:25:00Z",
    "status": "fresh"
  },
  "seating": {
    "display": "busy",
    "updated_at": "2026-12-20T12:20:00Z",
    "status": "fresh"
  },
  "menu": [
    { "item_id": "veg_meal_01", "name": "Veg Meal", "status": "available" },
    { "item_id": "chicken_meal_02", "name": "Chicken Meal", "status": "sold_out" }
  ],
  "server_time": "2026-12-20T12:35:00Z"
}
```

Freshness rules applied by the API:
- If `counter_state` = `closed` → all wait signals suppressed; student page shows Closed state.
- If `now - updated_at > ttl_seconds` → signal status = `stale`; frontend shows the configured unavailable message.
- If `min_samples` not met (wait signals) → `status: "insufficient"`.

### 4.2 Staff API (authorized, write + read)

Authentication: simple bearer token or session cookie for shift lead / designated backup only. Student view has no write access.

**POST /api/staff/seating**  
Body: `{ "seating": "busy" \| "not_busy" }`  
Effect: sets seating signal, `updated_at = now`.

**POST /api/staff/item/{item_id}**  
Body: `{ "status": "available" \| "running_low" \| "sold_out" \| "not_recently_confirmed" }`  
Effect: updates that item only; other items unchanged.

**POST /api/staff/counter**  
Body: `{ "state": "open" \| "closed" }`  
Effect: sets counter state; when `closed`, student page shows Closed regardless of wait freshness.

**GET /api/staff/signals**  
Returns current state of all signals for the staff dashboard.

Error handling:
- Failed save → HTTP 4xx/5xx with error message; frontend must not display success or update time.
- Unauthorized staff attempt → HTTP 401/403.

---

## 5. Frontend specification

### 5.1 Student page (mobile browser, no sign-in)

**Layout:** Single scrollable page, four stacked signal cards.

| Card | Content | Stale/insufficient fallback |
|------|---------|------------------------------|
| Service status | Open / Closed banner | Closed if counter closed or outside lunch hours |
| Time to order | Range + "Updated X min ago" | "Order wait unavailable." |
| Pickup after ordering | Range + "Updated X min ago" | "Pickup wait unavailable." (order estimate still shows if fresh) |
| Seating | "Seating busy" / "Seating not busy" + time | "Seating not recently checked." |
| Today's menu | Item list with status chips | Expired items show "Not recently confirmed," never "Available." |

**Behavior rules:**
- No inputs, no ordering, no payment fields.
- Footer note: "Status updated manually by cafeteria staff. Not a guarantee of seat or item availability."
- Page reflects counter closed state before any wait ranges.

### 5.2 Staff view (authorized)

**Layout:** Simple dashboard, three sections.

1. **Seating toggle** — Busy / Not busy, with last update time. Save → success shows update time; failure shows error message.
2. **Menu item list** — Each item with a status selector (Available / Running low / Sold out / Not recently confirmed). Per-item save with success/error feedback.
3. **Counter state** — Open / Closed toggle.

**Security:** Staff view requires authorization. Student view cannot reach staff endpoints.

---

## 6. Signal lifecycle logic

For every signal, the API applies this evaluation on each student read:

```
if counter_state == "closed" (and signal is a wait):
    → suppress wait; student sees Closed state

elif now - updated_at > ttl_seconds:
    → stale
    → order/pickup: "… unavailable"
    → seating: "Seating not recently checked."
    → menu item: "Not recently confirmed"

elif min_samples not met (wait signals only):
    → insufficient
    → "… unavailable"

else:
    → fresh
    → show value + "Updated X min ago"
```

**Independence:** Expiring or missing one signal does not affect others (PRD FR-06).

---

## 7. Security and authorization

- **Student access:** No authentication, no sign-in, read-only. QR code or direct link only.
- **Staff access:** Requires named staff credentials (shift lead or designated backup). No student data exposed.
- **Data minimization:** No names, contact details, order IDs, or payment data stored or transmitted.
- **Failed writes:** Never claim success; show error and preserve previous state on the student page.

---

## 8. Deployment and operations (pre-authorization)

- Host: single region, low-cost serverless or container option.
- HTTPS required for public student page.
- Backup staff: at least two authorized staff accounts.
- Observability: simple logs for save failures and API errors; no user tracking.
- Pilot operations: staff updates manually during lunch; pilot observer records samples separately (paper or simple log, no integration).

---

## 9. Pilot readiness checklist (when authorized)

- [ ] Lunch hours and pilot counter confirmed.
- [ ] Update owner and backup assigned and trained.
- [ ] "Busy" seating definition agreed.
- [ ] TTL per signal configured in backend.
- [ ] Minimum wait samples configured.
- [ ] Accuracy target (e.g., % of sampled waits inside displayed range) agreed.
- [ ] Staff-effort target (max minutes per shift) agreed.
- [ ] Student page tested on common phone browsers.
- [ ] Staff save success/failure flows tested.
- [ ] Stale-signal fallback messages verified for all four signals.

---

## 10. Explicitly out of scope (from PRD)

- Ordering, payments, reservations.
- Live seat tracking, individual order tracking, cameras, automated crowd detection.
- AI predictions, push alerts, app installs.
- Billing integration.
- Changes to cafeteria seating policy.
- Any development before pilot sign-off.

---

## Appendix A: Traceability to PRD

| PRD ref | TRD section |
|---------|-------------|
| FR-01 | §5.1, §4.1 |
| FR-02 | §4.1 (order_wait), §6 |
| FR-03 | §4.1 (pickup_wait), §6 |
| FR-04 | §4.2 (seating), §5.2 |
| FR-05 | §4.2 (menu items), §5.1 |
| FR-06 | §4.1, §6, §5.1 (closed state) |
| §5 pilot plan | §9 |
| Out-of-scope | §1, §10 |
