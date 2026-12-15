import { AddressLookupTableAccount, ComputeBudgetProgram, Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage, VersionedTransaction, type Connection } from '@solana/web3.js'
import { getAssertAccountInfoInstructionDataEncoder, LIGHTHOUSE_PROGRAM_ADDRESS, LogLevel, IntegerOperator } from 'lighthouse-sdk'
import { describe, expect, it, vi } from 'vitest'
import type { Plan, PlanDraft, SwapResult, SwapToSign, SwapProgress } from '@eq/shared'
import { JupiterClient, SOL_MINT } from '../server/lib/jupiter.ts'
import { reconcilePendingSwaps } from '../server/lib/swaps/reconcile.ts'
import { signSwapQuote } from '../app/utils/signSwapQuote.ts'
import { client, signIn } from './http-client.ts'
import { fakeCoinGecko, marketRoutes, MINT, testDeps } from './helpers.ts'

async function setup() {
  const signer = Keypair.generate()
  const tokenAccount = Keypair.generate().publicKey
  const table = new AddressLookupTableAccount({ key: Keypair.generate().publicKey, state: {
    addresses: [tokenAccount], deactivationSlot: (1n << 64n) - 1n, lastExtendedSlot: 1, lastExtendedSlotStartIndex: 0,
  } })
  const build = vi.fn(async (input: { inputMint: string; outputMint: string; amount: string }) => ({
    ...input, inAmount: input.amount, outAmount: input.inputMint === SOL_MINT ? '1000000' : '5000000',
    otherAmountThreshold: '999000', setupInstructions: [],
    swapInstruction: { programId: 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr',
      accounts: [{ pubkey: tokenAccount.toBase58(), isWritable: true, isSigner: false }], data: 'QQ==' },
    addressesByLookupTableAddress: { [table.key.toBase58()]: [tokenAccount.toBase58()] },
    blockhashWithMetadata: { blockhash: Array.from(Keypair.generate().publicKey.toBytes()), lastValidBlockHeight: 100 },
  }))
  const jupiter = new JupiterClient()
  vi.spyOn(jupiter, 'build').mockImplementation(build)
  const deps = await testDeps(fakeCoinGecko([[/\/simple\/price/, () => ({ solana: { usd: 200 } })], ...marketRoutes()]).client,
    { LIVE_TRADING_ENABLED: 'true', PHANTOM_RECOVERY_ENABLED: 'true' }, jupiter)
  const send = vi.fn(async () => { throw new Error('confirmation timeout') })
  const blockHeight = vi.fn(async () => 90)
  const statuses = vi.fn(async (): Promise<{ value: ({ confirmationStatus: string; err: null } | null)[] }> => ({ value: [{ confirmationStatus: 'finalized', err: null }] }))
  const simulation = vi.fn(async (): Promise<{ value: { err: string | null } }> => ({ value: { err: null } }))
  const tokenProgram = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')
  const reportedFee = { amount: 4463 }
  let sent: VersionedTransaction
  let exiting = false
  const owner = signer.publicKey.toBase58()
  const token = (amount: string) => [{ owner, accountIndex: 3, mint: MINT, uiTokenAmount: { amount, decimals: 6 } }]
  deps.recoveryRpcReady = true
  deps.rpc = {
    getAddressLookupTable: async () => ({ value: table }), getFeeForMessage: async () => ({ value: 6400 }),
    getBlockHeight: blockHeight, simulateTransaction: simulation,
    sendRawTransaction: async (wire: Buffer) => { sent = VersionedTransaction.deserialize(wire); return send() },
    getSignatureStatuses: statuses,
    getParsedTransaction: async (signature: string) => {
      const nativeAccount = tokenAccount.toBase58()
      const transfer = (amount: number) => ({ programId: tokenProgram, parsed: { type: 'transferChecked', info: {
        mint: SOL_MINT, source: exiting ? 'pool' : nativeAccount, destination: exiting ? nativeAccount : 'pool',
        tokenAmount: { amount: String(amount) },
      } } })
      return { transaction: { message: { accountKeys: [{ pubkey: sent.message.staticAccountKeys[0], signer: true }],
        instructions: [{ programId: SystemProgram.programId }] }, signatures: [signature] },
        meta: { fee: 6400, innerInstructions: [{ index: 0, instructions: [
          { programId: tokenProgram, parsed: { type: 'initializeAccount3', info: { account: nativeAccount, owner, mint: SOL_MINT } } },
          { programId: SystemProgram.programId, parsed: { type: 'createAccount', info: { source: owner, lamports: 682375 } } },
          transfer(5000000 - 4463), transfer(reportedFee.amount),
          { programId: tokenProgram, parsed: { type: 'closeAccount', info: { account: nativeAccount } } },
        ] }], preTokenBalances: token(exiting ? '1000000' : '0'), postTokenBalances: token(exiting ? '0' : '1000000') } }
    },
  } as unknown as Connection
  const http = client(deps)
  await signIn(http, signer.secretKey.slice(0, 32))
  const draft = await http.post<PlanDraft>('/plans', { mint: MINT, sizeUsd: 1, maxLossPct: 30, tp: [], mode: 'live' })
  const path = '/plans/' + draft.body.plan.id
  async function prepare(exit = false) {
    exiting = exit
    const reply = await http.post<{ toSign: SwapToSign }>(path + (exit ? '/exit' : '/activate'), { executionMode: 'phantom_compatible' })
    expect(reply.status).toBe(200)
    return reply.body.toSign
  }
  async function submit(quote: SwapToSign, change: (msg: TransactionMessage) => void) {
    const body = await signSwapQuote(quote, async encoded => {
      const original = VersionedTransaction.deserialize(Buffer.from(encoded, 'base64'))
      const message = TransactionMessage.decompile(original.message, { addressLookupTableAccounts: [table] })
      change(message)
      const tx = new VersionedTransaction(message.compileToV0Message([table]))
      tx.sign([signer])
      return Buffer.from(tx.serialize()).toString('base64')
    })
    return http.post<SwapResult>(path + '/submit', body)
  }
  const assertion = new TransactionInstruction({ programId: new PublicKey(LIGHTHOUSE_PROGRAM_ADDRESS),
    keys: [{ pubkey: tokenAccount, isWritable: false, isSigner: false }],
    data: Buffer.from(getAssertAccountInfoInstructionDataEncoder().encode({ logLevel: LogLevel.Silent, assertion: { __kind: 'Lamports', operator: IntegerOperator.GreaterThanOrEqual, value: 0n } })) })
  return { deps, prepare, submit, assertion, send, blockHeight, http, path, statuses, simulation, reportedFee }
}

