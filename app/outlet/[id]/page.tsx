import { PrismaClient } from "@prisma/client";
import { notFound } from "next/navigation";
import VisitFlow from "./VisitFlow";
import { Suspense } from "react";

const prisma = new PrismaClient();

// 1. INNER COMPONENT: Awaits the params AND securely fetches from the database
async function OutletData({ paramsPromise }: { paramsPromise: Promise<{ id: string }> }) {
  // We await the params INSIDE the suspense boundary now!
  const resolvedParams = await paramsPromise;
  
  const outlet = await prisma.outlet.findUnique({
    where: { code: resolvedParams.id },
    include: {
      visitLogs: { 
        orderBy: { visitDate: 'desc' }, 
        take: 5 
      },
      billingRecords: { 
        orderBy: { month: 'desc' }, 
        take: 6 
      }
    }
  });

  if (!outlet) {
    return notFound();
  }

  return <VisitFlow outlet={outlet} />;
}

// 2. OUTER SHELL: Pure server component that instantly renders the loading spinner
export default function OutletPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={
      <div className="flex flex-col items-center justify-center min-h-screen text-slate-500 bg-slate-50">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-4"></div>
        Loading outlet details...
      </div>
    }>
      {/* Pass the unresolved promise down to the inner component */}
      <OutletData paramsPromise={params} />
    </Suspense>
  );
}