# VoiceSaathi v3 — NovaStark Hacks 2026

**Phone chalana nahi padega. Sirf bolna padega.**

VoiceSaathi is a voice-first phone helper for people who cannot use a phone
the normal way — blind users, users who cannot read or type, and users who
cannot use their hands. The AI finds the contact, fills the message,
searches, compares prices across apps and prepares the cart. The user only
**speaks and approves**. No searching names, no typing, no saving contacts
by hand, no extra buttons to hunt for.

Every action asks for approval first. VoiceSaathi **never asks for a PIN or
OTP** — at payment it speaks the name and amount, asks for a double
confirmation, and the last step stays with the user's fingerprint / face, or
cash on delivery.

## Run (one command, no API keys)

```bash
docker compose up --build
```

- App: http://localhost:5173
- Backend health: http://localhost:8080/api/health

The main screen opens with **no secret keys**. Voice input uses the browser
Web Speech API (best in Chrome, Hindi/Hinglish + Devanagari). If a browser
has no voice input, the eleven demo buttons run every flow end to end, and an
optional type box is available — typing is never required.

Without Docker: compile and run the backend with any JDK 17+, then serve
`frontend/` with any static server. The frontend also has a local fallback
parser and sample catalogue, so the demo stays complete even if the backend
is unreachable.

## Demo script — exact commands to speak

1. **Message** — “Mummy ko bolo kal bazaar jaunga”
   → contact found automatically → editable message → big Haan/Nahi approval
   (tap or say “haan”) → WhatsApp opens with the message ready → history entry.
2. **Grocery + Universal Price Comparison** — “Blinkit se doodh bread mangwa do”
   → same items compared across Blinkit, Zepto, Swiggy Instamart, BigBasket,
   Amazon and Flipkart: item price, pack size, delivery charge, discount,
   seller rating, delivery time and **total** → cheapest total recommended
   and spoken aloud → pick any platform by tap → cart summary → approval →
   order-placed demo state → history entry.
   Generic items work too: “atta chawal mangwa do”, “paneer dahi order karo”.
3. **YouTube** — “YouTube par Dilbar lagao”
   → results listed inside the app → pick by voice (“do wala”) or tap →
   approval → YouTube link ready.
4. **Research** — “Mausam kaisa rahega batao”
   → answer card with sources listed, read aloud (sample answer, labelled).
5. **Daily update** — “Aaj ka update batao”
   → spoken briefing: exam, work/business, weather, reminder (sample, labelled).
6. **History** — “Pichla kaam batao” → every action with time and status.
7. **Trip plan (NEW)** — “Mumbai se Delhi jana hai, flight hotel cab sabse
   sasta plan banao” → 3 full plans compared together (sabse sasta ₹6,347 /
   tez ₹8,747 / aaram wala ₹12,397, sample data labelled) → pick by voice
   number or tap → approval before flight, hotel and cab booking one by one
   → booked demo state → “flight cancel” demo button shows replacement
   flight offered with re-approval.
8. **All bills (NEW)** — “Mera light bill, water bill, gas bill kitna aaya
   hai batao aur pay kar do” → 3 bills with amount + due date + total
   ₹2,685 spoken → high-bill warning (light bill ₹400 zyada) → approval →
   payment-prepared screen (fingerprint/face/COD, PIN/OTP never) → paid
   demo + receipt in history + next-month reminder note.
9. **Phone fix (NEW)** — “Mere mobile me problem hai, khud dhundho aur
   theek karo” → live demo checks (storage, app crash, internet, battery,
   update) with progress → problem explained in easy Hindi → safe-fix
   approval (cache clear/restart, nothing deleted) → fixed state → big-step
   warning: delete/reset always asks first, never automatic.
10. **Family remote help — Mummy (NEW)** — Beta panel: “Mummy ke phone se
    Aadhaar ki photo mujhe bhejo” → Mummy panel speaks the permission
    request → Mummy says/taps Haan (verification) → gallery search →
    placeholder photo card (labelled demo, no real Aadhaar image) → confirm
    → sent state + history on both sides. Nahi stops everything; “Band
    karo” stops anytime. No consent = nothing happens.
11. **Smart calling (NEW)** — “Bijli office ko phone lagao” / “customer
    care ko phone lagao” → number not saved → searching demo → found number
    spoken with “ye number mila hai, lagau?” confirmation → call-ready
    `tel:` link state → fake-number/OTP warning.
12. **Settings** — large-text toggle, voice speed, Hindi/English UI toggle,
   voice test. All settings persist.

Every step is read aloud with speech synthesis, so a blind user can follow
the whole flow without seeing the screen.

## Tech

- **Frontend:** plain HTML/CSS/JavaScript, mobile-first, big buttons, high
  contrast. Web Speech API (recognition `hi-IN`/`en-IN`) + Speech Synthesis.
  Contact Picker API where available (Android Chrome) — pick family contacts,
  never type numbers. Settings/history/contacts persist in `localStorage`.
- **Backend:** plain Java 17 HTTP server, zero dependencies, zero API keys.
  REST APIs: `POST /api/commands/parse` (Hinglish + Devanagari intent parser),
  `GET /api/prices?items=doodh,bread` (6-platform comparison),
  `GET /api/research?q=...`, `GET /api/update`,
  `GET|POST /api/history`, `GET /api/health`, plus v3 sample-data APIs:
  `GET /api/trip`, `GET /api/bills`, `GET /api/phonecheck`,
  `GET /api/family`, `GET /api/callsearch?q=...`. Frontend fallback data
  mirrors every endpoint, so all 11 flows work with the backend down.
- **Run:** Docker Compose (nginx frontend + Java backend, `/api` proxied).

## Honest limits of this web prototype

- This is a **web prototype**. Inside real apps, the final tap still happens
  there: WhatsApp **Send**, the grocery app's final order confirmation, and
  the YouTube video tap. VoiceSaathi prepares everything up to that tap and
  says so on screen — it does not fake auto-send.
- Prices, research answers, daily update, trip plans, bills, phone checks,
  family photo and call numbers in this demo are **sample data, labelled
  "demo data" in the UI**. No real booking, payment, remote control or
  phone repair happens in the web prototype; family remote help and full
  hands-free control need the native Android app with a consent system. Live prices need platform integrations
  and change by city/pincode.
- The contact picker works in Android Chrome; other browsers use the seeded
  demo contacts (Mummy, Papa, Sister).

## Roadmap — native Android (next step)

1. Android app with an **Accessibility Service** so VoiceSaathi can act
   inside WhatsApp, Blinkit, YouTube etc. hands-free: find the contact,
   type the message, add items, and stop only at the approval/payment step.
2. Live price integrations per platform with pincode-wise totals.
3. On-device + cloud speech for Hindi dialects, offline commands for basics.
4. Payment approval via biometric / bank accessible approval / COD — spoken
   PIN stays banned by design.
5. More flows: calls, form filling from saved details, travel booking with
   comparison, exam/business daily briefings from real sources.
