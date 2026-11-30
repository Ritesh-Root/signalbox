# SignalBox MVP

One live control room for large events. Built for SOA TechXpress 2026, problem statement
**TX-MGT-02**: *Integrated Event Operations Management and Real-Time Incident Response System
for Large-Scale Institutional Events*. Team: The Chosen One's.

```
Attendee scans a zone QR poster → report form (no app, location from the poster)
  → auto-triage (type + priority P1–P3, duplicate reports merged)
  → nearest free responder with the right skill gets the alert + SOP checklist
  → acknowledgement clock (P1 60 s · P2 3 min · P3 10 min)
  → no ack? escalate: next responder → zone supervisor → control room (108 / 112)
  → on scene → resolved → full time-stamped timeline and after-action review
```

## Run it

Needs Node.js 20 or newer.

```bash
npm install
npm run demo     # demo mode: ack windows x0.25 (P1 = 15 s) so escalation is visible in a live demo
npm start        # real timings
npm test         # engine tests (triage, dispatch, dedupe, escalation ladder, crowd alerts)
npm run reset    # clear saved state
```

Then open:

| Page | URL | Who uses it |
|---|---|---|
| Control room | http://localhost:3000/control | Organisers: live venue map, incident queue, zone headcounts |
| Responder app | http://localhost:3000/responder | Medics, security, volunteers, supervisors (works on a phone) |
| Report form | http://localhost:3000/r/Z1 | Attendees, via the QR poster for each zone |
| QR posters | http://localhost:3000/posters | Print one per zone |
| Review | http://localhost:3000/review | After-action report and full log export |

Phones on the same Wi-Fi can scan the posters: the QR codes point at this machine's LAN address.
If the server runs somewhere else, start it with `PUBLIC_URL=https://your-host npm start`.

## Demo script (about 3 minutes)

1. Open the **control room** on the laptop and the **responder app** on a phone (pick *Med team 2*).
2. Scan the **Main Hall** poster with another phone, tap *Medical*, type "person fainted", send.
   It is triaged as **P1** from the keyword and Med team 2 (nearest medic) gets the alert.
3. Don't acknowledge. After 15 s it **escalates** to Med team 1, and the control room shows the level.
4. On Med team 1: *On my way* → *I'm on scene* → *Resolved*.
5. Click **Run demo scenario**: a crowd surge pushes Food Court past 85% and raises an automatic
   crowd alert, plus a lost child report (raised to P2) and a facilities issue.
6. Open **Review**: response times, escalations and the time-stamped timeline of every incident.

## How it is built

| Part | File |
|---|---|
| Triage rules (English, Hindi, Odia keywords) | `src/triage.js` |
| Incident engine: dispatch, ack clock, escalation ladder, dedupe, crowd alerts | `src/engine.js` |
| Demo venue, responders and SOP checklists | `src/seed.js` |
| REST API, Socket.IO live updates, QR codes, rate limit, JSON persistence | `src/server.js` |
| Pages (plain HTML + JS, no build step), styled after the TechXpress template | `public/`, `public/css/app.css` |
| Decorative SVGs (sunburst, starburst, bolt, signal logo, incident icons), generated with Codex CLI | `public/img/` |
| Pitch deck build scripts and diagrams | `pitch-deck/` |

## MVP limits (honest list)

- **No login.** Anyone on the network can open the control room or pick a responder. The plan in the deck is JWT role-based login.
- **Rule-based triage only.** The LLM triage from the deck is not wired in yet; keyword rules are the safety net it would sit behind.
- **Storage is a JSON file** (`data/state.json`), not PostgreSQL + PostGIS + Redis. Fine for one event on one machine.
- **No real SMS / push.** Alerts reach responders through the open responder page (with a beep and vibration). FCM and an SMS gateway are next.
- **No photo upload** on the report form yet.
- **One demo venue** is hard-coded in `src/seed.js`; there is no venue editor.
