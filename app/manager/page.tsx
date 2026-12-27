import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import LogoutButton from "@/components/LogoutButton";
import { Suspense } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Clock,
  Camera,
  Star,
  ShieldAlert,
  ClipboardCheck,
} from "lucide-react";

interface ChecklistItemStored {
  id: string;
  label: string;
  text: string;
  checked: boolean;
}

function parseChecklist(json: string | null): ChecklistItemStored[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function LocationBadge({
  status,
  distanceMeters,
  nearbyOutletCount,
}: {
  status: string | null;
  distanceMeters: number | null;
  nearbyOutletCount: number | null;
}) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
        Legacy CSV
      </span>
    );
  }
  switch (status) {
    case "verified":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 size={12} /> Verified
          {distanceMeters !== null ? ` (${distanceMeters}m)` : ""}
        </span>
      );
    case "nearby_ambiguity":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
          <AlertTriangle size={12} /> Nearby ({nearbyOutletCount ?? 1} within 100m)
        </span>
      );
    case "too_far":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">
          <ShieldAlert size={12} /> Too Far
          {distanceMeters !== null ? ` (${distanceMeters}m)` : ""}
        </span>
      );
    case "no_coords":
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-300">
          <MapPin size={12} /> No Outlet Coords
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
          <MapPin size={12} /> GPS Unavailable
        </span>
      );
  }
}

