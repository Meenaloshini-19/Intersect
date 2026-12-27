"use client";

import { useState, useRef, useMemo } from "react";
import {
  Phone,
  ArrowLeft,
  Star,
  AlertCircle,
  MapPin,
  Camera,
  CheckCircle2,
  Store,
  UserX,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  buildVisitFocusPoints,
  formatCurrency,
  type FocusPriority,
  type BillingRecordLike,
  type VisitLogLike,
} from "@/lib/visitFocus";

interface VisitFlowOutlet {
  code: string;
  name: string;
  type: string;
  town: string;
  ownerName: string;
  phone: string | null;
  creditDays: string | null;
  latitude: number | null;
  longitude: number | null;
  status: string;
  isVip: boolean;
  requiresCallFirst: boolean;
  isCollectionPending: boolean;
  billingDropAlert: boolean;
  bdmCode: string | null;
  billingRecords: BillingRecordLike[];
  visitLogs: VisitLogLike[];
}

interface GpsFix {
  lat: number | null;
  lng: number | null;
  label: string;
}

function formatShortMonth(monthStr: string): string {
  const [year, month] = monthStr.split("-");
  if (!year || !month) return monthStr;
  const date = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(date.getTime())) return monthStr;
  return date.toLocaleDateString("en-IN", { month: "short" });
}

