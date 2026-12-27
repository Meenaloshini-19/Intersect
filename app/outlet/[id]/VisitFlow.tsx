"use client";

import { useState, useRef } from "react";
import { Phone, ArrowLeft, Star, AlertCircle, MapPin, Camera, CheckCircle2, Store, UserX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { buildVisitFocusPoints, formatCurrency, type FocusPriority } from "@/lib/visitFocus";

export default function VisitFlow({ outlet }: { outlet: any }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<"cheatsheet" | "preview" | "checkout">("cheatsheet");
  const [isProcessing, setIsProcessing] = useState(false);
  const [photoData, setPhotoData] = useState<string | null>(null);

  // Form State
  const [remarks, setRemarks] = useState("");
  const [units, setUnits] = useState("");

  const lastVisit = outlet.visitLogs[0];
  const totalValue = outlet.billingRecords.reduce((sum: number, rec: any) => sum + rec.value, 0);
  const focusPoints = buildVisitFocusPoints(outlet);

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

  // 1. Get GPS Location safely (3-second timeout so it never freezes)
  const getSafeLocation = async () => {
    try {
      const coords = await Promise.race([
        new Promise<string>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve(`${pos.coords.latitude.toFixed(4)}°N, ${pos.coords.longitude.toFixed(4)}°E`),
            (err) => reject(err),
            { enableHighAccuracy: false, maximumAge: 10000 }
          );
        }),
        new Promise<string>((_, reject) => setTimeout(() => reject(new Error("Timeout")), 3000))
      ]);
      return coords as string;
    } catch (error) {
      return "Location: Unavailable";
    }
  };

  // 2. Process, Compress, and Watermark the Photo
  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessing(true);

    const locationStr = await getSafeLocation();
    const timestamp = new Date().toLocaleString('en-IN');
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const MAX_WIDTH = 800; // Compress image to 800px max width
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        // Draw compressed image
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Add Watermark Banner at the bottom
        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(0, canvas.height - 40, canvas.width, 40);
        
        ctx.fillStyle = "white";
        ctx.font = "14px Arial";
        ctx.fillText(`BDM: ${outlet.bdmCode} | ${timestamp} | ${locationStr}`, 10, canvas.height - 15);

        // Convert back to base64 JPEG
        const finalBase64 = canvas.toDataURL("image/jpeg", 0.7);
        setPhotoData(finalBase64);
        setIsProcessing(false);
        setStep("preview"); // Move to escape hatch screen
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // 3. Save Visit (Used by Escape Hatches AND Checkout)
  const submitVisit = async (customRemark?: string) => {
    setIsProcessing(true);
    const finalRemark = customRemark || `${remarks} | Units Locked: ${units || 0}`;
    
    await fetch("/api/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        outletCode: outlet.code,
        bdmCode: outlet.bdmCode,
        remarks: finalRemark,
        photoBase64: photoData
      })
    });

    router.push(`/?bdm=${outlet.bdmCode}`); // Go back to radar
  };

  return (
    <main className="min-h-screen bg-slate-50 font-sans pb-24">
      {/* Header */}
      <header className="bg-slate-900 text-white p-4 sticky top-0 z-50 flex items-center gap-3 shadow-md">
        <Link href={`/?bdm=${outlet.bdmCode}`} className="text-slate-300 hover:text-white">
          <ArrowLeft size={24} />
        </Link>
        <div className="flex-1 overflow-hidden">
          <h1 className="font-bold text-lg leading-tight truncate">{outlet.name}</h1>
          <p className="text-xs text-slate-400 truncate">{outlet.ownerName} • {outlet.type}</p>
        </div>
        <a href={`tel:${outlet.phone || ""}`} className="bg-blue-600 p-2 rounded-full shadow-lg active:scale-95 transition-transform shrink-0">
          <Phone size={20} className="fill-white" />
        </a>
      </header>

      <div className="p-4 max-w-md mx-auto space-y-6">
        
        {/* --- STEP 1: CHEAT SHEET --- */}
        {step === "cheatsheet" && (
          <>
            <section className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-slate-100 p-3 border-b border-slate-200 flex justify-between items-center">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Store Context</span>
                {outlet.isVip && (
                  <span className="flex items-center gap-1 bg-amber-100 text-amber-700 text-xs px-2 py-1 rounded-full font-bold">
                    <Star size={12} fill="currentColor" /> VIP
                  </span>
                )}
              </div>
              <div className="p-4 space-y-4">
                <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm">6-Month Value</span>
                  <span className="font-bold text-slate-800 text-lg">{formatCurrency(totalValue)}</span>
                </div>
                <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                  <span className="text-slate-500 text-sm">Credit Days</span>
                  <span className="font-bold text-slate-800">{outlet.creditDays || "COD"}</span>
                </div>
                {lastVisit && (
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <p className="text-xs text-slate-500 mb-1 font-semibold flex items-center gap-1">
                      <MapPin size={12}/> Last Visit: {new Date(lastVisit.visitDate).toLocaleDateString()}
                    </p>
                    <p className="text-sm text-slate-700 italic">"{lastVisit.remarks || "No remarks"}"</p>
                  </div>
                )}
              </div>
            </section>

            <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl text-blue-900 shadow-inner">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <AlertCircle size={16} /> Focus for this visit:
                </h3>
                <span className="text-[11px] font-medium text-blue-700/80">
                  {focusPoints.length} tailored {focusPoints.length === 1 ? "point" : "points"}
                </span>
              </div>
              <ul className="space-y-2.5">
                {focusPoints.map((point) => (
                  <li
                    key={point.id}
                    className="bg-white/80 border border-blue-100 rounded-lg p-2.5 text-sm text-slate-800 flex items-start gap-2.5"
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
          </>
        )}

        {/* --- STEP 2: PHOTO PREVIEW & ESCAPE HATCHES --- */}
        {step === "preview" && photoData && (
          <div className="space-y-4 animate-in fade-in zoom-in duration-300">
            <img src={photoData} alt="Check-in Proof" className="w-full rounded-xl shadow-md border-4 border-white" />
            
            <button onClick={() => setStep("checkout")} className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl shadow flex justify-center items-center gap-2 active:bg-blue-700">
              <CheckCircle2 size={20} /> Shop Open - Continue Visit
            </button>
            
            <div className="grid grid-cols-2 gap-3 mt-4">
              <button onClick={() => submitVisit("Shop closed")} className="bg-white border border-slate-300 text-slate-700 font-bold py-3 rounded-xl shadow-sm flex flex-col items-center gap-1 active:bg-slate-100">
                <Store size={20} className="text-red-500"/> Shop Closed
              </button>
              <button onClick={() => submitVisit("Owner not available")} className="bg-white border border-slate-300 text-slate-700 font-bold py-3 rounded-xl shadow-sm flex flex-col items-center gap-1 active:bg-slate-100">
                <UserX size={20} className="text-orange-500"/> Owner Away
              </button>
            </div>
          </div>
        )}

        {/* --- STEP 3: CHECKOUT --- */}
        {step === "checkout" && (
          <div className="space-y-4 animate-in slide-in-from-right duration-300">
            <h2 className="font-bold text-slate-800 mb-4 text-lg">Wrap up visit</h2>
            
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <label className="flex items-center gap-3">
                <input type="checkbox" className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500" defaultChecked />
                <span className="text-sm text-slate-700 font-medium">Display & branding norms checked</span>
              </label>
              
              {outlet.billingDropAlert && (
                <label className="flex items-center gap-3 border-t border-slate-100 pt-4">
                  <input type="checkbox" className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500" />
                  <span className="text-sm text-slate-700 font-medium">Discussed reasons for recent billing drop</span>
                </label>
              )}

              {outlet.isCollectionPending && (
                <label className="flex items-center gap-3 border-t border-slate-100 pt-4">
                  <input type="checkbox" className="w-5 h-5 border-red-300 rounded text-red-600 focus:ring-red-500" />
                  <span className="text-sm font-bold text-red-600">Payment collected / Action taken</span>
                </label>
              )}
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Next Order Locked (Units)</label>
                <input type="number" value={units} onChange={(e)=>setUnits(e.target.value)} placeholder="0" className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-lg font-bold text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Quick Remarks</label>
                <div className="flex flex-wrap gap-2 mb-3">
                  {["Will order next week", "Asked for better margin", "Discussed scheme"].map(chip => (
                    <button key={chip} onClick={() => setRemarks(chip)} className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-full border border-slate-200 transition-colors">
                      {chip}
                    </button>
                  ))}
                </div>
                <textarea value={remarks} onChange={(e)=>setRemarks(e.target.value)} placeholder="Additional remarks..." className="w-full bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm focus:border-blue-500 focus:ring-2 focus:ring-blue-200 outline-none h-20" />
              </div>
            </div>

            <button onClick={() => submitVisit()} disabled={isProcessing} className="w-full bg-green-600 active:bg-green-700 text-white font-bold py-4 rounded-xl shadow-lg mt-6 flex justify-center items-center disabled:opacity-70">
               {isProcessing ? "SAVING..." : "COMPLETE VISIT"}
            </button>
          </div>
        )}
      </div>

      {/* Floating Action Button (Only on Cheat Sheet) */}
      {step === "cheatsheet" && (
        <div className="fixed bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-slate-100 to-transparent flex justify-center">
          <button onClick={() => fileInputRef.current?.click()} disabled={isProcessing} className="w-full max-w-md bg-blue-600 active:bg-blue-700 text-white font-bold py-4 rounded-xl shadow-xl flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-70">
            {isProcessing ? <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div> : <><Camera size={24} /><span>START VISIT (SNAP PHOTO)</span></>}
          </button>
        </div>
      )}

      {/* Hidden File Input */}
      <input type="file" accept="image/*" capture="environment" ref={fileInputRef} onChange={handlePhotoCapture} className="hidden" />
    </main>
  );
}