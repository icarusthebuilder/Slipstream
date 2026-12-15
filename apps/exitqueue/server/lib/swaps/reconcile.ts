import { and, eq, exists, inArray, isNotNull, sql } from 'drizzle-orm'
import type { VersionedTransactionResponse } from '@solana/web3.js'
import type { SwapResult } from '@eq/shared'
import type { Deps } from '../deps.ts'
import type { StoredRecoveryQuote } from './build.ts'

type OrderRow = typeof import('../db/schema.ts').orders.$inferSelect
type PlanRow = typeof import('../db/schema.ts').plans.$inferSelect

/** Include rent moving between the payer and its own token accounts in the native balance calculation. */
function confirmedAmounts(tx: VersionedTransactionResponse, plan: PlanRow): { tokens: bigint; lamports: bigint; decimals: number } | null {
  const meta = tx.meta
  if (!meta || meta.err || !meta.preTokenBalances || !meta.postTokenBalances || tx.transaction.message.staticAccountKeys[0]?.toBase58() !== plan.wallet) return null
  const before = meta.preTokenBalances.filter(balance => balance.owner === plan.wallet)
  const after = meta.postTokenBalances.filter(balance => balance.owner === plan.wallet)
  const total = (balances: typeof before) => balances.filter(b => b.mint === plan.mint).reduce((sum, b) => sum + BigInt(b.uiTokenAmount.amount), 0n)
  const native = (balances: typeof before, lamports: number[]): bigint | null => {
    const indices = new Set([0, ...balances.map(b => b.accountIndex)])
    let sum = 0n
    for (const index of indices) {
      const amount = lamports[index]
      if (amount === undefined || !Number.isSafeInteger(amount)) return null
      sum += BigInt(amount)
    }
    return sum
  }
  const start = native(before, meta.preBalances)
  const end = native(after, meta.postBalances)
  const token = [...after, ...before].find(b => b.mint === plan.mint)
  if (start === null || end === null || !token) return null
  return { tokens: total(after) - total(before), lamports: end - start + BigInt(meta.fee), decimals: token.uiTokenAmount.decimals }
}

export async function reconcileRecovery(deps: Deps, order: OrderRow): Promise<SwapResult> {
  const { db, t } = deps.database
  const purpose = order.kind === 'entry' ? 'entry_swap' : 'exit_swap'
  const signature = order.tx!
  const pending: SwapResult = { purpose, signature, status: 'Pending', error: null }
  const quote: StoredRecoveryQuote = JSON.parse(order.recoveryQuote!)
  const waiting = and(eq(t.orders.id, order.id), eq(t.orders.status, 'submitting'), eq(t.orders.tx, signature))
  const status = async () => (await deps.rpc.getSignatureStatuses([signature], { searchTransactionHistory: true })).value[0]
  let observed = await status()
  if (!observed) {
    if (await deps.rpc.getBlockHeight('finalized') <= quote.lastValidBlockHeight) return pending
    observed = await status()
  }
  if (observed && observed.confirmationStatus !== 'finalized') return pending
  if (!observed || observed.err) {
    const note = observed ? 'The transaction failed on-chain.' : 'The transaction expired without confirmation.'
    await db.update(t.orders).set({ status: 'planned', note }).where(waiting)
    return { ...pending, status: 'Failed', error: note }
  }
  const tx = await deps.rpc.getTransaction(signature, { commitment: 'finalized', maxSupportedTransactionVersion: 0 })
  const [plan] = await db.select().from(t.plans).where(eq(t.plans.id, order.planId))
  if (!tx || !plan || tx.transaction.signatures[0] !== signature) return pending
  const amounts = confirmedAmounts(tx, plan)
  if (!amounts) return pending
  const entry = purpose === 'entry_swap'
  const output = entry ? amounts.tokens : amounts.lamports
  const spent = entry ? -amounts.lamports : -amounts.tokens
  if (spent !== BigInt(quote.inAmount) || output < BigInt(quote.minimumOutAmount)) return pending
  const tokens = Number(entry ? output : spent) / 10 ** amounts.decimals
  const usd = Number(entry ? spent : output) / 1e9 * quote.solPriceUsd
  const price = usd / tokens
  const at = new Date((tx.blockTime ?? Math.floor(Date.now() / 1000)) * 1000).toISOString()
  const claim = exists(db.select({ id: t.orders.id }).from(t.orders).where(waiting))
  const ownPlan = and(eq(t.plans.id, plan.id), claim)
  // Keep the claim inside every statement. Another reconciler may already have applied this fill.
  const ordersFor = (kind: 'tp' | 'sl') => and(eq(t.orders.planId, plan.id), eq(t.orders.kind, kind), claim)
  const stop = price * (1 - plan.slTriggerPct / 100)
  const statements = entry ? [
    db.update(t.plans).set({ status: 'active', tokens, tokensRaw: output.toString(), decimals: amounts.decimals, entryPriceUsd: price, slPriceUsd: stop, lastPriceUsd: price, activatedAt: at }).where(ownPlan).toSQL(),
    db.update(t.orders).set({ triggerPriceUsd: stop }).where(ordersFor('sl')).toSQL(),
    db.update(t.orders).set({ triggerPriceUsd: sql`${t.orders.triggerPriceUsd} * ${price / (order.expectedFillUsd || price)}` }).where(ordersFor('tp')).toSQL(),
  ] : [
    db.update(t.plans).set({ status: 'closed', closedAt: at, tokens: 0, tokensRaw: '0', realizedUsd: sql`${t.plans.realizedUsd} + ${usd}` }).where(ownPlan).toSQL(),
    db.update(t.orders).set({ status: 'cancelled' }).where(and(eq(t.orders.planId, plan.id), inArray(t.orders.kind, ['sl', 'tp']), eq(t.orders.status, 'planned'), claim)).toSQL(),
  ]
  statements.push(db.update(t.orders).set({ status: 'filled', filledAt: at, filledPriceUsd: price, filledUsd: usd, note: 'Confirmed on Solana via Jupiter Router' }).where(waiting).toSQL())
  await deps.database.atomic(statements)
  deps.events.publish(plan.id, 'plan.updated', { status: entry ? 'active' : 'closed' })
  return { ...pending, status: 'Success' }
}

export async function reconcilePendingSwaps(deps: Deps): Promise<number> {
  const { db, t } = deps.database
  const pending = await db.select().from(t.orders).where(and(eq(t.orders.status, 'submitting'), isNotNull(t.orders.recoveryQuote), isNotNull(t.orders.tx)))
  for (const order of pending) {
    try { await reconcileRecovery(deps, order) } catch { /* RPC outages leave the durable claim for the next tick. */ }
  }
  return pending.length
}
