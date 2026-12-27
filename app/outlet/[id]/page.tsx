import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import VisitFlow from "./VisitFlow";
import { Suspense } from "react";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { haversineMeters, NEARBY_AMBIGUITY_RADIUS_METERS } from "@/lib/geo";

async function OutletData({ paramsPromise }: { paramsPromise: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const resolvedParams = await paramsPromise;

  const outlet = await prisma.outlet.findUnique({
    where: { code: resolvedParams.id },
    include: {
      visitLogs: {
        orderBy: { visitDate: "desc" },
        take: 5,
      },
      billingRecords: {
        orderBy: { month: "desc" },
        take: 6,
      },
    },
  });

  if (!outlet) {
    return notFound();
  }

  // Strict authorization: BDMs can only access outlets assigned to them
  if (session.role === "bdm" && outlet.bdmCode !== session.bdmCode) {
    return (
      <main className="min-h-screen bg-slate-50 flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <ShieldAlert size={24} />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Access Restricted</h1>
          <p className="text-sm text-slate-600">
            This outlet is not allocated to your BDM territory. You can only view
            and log visits for your own assigned outlets.
          </p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2.5 rounded-xl transition-colors"
          >
            <ArrowLeft size={16} /> Back to My Route
          </Link>
        </div>
      </main>
    );
  }

  let nearbyOutletCount = 0;
  if (outlet.latitude !== null && outlet.longitude !== null) {
    const peers = await prisma.outlet.findMany({
      where: {
        normalizedTerritory: outlet.normalizedTerritory,
        code: { not: outlet.code },
        latitude: { not: null },
        longitude: { not: null },
      },
      select: { latitude: true, longitude: true },
    });

    for (const peer of peers) {
      if (peer.latitude === null || peer.longitude === null) continue;
      if (
        haversineMeters(
          outlet.latitude,
          outlet.longitude,
          peer.latitude,
          peer.longitude
        ) <= NEARBY_AMBIGUITY_RADIUS_METERS
      ) {
        nearbyOutletCount += 1;
      }
    }
  }

  return (
    <VisitFlow
      outlet={outlet}
      nearbyOutletCount={nearbyOutletCount}
      readOnly={session.role === "manager"}
    />
  );
}

export default function OutletPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col items-center justify-center min-h-screen text-slate-500 bg-slate-50">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
          Loading outlet details...
        </div>
      }
    >
      <OutletData paramsPromise={params} />
    </Suspense>
  );
}
