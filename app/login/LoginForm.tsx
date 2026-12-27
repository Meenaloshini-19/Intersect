"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserCircle, ShieldCheck, Lock, ArrowRight } from "lucide-react";

interface BdmOption {
  code: string;
  name: string;
  territory: string;
}

export default function LoginForm({ bdms }: { bdms: BdmOption[] }) {
  const router = useRouter();
  const [role, setRole] = useState<"bdm" | "manager">("bdm");
  const [identifier, setIdentifier] = useState(bdms[0]?.code || "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const switchRole = (nextRole: "bdm" | "manager") => {
    setRole(nextRole);
    setError(null);
    setPassword("");
    setIdentifier(nextRole === "bdm" ? bdms[0]?.code || "" : "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role, identifier, password }),
      });

      const data = (await res.json().catch(() => null)) as {
        success?: boolean;
        error?: string;
        redirectTo?: string;
      } | null;

      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Invalid credentials.");
      }

      router.push(data.redirectTo || (role === "manager" ? "/manager" : "/"));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-900 text-white p-6">
        <div className="flex items-center gap-2.5 mb-2">
          <UserCircle size={28} className="text-blue-400" />
          <h1 className="text-2xl font-bold tracking-tight">BeatSheet</h1>
        </div>
        <p className="text-sm text-slate-400">
          Sign in to access your allocated territory and visit data.
        </p>
      </div>

      <div className="p-6 space-y-5">
        {/* Role Tabs */}
        <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => switchRole("bdm")}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              role === "bdm"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <UserCircle size={16} /> BDM Login
          </button>
          <button
            type="button"
            onClick={() => switchRole("manager")}
            className={`flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
              role === "manager"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <ShieldCheck size={16} /> Manager Login
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-xl">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {role === "bdm" ? (
            <div>
              <label
                htmlFor="bdm-code"
                className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5"
              >
                BDM Account
              </label>
              <select
                id="bdm-code"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              >
                <option value="" disabled>
                  Select your BDM account...
                </option>
                {bdms.map((bdm) => (
                  <option key={bdm.code} value={bdm.code}>
                    {bdm.code} — {bdm.name} ({bdm.territory})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label
                htmlFor="manager-username"
                className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5"
              >
                Manager Username
              </label>
              <input
                id="manager-username"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="manager"
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-3 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-10 pr-3.5 py-3 text-sm text-slate-900 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold py-3.5 rounded-xl shadow-md flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <span>Signing in...</span>
            ) : (
              <>
                <span>
                  Sign in as {role === "bdm" ? "BDM" : "Manager"}
                </span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
