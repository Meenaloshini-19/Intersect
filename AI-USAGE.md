# AI Usage

## Tools Used
- **Antigravity (Google DeepMind coding agent — Gemini Helium)** directly inside the repository for codebase analysis, schema updates, feature implementation, TypeScript/ESLint verification, and documentation.

## What I Had AI Do
1. **Codebase audit & CSV profiling:** Mapped out the existing Next.js + Prisma app and ran quick Node scripts against `data/*.csv` to uncover real data traits — specifically the **108 outlets missing coordinates**, **27 outlet pairs within 100m**, exact outlet types, visit purposes, and top remark patterns.
2. **Personalized visit focus engine (`lib/visitFocus.ts`):** Built a pure TypeScript helper that turns each outlet's billing trend, visit history, status, credit terms, remarks, and outlet type into at most 5 prioritized talking points.
3. **Schema & verification pipeline (`prisma/schema.prisma`, `lib/geo.ts`, `app/api/visit/route.ts`):** Added structured checkout fields (`unitsLocked`, `checklistJson`), `checkIn`/`duration`, haversine distance calculation, shared-wall `nearby_ambiguity` detection, and live flag recomputation on `POST /api/visit`.
4. **UI updates (`app/outlet/[id]/VisitFlow.tsx`, `app/manager/page.tsx`, `components/BdmSelector.tsx`):**
   - Added a 6-month billing trend bar chart to the outlet cheat sheet.
   - Synced Step 3 checkout checkboxes directly to the personalized focus points.
   - Added error handling when `POST /api/visit` fails.
   - Built the `/manager` visibility dashboard showing KPIs, BDM VIP coverage, and a recent visit verification feed.
5. **Cleanup & documentation:** Consolidated `new PrismaClient()` into `lib/prisma.ts`, ran `prisma db push`, fixed TypeScript/ESLint issues in touched files, and drafted `README.md` and this `AI-USAGE.md`.

## One Specific Place Where AI Was Wrong (and How We Caught It)

In the initial version of the app, **two subtle bugs made it look like the checkout and setup worked when they actually didn't**:

1. **Checklist data silently dropped & fake success on error:** In `VisitFlow.tsx`, Step 3 rendered checkboxes for display norms, billing drop, and pending payment — but `submitVisit()` never included those checkbox states in the `POST /api/visit` payload, didn't check `res.ok`, and concatenated `units` into the free-text `remarks` string. If a network call failed on a BDM's phone, the app still redirected back to the route list as if the visit were saved.
2. **`.env.example` pointed to SQLite while `schema.prisma` used PostgreSQL:** Running `npm run setup` on a clean machine following `.env.example` would have immediately failed Prisma validation because `.env.example` contained `DATABASE_URL="./dev.db"` even though `prisma/schema.prisma` requires a `postgresql://` connection string.

**How we caught it:** Reviewing the full request/response path from `VisitFlow.tsx` → `app/api/visit/route.ts` → `prisma/schema.prisma` → `.env.example` against the brief's verification and clean-machine requirements. Both are now fixed: checklist items, `unitsLocked`, GPS coordinates, and elapsed `duration` are stored as structured columns on `VisitLog`; `submitVisit()` surfaces errors when `!res.ok`; and `.env.example` matches PostgreSQL.