describe('Phantom-compatible live swaps', () => {
  it('accepts an assertion on a lookup account and reconciles entry and exit once after broadcast timeout', async () => {
    const f = await setup()
    try {
      for (const exit of [false, true]) {
        const quote = await f.prepare(exit)
        const submit = () => f.submit(quote, msg => msg.instructions.push(f.assertion))
        const replies = await Promise.all([submit(), submit()])
        expect(replies.map(r => r.status).sort()).toEqual([200, 409])
        expect(replies.find(r => r.status === 200)?.body.status).toBe('Pending')
        expect((await f.http.post(f.path + (exit ? '/exit' : '/activate'), { executionMode: 'phantom_compatible' })).status).toBe(409)
        await Promise.all([reconcilePendingSwaps(f.deps), reconcilePendingSwaps(f.deps)])
        const plan = (await f.http.get<Plan>(f.path)).body
        expect(plan.status).toBe(exit ? 'closed' : 'active')
        expect(plan.orders.find(o => o.kind === (exit ? 'exit' : 'entry'))?.filledPriceUsd).toBe(1)
      }
      expect(f.send).toHaveBeenCalledTimes(2)
    } finally { f.deps.database.close() }
  })

  it('keeps a finalized swap locked while checking amounts, then publishes one fill across concurrent rechecks', async () => {
    const f = await setup()
    try {
      const quote = await f.prepare()
      const result = await f.submit(quote, () => {})
      const path = f.path + '/swaps/' + result.body.signature
      const progress = async () => (await f.http.get<SwapProgress>(path)).body.stage
      const stages: string[] = []
      f.deps.events.subscribe(f.path.split('/').at(-1)!, event => {
        if (event.name === 'swap.progress') stages.push((event.data as SwapProgress).stage)
      })
      expect(await progress()).toBe('submitted')
      f.reportedFee.amount++
      await reconcilePendingSwaps(f.deps)
      expect(await progress()).toBe('checking_fill')
      f.statuses.mockResolvedValue({ value: [null] })
      f.blockHeight.mockResolvedValue(101)
      await reconcilePendingSwaps(f.deps)
      expect(await progress()).toBe('checking_fill')
      f.reportedFee.amount--
      await Promise.all([reconcilePendingSwaps(f.deps), reconcilePendingSwaps(f.deps)])
      expect(await progress()).toBe('filled')
      expect(stages).toEqual(['checking_fill', 'filled'])
      expect(f.send).toHaveBeenCalledTimes(1)
      const outsider = client(f.deps)
      await signIn(outsider)
      expect((await outsider.get(path)).status).toBe(404)
    } finally { f.deps.database.close() }
  })

  it('rejects a changed recipient, added transfer, excessive fee, malformed assertion, and expired quote before broadcast', async () => {
    const f = await setup()
    try {
      const quote = await f.prepare()
      const changes: ((msg: TransactionMessage) => void)[] = [
        msg => { msg.instructions.at(-1)!.keys[0]!.pubkey = Keypair.generate().publicKey },
        msg => { msg.instructions.push(SystemProgram.transfer({ fromPubkey: msg.payerKey, toPubkey: msg.payerKey, lamports: 1 })) },
        msg => { msg.instructions[1] = ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 9000000 }) },
        msg => { msg.instructions.push(new TransactionInstruction({ ...f.assertion, data: Buffer.from([0]) })) },
      ]
      for (const change of changes) expect((await f.submit(quote, change)).status).toBe(400)
      f.simulation.mockResolvedValueOnce({ value: { err: 'rejected' } })
      expect((await f.submit(quote, () => {})).status).toBe(400)
      f.blockHeight.mockResolvedValue(101)
      expect((await f.submit(quote, () => {})).status).toBe(400)
      expect(f.send).not.toHaveBeenCalled()
    } finally { f.deps.database.close() }
  })

  it('holds an unknown signature across checks and releases the draft only after finalized expiry', async () => {
    const f = await setup()
    try {
      f.statuses.mockResolvedValue({ value: [null] })
      const quote = await f.prepare()
      expect((await f.submit(quote, () => {})).body.status).toBe('Pending')
      await reconcilePendingSwaps(f.deps)
      const order = async () => (await f.http.get<Plan>(f.path)).body.orders.find(o => o.kind === 'entry')!
      expect((await order()).status).toBe('submitting')
      f.blockHeight.mockResolvedValue(101)
      await reconcilePendingSwaps(f.deps)
      expect((await order()).status).toBe('planned')
      expect(f.send).toHaveBeenCalledTimes(1)
    } finally { f.deps.database.close() }
  })
})
