# SENTINEL UI and access changes

Updated: 2026-11-18

This file records the responder, citizen, broadcast, and operations map changes made for the current improvement request. Keep it current when these flows change.

## Responder access

- Public registration creates citizen accounts only. Verifying an email does not grant responder access.
- Responders are provisioned by an administrator as separate accounts with the responder Firebase custom claim. The admin role tool refuses to promote a UID that already has a citizen profile.
- Responder data access is controlled by Firebase custom claims and deployed database rules, not by a client-side role selector.

## Citizen and evacuation views

- The responder citizen directory includes registered citizen profiles, assistance needs, shared live-location indicators, and response status controls.
- Responders can set a citizen's safety status to Safe, Needs help, Evacuated, or Staying home. The status is saved to the citizen safety-status feed and can be reflected to the citizen app.
- Citizen subscriptions no longer order by `createdAt` or cap results at 500. Firestore ordered queries omit documents that lack the ordered field, which could hide older/legacy citizen profiles from the roster.
- The evacuation overview and the people directory have separate responsibilities so the responder directory remains focused on searching and managing citizen records.

## Broadcast behavior

- Broadcasts support an All Clear notice, removal of an individual notice, and a confirmed action to clear broadcast history/current notice.
- Clearing removes the in-app broadcast state/history. It cannot retract push notifications that were already delivered to devices.
- Citizens only see the active broadcast state; responders retain their operational broadcast access when signed in.

## Operations map

- Removed weather overlays, forecast controls, and weather legends from the responder operations map. The map uses its street base layer and operational features.
- Kept marker placement, danger-area and route drawing, vulnerable-person visibility, route planning, and active distress signals.
- Feature, distress-signal, and route/people lists have a selectable 5 or 10 item display limit.
- Map feature removal now uses Realtime Database `remove()` and an inline confirmation, with visible success/failure feedback.
- Responder live-location records are shown only when `updatedAt` is within the last two minutes; the roster refreshes this freshness check every 15 seconds, so stale points disappear even if Firebase still contains an old record.
- Active foreground sharing refreshes its timestamp every 45 seconds even when the person is stationary, preventing the freshness window from hiding a valid unchanged location.
- Added searchable vulnerable-resident pages with five profiles per page and assistance filters for PWD/mobility, seniors, pregnancy, children, and medical needs. Map items can also be searched and filtered by those groups, evacuation sites, danger zones, and response sites.
- Evacuation planning roster uses five-person pages with assistance-category filters and search. Route requests now cover the five highest-priority people with marked shelters concurrently, and report when the routing service is offline or no safe site/route is available.
- The Need contact tab includes every registered citizen without a fresh location, so the evacuation roster does not silently omit unlocated residents.
- Road routing checks the three nearest eligible shelters in sequence per person to reduce bursts against the public routing demo service.
- The general responder people directory also shows five citizen records per page and retains its search and assistance filters.

## Verification notes

- Client changes do not modify Firebase security rules or Cloud Functions. Firebase deployment is separate from this UI/data-flow work.
- Citizen roster subscription currently loads the full `users` collection to include legacy profiles without `createdAt`; if the collection grows substantially, migrate/backfill that field and introduce pagination that does not exclude those records.
- Live-location records older than two minutes are hidden from responder screens. Existing stale values can remain in Realtime Database until the client disconnect cleanup runs; they will not be treated as live by the responder UI.
