# BeatSheet

**BeatSheet** is a responsive (mobile & desktop) field-sales tool for Apple iPhone distribution across Tamil Nadu. It is built **BDM-first**: before a sales rep walks into a counter, they see a focused cheat sheet with the outlet's 6-month billing trend and **up to 5 personalized talking points** — not a generic form. While capturing that conversation, BeatSheet automatically logs geo-verified check-in proof, duration, and structured checklist completion for the manager.

- **GitHub:** [https://github.com/Meenaloshini-19/Intersect](https://github.com/Meenaloshini-19/Intersect)

---

## What It Does

### 1. Role-Based Login & Strict Territory Isolation (`/login`)
- Dedicated **BDM Login** and **Manager Login** tabs backed by salted `scrypt` password hashes and HMAC-SHA256 signed `HttpOnly` session cookies (`lib/auth.ts`).
- **BDMs** can only view and log visits for their own allocated territory (server-side checks block `?bdm=` URL tampering, other BDMs' `/outlet/[id]` URLs, and unauthorized `POST /api/visit` calls).
- **Managers** can view the verification dashboard and inspect any BDM's territory and outlet cheat sheets in **read-only mode** (no Start Visit button).

### 2. BDM Route Radar (`/`)
- Automatically loads the signed-in BDM's allocated outlets in a responsive grid (`1` col mobile → `2` cols tablet → `3` cols desktop).
- Outlets are prioritized using **80/20 logic**:
  - **VIPs Needing Attention** (top 20% active outlets by 6-month billing with a billing drop or pending dues)
  - **Active Route**
  - **Dormant / Hold** (collapsed by default)
- Surfaces badges for **VIP**, **Call First (Closed Twice)**, **Pending Dues**, and **Sales Dropped**.

### 3. Outlet Visit Flow (`/outlet/[id]`)
- **Step 1 — Cheat Sheet:** Store context (6-month billing total, credit terms, last visit remark), a **6-month billing trend bar chart** the BDM can show the owner, and **up to 5 tailored focus points** generated dynamically from that outlet's history (`lib/visitFocus.ts`).
  - Handles real signals from the data: repeated `"shop closed"` / `"owner not available"`, `"collection pending"` vs. credit terms, unresolved `"Complaint"` visits, month-over-month billing drops/growth, `"Dormant"` / `"Inactive"` / `"Hold"` status, `"will order next week"` commitments, margin/scheme follow-ups, display norms, overdue gaps, VIP status, and outlet type (`Premium Reseller`, `Mobile Specialist`, `Multi-Yard`, `General Trade`).
  - Shows a **signboard photo alert** whenever another outlet is within **100m** (solving the "shared wall" ambiguity) or when the outlet has no GPS coordinates on file.
- **Step 2 — Photo Proof & Escape Hatches:** Captures a check-in photo via the device camera (or file picker on desktop), compresses it to 800px wide on `<canvas>`, stamps a watermark (`BDM code | timestamp | GPS`), records check-in time and raw GPS coordinates, and provides one-tap escape hatches for **Shop Closed** or **Owner Away**.
- **Step 3 — Personalized Checkout:** Checkboxes mirror the exact 5-or-fewer focus points from Step 1. Saves structured `unitsLocked`, `checklistJson`, `duration` (minutes elapsed since photo capture), and `remarks`. Recomputes live outlet flags (`isCollectionPending`, `requiresCallFirst`) on submit.

### 4. Manager Visibility Dashboard (`/manager`)
- KPI cards: total visits logged, VIPs needing attention, location-flagged visits, and short visits (`<2m`).
- **BDM Territory & VIP Focus** table showing outlet counts, VIP counts, alerts, visit counts, and average visit duration.
- **Recent Visit Verification Feed** (latest 25 visits) with photo thumbnail, duration warning for `<2m` visits, GPS verification badge (`Verified`, `Nearby (N within 100m)`, `Too Far`, `No Outlet Coords`, `GPS Unavailable`, or `Legacy CSV`), checklist completion (`X/Y`), `unitsLocked`, and remarks.

---

## Quick Start (Clean Machine)

### Prerequisites
- Node.js 20.9+ (pinned to Node 22 via `.node-version` and `nixpacks.toml`)
- A PostgreSQL database (local or hosted, e.g., Supabase / Neon)

### Setup & Run
```bash
git clone https://github.com/Meenaloshini-19/Intersect.git
cd Intersect
npm install
cp .env.example .env
# Set DATABASE_URL in .env to your PostgreSQL connection string
npm run setup
npm run dev
```

Open:
- **Sign in:** `http://localhost:3000/login`
- **BDM view:** `http://localhost:3000` (locked to the signed-in BDM's allocated territory)
- **Manager view:** `http://localhost:3000/manager` (manager role only)
- **Health check:** `http://localhost:3000/api/health`

#### Default Demo Credentials (override via `.env`)
- **BDM:** any BDM code (e.g., `BDM002` — Prakash M, Madurai) / `beatsheet123` (`BDM_DEFAULT_PASSWORD`)
- **Manager:** `manager` (`MANAGER_USERNAME`) / `manager123` (`MANAGER_PASSWORD`)

> **Tip:** On desktop browsers, the camera button opens a normal file picker so you can upload any sample image to walk through the full photo-watermark → checkout → `/manager` verification flow.

### Data Quality Notes (from the supplied CSVs)
Running a quick audit on the four CSVs in `data/`:
- **12** BDMs, **820** outlets, **2,142** monthly billing rows (`2026-02` to `2026-07`), **5,904** historical visit logs.
- **0** unmatched territories, **0** orphan billing/visit rows, **0** duplicate visit IDs.
- **108 outlets** are missing latitude/longitude coordinates.
- **27 outlet pairs** are within **100m** of each other in the same territory — e.g., **`OA0812`** (*Meenakshi Traders - Branch*) and **`OA0169`** (*Meenakshi Traders*) in Madurai both sit at `9.886453, 78.094188` (**0m apart**).

---

## Performance & Deployment Notes
- **7 PostgreSQL indexes** on `Outlet`, `BillingRecord`, and `VisitLog` for fast dashboard grouping and outlet lookups.
- **Shared `PrismaClient` singleton** (`lib/prisma.ts`) and explicit `select` projection on `/`.
- **Supabase + Vercel / Railway:** Use Supabase's **IPv4 Session Pooler** URL (`pooler.supabase.com:5432`) for `DATABASE_URL` because the direct `db.<ref>.supabase.co` host is IPv6-only.
- **Node 22 pinned** in `package.json`, `.node-version`, and `nixpacks.toml` for Railway compatibility.
- **Health endpoint:** `GET /api/health` (`SELECT 1` with latency measurement) configured as Railway's healthcheck in `railway.json`.

---

## What I Assumed

1. **Territory normalization:** Aliases like `Madras` → `Chennai`, `CBE` → `Coimbatore`, `MDU` → `Madurai`, `Tanjore` → `Thanjavur`, `Nellai` → `Tirunelveli`, `Tiruchirappalli` → `Trichy`, and `Tiruppur` → `Tirupur` map cleanly to the 12 BDM territories in `bdms.csv`.
2. **VIP definition (80/20):** The top 20% of `Active` outlets by total 6-month billing value are flagged as VIPs.
3. **Billing drop threshold:** A drop of **>20%** between consecutive months triggers `billingDropAlert` (and growth ≥20% triggers a positive momentum prompt).
4. **Visit verification thresholds:**
   - Within **200m** with no neighboring outlets within 100m → `verified`.
   - Within **200m** with 1+ neighboring outlets within 100m → `nearby_ambiguity` (prompts for a signboard photo).
   - Beyond **200m** → `too_far`.
   - Missing outlet coords → `no_coords`; blocked/timed-out browser GPS → `gps_unavailable`.
5. **Short visit heuristic:** Visits under **2 minutes** are highlighted in the manager feed as potential quick drive-bys rather than real conversations.
6. **Live vs. seeded flags:** `isCollectionPending` and `requiresCallFirst` update dynamically on `POST /api/visit`. `isVip` and `billingDropAlert` remain seed-computed from monthly billing data.

---

## What I Deliberately Left Out

- **Hard-blocking check-ins on GPS mismatch:** Real-world GPS indoors drifts, and 108 outlets lack coordinates. Flagging ambiguous/far check-ins for manager review avoids frustrating BDMs and pushing them back to faking paper logs.
- **External object storage for photos:** Compressed base64 JPEGs (max 800px wide, ~0.7 quality) are stored directly in PostgreSQL (`VisitLog.photoData`) to avoid requiring S3/Cloudinary credentials on a clean machine.
- **Offline-first sync queue:** Mobile networks drop in basements and rural towns; adding IndexedDB + background sync was scoped out for this build to keep the stack simple.
- **Weekly route/beat scheduler:** The current app prioritizes outlets dynamically on the radar rather than storing a day-of-week beat calendar.
- **Phone OTP / SSO authentication:** Implemented lightweight credential login with salted `scrypt` hashes and signed `HttpOnly` cookies so reviewers can test both roles immediately without SMS/OAuth setup.
- **Automated billing ERP sync:** Billing is loaded from `billing-monthly.csv` via `scripts/seed.ts`.

---

## What I Would Do Next

1. **Counter QR codes for shared-wall outlets:** Place a small printed QR code on the billing counter of the 27 closely clustered outlet pairs so check-ins are unambiguously tied to the exact store even when GPS overlaps.
2. **Offline-first PWA:** Service worker + local queue so BDMs can snap photos and submit visits without signal, syncing automatically once back online.
3. **Object storage + signed URLs:** Move check-in photos out of Postgres into S3 / Supabase Storage with lifecycle rules.
4. **Phone OTP auth & per-BDM passwords:** Replace the shared demo BDM password with phone OTP login and self-service password reset.
5. **WhatsApp / call-first reminders:** One-tap WhatsApp summary sent to the owner after checkout confirming the agreed order/units and follow-up date.
6. **Live billing & collection integration:** Sync daily invoices/outstanding balances so `isVip`, `billingDropAlert`, and `isCollectionPending` reflect real-time receivables.
7. **Database cleanup:** Remove unused `@prisma/orm-*` v8 packages from `package.json` to keep installs lean.
