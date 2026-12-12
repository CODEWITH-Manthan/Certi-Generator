import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getRazorpay } from "@/lib/razorpay";
import { paidPlan } from "@/lib/plans";

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!paidPlan(body?.planId)) return NextResponse.json({ detail: "Unknown plan" }, { status: 400 });
  try {
    const subscription = await getRazorpay().subscriptions.create({
      plan_id: body.planId, total_count: 120, notes: { userId },
    });
    return NextResponse.json({ subscriptionId: subscription.id });
  } catch {
    return NextResponse.json({ detail: "Checkout is unavailable" }, { status: 502 });
  }
}
