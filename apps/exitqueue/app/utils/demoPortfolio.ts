import type { Portfolio } from '@eq/shared'
import { previewActivePlan } from './demoPlan.ts'
import { createDemoTokenDetail } from './demoTokenDetail.ts'
import { demoTrendingPools } from './demoTrendingPools.ts'

export function createDemoPortfolio(): Portfolio {
  const plans = demoTrendingPools.slice(0, 3).flatMap(pool => {
    const snapshot = createDemoTokenDetail(pool.mint)
    return snapshot ? [previewActivePlan(snapshot)] : []
  })
  const positions = plans.map(plan => ({
    planId: plan.id, mint: plan.mint, symbol: plan.symbol,
    tokens: plan.tokens!, avgPriceUsd: plan.entryPriceUsd!, markPriceUsd: plan.lastPriceUsd,
    valueUsd: plan.tokens! * plan.lastPriceUsd!, pnlPct: plan.pnlPct,
  }))
  const startingCashUsd = 2000
  return { wallet: '', startingCashUsd, realizedPnlUsd: 0, positions, plans,
    cashUsd: startingCashUsd - plans.reduce((total, plan) => total + plan.sizeUsd, 0) }
}