async function ManagerContent() {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role !== "manager") {
    redirect("/");
  }

  const [bdms, outlets, recentVisits, totalVisitsCount, flaggedCount, shortVisitCount] =
    await Promise.all([
      prisma.bDM.findMany({ orderBy: { name: "asc" } }),
      prisma.outlet.findMany({
        select: {
          code: true,
          bdmCode: true,
          isVip: true,
          billingDropAlert: true,
          isCollectionPending: true,
          requiresCallFirst: true,
          status: true,
        },
      }),
      prisma.visitLog.findMany({
        orderBy: { visitDate: "desc" },
        take: 25,
        include: {
          outlet: {
            select: {
              code: true,
              name: true,
              town: true,
              type: true,
              isVip: true,
            },
          },
        },
      }),
      prisma.visitLog.count(),
      prisma.visitLog.count({
        where: {
          locationStatus: { in: ["too_far", "nearby_ambiguity", "gps_unavailable"] },
        },
      }),
      prisma.visitLog.count({
        where: {
          duration: { not: null, lt: 2 },
        },
      }),
    ]);

  const bdmByCode = new Map(bdms.map((b) => [b.code, b]));

  const visitCountsByBdm = await prisma.visitLog.groupBy({
    by: ["bdmCode"],
    _count: { id: true },
    _avg: { duration: true },
  });
  const visitStatsMap = new Map(
    visitCountsByBdm.map((v) => [
      v.bdmCode,
      { count: v._count.id, avgDuration: v._avg.duration },
    ])
  );

  const vipAttentionTotal = outlets.filter(
    (o) => o.isVip && (o.billingDropAlert || o.isCollectionPending)
  ).length;
  const totalVips = outlets.filter((o) => o.isVip).length;

  const bdmRows = bdms.map((bdm) => {
    const owned = outlets.filter((o) => o.bdmCode === bdm.code);
    const vips = owned.filter((o) => o.isVip);
    const vipsNeedingAttention = vips.filter(
      (o) => o.billingDropAlert || o.isCollectionPending
    );
    const stats = visitStatsMap.get(bdm.code);
    return {
      code: bdm.code,
      name: bdm.name,
      territory: bdm.territory,
      outletCount: owned.length,
      vipCount: vips.length,
      vipAttentionCount: vipsNeedingAttention.length,
      visitCount: stats?.count ?? 0,
      avgDuration:
        stats?.avgDuration !== null && stats?.avgDuration !== undefined
          ? Math.round(stats.avgDuration)
          : null,
    };
  });

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Visits Logged
          </p>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {totalVisitsCount.toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Showing latest 25 below</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            VIPs Need Attention
          </p>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {vipAttentionTotal}
            <span className="text-sm font-medium text-slate-400"> / {totalVips}</span>
          </p>
          <p className="text-xs text-slate-400 mt-0.5">Drop or pending dues</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Location Flags
          </p>
          <p className="text-2xl font-bold text-red-600 mt-1">{flaggedCount}</p>
          <p className="text-xs text-slate-400 mt-0.5">Too far, nearby, or no GPS</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Short Visits (&lt;2m)
          </p>
          <p className="text-2xl font-bold text-orange-600 mt-1">{shortVisitCount}</p>
          <p className="text-xs text-slate-400 mt-0.5">Quick drive-by check-ins</p>
        </div>
      </div>

      {/* BDM Territory Overview */}
      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-bold text-slate-800">BDM Territory &amp; VIP Focus</h2>
            <p className="text-xs text-slate-500">
              Are field hours going toward high-value outlets?
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">BDM</th>
                <th className="px-4 py-3">Territory</th>
                <th className="px-4 py-3 text-right">Outlets</th>
                <th className="px-4 py-3 text-right">VIPs</th>
                <th className="px-4 py-3 text-right">VIP Alerts</th>
                <th className="px-4 py-3 text-right">Visits</th>
                <th className="px-4 py-3 text-right">Avg Dur.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bdmRows.map((row) => (
                <tr key={row.code} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-800">
                    <Link
                      href={`/?bdm=${row.code}`}
                      className="hover:text-blue-600 hover:underline"
                    >
                      {row.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{row.territory}</td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {row.outletCount}
                  </td>
                  <td className="px-4 py-3 text-right text-amber-700 font-medium">
                    {row.vipCount}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {row.vipAttentionCount > 0 ? (
                      <span className="bg-amber-50 text-amber-700 border border-amber-200 text-xs font-bold px-2 py-0.5 rounded-full">
                        {row.vipAttentionCount}
                      </span>
                    ) : (
                      <span className="text-slate-400">0</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-medium text-slate-800">
                    {row.visitCount}
                  </td>
                  <td className="px-4 py-3 text-right text-slate-600">
                    {row.avgDuration !== null ? `${row.avgDuration}m` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Visit Verification Feed */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-800">Recent Visit Verification Feed</h2>
          <span className="text-xs text-slate-500">Latest {recentVisits.length} visits</span>
        </div>

        <div className="space-y-3">
          {recentVisits.map((visit) => {
            const bdm = bdmByCode.get(visit.bdmCode);
            const checklist = parseChecklist(visit.checklistJson);
            const checkedCount = checklist.filter((i) => i.checked).length;
            const isShort = visit.duration !== null && visit.duration < 2;

            return (
              <div
                key={visit.id}
                className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-4"
              >
                {/* Photo thumbnail */}
                <div className="w-full sm:w-28 h-28 rounded-lg bg-slate-100 border border-slate-200 shrink-0 overflow-hidden flex items-center justify-center">
                  {visit.photoData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={visit.photoData}
                      alt={`Check-in at ${visit.outlet.name}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-slate-400 flex flex-col items-center gap-1 text-[11px]">
                      <Camera size={18} />
                      <span>No photo</span>
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          href={`/outlet/${visit.outlet.code}`}
                          className="font-bold text-slate-900 hover:text-blue-600 hover:underline"
                        >
                          {visit.outlet.name}
                        </Link>
                        {visit.outlet.isVip && (
                          <span className="inline-flex items-center gap-0.5 bg-amber-50 text-amber-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold border border-amber-200">
                            <Star size={10} fill="currentColor" /> VIP
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {bdm?.name || visit.bdmCode} &bull; {visit.outlet.town} &bull;{" "}
                        {visit.outlet.type}
                      </p>
                    </div>
                    <LocationBadge
                      status={visit.locationStatus}
                      distanceMeters={visit.distanceMeters}
                      nearbyOutletCount={visit.nearbyOutletCount}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} className="text-slate-400" />
                      {new Date(visit.visitDate).toLocaleDateString("en-IN")}
                      {visit.checkIn ? ` at ${visit.checkIn}` : ""}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        isShort ? "text-orange-600" : "text-slate-600"
                      }`}
                    >
                      Duration:{" "}
                      {visit.duration !== null ? `${visit.duration} min` : "—"}
                      {isShort && " (short)"}
                    </span>
                    {checklist.length > 0 && (
                      <span className="inline-flex items-center gap-1 font-medium text-blue-700">
                        <ClipboardCheck size={12} />
                        Checklist: {checkedCount}/{checklist.length}
                      </span>
                    )}
                    {visit.unitsLocked !== null && (
                      <span className="font-semibold text-emerald-700">
                        Order locked: {visit.unitsLocked} units
                      </span>
                    )}
                  </div>

                  {visit.remarks && (
                    <p className="text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2 italic">
                      &ldquo;{visit.remarks}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function ManagerPage() {
  return (
    <main className="min-h-screen bg-slate-50 font-sans pb-12">
      <header className="bg-slate-900 text-white p-4 shadow-md sticky top-0 z-50">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-slate-300 hover:text-white">
              <ArrowLeft size={22} />
            </Link>
            <div>
              <h1 className="text-lg font-bold leading-tight">Manager Visibility</h1>
              <p className="text-xs text-slate-400">
                Visit proof, duration, checklist &amp; VIP coverage
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-lg transition-colors"
            >
              Inspect Routes
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>

      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-24 text-slate-500">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
            Loading manager dashboard...
          </div>
        }
      >
        <ManagerContent />
      </Suspense>
    </main>
  );
}