export default function VisitFlow({
  outlet,
  nearbyOutletCount,
  readOnly = false,
}: {
  outlet: VisitFlowOutlet;
  nearbyOutletCount: number;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"cheatsheet" | "preview" | "checkout">("cheatsheet");
  const [isProcessing, setIsProcessing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [photoData, setPhotoData] = useState<string | null>(null);
  const [gpsFix, setGpsFix] = useState<GpsFix>({
    lat: null,
    lng: null,
    label: "Location: Unavailable",
  });
  const [checkInTime, setCheckInTime] = useState<string | null>(null);
  const [checkInMs, setCheckInMs] = useState<number | null>(null);

  const lastVisit = outlet.visitLogs[0];
  const focusPoints = useMemo(() => buildVisitFocusPoints(outlet), [outlet]);

  // Aggregate billing by month in chronological order for the 6-month trend chart
  const monthlySeries = useMemo(() => {
    const byMonth = new Map<string, { month: string; value: number; units: number }>();
    for (const rec of outlet.billingRecords) {
      const existing = byMonth.get(rec.month);
      if (existing) {
        existing.value += rec.value;
        existing.units += rec.units;
      } else {
        byMonth.set(rec.month, {
          month: rec.month,
          value: rec.value,
          units: rec.units,
        });
      }
    }
    return Array.from(byMonth.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [outlet.billingRecords]);

  const totalValue = monthlySeries.reduce((sum, rec) => sum + rec.value, 0);
  const maxMonthValue = Math.max(...monthlySeries.map((m) => m.value), 1);

  // Form state — checklist is synced directly to the personalized focus points
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [remarks, setRemarks] = useState("");
  const [units, setUnits] = useState("");

  const toggleChecklistItem = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const priorityStyles: Record<FocusPriority, { badge: string; dot: string }> = {
    urgent: {
      badge: "bg-red-100 text-red-700 border-red-200",
      dot: "bg-red-500",
    },
    warning: {
      badge: "bg-amber-100 text-amber-800 border-amber-200",
      dot: "bg-amber-500",
    },
    action: {
      badge: "bg-blue-100 text-blue-700 border-blue-200",
      dot: "bg-blue-600",
    },
    info: {
      badge: "bg-slate-100 text-slate-600 border-slate-200",
      dot: "bg-slate-400",
    },
  };

  const backHref = outlet.bdmCode ? `/?bdm=${outlet.bdmCode}` : "/";

  // 1. Get GPS Location safely (3-second timeout so it never freezes)
  const getSafeLocation = async (): Promise<GpsFix> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return { lat: null, lng: null, label: "Location: Unavailable" };
    }
    try {
      const fix = await Promise.race<GpsFix>([
        new Promise<GpsFix>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (pos) =>
              resolve({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                label: `${pos.coords.latitude.toFixed(4)}°N, ${pos.coords.longitude.toFixed(4)}°E`,
              }),
            (err) => reject(err),
            { enableHighAccuracy: true, maximumAge: 10000 }
          );
        }),
        new Promise<GpsFix>((_, reject) =>
          setTimeout(() => reject(new Error("Timeout")), 3000)
        ),
      ]);
      return fix;
    } catch {
      return { lat: null, lng: null, label: "Location: Unavailable" };
    }
  };

  // 2. Process, Compress, and Watermark the Photo
  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);
    setSubmitError(null);

    const now = new Date();
    setCheckInMs(now.getTime());
    setCheckInTime(
      now.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    );

    const fix = await getSafeLocation();
    setGpsFix(fix);
    const timestamp = now.toLocaleString("en-IN");

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 800;
        const scaleSize = Math.min(1, MAX_WIDTH / img.width);
        canvas.width = Math.round(img.width * scaleSize);
        canvas.height = Math.round(img.height * scaleSize);

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setIsProcessing(false);
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
        ctx.fillRect(0, canvas.height - 40, canvas.width, 40);

        ctx.fillStyle = "white";
        ctx.font = "13px Arial";
        ctx.fillText(
          `BDM: ${outlet.bdmCode || "N/A"} | ${timestamp} | ${fix.label}`,
          10,
          canvas.height - 15
        );

        const finalBase64 = canvas.toDataURL("image/jpeg", 0.7);
        setPhotoData(finalBase64);
        setIsProcessing(false);
        setStep("preview");
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // 3. Save Visit (Used by Escape Hatches AND Checkout)
  const submitVisit = async (customRemark?: string) => {
    setIsProcessing(true);
    setSubmitError(null);

    const isEscapeHatch = Boolean(customRemark);
    const unitsNum = units.trim() ? Number.parseInt(units, 10) : null;
    const durationMins =
      checkInMs !== null ? Math.max(0, Math.round((Date.now() - checkInMs) / 60000)) : null;

    const checklistPayload = isEscapeHatch
      ? []
      : focusPoints.map((pt) => ({
          id: pt.id,
          label: pt.label,
          text: pt.text,
          checked: Boolean(checkedIds[pt.id]),
        }));

    try {
      const res = await fetch("/api/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletCode: outlet.code,
          bdmCode: outlet.bdmCode,
          purpose: isEscapeHatch ? "Follow up" : "Routine visit",
          remarks: customRemark ?? remarks.trim(),
          photoBase64: photoData,
          checkIn: checkInTime,
          duration: durationMins,
          checkInLat: gpsFix.lat,
          checkInLng: gpsFix.lng,
          unitsLocked:
            !isEscapeHatch && unitsNum !== null && Number.isFinite(unitsNum)
              ? unitsNum
              : null,
          checklist: checklistPayload,
        }),
      });

      if (!res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errData?.error || "Could not save visit. Please try again.");
      }

      router.push(backHref);
      router.refresh();
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Network error while saving visit."
      );
      setIsProcessing(false);
    }
  };

  const completedCount = focusPoints.filter((pt) => checkedIds[pt.id]).length;
  const needsSignboardNote =
    nearbyOutletCount > 0 || outlet.latitude === null || outlet.longitude === null;

  return (
    <main className={`min-h-screen bg-slate-50 font-sans ${readOnly ? "pb-12" : "pb-24 lg:pb-12"}`}>
      {/* Header */}
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-50 shadow-md">
        <div className="max-w-6xl mx-auto flex items-center gap-3">
          <Link href={backHref} className="text-slate-300 hover:text-white shrink-0">
            <ArrowLeft size={24} />
          </Link>
          <div className="flex-1 overflow-hidden">
            <h1 className="font-bold text-lg leading-tight truncate">{outlet.name}</h1>
            <p className="text-xs text-slate-400 truncate">
              {outlet.ownerName} • {outlet.type}
            </p>
          </div>
          {readOnly && (
            <span className="hidden sm:inline-flex items-center text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-full shrink-0">
              Read-only Inspection
            </span>
          )}
          <a
            href={`tel:${outlet.phone || ""}`}
            className="bg-blue-600 hover:bg-blue-500 p-2 rounded-full shadow-lg active:scale-95 transition-all shrink-0"
            aria-label={`Call ${outlet.ownerName}`}
          >
            <Phone size={20} className="fill-white" />
          </a>
        </div>
      </header>

      <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5">
        {submitError && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm p-3 rounded-xl">
            {submitError}
          </div>
        )}

        {/* --- STEP 1: CHEAT SHEET --- */}
        {step === "cheatsheet" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            <section className="lg:col-span-5 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-100 p-3 border-b border-slate-200 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                  Store Context
                </span>
                {outlet.isVip && (
                  <span className="flex items-center gap-1 bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-full font-bold">
                    <Star size={12} fill="currentColor" /> VIP
                  </span>
                )}
              </div>
              <div className="p-4 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm">6-Month Value</span>
                  <span className="font-bold text-slate-800 text-lg">
                    {formatCurrency(totalValue)}
                  </span>
                </div>
                <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm">Credit Days</span>
                  <span className="font-bold text-slate-800">
                    {outlet.creditDays || "COD"}
                  </span>
                </div>

                {/* 6-Month Billing Trend Chart */}
                <div className="pt-1">
                  <p className="text-xs text-slate-500 font-semibold flex items-center gap-1 mb-2.5">
                    <TrendingUp size={13} /> 6-Month Billing Trend
                  </p>
                  {monthlySeries.length === 0 ? (
                    <p className="text-xs text-slate-400 italic bg-slate-50 p-3 rounded-lg border border-slate-100">
                      No billing recorded in the last 6 months.
                    </p>
                  ) : (
                    <div className="grid grid-cols-6 gap-2 items-end h-28 bg-slate-50 rounded-lg p-2.5 border border-slate-100">
                      {monthlySeries.map((m, idx) => {
                        const heightPct = Math.max(
                          m.value > 0 ? 12 : 4,
                          Math.round((m.value / maxMonthValue) * 100)
                        );
                        const isLatest = idx === monthlySeries.length - 1;
                        return (
                          <div
                            key={m.month}
                            className="flex flex-col items-center justify-end h-full gap-1"
                          >
                            <span className="text-[9px] font-semibold text-slate-500 leading-none">
                              {formatCurrency(m.value)}
                            </span>
                            <div
                              className={`w-full rounded-t-md transition-all ${
                                isLatest ? "bg-blue-600" : "bg-blue-300"
                              }`}
                              style={{ height: `${heightPct}%` }}
                              title={`${m.month}: ${m.units} units (${formatCurrency(m.value)})`}
                            />
                            <span className="text-[10px] font-medium text-slate-600 leading-none">
                              {formatShortMonth(m.month)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {lastVisit && (
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <p className="text-xs text-slate-500 mb-1 font-semibold flex items-center gap-1">
                      <MapPin size={12} /> Last Visit:{" "}
                      {new Date(lastVisit.visitDate).toLocaleDateString("en-IN")}
                    </p>
                    <p className="text-sm text-slate-700 italic">
                      &ldquo;{lastVisit.remarks || "No remarks"}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            </section>

            <div className="lg:col-span-7 space-y-5">
              {needsSignboardNote && (
                <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-amber-900 text-xs flex items-start gap-2">
                  <MapPin size={15} className="shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    {nearbyOutletCount > 0 ? (
                      <>
                        <strong>Nearby outlets alert:</strong> {nearbyOutletCount}{" "}
                        {nearbyOutletCount === 1 ? "other outlet is" : "other outlets are"} within
                        100m. Include the shop signboard clearly in your check-in photo.
                      </>
                    ) : (
                      <>
                        <strong>No GPS coordinates on file</strong> for this outlet. Include the
                        shop signboard clearly in your check-in photo.
                      </>
                    )}
                  </span>
                </div>
              )}

              <div className="bg-blue-50 border border-blue-200 p-4 md:p-5 rounded-xl text-blue-900 shadow-inner">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-bold text-sm flex items-center gap-2">
                    <AlertCircle size={16} /> Focus for this visit:
                  </h3>
                  <span className="text-[11px] font-medium text-blue-700/80">
                    {focusPoints.length} tailored{" "}
                    {focusPoints.length === 1 ? "point" : "points"}
                  </span>
                </div>
                <ul className="space-y-2.5">
                  {focusPoints.map((point) => (
                    <li
                      key={point.id}
                      className="bg-white/80 border border-blue-100 rounded-lg p-2.5 md:p-3 text-sm text-slate-800 flex items-start gap-2.5"
                    >
                      <span
                        className={`mt-1.5 h-2 w-2 rounded-full shrink-0 ${priorityStyles[point.priority].dot}`}
                      />
                      <div className="flex-1 min-w-0">
                        <span
                          className={`inline-block text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border mr-1.5 align-middle ${priorityStyles[point.priority].badge}`}
                        >
                          {point.label}
                        </span>
                        <span className="leading-snug">{point.text}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Desktop primary action button (BDM only) */}
              {!readOnly && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isProcessing}
                  className="hidden lg:flex w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-lg items-center justify-center gap-2 transition-colors disabled:opacity-70 cursor-pointer"
                >
                  {isProcessing ? (
                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
                  ) : (
                    <>
                      <Camera size={22} />
                      <span>START VISIT (SNAP / UPLOAD PHOTO)</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* --- STEP 2: PHOTO PREVIEW & ESCAPE HATCHES --- */}
        {step === "preview" && photoData && (
          <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6 items-start">
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={photoData}
                alt="Check-in Proof"
                className="w-full rounded-xl shadow-md border-4 border-white"
              />
              {checkInTime && (
                <p className="text-xs text-center text-slate-500">
                  Checked in at <strong>{checkInTime}</strong> &bull; {gpsFix.label}
                </p>
              )}
            </div>

            <div className="space-y-4">
              <button
                onClick={() => setStep("checkout")}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-xl shadow flex justify-center items-center gap-2 active:bg-blue-700 transition-colors cursor-pointer"
              >
                <CheckCircle2 size={20} /> Shop Open - Continue Visit
              </button>

              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => submitVisit("Shop closed")}
                  disabled={isProcessing}
                  className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold py-3.5 rounded-xl shadow-sm flex flex-col items-center gap-1 active:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Store size={20} className="text-red-500" /> Shop Closed
                </button>
                <button
                  onClick={() => submitVisit("Owner not available")}
                  disabled={isProcessing}
                  className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold py-3.5 rounded-xl shadow-sm flex flex-col items-center gap-1 active:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <UserX size={20} className="text-orange-500" /> Owner Away
                </button>
              </div>
            </div>
          </div>
        )}

        {/* --- STEP 3: CHECKOUT --- */}
        {step === "checkout" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-800 text-lg">Wrap up visit</h2>
              <span className="text-xs font-semibold text-slate-500 bg-slate-200/80 px-2.5 py-1 rounded-full">
                {completedCount} / {focusPoints.length} done
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
              <div className="lg:col-span-7 bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
                {focusPoints.map((point, idx) => (
                  <label
                    key={point.id}
                    className={`flex items-start gap-3 cursor-pointer ${
                      idx > 0 ? "border-t border-slate-100 pt-3" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(checkedIds[point.id])}
                      onChange={() => toggleChecklistItem(point.id)}
                      className="w-5 h-5 mt-0.5 rounded text-blue-600 focus:ring-blue-500 shrink-0"
                    />
                    <div className="text-sm text-slate-700 leading-snug">
                      <span
                        className={`inline-block text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded border mr-1.5 align-middle ${priorityStyles[point.priority].badge}`}
                      >
                        {point.label}
                      </span>
                      <span>{point.text}</span>
                    </div>
                  </label>
                ))}
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white p-4 md:p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
                      Next Order Locked (Units)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={units}
                      onChange={(e) => setUnits(e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-lg font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-2">
                      Quick Remarks
                    </label>
                    <div className="flex flex-wrap gap-2 mb-3">
                      {[
                        "Will order next week",
                        "Asked for better margin",
                        "Discussed scheme",
                      ].map((chip) => (
                        <button
                          type="button"
                          key={chip}
                          onClick={() => setRemarks(chip)}
                          className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-full border border-slate-200 transition-colors cursor-pointer"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Additional remarks..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none h-24"
                    />
                  </div>
                </div>

                <button
                  onClick={() => submitVisit()}
                  disabled={isProcessing}
                  className="w-full bg-green-600 hover:bg-green-700 active:bg-green-700 text-white font-bold py-4 rounded-xl shadow-lg flex justify-center items-center disabled:opacity-70 transition-colors cursor-pointer"
                >
                  {isProcessing ? "SAVING..." : "COMPLETE VISIT"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile/Tablet Floating Action Button (BDM only, Cheat Sheet step) */}
      {!readOnly && step === "cheatsheet" && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-slate-100 to-transparent flex justify-center">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={isProcessing}
            className="w-full max-w-md bg-blue-600 active:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-xl flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-70"
          >
            {isProcessing ? (
              <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
            ) : (
              <>
                <Camera size={24} />
                <span>START VISIT (SNAP PHOTO)</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Hidden File Input (BDM only) */}
      {!readOnly && (
        <input
          type="file"
          accept="image/*"
          capture="environment"
          ref={fileInputRef}
          onChange={handlePhotoCapture}
          className="hidden"
        />
      )}
    </main>
  );
}
