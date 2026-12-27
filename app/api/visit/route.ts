import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import {
  evaluateLocationStatus,
  haversineMeters,
  NEARBY_AMBIGUITY_RADIUS_METERS,
} from "@/lib/geo";

interface ChecklistItemPayload {
  id: string;
  label: string;
  text: string;
  checked: boolean;
}

interface VisitPostBody {
  outletCode?: string;
  bdmCode?: string | null;
  remarks?: string;
  purpose?: string;
  photoBase64?: string | null;
  checkIn?: string | null;
  duration?: number | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  unitsLocked?: number | null;
  checklist?: ChecklistItemPayload[];
}

export async function POST(req: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { success: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    if (session.role !== "bdm" || !session.bdmCode) {
      return NextResponse.json(
        { success: false, error: "Only BDMs can submit visit check-ins" },
        { status: 403 }
      );
    }

    const body = (await req.json()) as VisitPostBody;
    const {
      outletCode,
      remarks,
      purpose,
      photoBase64,
      checkIn,
      duration,
      checkInLat,
      checkInLng,
      unitsLocked,
      checklist,
    } = body;

    if (!outletCode) {
      return NextResponse.json(
        { success: false, error: "outletCode is required" },
        { status: 400 }
      );
    }

    const outlet = await prisma.outlet.findUnique({
      where: { code: outletCode },
      select: {
        code: true,
        bdmCode: true,
        creditDays: true,
        latitude: true,
        longitude: true,
        normalizedTerritory: true,
      },
    });

    if (!outlet) {
      return NextResponse.json(
        { success: false, error: "Outlet not found" },
        { status: 404 }
      );
    }

    if (outlet.bdmCode !== session.bdmCode) {
      return NextResponse.json(
        { success: false, error: "You are not assigned to this outlet" },
        { status: 403 }
      );
    }

    // Count other outlets in the same territory within 100m (shared-wall ambiguity)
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

    const parsedLat =
      typeof checkInLat === "number" && Number.isFinite(checkInLat)
        ? checkInLat
        : null;
    const parsedLng =
      typeof checkInLng === "number" && Number.isFinite(checkInLng)
        ? checkInLng
        : null;

    const geoCheck = evaluateLocationStatus({
      outletLat: outlet.latitude,
      outletLng: outlet.longitude,
      checkInLat: parsedLat,
      checkInLng: parsedLng,
      nearbyOutletCount,
    });

    const parsedDuration =
      typeof duration === "number" && Number.isFinite(duration)
        ? Math.max(0, Math.round(duration))
        : null;

    const parsedUnits =
      typeof unitsLocked === "number" && Number.isFinite(unitsLocked)
        ? Math.max(0, Math.round(unitsLocked))
        : null;

    const checklistJson =
      Array.isArray(checklist) && checklist.length > 0
        ? JSON.stringify(checklist)
        : null;

    const visitId = `V-${randomUUID().slice(0, 8).toUpperCase()}`;

    const visit = await prisma.visitLog.create({
      data: {
        id: visitId,
        outletCode: outlet.code,
        bdmCode: session.bdmCode,
        visitDate: new Date(),
        checkIn: checkIn || null,
        duration: parsedDuration,
        purpose: purpose || "Routine visit",
        remarks: remarks || "",
        photoData: photoBase64 || null,
        checkInLat: parsedLat,
        checkInLng: parsedLng,
        distanceMeters: geoCheck.distanceMeters,
        locationStatus: geoCheck.locationStatus,
        nearbyOutletCount: geoCheck.nearbyOutletCount,
        unitsLocked: parsedUnits,
        checklistJson,
      },
    });

    // Live recomputation of visit-driven intelligence flags
    const recentVisits = await prisma.visitLog.findMany({
      where: { outletCode: outlet.code },
      orderBy: { visitDate: "desc" },
      take: 2,
      select: { remarks: true },
    });

    const latestRemark = (recentVisits[0]?.remarks || "").toLowerCase();
    const creditStr = (outlet.creditDays || "").toLowerCase().trim();
    const hasCredit = creditStr !== "0" && creditStr !== "cod" && creditStr !== "";

    const collectionCheckedOff =
      Array.isArray(checklist) &&
      checklist.some((item) => item.id === "collection" && item.checked);

    const isCollectionPending = collectionCheckedOff
      ? false
      : hasCredit && latestRemark.includes("collection pending");

    const badKeywords = ["shop closed", "owner not available"];
    const requiresCallFirst =
      recentVisits.length >= 2 &&
      badKeywords.some((kw) =>
        (recentVisits[0]?.remarks || "").toLowerCase().includes(kw)
      ) &&
      badKeywords.some((kw) =>
        (recentVisits[1]?.remarks || "").toLowerCase().includes(kw)
      );

    await prisma.outlet.update({
      where: { code: outlet.code },
      data: {
        isCollectionPending,
        requiresCallFirst,
      },
    });

    return NextResponse.json({ success: true, visit });
  } catch (error) {
    console.error("Error saving visit:", error);
    return NextResponse.json(
      { success: false, error: "Failed to save visit" },
      { status: 500 }
    );
  }
}
