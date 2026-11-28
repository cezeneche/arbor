// The plans Arbor expects to offer after the pilot. PRD section 22 sets their
// names, prices and company sizes; capacities come from the limits the product
// enforces, so the two cannot drift apart.
//
// Two plans are sold under a different name from their stored PlanTier: the
// GROWTH tier is the supplier plan "Medium", and BUSINESS is the buyer plan
// "Growth". The stored values stay as they are, so no data has to change.

import { PLAN_LIMITS, type PlanTier } from '@/lib/plan-limits'

export type PlanAudience = 'supplier' | 'buyer'

export interface MarketingPlan {
  name: string
  tier: PlanTier
  price: string
  description: string
  capacity: string
  detail: string
}

const count = (n: number) => n.toLocaleString('en-GB')

function recordCapacity(tier: PlanTier): string {
  const limit = PLAN_LIMITS[tier].maxActiveRecords
  return limit === null ? 'No cap on active records' : `Up to ${count(limit)} active records`
}

function uploadCapacity(tier: PlanTier): string {
  const { allowsUploads, maxUploadsPerMonth } = PLAN_LIMITS[tier]
  if (!allowsUploads) return 'No document uploads.'
  if (maxUploadsPerMonth === null) return 'No monthly cap on document uploads.'
  return `Up to ${count(maxUploadsPerMonth)} document uploads each calendar month.`
}

function supplierCapacity(tier: PlanTier): string {
  const limit = PLAN_LIMITS[tier].maxSupplierConnections
  return limit === null ? 'Unlimited connected suppliers' : `Up to ${count(limit)} connected suppliers`
}

const supplier = (plan: Omit<MarketingPlan, 'capacity' | 'detail'>): MarketingPlan => ({
  ...plan,
  capacity: recordCapacity(plan.tier),
  detail: uploadCapacity(plan.tier),
})

const buyer = (plan: Omit<MarketingPlan, 'capacity'>): MarketingPlan => ({
  ...plan,
  capacity: supplierCapacity(plan.tier),
})

export const MARKETING_PLANS: Record<PlanAudience, MarketingPlan[]> = {
  supplier: [
    supplier({
      name: 'Starter',
      tier: 'STARTER',
      price: 'Free',
      description: 'Answer any number of customer requests, for as long as you like.',
    }),
    supplier({
      name: 'Micro',
      tier: 'MICRO',
      price: '£29',
      description: 'For companies with under 10 employees.',
    }),
    supplier({
      name: 'Small',
      tier: 'SMALL',
      price: '£79',
      description: 'For companies with 10–49 employees.',
    }),
    supplier({
      name: 'Medium',
      tier: 'GROWTH',
      price: '£149',
      description: 'For companies with 50–249 employees, with access for several people.',
    }),
  ],
  buyer: [
    buyer({
      name: 'Standard',
      tier: 'STANDARD',
      price: '£299',
      description: 'Begin requesting and reviewing supplier records.',
      detail: 'A connection is a distinct supplier organisation.',
    }),
    buyer({
      name: 'Growth',
      tier: 'BUSINESS',
      price: '£599',
      description: 'Work across a wider supplier portfolio.',
      detail: 'Requests to an already-connected supplier do not use another connection.',
    }),
    buyer({
      name: 'Enterprise',
      tier: 'ENTERPRISE',
      price: '£1,499',
      description: 'Discuss larger-scale supplier access and integration needs.',
      detail: 'Service and support terms are agreed separately.',
    }),
  ],
}

export const planNames = (audience: string): string[] =>
  audience === 'supplier' || audience === 'buyer' ? MARKETING_PLANS[audience].map(plan => plan.name) : []
