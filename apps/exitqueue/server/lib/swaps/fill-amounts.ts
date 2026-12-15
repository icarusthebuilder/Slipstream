import type { ParsedTransactionWithMeta } from '@solana/web3.js'
import { SOL_MINT } from '../jupiter.ts'

const tokenProgram = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
type FillAmounts = { tokens: bigint; lamports: bigint; decimals: number }

/** Measure WSOL crossing the wallet's token accounts, including temporary accounts closed in this swap. */
export function confirmedAmounts(tx: ParsedTransactionWithMeta, wallet: string, mint: string): FillAmounts | null {
  const meta = tx.meta
  const message = tx.transaction.message
  if (!meta || meta.err || !meta.preTokenBalances || !meta.postTokenBalances ||
    message.accountKeys[0]?.pubkey.toBase58() !== wallet || !message.accountKeys[0].signer || mint === SOL_MINT) return null
  const before = meta.preTokenBalances.filter(b => b.owner === wallet)
  const after = meta.postTokenBalances.filter(b => b.owner === wallet)
  const token = [...after, ...before].find(b => b.mint === mint)
  if (!token) return null
  const balance = (rows: typeof before) => rows.filter(b => b.mint === mint)
    .reduce((sum, b) => sum + BigInt(b.uiTokenAmount.amount), 0n)
  const nativeAccounts = new Set<string>()
  for (const b of [...before, ...after]) {
    const key = message.accountKeys[b.accountIndex]?.pubkey
    if (key && b.mint === SOL_MINT) nativeAccounts.add(key.toBase58())
  }
  const inner = new Map(meta.innerInstructions?.map(group => [group.index, group.instructions]))
  const instructions = message.instructions.flatMap((ix, index) => [ix, ...(inner.get(index) ?? [])])
  let lamports = 0n
  for (const ix of instructions) {
    if (ix.programId.toBase58() !== tokenProgram || !('parsed' in ix)) continue
    const { type, info } = ix.parsed
    if (['initializeAccount', 'initializeAccount2', 'initializeAccount3'].includes(type) &&
      info.mint === SOL_MINT && info.owner === wallet) nativeAccounts.add(info.account)
    if (type === 'closeAccount') nativeAccounts.delete(info.account)
    if (type !== 'transfer' && type !== 'transferChecked') continue
    if (type === 'transferChecked' && info.mint !== SOL_MINT) continue
    const debit = nativeAccounts.has(info.source)
    const credit = nativeAccounts.has(info.destination)
    if (debit === credit) continue
    const amount = type === 'transfer' ? info.amount : info.tokenAmount?.amount
    if (typeof amount !== 'string' || !/^\d+$/.test(amount)) return null
    lamports += (credit ? 1n : -1n) * BigInt(amount)
  }
  return { tokens: balance(after) - balance(before), lamports, decimals: token.uiTokenAmount.decimals }
}
