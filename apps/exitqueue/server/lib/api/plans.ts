import { z } from 'zod'
export const QuoteOptions = z.object({ executionMode: z.enum(['managed', 'phantom_compatible']).optional() }).nullish()

/** Request bodies of the plan routes. Plans need a wallet session (Sign-In With Solana). */
export const PlanBody = z.object({
  mint: z.string(),
  /** The per-mode minimum (PLAN_MIN_SIZE_USD) is checked in createPlan. */
  sizeUsd: z.number().min(1).max(50_000),
  maxLossPct: z.number().min(1).max(90),
  tp: z.array(z.object({ multiple: z.number().min(1.05).max(100), sellPct: z.number().min(1).max(100) })).max(4),
  mode: z.enum(['paper', 'live']),
})
export const SubmitBody = z.object({
  requestId: z.string().min(1).max(200),
  signedTransaction: z.string().max(20_000),
  quoteDigest: z.string().regex(/^[0-9a-f]{64}$/).optional(),
})
export const TightenBody = z.object({ stopPriceUsd: z.number().positive() })
