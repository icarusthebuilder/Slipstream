import { ed25519 } from '@noble/curves/ed25519'
import bs58 from 'bs58'
import { describe, expect, it, vi } from 'vitest'
import type { ApiError, Plan, PlanDraft, SwapResult, SwapToSign } from '@eq/shared'
import { signSwapQuote } from '../app/utils/signSwapQuote.ts'
import { JupiterClient } from '../server/lib/jupiter.ts'
import { fakeCoinGecko, marketRoutes, MINT, testDeps } from './helpers.ts'
import { client, signIn } from './http-client.ts'

// A memo with an artificial blockhash. All HTTP calls use the in-process test server.
function memoQuote(signer: Uint8Array, version: 'legacy' | 'v0', sequence: number): string {
  const memoProgram = bs58.decode('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
  const message = [
    ...(version === 'v0' ? [128] : []), 1, 0, 1, 2, ...signer, ...memoProgram,
    ...new Uint8Array(32).fill(sequence), 1, 1, 0, 1, 65, ...(version === 'v0' ? [0] : []),
  ]
  return Buffer.from([1, ...new Uint8Array(64), ...message]).toString('base64')
}

function signMemo(encoded: string, secret: Uint8Array): string {
  const bytes = Buffer.from(encoded, 'base64')
  bytes.set(ed25519.sign(bytes.subarray(65), secret), 1)
  return bytes.toString('base64')
}

async function liveDraft(version: 'legacy' | 'v0') {
  const secret = ed25519.utils.randomPrivateKey()
  const signer = ed25519.getPublicKey(secret)
  let sequence = 0
  const execute = vi.fn(() => Response.json({ status: 'Success', signature: 'test-fill', totalOutputAmount: '1000000' }))
  const jupiter = new JupiterClient({ fetchImpl: async (url) => {
    if (new URL(String(url)).pathname.endsWith('/execute')) return execute()
    sequence++
    return Response.json({ requestId: 'quote-' + sequence, transaction: memoQuote(signer, version, sequence), inAmount: '5000000', outAmount: '1000000' })
  } })
  const market = fakeCoinGecko([[/\/simple\/price/, () => ({ solana: { usd: 200 } })], ...marketRoutes()])
  const deps = await testDeps(market.client, { LIVE_TRADING_ENABLED: 'true' }, jupiter)
  const http = client(deps)
  await signIn(http, secret)
  const draft = await http.post<PlanDraft>('/plans', { mint: MINT, sizeUsd: 1, maxLossPct: 30, tp: [], mode: 'live' })
  expect(draft.status).toBe(201)
  const planPath = '/plans/' + draft.body.plan.id
  async function prepare(): Promise<SwapToSign> {
    const result = await http.post<{ toSign: SwapToSign }>(planPath + '/activate')
    expect(result.status).toBe(200)
    return result.body.toSign
  }
  return { http, planPath, prepare, execute, secret, close: () => deps.database.close() }
}

describe('live swap submission', () => {
  it.each(['legacy', 'v0'] as const)('executes a signed $1 %s quote exactly once', async (version) => {
    const flow = await liveDraft(version)
    try {
      const quote = await flow.prepare()
      const signed = await signSwapQuote(quote, async encoded => signMemo(encoded, flow.secret))
      const submit = () => flow.http.post<SwapResult>(flow.planPath + '/submit', signed)
      const replies = await Promise.all([submit(), submit()])
      expect(replies.map(reply => reply.status).sort()).toEqual([200, 409])
      expect(flow.execute).toHaveBeenCalledTimes(1)
      expect((await flow.http.get<Plan>(flow.planPath)).body.status).toBe('active')
    } finally { flow.close() }
  })

  it('distinguishes wallet, wire, signature and saved quote errors, then accepts a fresh quote on the same draft', async () => {
    const flow = await liveDraft('v0')
    try {
      const quote = await flow.prepare()
      const fresh = await flow.prepare()
      const changed = signMemo(quote.transaction, flow.secret)
      await expect(signSwapQuote(fresh, async () => changed)).rejects.toMatchObject({ code: 'tx_mismatch' })
      await expect(signSwapQuote(fresh, async () => 'AA==')).rejects.toMatchObject({ code: 'invalid_signed_transaction' })
      const signed = await signSwapQuote(fresh, async encoded => signMemo(encoded, flow.secret))
      const submit = (payload: typeof signed) => flow.http.post<ApiError>(flow.planPath + '/submit', payload)
      expect((await submit({ ...signed, signedTransaction: changed })).body.code).toBe('tx_mismatch')
      expect((await submit({ ...signed, signedTransaction: 'AA==' })).body.code).toBe('invalid_signed_transaction')
      expect((await submit({ ...signed, signedTransaction: fresh.transaction })).body.code).toBe('invalid_wallet_signature')
      expect((await submit({ ...signed, quoteDigest: '0'.repeat(64) })).body.code).toBe('quote_mismatch')
      expect((await submit({ ...signed, requestId: quote.requestId })).body.code).toBe('quote_replaced')
      expect(flow.execute).not.toHaveBeenCalled()
      expect((await flow.http.get<Plan>(flow.planPath)).body.status).toBe('draft')
      expect((await submit(signed)).status).toBe(200)
      expect(flow.execute).toHaveBeenCalledTimes(1)
    } finally { flow.close() }
  })

  it('re-quotes an exit for the same active position and signs the replacement', async () => {
    const flow = await liveDraft('v0')
    try {
      const sign = (quote: SwapToSign) => signSwapQuote(quote, async encoded => signMemo(encoded, flow.secret))
      const submit = async (quote: SwapToSign) => flow.http.post<SwapResult>(flow.planPath + '/submit', await sign(quote))
      expect((await submit(await flow.prepare())).status).toBe(200)
      const prepareExit = () => flow.http.post<{ toSign: SwapToSign }>(flow.planPath + '/exit')
      const first = await prepareExit()
      const replacement = await prepareExit()
      expect(replacement.body.toSign.purpose).toBe('exit_swap')
      expect((await submit(first.body.toSign)).status).toBe(409)
      expect((await submit(replacement.body.toSign)).status).toBe(200)
      expect((await flow.http.get<Plan>(flow.planPath)).body.status).toBe('closed')
      expect(flow.execute).toHaveBeenCalledTimes(2)
    } finally { flow.close() }
  })
})
