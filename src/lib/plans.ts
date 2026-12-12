export function paidPlan(planId: unknown) {
  if (!planId || typeof planId !== "string") return null;
  if (planId === process.env.NEXT_PUBLIC_RAZORPAY_PLAN_ID_PRO) return "PRO";
  if (planId === process.env.NEXT_PUBLIC_RAZORPAY_PLAN_ID_EXPERT) return "EXPERT";
  return null;
}

export function certificateLimit(plan: string) {
  if (plan === "EXPERT") return Infinity;
  return plan === "PRO" ? 10000 : 100;
}
