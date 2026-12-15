import { and, eq } from 'drizzle-orm'
import type { SwapProgress } from '@eq/shared'
import type { Deps } from '../deps.ts'
import { notFound } from '../errors.ts'

export const CHECKING_FILL = 'Swap confirmed · checking fill details'

export function publishProgress(deps: Deps, planId: string, signature: string, stage: SwapProgress['stage'], note: string | null): void {
  deps.events.publish(planId, 'swap.progress', { signature, stage, note } satisfies SwapProgress)
}

export async function getSwapProgress(deps: Deps, wallet: string, planId: string, signature: string): Promise<SwapProgress> {
  const { db, t } = deps.database
  const [order] = await db.select({ status: t.orders.status, note: t.orders.note }).from(t.orders)
    .innerJoin(t.plans, eq(t.plans.id, t.orders.planId))
    .where(and(eq(t.plans.wallet, wallet), eq(t.orders.planId, planId), eq(t.orders.tx, signature))).limit(1)
  if (!order) throw notFound('Swap not found.')
  const stage = order.status === 'filled' ? 'filled' : order.status !== 'submitting' ? 'failed' :
    order.note === CHECKING_FILL ? 'checking_fill' : 'submitted'
  return { signature, stage, note: order.note }
}
