import { SCENARIOS, type ExitQueue, type LiquidityMap, type SimRequest, type SimResult, type TokenHeader } from '@eq/shared'
import { buildQueue, exitScore, firstWave, lossCurve, maxSafeSize, modelPools, replay, type Market } from '@eq/sim'
import { demoTrendingPools } from './demoTrendingPools.ts'

const snapshotTime = Date.UTC(2026, 11, 11) / 1000

export function createDemoTokenDetail(mint: string): DemoTokenDetail | null {
  const token = demoTrendingPools.find(pool => pool.mint === mint)
  if (!token?.priceUsd || !token.liquidityUsd) return null
  const { priceUsd, liquidityUsd } = token
  const marketCapUsd = liquidityUsd * 4
  const dexes = [...new Set([token.dex, 'Orca', 'Raydium', 'Meteora'])]
  const pools = modelPools([0.61, 0.28, 0.11].map((share, index) => ({
    address: `demo-pool-${index}`, dex: dexes[index]!, name: token.symbol,
    reserveUsd: liquidityUsd * share, tokenPriceUsd: priceUsd,
  })))
  const holders = Array.from({ length: 12 }, (_, index) => {
    const pctSupply = (12 - index) * 0.63
    const valueUsd = marketCapUsd * pctSupply / 100
    return {
      address: `demo-holder-${index}`, label: `Cohort ${index + 1}`, aggregate: true,
      pctSupply, valueUsd, tokens: valueUsd / priceUsd, unrealizedPnlPct: 190 - index * 21,
      buyCount: 2, sellCount: index < 3 ? 5 : 1,
    }
  })
  const market: Market = { pools, holders, ctx: { developer: null, poolAddresses: new Set(), soldLastHourUsd: new Map() } }
  const wave = firstWave(holders, market.ctx, 'insiders')
  const expectedSellUsd = wave.reduce((sum, seller) => sum + seller.tokens * priceUsd, 0)
  const start = priceUsd / (1 + (token.priceChange24hPct ?? 0) / 100)
  const points: [number, number][] = Array.from({ length: 49 }, (_, index) => {
    const fraction = index / 48
    const noise = Math.sin(fraction * Math.PI) * Math.sin(index * 1.4) * 0.012
    return [snapshotTime - (48 - index) * 1800, start + (priceUsd - start) * fraction + priceUsd * noise]
  })
  return {
    market, points,
    header: {
      ...token, liquidityUsd, marketCapUsd, image: null, fdvUsd: null, ageHours: 3840,
      gtScore: null, devHoldingPct: null, top10Pct: holders.slice(0, 10).reduce((sum, h) => sum + h.pctSupply, 0),
      holders: Math.round(liquidityUsd / 47), mintAuthority: false, freezeAuthority: false,
      mainPool: pools[0]!.address, accuracy: 'full', sources: [],
    },
    liquidity: { mint, totalReserveUsd: liquidityUsd, sources: [], pools: pools.map(pool => ({
      ...pool, priceUsd, share: pool.reserveUsd / liquidityUsd, baseReserve: pool.base,
      quoteReserveUsd: pool.quote, modelled: true,
    })) },
    queue: { mint, ...buildQueue(holders, market.ctx), expectedSellUsd,
      expectedSellSupplyPct: expectedSellUsd / marketCapUsd * 100, coverage: '12 simulated holder groups',
      accuracy: 'full', weightsVersion: 'demo', sources: [] },
  }
}

interface DemoTokenDetail {
  market: Market
  points: [number, number][]
  header: TokenHeader
  liquidity: LiquidityMap
  queue: ExitQueue
}

export function simulateDemo(snapshot: DemoTokenDetail, request: SimRequest): SimResult {
  const { market } = snapshot
  const trade = replay(market, request)
  return {
    ...request, entry: { spotPriceUsd: trade.spotPriceUsd, avgPriceUsd: trade.entryAvgPriceUsd,
      impactPct: trade.entryImpactPct, tokens: trade.tokens },
    naive: { exitPriceUsd: trade.triggerPriceUsd, lossPct: trade.naiveLossPct },
    realistic: { exitPriceUsd: trade.realisticExitPriceUsd, lossPct: trade.realisticLossPct,
      slippagePct: trade.slippagePct, sellersAhead: trade.sellersAhead, usdAhead: trade.usdAhead },
    exitScore: snapshot.header.exitScore ?? exitScore(market, snapshot.header.liquidityUsd, null), maxSafeSizeUsd: maxSafeSize(market, request.stopPct, request.maxLossPct),
    curve: lossCurve(market, request.stopPct, request.scenario),
    byScenario: SCENARIOS.map(scenario => ({ scenario,
      realisticLossPct: replay(market, { ...request, scenario }).realisticLossPct })),
    jupiterCheck: null, accuracy: 'full', assumptions: ['Simulated reserves and holder balances.'],
    computedAt: new Date(snapshotTime * 1000).toISOString(), sources: [],
  }
}
