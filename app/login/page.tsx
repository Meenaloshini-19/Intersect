import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import LoginForm from "./LoginForm";

async function LoginContent() {
  const session = await getSession();
  if (session) {
    redirect(session.role === "manager" ? "/manager" : "/");
  }

  const bdms = await prisma.bDM.findMany({
    orderBy: { code: "asc" },
    select: { code: true, name: true, territory: true },
  });

  return <LoginForm bdms={bdms} />;
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-100 via-slate-50 to-blue-50 flex items-center justify-center p-4 font-sans">
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center text-slate-500">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-3"></div>
            Loading sign in...
          </div>
        }
      >
        <LoginContent />
      </Suspense>
    </main>
  );
}
