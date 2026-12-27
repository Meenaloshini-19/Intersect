"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { UserCircle } from "lucide-react";

export default function BdmSelector({ bdms }: { bdms: { code: string; name: string; territory: string }[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentBdm = searchParams.get("bdm") || "";

  return (
    <div className="bg-slate-900 text-white p-4 shadow-md sticky top-0 z-50">
      <div className="max-w-md mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <UserCircle size={24} className="text-blue-400" />
          <h1 className="text-lg font-bold tracking-tight">BeatSheet</h1>
        </div>
        <div className="flex items-center gap-2">
          <select
            className="bg-slate-800 border border-slate-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 max-w-[175px] overflow-hidden text-ellipsis"
            value={currentBdm}
            onChange={(e) => router.push(`/?bdm=${e.target.value}`)}
          >
            <option value="" disabled>Select BDM...</option>
            {bdms.map((bdm) => (
              <option key={bdm.code} value={bdm.code}>
                {bdm.name} ({bdm.territory})
              </option>
            ))}
          </select>
          <Link
            href="/manager"
            className="text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-2 rounded-lg shrink-0"
          >
            Manager
          </Link>
        </div>
      </div>
    </div>
  );
}