import { summarizeAccuracy, type AccuracyReport } from '@eq/shared'

export function createDemoAccuracy(): AccuracyReport {
  const venues = ['Raydium', 'Orca', 'Raydium', 'Meteora', 'Orca']
  const samples = Array.from({ length: 84 }, (_, index) => {
    const predictedPct = -(0.08 + ((index * 37) % 89) ** 2 / 1100)
    const deviation = Math.sin(index * 9.4 + index ** 2) * (0.18 + Math.abs(predictedPct) / 3)
    return {
      dex: venues[index % venues.length]!,
      sizeUsd: 320 + ((index * 1319) % 27000),
      predictedPct,
      actualPct: predictedPct + deviation,
    }
  })
  return summarizeAccuracy(samples, '2026-11-19T12:00:00Z')
}
