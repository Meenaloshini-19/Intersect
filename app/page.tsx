import { prisma } from "@/lib/prisma";
import BdmSelector from "@/components/BdmSelector";
import Link from "next/link";
import { AlertCircle, PhoneCall, TrendingDown, Star, MapPin } from "lucide-react";
import { Suspense } from "react";

// 1. THIS IS THE INNER COMPONENT: It safely handles the database and URL params
async function Dashboard({ paramsPromise }: { paramsPromise: Promise<{ bdm?: string }> }) {
  const params = await paramsPromise;
  
  const bdms = await prisma.bDM.findMany({ orderBy: { name: 'asc' } });
  const selectedBdmCode = params.bdm || "";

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
      orderBy: { name: 'asc' }
    });
  }

  // 80/20 Prioritization Logic
  const vipAttention = outlets.filter(o => o.isVip && (o.billingDropAlert || o.isCollectionPending));
  const standardActive = outlets.filter(o => o.status.toLowerCase() === 'active' && !vipAttention.includes(o));
  const dormant = outlets.filter(o => o.status.toLowerCase() !== 'active');

  const OutletCard = ({ outlet }: { outlet: OutletSummary }) => (
    <Link href={`/outlet/${outlet.code}`} className={`block bg-white rounded-xl p-4 shadow-sm border-l-4 ${outlet.isVip ? 'border-amber-500' : 'border-blue-500'} mb-3 active:scale-95 transition-transform`}>
      <div className="flex justify-between items-start">
        <div>
          <h3 className="font-bold text-slate-800 text-lg leading-tight">{outlet.name}</h3>
          <p className="text-sm text-slate-500 mt-1 flex items-center gap-1">
            <MapPin size={14} /> {outlet.town} &bull; {outlet.type}
          </p>
        </div>
        {outlet.isVip && (
          <span className="flex items-center gap-1 bg-amber-50 text-amber-700 text-xs px-2 py-1 rounded-full font-bold border border-amber-200">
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
      <BdmSelector bdms={bdms} />
      
      <div className="max-w-md mx-auto p-4">
        {!selectedBdmCode ? (
          <div className="text-center text-slate-500 mt-20 flex flex-col items-center">
            <MapPin size={48} className="text-slate-300 mb-4" />
            <p>Please select your name above to view your route.</p>
          </div>
        ) : (
          <>
            {/* VIP Priority Section */}
            {vipAttention.length > 0 && (
              <div className="mb-8">
                <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <AlertCircle size={16} className="text-amber-500"/> VIPs Needing Attention
                </h2>
                {vipAttention.map(o => <OutletCard key={o.code} outlet={o} />)}
              </div>
            )}

            {/* Standard Section */}
            {standardActive.length > 0 && (
              <div className="mb-8">
                <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2">
                  <MapPin size={16} className="text-blue-500"/> Active Route
                </h2>
                {standardActive.map(o => <OutletCard key={o.code} outlet={o} />)}
              </div>
            )}

            {/* Dormant Section */}
            {dormant.length > 0 && (
              <details className="mb-8 group">
                <summary className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 cursor-pointer list-none flex items-center justify-between bg-slate-200 p-3 rounded-lg">
                  <span>Dormant / Hold ({dormant.length})</span>
                  <span className="text-slate-400 group-open:rotate-180 transition-transform">▼</span>
                </summary>
                <div className="mt-3 opacity-75">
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