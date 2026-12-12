import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { certificateLimit } from "@/lib/plans";

const service = process.env.FASTAPI_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  const key = process.env.BACKEND_API_KEY;
  if (!key) return NextResponse.json({ detail: "Certificate service is not configured" }, { status: 503 });
  try {
    const form = await request.formData();
    const raw = form.get("excel_data");
    let rows: unknown;
    try { rows = typeof raw === "string" ? JSON.parse(raw) : null; } catch { rows = null; }
    if (!Array.isArray(rows) || !rows.length || !rows.every(r => r && typeof r === "object" && !Array.isArray(r))) {
      return NextResponse.json({ detail: "Provide a nonempty list of spreadsheet rows" }, { status: 400 });
    }
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true, certificatesGenerated: true } });
    if (!user) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
    const limit = certificateLimit(user.plan);
    if (user.certificatesGenerated + rows.length > limit) {
      return NextResponse.json({ detail: "The batch exceeds your remaining certificate allowance." }, { status: 403 });
    }
    const result = await fetch(service + "/generate", { method: "POST", headers: { "x-api-key": key }, body: form });
    if (!result.ok) return new NextResponse(await result.text(), { status: result.status });
    const zip = await result.blob();
    // Only deliver a completed archive if the current plan and remaining allowance still admit it.
    const charged = await prisma.user.updateMany({
      where: { id: userId, plan: user.plan, ...(Number.isFinite(limit) ? { certificatesGenerated: { lte: limit - rows.length } } : {}) },
      data: { certificatesGenerated: { increment: rows.length } },
    });
    if (!charged.count) return NextResponse.json({ detail: "Your plan or remaining allowance changed. Refresh the dashboard." }, { status: 409 });
    return new NextResponse(zip, { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="certificates.zip"' } });
  } catch {
    return NextResponse.json({ detail: "Could not complete this certificate batch." }, { status: 502 });
  }
}
