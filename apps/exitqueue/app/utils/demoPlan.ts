import type { Order, Plan, PlanDraft, PlanRequest } from '@eq/shared'
import { solveStop, takeProfitTranches } from '@eq/sim'
import { simulateDemo } from './demoTokenDetail.ts'

export function buildDemoPlan(snapshot: Parameters<typeof simulateDemo>[0], request: PlanRequest): PlanDraft {
  const { sizeUsd, maxLossPct, mint, tp } = request
  const stop = solveStop(snapshot.market, sizeUsd, maxLossPct)
  const sim = simulateDemo(snapshot, { mint, sizeUsd, maxLossPct, stopPct: stop.stopPct, scenario: 'insiders' })
  const order = (id: string, kind: Order['kind'], triggerPriceUsd: number | null,
    sellPct: number, expectedFillUsd: number | null): Order => ({
    id, kind, triggerPriceUsd, sellPct, expectedFillUsd, status: 'planned',
    filledPriceUsd: null, filledAt: null, tx: null, note: null,
  })
  const orders = [
    order('entry', 'entry', null, 0, sim.entry.avgPriceUsd),
    order('stop', 'sl', sim.naive.exitPriceUsd, 100, sim.realistic.exitPriceUsd),
    ...takeProfitTranches(snapshot.market, sizeUsd, tp).map((level, index) =>
      order(`tp-${index}`, 'tp', level.triggerPriceUsd, level.sellPct, null)),
  ]
  return {
    slNote: stop.note, slTriggerPct: stop.stopPct,
    plan: {
      id: 'preview', wallet: '', mint, symbol: snapshot.header.symbol, mode: 'paper', status: 'draft',
      sizeUsd, maxLossPct, orders, sim, events: [], createdAt: sim.computedAt,
      entryPriceUsd: null, tokens: null, slTriggerPriceUsd: sim.naive.exitPriceUsd,
      lastPriceUsd: snapshot.header.priceUsd, pnlPct: null,
    },
  }
}

export function previewActivePlan(snapshot: Parameters<typeof buildDemoPlan>[0], draft?: Plan): Plan {
  const { mint, priceUsd } = snapshot.header
  const plan = draft ?? buildDemoPlan(snapshot, { mint, mode: 'paper', sizeUsd: 250, maxLossPct: 30,
    tp: [{ multiple: 1.25, sellPct: 50 }, { multiple: 1.5, sellPct: 30 }] }).plan
  const entry = priceUsd!
  const pnlPct = snapshot.header.priceChange24hPct ?? 0
  const mark = entry * (1 + pnlPct / 100)
  const stop = mark * .9
  return { ...plan, id: `demo-${mint}`, status: 'active', pnlPct, entryPriceUsd: entry,
    tokens: plan.sizeUsd / entry, lastPriceUsd: mark, slTriggerPriceUsd: stop,
    orders: plan.orders.map(order => order.kind === 'entry'
      ? { ...order, status: 'filled', filledPriceUsd: entry, filledAt: plan.createdAt }
      : { ...order, status: 'pending', triggerPriceUsd: order.kind === 'sl' ? stop : order.triggerPriceUsd,
          expectedFillUsd: order.kind === 'sl' ? null : order.expectedFillUsd }),
    events: [{ id: 'demo-guard', at: new Date(Date.parse(plan.createdAt) + 60000).toISOString(),
      wallet: '', label: 'Holder group 1', soldUsd: 8500, unrealizedPnlPct: 28,
      action: 'Paper stop tightened to 10% below the observed price.', tx: null }],
  }
}
