import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { paidPlan } from "@/lib/plans";
import crypto from "crypto";

export async function POST(req: NextRequest) {
  try {
    const bodyText = await req.text();
    const signature = req.headers.get("x-razorpay-signature") as string;
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!signature || !webhookSecret) {
      return NextResponse.json({ detail: "Missing signature or secret" }, { status: 400 });
    }

    const expectedSignature = crypto
      .createHmac("sha256", webhookSecret)
      .update(bodyText)
      .digest("hex");

    if (!/^[a-f0-9]{64}$/i.test(signature) ||
        !crypto.timingSafeEqual(Buffer.from(expectedSignature, "hex"), Buffer.from(signature, "hex"))) {
      return NextResponse.json({ detail: "Invalid signature" }, { status: 400 });
    }

    const event = JSON.parse(bodyText);
    const eventName = event.event;
    const subscription = event.payload?.subscription?.entity;
    if (["subscription.charged", "subscription.cancelled", "subscription.halted"].includes(eventName) &&
        (typeof subscription?.id !== "string" || !subscription.id)) {
      return NextResponse.json({ detail: "Missing subscription ID" }, { status: 400 });
    }
    
    // Razorpay wraps the entity inside payload.{entity_type}.entity
    if (eventName === "subscription.charged") {
      const { id: subscriptionId, plan_id, current_end } = subscription;

      const newPlan = paidPlan(plan_id);
      if (!newPlan || !Number.isFinite(current_end) || !subscriptionId) {
        return NextResponse.json({ detail: "Unknown subscription period or plan" }, { status: 400 });
      }
      const periodEnd = new Date(current_end * 1000);
      await prisma.user.updateMany({
        where: {
          razorpaySubscriptionId: subscriptionId,
          OR: [{ razorpayCurrentPeriodEnd: null }, { razorpayCurrentPeriodEnd: { lt: periodEnd } }],
        },
        data: {
          plan: newPlan,
          razorpayPlanId: plan_id,
          razorpayCurrentPeriodEnd: periodEnd,
          certificatesGenerated: 0, // Reset usage for the new billing cycle
        },
      });
      console.log(`[Razorpay Webhook] Subscription charged/renewed: ${subscriptionId}`);

    } else if (eventName === "subscription.cancelled" || eventName === "subscription.halted") {
      
      await prisma.user.updateMany({
        where: { razorpaySubscriptionId: subscription.id },
        data: {
          plan: "FREE",
          razorpaySubscriptionId: null,
          razorpayPlanId: null,
          razorpayCurrentPeriodEnd: null,
        },
      });
      console.log(`[Razorpay Webhook] Subscription cancelled/halted: ${subscription.id}`);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Razorpay Webhook Error:", err);
    return NextResponse.json({ detail: "Internal Server Error" }, { status: 500 });
  }
}
