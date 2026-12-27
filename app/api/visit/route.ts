import { PrismaClient } from "@prisma/client";
import { NextResponse } from "next/server";

const prisma = new PrismaClient();

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { outletCode, bdmCode, remarks, purpose, photoBase64 } = body;

    // Generate a simple unique ID for the visit (e.g., V-123456789)
    const visitId = `V-${Date.now()}`;

    const visit = await prisma.visitLog.create({
      data: {
        id: visitId,
        outletCode,
        bdmCode,
        visitDate: new Date(),
        purpose: purpose || "Routine visit",
        remarks: remarks || "",
        photoData: photoBase64, // The compressed base64 string
      }
    });

    return NextResponse.json({ success: true, visit });
  } catch (error) {
    console.error("Error saving visit:", error);
    return NextResponse.json({ success: false, error: "Failed to save visit" }, { status: 500 });
  }
}