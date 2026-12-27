export interface BillingRecordLike {
  month: string;
  units: number;
  value: number;
}

export interface VisitLogLike {
  visitDate: string | Date;
  purpose?: string | null;
  remarks?: string | null;
}

export interface OutletFocusInput {
  name: string;
  ownerName: string;
  type: string;
  status: string;
  creditDays?: string | null;
  onboarded?: string | Date | null;
  isVip: boolean;
  requiresCallFirst: boolean;
  isCollectionPending: boolean;
  billingDropAlert: boolean;
  billingRecords: BillingRecordLike[];
  visitLogs: VisitLogLike[];
}

export type FocusPriority = "urgent" | "warning" | "action" | "info";

export interface FocusPoint {
  id: string;
  priority: FocusPriority;
  label: string;
  text: string;
}

export function formatCurrency(amount: number): string {
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`;
  if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`;
  return `₹${Math.round(amount)}`;
}

function formatShortDate(dateValue: string | Date): string {
  const date = typeof dateValue === "string" ? new Date(dateValue) : dateValue;
  if (Number.isNaN(date.getTime())) return "last visit";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatMonth(monthStr: string): string {
  const [year, month] = monthStr.split("-");
  if (!year || !month) return monthStr;
  const date = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(date.getTime())) return monthStr;
  return date.toLocaleDateString("en-IN", { month: "short" });
}

function formatCreditTerms(creditDays?: string | null): string {
  const raw = (creditDays || "").trim();
  if (!raw || raw === "0" || raw.toLowerCase() === "cod") return "COD";
  if (raw.toLowerCase().includes("day")) return raw;
  return `${raw} days credit`;
}

function aggregateMonthlyBilling(records: BillingRecordLike[]) {
  const byMonth = new Map<string, { month: string; units: number; value: number }>();
  for (const rec of records) {
    const existing = byMonth.get(rec.month);
    if (existing) {
      existing.units += rec.units;
      existing.value += rec.value;
    } else {
      byMonth.set(rec.month, {
        month: rec.month,
        units: rec.units,
        value: rec.value,
      });
    }
  }
  return Array.from(byMonth.values()).sort((a, b) => b.month.localeCompare(a.month));
}

