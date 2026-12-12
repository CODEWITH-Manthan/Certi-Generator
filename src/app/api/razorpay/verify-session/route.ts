import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getRazorpay } from "@/lib/razorpay";
import { paidPlan } from "@/lib/plans";

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ detail: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  const { razorpay_payment_id: payment, razorpay_subscription_id: id, razorpay_signature: signature } = body ?? {};
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return NextResponse.json({ detail: "Payments are unavailable" }, { status: 503 });
  if (typeof payment !== "string" || typeof id !== "string" || typeof signature !== "string" ||
      !/^[a-f0-9]{64}$/i.test(signature)) {
    return NextResponse.json({ detail: "Invalid payment response" }, { status: 400 });
  }
  const expected = createHmac("sha256", secret).update(payment + "|" + id).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, "hex"))) {
    return NextResponse.json({ detail: "Invalid signature" }, { status: 400 });
  }
  try {
    const sub = await getRazorpay().subscriptions.fetch(id);
    const plan = paidPlan(sub.plan_id);
    const user = await prisma.user.findUnique({ where: { id: userId },
      select: { razorpaySubscriptionId: true, razorpayCustomerId: true } });
    const owned = sub.notes?.userId === userId || user?.razorpaySubscriptionId === id ||
      (user?.razorpayCustomerId && user.razorpayCustomerId === sub.customer_id);
    if (!user || !owned || !plan || !["authenticated", "active"].includes(sub.status)) {
      return NextResponse.json({ detail: "Subscription could not be verified for this account" }, { status: 403 });
    }
    await prisma.user.update({ where: { id: userId }, data: {
      plan, razorpaySubscriptionId: sub.id, razorpayPlanId: sub.plan_id,
      razorpayCurrentPeriodEnd: sub.current_end ? new Date(Number(sub.current_end) * 1000) : null,
    } });
    return NextResponse.json({ success: true, plan });
  } catch {
    return NextResponse.json({ detail: "Subscription verification unavailable" }, { status: 502 });
  }
}
