import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import BdmSelector from "@/components/BdmSelector";
import Link from "next/link";
import { AlertCircle, PhoneCall, TrendingDown, Star, MapPin } from "lucide-react";
import { Suspense } from "react";

// 1. THIS IS THE INNER COMPONENT: It safely handles auth, database, and URL params
async function Dashboard({ paramsPromise }: { paramsPromise: Promise<{ bdm?: string }> }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const params = await paramsPromise;

  // Enforce strict data isolation:
  // - BDMs can ONLY ever view their own allocated outlets (ignore ?bdm= tampering)
  // - Managers can inspect any BDM territory via ?bdm=
  const selectedBdmCode =
    session.role === "bdm" ? session.bdmCode || "" : params.bdm || "";

  const bdms =
    session.role === "manager"
      ? await prisma.bDM.findMany({
          orderBy: { name: "asc" },
          select: { code: true, name: true, territory: true },
        })
      : [];

  const ownBdm =
    session.role === "bdm" && session.bdmCode
      ? await prisma.bDM.findUnique({
          where: { code: session.bdmCode },
          select: { name: true, territory: true },
        })
      : null;

  type OutletSummary = {
    code: string;
    name: string;
    town: string;
    type: string;
    status: string;
    isVip: boolean;
    requiresCallFirst: boolean;
    isCollectionPending: boolean;
    billingDropAlert: boolean;
  };

  let outlets: OutletSummary[] = [];
  if (selectedBdmCode) {
    outlets = await prisma.outlet.findMany({
      where: { bdmCode: selectedBdmCode },
      orderBy: { name: 'asc' },
      select: {
        code: true,
        name: true,
        town: true,
        type: true,
        status: true,
        isVip: true,
        requiresCallFirst: true,
        isCollectionPending: true,
        billingDropAlert: true,
      },
    });
  }

  // 80/20 Prioritization Logic
  const vipAttention = outlets.filter(o => o.isVip && (o.billingDropAlert || o.isCollectionPending));
  const standardActive = outlets.filter(o => o.status.toLowerCase() === 'active' && !vipAttention.includes(o));
  const dormant = outlets.filter(o => o.status.toLowerCase() !== 'active');

  const OutletCard = ({ outlet }: { outlet: OutletSummary }) => (
    <Link href={`/outlet/${outlet.code}`} className={`flex flex-col justify-between h-full bg-white rounded-xl p-4 shadow-sm hover:shadow-md border-l-4 ${outlet.isVip ? 'border-amber-500' : 'border-blue-500'} active:scale-[0.99] transition-all`}>
      <div className="flex justify-between items-start gap-2">
        <div className="min-w-0">
          <h3 className="font-bold text-slate-800 text-lg leading-tight truncate">{outlet.name}</h3>
          <p className="text-sm text-slate-500 mt-1 flex items-center gap-1">
            <MapPin size={14} className="shrink-0" /> <span className="truncate">{outlet.town} &bull; {outlet.type}</span>
          </p>
        </div>
        {outlet.isVip && (
          <span className="flex items-center gap-1 bg-amber-50 text-amber-700 text-xs px-2 py-1 rounded-full font-bold border border-amber-200 shrink-0">
            <Star size={12} fill="currentColor" /> VIP
          </span>
        )}
      </div>

      {/* Intelligence Badges */}
      <div className="mt-4 flex flex-wrap gap-2">
        {outlet.requiresCallFirst && (
          <span className="flex items-center gap-1 bg-red-50 text-red-700 border border-red-200 text-xs px-2 py-1 rounded-md font-semibold">
            <PhoneCall size={12} /> Call First (Closed Twice)
          </span>
        )}
        {outlet.isCollectionPending && (
          <span className="flex items-center gap-1 bg-orange-50 text-orange-700 border border-orange-200 text-xs px-2 py-1 rounded-md font-semibold">
            <AlertCircle size={12} /> Pending Dues
          </span>
        )}
        {outlet.billingDropAlert && (
          <span className="flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 text-xs px-2 py-1 rounded-md font-semibold">
            <TrendingDown size={12} /> Sales Dropped
          </span>
        )}
      </div>
    </Link>
  );

  return (
    <>
      <BdmSelector
        role={session.role}
        userName={ownBdm?.name || session.name}
        userTerritory={ownBdm?.territory}
        bdms={bdms}
      />
      
      <div className="max-w-6xl mx-auto p-4 md:p-6">
        {!selectedBdmCode ? (
          <div className="text-center text-slate-500 mt-20 flex flex-col items-center">
            <MapPin size={48} className="text-slate-300 mb-4" />
            <p className="text-base">
              Please select a BDM territory above to inspect their route.
            </p>
          </div>
        ) : (
          <>
            {/* VIP Priority Section */}
            {vipAttention.length > 0 && (
              <div className="mb-8">
                <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <AlertCircle size={16} className="text-amber-500"/> VIPs Needing Attention ({vipAttention.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                  {vipAttention.map(o => <OutletCard key={o.code} outlet={o} />)}
                </div>
              </div>
            )}

            {/* Standard Section */}
            {standardActive.length > 0 && (
              <div className="mb-8">
                <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <MapPin size={16} className="text-blue-500"/> Active Route ({standardActive.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                  {standardActive.map(o => <OutletCard key={o.code} outlet={o} />)}
                </div>
              </div>
            )}

            {/* Dormant Section */}
            {dormant.length > 0 && (
              <details className="mb-8 group">
                <summary className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 cursor-pointer list-none flex items-center justify-between bg-slate-200 hover:bg-slate-300/70 transition-colors p-3 rounded-lg">
                  <span>Dormant / Hold ({dormant.length})</span>
                  <span className="text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="mt-3 opacity-80 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
                  {dormant.map(o => <OutletCard key={o.code} outlet={o} />)}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </>
  );
}

// 2. THIS IS THE OUTER SHELL: It handles the Suspense loading state for Next.js 15
export default function Home({ searchParams }: { searchParams: Promise<{ bdm?: string }> }) {
  return (
    <main className="min-h-screen bg-slate-50 pb-10 font-sans">
      <Suspense fallback={
        <div className="flex flex-col items-center justify-center min-h-screen text-slate-500">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
          Loading your beat...
        </div>
      }>
        <Dashboard paramsPromise={searchParams} />
      </Suspense>
    </main>
  );
}