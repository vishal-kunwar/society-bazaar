import { db } from "@workspace/db";
import { businessesTable, leadsTable, type Business } from "@workspace/db";
import { eq, sql, inArray, and, gte } from "drizzle-orm";

// Renews every existing seller's 90-day (3-month) free trial starting from this timestamp.
const TRIAL_RENEWED_AT = new Date("2026-12-03T14:07:00.000Z");
const TRIAL_DURATION_DAYS = 90;
const TRIAL_LEAD_LIMIT = 25;

export interface SellerSubscriptionStatus {
  isPro: boolean;
  proValidUntil: Date | null;
  daysSinceCreated: number;
  daysUsed: number;
  daysRemaining: number;
  totalLeads: number;
  trialExpired: boolean;
}

/** Normalize a business record's plan fields and optionally redact contact info when the trial has expired. */
export function applySubscriptionPlanToBusiness(
  business: Business,
  status: SellerSubscriptionStatus,
  redactExpiredContacts = false,
): Business {
  const normalized: Business = { ...business };
  if (status.isPro) {
    normalized.subscriptionPlan = "pro";
    normalized.proValidUntil = status.proValidUntil;
  } else if (normalized.subscriptionPlan === "pro") {
    // Expired Pro falls back to the seller's current free-trial state.
    normalized.subscriptionPlan = "free_trial";
    normalized.proValidUntil = null;
  }

  if (redactExpiredContacts && status.trialExpired) {
    normalized.phone = "";
    normalized.whatsapp = "";
  }
  return normalized;
}

export async function getSellerSubscriptionStatus(clerkUserId: string): Promise<SellerSubscriptionStatus> {
  // 1. Fetch all businesses of this seller
  const businesses = await db
    .select()
    .from(businessesTable)
    .where(eq(businessesTable.clerkUserId, clerkUserId));

  if (businesses.length === 0) {
    return {
      isPro: false,
      proValidUntil: null,
      daysSinceCreated: 0,
      daysUsed: 0,
      daysRemaining: TRIAL_DURATION_DAYS,
      totalLeads: 0,
      trialExpired: false,
    };
  }

  // 2. Determine if Pro (any business is active pro)
  const now = new Date();
  let isPro = false;
  let latestProValidUntil: Date | null = null;

  for (const biz of businesses) {
    if (biz.subscriptionPlan === "pro" && biz.proValidUntil) {
      const validUntil = new Date(biz.proValidUntil);
      if (validUntil > now) {
        isPro = true;
        if (!latestProValidUntil || validUntil > latestProValidUntil) {
          latestProValidUntil = validUntil;
        }
      }
    }
  }

  // 3. Find the earliest business creation date as trial start, floored at TRIAL_RENEWED_AT
  let earliestCreatedAt = new Date();
  for (const biz of businesses) {
    const created = new Date(biz.createdAt);
    if (created < earliestCreatedAt) {
      earliestCreatedAt = created;
    }
  }

  const effectiveTrialStart = earliestCreatedAt < TRIAL_RENEWED_AT ? TRIAL_RENEWED_AT : earliestCreatedAt;
  const daysSinceCreated = Math.max(0, (now.getTime() - effectiveTrialStart.getTime()) / (1000 * 60 * 60 * 24));
  const daysUsed = Math.min(TRIAL_DURATION_DAYS, Math.floor(daysSinceCreated) + 1);
  const daysRemaining = Math.max(0, TRIAL_DURATION_DAYS - daysUsed);

  // 4. Fetch total leads across all businesses of this seller since the active trial start
  const businessIds = businesses.map(b => b.id);
  let totalLeads = 0;
  if (businessIds.length > 0) {
    const leads = await db
      .select({ count: sql<number>`count(*)` })
      .from(leadsTable)
      .where(
        and(
          inArray(leadsTable.businessId, businessIds),
          sql`${leadsTable.source} != 'repeat'`,
          gte(leadsTable.createdAt, effectiveTrialStart)
        )
      );
    totalLeads = Number(leads[0]?.count || 0);
  }

  const trialExpired = !isPro && (totalLeads >= TRIAL_LEAD_LIMIT || daysSinceCreated >= TRIAL_DURATION_DAYS);

  return {
    isPro,
    proValidUntil: latestProValidUntil,
    daysSinceCreated,
    daysUsed,
    daysRemaining,
    totalLeads,
    trialExpired,
  };
}