export function buildVisitFocusPoints(outlet: OutletFocusInput): FocusPoint[] {
  const points: FocusPoint[] = [];
  const owner = outlet.ownerName?.trim() || "the owner";
  const statusLower = (outlet.status || "").trim().toLowerCase();
  const typeLower = (outlet.type || "").trim().toLowerCase();
  const creditLabel = formatCreditTerms(outlet.creditDays);

  const sortedVisits = [...outlet.visitLogs].sort(
    (a, b) => new Date(b.visitDate).getTime() - new Date(a.visitDate).getTime()
  );
  const lastVisit = sortedVisits[0];
  const lastRemark = (lastVisit?.remarks || "").trim().toLowerCase();
  const lastPurpose = (lastVisit?.purpose || "").trim().toLowerCase();
  const lastVisitDateLabel = lastVisit ? formatShortDate(lastVisit.visitDate) : null;

  const monthlyBilling = aggregateMonthlyBilling(outlet.billingRecords);
  const totalValue = monthlyBilling.reduce((sum, m) => sum + m.value, 0);
  const totalUnits = monthlyBilling.reduce((sum, m) => sum + m.units, 0);
  const avgUnits = monthlyBilling.length > 0 ? Math.round(totalUnits / monthlyBilling.length) : 0;

  // 1. Repeated unavailability / Call first
  const unavailableKeywords = ["shop closed", "owner not available"];
  const consecutiveUnavailable = sortedVisits.reduce(
    (count, v, idx) => {
      if (count !== idx) return count;
      const r = (v.remarks || "").toLowerCase();
      return unavailableKeywords.some((kw) => r.includes(kw)) ? count + 1 : count;
    },
    0
  );
  if (outlet.requiresCallFirst || consecutiveUnavailable >= 2) {
    points.push({
      id: "call-first",
      priority: "urgent",
      label: "Call First",
      text: `Call ${owner} before arriving — the last ${Math.max(2, consecutiveUnavailable)} visits found the shop closed or owner away.`,
    });
  }

  // 2. Collection / Pending dues
  if (
    outlet.isCollectionPending ||
    lastRemark.includes("collection pending") ||
    lastPurpose === "collection"
  ) {
    points.push({
      id: "collection",
      priority: "urgent",
      label: "Collection",
      text:
        creditLabel === "COD"
          ? `Confirm pending payment clearance with ${owner} before releasing a new order (COD account).`
          : `Collect pending dues from ${owner} (${creditLabel} terms) before booking fresh stock.`,
    });
  }

  // 3. Unresolved complaint
  if (lastPurpose === "complaint") {
    points.push({
      id: "complaint",
      priority: "urgent",
      label: "Complaint",
      text: `Close the loop on the complaint logged on ${lastVisitDateLabel} and confirm resolution with ${owner}.`,
    });
  }

  // 4. Billing trend (personalized with actual months & values)
  if (monthlyBilling.length >= 2) {
    const latest = monthlyBilling[0];
    const previous = monthlyBilling[1];
    if (previous.value > 0) {
      const changePct = Math.round(((latest.value - previous.value) / previous.value) * 100);
      if (changePct <= -20 || outlet.billingDropAlert) {
        points.push({
          id: "billing-drop",
          priority: "warning",
          label: "Sales Drop",
          text: `Billing dropped ${Math.abs(changePct)}% (${formatMonth(previous.month)}: ${formatCurrency(previous.value)} → ${formatMonth(latest.month)}: ${formatCurrency(latest.value)}). Find out if it's stock-out, margin, or competitor pull.`,
        });
      } else if (changePct >= 20) {
        points.push({
          id: "billing-growth",
          priority: "action",
          label: "Momentum",
          text: `Billing grew ${changePct}% (${formatMonth(previous.month)}: ${formatCurrency(previous.value)} → ${formatMonth(latest.month)}: ${formatCurrency(latest.value)}). Pitch a higher replenishment target above ${latest.units} units.`,
        });
      }
    }
  } else if (monthlyBilling.length === 0) {
    points.push({
      id: "no-billing",
      priority: "warning",
      label: "No Billing",
      text: `No billing recorded in the last 6 months — check current blockers and aim to start with a small trial order.`,
    });
  } else if (monthlyBilling.length === 1) {
    const only = monthlyBilling[0];
    points.push({
      id: "single-month-billing",
      priority: "info",
      label: "New Trend",
      text: `Only 1 billing month logged (${formatMonth(only.month)}: ${only.units} units / ${formatCurrency(only.value)}). Focus on building a repeat order cadence.`,
    });
  }

  // 5. Account status (Dormant / Inactive / Hold)
  if (statusLower === "dormant" || statusLower === "inactive") {
    points.push({
      id: "reactivate",
      priority: "warning",
      label: "Reactivate",
      text: `Account is ${outlet.status}. Understand why ordering stopped and pitch a low-risk restart order.`,
    });
  } else if (statusLower === "hold") {
    points.push({
      id: "account-hold",
      priority: "urgent",
      label: "On Hold",
      text: `Account is currently on Hold — verify what's needed to lift the hold before committing to deliveries.`,
    });
  }

  // 6. Specific follow-up from the last visit remark
  if (lastVisit && lastRemark) {
    if (lastRemark.includes("will order next week")) {
      points.push({
        id: "promised-order",
        priority: "action",
        label: "Follow-up",
        text:
          avgUnits > 0
            ? `${owner} promised to order next week on ${lastVisitDateLabel} — convert it today (avg run-rate: ${avgUnits} units/mo).`
            : `${owner} promised to order next week on ${lastVisitDateLabel} — lock in the order today.`,
      });
    } else if (lastRemark.includes("asked for better margin")) {
      points.push({
        id: "margin-discussion",
        priority: "action",
        label: "Pricing",
        text: `${owner} asked for better margins on ${lastVisitDateLabel} — walk through current slab benefits and net landing cost.`,
      });
    } else if (lastRemark.includes("discussed scheme")) {
      points.push({
        id: "scheme-followup",
        priority: "action",
        label: "Scheme",
        text: `Confirm whether ${owner} is opting into the scheme discussed on ${lastVisitDateLabel}.`,
      });
    } else if (lastRemark.includes("display not as per norms")) {
      points.push({
        id: "display-fix",
        priority: "warning",
        label: "Display",
        text: `Display was flagged as not meeting norms on ${lastVisitDateLabel} — verify corrective placement and take a clear shelf photo.`,
      });
    } else if (lastRemark.includes("stock displayed")) {
      points.push({
        id: "display-good",
        priority: "info",
        label: "Sell-through",
        text: `Stock display looked good on ${lastVisitDateLabel} — check sell-through speed and top-moving variants.`,
      });
    } else if (
      consecutiveUnavailable < 2 &&
      !outlet.requiresCallFirst &&
      unavailableKeywords.some((kw) => lastRemark.includes(kw))
    ) {
      points.push({
        id: "retry-visit",
        priority: "info",
        label: "Retry",
        text: `Last visit (${lastVisitDateLabel}) had "${lastVisit.remarks}" — confirm ${owner}'s availability when stepping in.`,
      });
    }
  }

  // 7. Visit purpose context (when not already handled above)
  if (lastPurpose === "new onboarding") {
    points.push({
      id: "onboarding",
      priority: "action",
      label: "Onboarding",
      text: `Complete onboarding checks for this ${outlet.type} outlet: confirm ${creditLabel} terms, branding setup, and first order.`,
    });
  } else if (lastPurpose === "stock check" && avgUnits > 0) {
    points.push({
      id: "stock-check",
      priority: "info",
      label: "Stock",
      text: `Compare on-hand stock against the ${avgUnits} units/mo average to prevent gaps.`,
    });
  }

  // 8. Visit gap / first-time visit
  if (!lastVisit) {
    points.push({
      id: "first-visit",
      priority: "info",
      label: "First Visit",
      text: `No previous visit logged — introduce yourself to ${owner}, assess counter potential, and capture baseline stock.`,
    });
  } else {
    const daysSince = Math.floor(
      (Date.now() - new Date(lastVisit.visitDate).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (daysSince > 30) {
      points.push({
        id: "overdue",
        priority: "warning",
        label: "Overdue",
        text: `It's been ${daysSince} days since the last visit (${lastVisitDateLabel}) — re-establish regular touchpoint with ${owner}.`,
      });
    }
  }

  // 9. VIP + Outlet-type tailored closing point
  if (outlet.isVip && totalValue > 0) {
    points.push({
      id: "vip-focus",
      priority: "action",
      label: "VIP",
      text:
        avgUnits > 0
          ? `Top-20% VIP account (${formatCurrency(totalValue)} in 6M) — protect prime shelf share and secure ${avgUnits}+ units for next cycle.`
          : `Top-20% VIP account (${formatCurrency(totalValue)} in 6M) — protect prime shelf share and strengthen relationship with ${owner}.`,
    });
  } else if (typeLower.includes("premium reseller")) {
    points.push({
      id: "type-premium",
      priority: "info",
      label: "Store Focus",
      text: `Premium Reseller check: audit demo units, brand display norms, and high-margin accessory attach.`,
    });
  } else if (typeLower.includes("mobile specialist")) {
    points.push({
      id: "type-specialist",
      priority: "info",
      label: "Store Focus",
      text: `Mobile Specialist check: review counter share vs. competing brands and push mid-to-high tier mix.`,
    });
  } else if (typeLower.includes("multi-yard")) {
    points.push({
      id: "type-multiyard",
      priority: "info",
      label: "Store Focus",
      text: `Multi-Yard check: verify stock across counters/branches and explore consolidated replenishment.`,
    });
  } else if (typeLower.includes("general trade")) {
    points.push({
      id: "type-gt",
      priority: "info",
      label: "Store Focus",
      text: `General Trade check: ensure core fast-movers are visible at the counter and aligned with ${creditLabel} terms.`,
    });
  }

  // Keep the list sharp and scannable on mobile (max 5 highest-priority items)
  const priorityRank: Record<FocusPriority, number> = {
    urgent: 0,
    warning: 1,
    action: 2,
    info: 3,
  };

  return points
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority])
    .slice(0, 5);
}
