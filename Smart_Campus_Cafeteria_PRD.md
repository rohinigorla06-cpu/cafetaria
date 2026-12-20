# Smart Campus Cafeteria | Product Requirements Document

**Version 1.0 · Scope frozen · PRD exercise only**  
**Decision this pilot supports:** Should I go to the cafeteria now or wait until later?

# 1. Problem and objective

Students have short lunch breaks and can’t tell before walking over how long it will take to order, how long food will take after ordering, whether seats are free, or whether their preferred item is still available. The goal is to reduce wasted trips and help students make a better-timed visit without adding significant work for cafeteria staff.

**Primary users:** Students checking on a phone. **Operational users:** Cafeteria staff responsible for menu and seating updates, and a pilot observer who samples wait times.

# 2. Frozen scope

**In scope:** One cafeteria, one lunch counter and its dining area; a QR-accessible student page; a simple authorized staff view; two separate wait estimates, a manual seating flag, and item availability. Keep existing manual order-number callouts. Begin with manual observation and updates, not a billing integration.

**Out of scope:** Ordering, payments, reservations, live seat tracking, individual order tracking, cameras, automated crowd detection, AI predictions, app installs, push alerts, or changing the cafeteria’s seating policy. No development is authorized at this stage.

# 3. What users do

1. **Student:** Opens the page from a QR code or link and checks the four signals. If a preferred item is sold out, the student can see which other listed items are confirmed available.

2. **Staff:** During lunch, the shift lead or a designated backup switches seating busy on or off when they check the dining area. Staff update individual menu items as availability changes. The student view cannot change these settings.

3. **Pilot observer:** Samples the time from joining the line to order acceptance, then from acceptance to the order number being called. Compare those timings with the ranges shown; no names or contact details needed.

**Example:** Time to order 2–4 min · Pickup after ordering 10–15 min · Seating busy · Veg meals available. These are illustrative values, not targets or promises.

# 4. Requirements and acceptance criteria

| ID | Requirement | Pass condition |
|---|---|---|
| FR-01 | Student status page opens on a phone from a QR code or direct link with no sign-in. | All four signals are readable on one page; the visitor cannot edit them. |
| FR-02 | Show estimated time to order as a range, from joining the queue to order acceptance. | With enough recent observations, show a range and its last update time. With stale or insufficient observations, show “Order wait unavailable.” |
| FR-03 | Separately show estimated pickup wait from acceptance to the order number being called. Use recent samples, not live tracking of an individual order. | A short order line can coexist with a long pickup estimate. When pickup data is stale or insufficient, show “Pickup wait unavailable” without hiding the order estimate. |
| FR-04 | Authorized staff can turn the seating-busy flag on or off after checking the dining area. Students see the reported status and its update time. | A fresh on flag shows “Seating busy”; a fresh off flag shows “Seating not busy.” When it expires, show “Seating not recently checked.” Seat status never implies a guaranteed empty seat. |
| FR-05 | Show today’s menu and each item’s status: Available, Running low, Sold out, or Not recently confirmed. | When staff mark an item Sold out, the student view shows the change on refresh and can identify other confirmed available items. An expired item observation no longer shows as available. |
| FR-06 | Show a clear closed state outside service or when staff mark the counter closed. Handle missing or expired updates independently. | A closed counter does not display a misleading zero-minute wait. Expiring one signal leaves other fresh signals intact. A failed save shows an error and does not claim an update succeeded. |

# 5. Pilot plan and readiness

1. **Review the PRD:** Walk through the long pickup, full seating, sold-out, and stale-data scenarios with the team. Resolve the operating decisions below and agree on acceptance criteria before any build.

2. **Establish a baseline:** During a few lunch rushes, observe both waits separately and spot-check items and seating. Note how students currently find out whether to go and how much time staff can spare for updates.

3. **Validate the pilot when authorized:** Compare the ranges students saw against independently timed waits; check displayed stock and seating against the counter and dining area. Ask students if the page helped them decide when to go and staff if updates fit their routine.

4. **Make the decision:** The campus pilot owner reviews test results and staff effort. Proceed only if the agreed accuracy, freshness, and usability targets are met; otherwise simplify the workflow or narrow the claims shown.

**Before sign-off:** Confirm pilot counter and lunch hours; assign the update owner and backup; agree what counts as “busy,” how long each signal stays fresh, the minimum recent wait samples, and the accuracy and staff-effort targets. These are operating settings, not additions to the frozen scope.
