import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import VisitFlow from "./VisitFlow";
import { Suspense } from "react";
import { haversineMeters, NEARBY_AMBIGUITY_RADIUS_METERS } from "@/lib/geo";

async function OutletData({ paramsPromise }: { paramsPromise: Promise<{ id: string }> }) {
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

  return <VisitFlow outlet={outlet} nearbyOutletCount={nearbyOutletCount} />;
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
