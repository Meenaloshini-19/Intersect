# AI Usage

## Tools Used
- **Antigravity (Google DeepMind coding agent — Gemini Helium)** directly inside the repository for codebase analysis, schema updates, feature implementation, debugging, TypeScript/ESLint verification, and documentation.

## What I Had AI Do
1. **Codebase audit & CSV profiling:** Mapped out the existing Next.js + Prisma app and ran Node scripts against `data/*.csv` to uncover real data traits — specifically the **108 outlets missing coordinates**, **27 outlet pairs within 100m** (e.g., `OA0812` and `OA0169` in Madurai at 0m apart), exact outlet types, visit purposes, and top remark patterns.
2. **Personalized visit focus engine (`lib/visitFocus.ts`):** Built a pure TypeScript helper that turns each outlet's billing trend, visit history, status, credit terms, remarks, and outlet type into at most 5 prioritized talking points.
3. **Schema & verification pipeline (`prisma/schema.prisma`, `lib/geo.ts`, `app/api/visit/route.ts`):** Added structured checkout fields (`unitsLocked`, `checklistJson`), `checkIn`/`duration`, haversine distance calculation, shared-wall `nearby_ambiguity` detection, database indexes, and live flag recomputation on `POST /api/visit`.
4. **Manager dashboard & responsive UI (`app/manager/page.tsx`, `app/outlet/[id]/VisitFlow.tsx`, `app/page.tsx`, `components/BdmSelector.tsx`):**
   - Added a 6-month billing trend bar chart to the outlet cheat sheet.
   - Synced Step 3 checkout checkboxes directly to the personalized focus points.
   - Built the `/manager` visibility dashboard showing KPIs, BDM VIP coverage, and a recent visit verification feed.
   - Upgraded every page to work cleanly across both mobile and desktop viewports.
5. **Authentication & strict territory isolation (`lib/auth.ts`, `app/login/*`, `app/api/auth/*`, `scripts/set-passwords.ts`):** Implemented salted `scrypt` password hashing, signed `HttpOnly` session cookies, server-side authorization on all pages/APIs, and read-only inspection mode for managers.
6. **Deployment & documentation:** Added `/api/health`, `railway.json`, `nixpacks.toml`, `.node-version`, `postinstall` Prisma generation, updated `README.md`, and wrote this `AI-USAGE.md`.

## Specific Places Where AI Was Wrong (and How We Caught It)

1. **Checklist data silently dropped & fake success on error:** In the original `VisitFlow.tsx`, Step 3 rendered checkboxes for display norms, billing drop, and pending payment — but `submitVisit()` never included those checkbox states in the `POST /api/visit` payload, didn't check `res.ok`, and concatenated `units` into the free-text `remarks` string. If a request failed on a BDM's phone, the app still redirected back to the route list as if the visit were saved.
   - **How we caught it:** Tracing the full request/response path from `VisitFlow.tsx` → `app/api/visit/route.ts` → `prisma/schema.prisma` against the brief's verification requirements.
2. **`.env.example` pointed to SQLite while `schema.prisma` used PostgreSQL:** Following `.env.example` on a clean machine (`DATABASE_URL="./dev.db"`) immediately broke Prisma validation because `prisma/schema.prisma` requires `postgresql://`.
   - **How we caught it:** Checking `.env.example` before preparing clean-machine setup scripts.
3. **Manager read-only inspection still showed the "Start Visit" button:** After adding role-based login, the manager could drill into an outlet from `/manager`, and although `POST /api/visit` correctly blocked managers with `403`, the UI still rendered the **Start Visit** button and camera input.
   - **How we caught it:** Clicking through the manager inspection flow manually after deploying auth; fixed by passing `readOnly={session.role === "manager"}` into `VisitFlow`.
4. **Deployment environment mismatches:** Railway's Nixpacks builder defaulted to Node 18 (Next.js 16 requires ≥20.9), and Supabase's direct `db.<ref>.supabase.co` host is IPv6-only (unreachable from Vercel/Railway).
   - **How we caught it:** Reading the Railway build logs and Vercel runtime logs directly; fixed by pinning Node 22 (`package.json`, `.node-version`, `nixpacks.toml`) and switching `DATABASE_URL` to Supabase's IPv4 Session Pooler (`pooler.supabase.com:5432`).
