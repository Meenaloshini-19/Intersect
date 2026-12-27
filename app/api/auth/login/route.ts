import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getSessionCookieOptions,
  safeEqualString,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";

interface LoginBody {
  role?: "bdm" | "manager";
  identifier?: string;
  password?: string;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as LoginBody;
    const role = body.role;
    const identifier = (body.identifier || "").trim();
    const password = body.password || "";

    if ((role !== "bdm" && role !== "manager") || !identifier || !password) {
      return NextResponse.json(
        { success: false, error: "Please enter your credentials." },
        { status: 400 }
      );
    }

    if (role === "manager") {
      const expectedUser = (process.env.MANAGER_USERNAME || "manager")
        .trim()
        .toLowerCase();
      const expectedPass = process.env.MANAGER_PASSWORD || "manager123";

      if (
        !safeEqualString(identifier.toLowerCase(), expectedUser) ||
        !safeEqualString(password, expectedPass)
      ) {
        return NextResponse.json(
          { success: false, error: "Invalid manager username or password." },
          { status: 401 }
        );
      }

      const token = signSessionToken({
        role: "manager",
        name: "Sales Manager",
      });
      const res = NextResponse.json({
        success: true,
        redirectTo: "/manager",
      });
      res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
      return res;
    }

    // BDM login (case-insensitive BDM code)
    const normalizedCode = identifier.toUpperCase();
    const bdm = await prisma.bDM.findUnique({
      where: { code: normalizedCode },
      select: {
        code: true,
        name: true,
        territory: true,
        passwordHash: true,
      },
    });

    if (!bdm || !bdm.passwordHash || !verifyPassword(password, bdm.passwordHash)) {
      return NextResponse.json(
        { success: false, error: "Invalid BDM code or password." },
        { status: 401 }
      );
    }

    const token = signSessionToken({
      role: "bdm",
      bdmCode: bdm.code,
      name: bdm.name,
    });

    const res = NextResponse.json({
      success: true,
      redirectTo: "/",
    });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { success: false, error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
