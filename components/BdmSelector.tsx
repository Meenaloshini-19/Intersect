"use client";

import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { UserCircle, ShieldCheck } from "lucide-react";
import LogoutButton from "./LogoutButton";

interface BdmSelectorProps {
  role: "bdm" | "manager";
  userName: string;
  userTerritory?: string;
  bdms: { code: string; name: string; territory: string }[];
}

export default function BdmSelector({
  role,
  userName,
  userTerritory,
  bdms,
}: BdmSelectorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const currentBdm = searchParams.get("bdm") || "";

  return (
    <div className="bg-slate-900 text-white p-4 shadow-md sticky top-0 z-50">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <UserCircle size={24} className="text-blue-400" />
          <h1 className="text-lg font-bold tracking-tight">BeatSheet</h1>
        </div>

        <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end min-w-0">
          {role === "manager" ? (
            <>
              <select
                className="bg-slate-800 border border-slate-700 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block p-2 flex-1 sm:flex-initial sm:w-64 min-w-0 overflow-hidden text-ellipsis"
                value={currentBdm}
                onChange={(e) => router.push(`/?bdm=${e.target.value}`)}
              >
                <option value="" disabled>
                  Inspect BDM territory...
                </option>
                {bdms.map((bdm) => (
                  <option key={bdm.code} value={bdm.code}>
                    {bdm.name} ({bdm.territory})
                  </option>
                ))}
              </select>
              <Link
                href="/manager"
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg shrink-0 transition-colors"
              >
                <ShieldCheck size={14} />
                <span>Manager</span>
              </Link>
            </>
          ) : (
            <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs sm:text-sm truncate">
              <span className="font-semibold text-white">{userName}</span>
              {userTerritory && (
                <span className="text-slate-400"> ({userTerritory})</span>
              )}
            </div>
          )}

          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
