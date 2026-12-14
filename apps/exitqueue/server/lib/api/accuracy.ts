import { desc, max } from 'drizzle-orm'
import { summarizeAccuracy, type AccuracyReport } from '@eq/shared'
import type { Deps } from '../deps.ts'

export async function accuracyReport(deps: Deps): Promise<AccuracyReport> {
  const { db, t } = deps.database
  const [rows, [last]] = await Promise.all([
    db.select().from(t.accuracySamples).orderBy(desc(t.accuracySamples.at)).limit(2000),
    db.select({ at: max(t.accuracySamples.at) }).from(t.accuracySamples),
  ])
  return summarizeAccuracy(rows, last?.at ?? null)
}
