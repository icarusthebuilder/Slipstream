import type { Plan, SwapResult, SwapToSign } from '@eq/shared'
import { api } from './client.ts'
import { useWallet } from '~/composables/useWallet.ts'
import { signSwapQuote } from './signSwapQuote.ts'

/**
 * Live mode: the server returns an unsigned Jupiter Swap v2 transaction, the user's wallet signs it
 * here (keys never leave the wallet), and the server checks the message is unchanged before
 * Jupiter executes it.
 */
export async function signAndSubmit(planId: string, toSign: SwapToSign): Promise<SwapResult> {
  const wallet = useWallet()
  const body = await signSwapQuote(toSign, encoded => wallet.signTransaction(encoded, 'mainnet-beta'))
  return api<SwapResult>(`/plans/${planId}/submit`, {
    method: 'POST',
    body,
    timeoutMs: 60_000,
  })
}

export type ActionResult = { plan: Plan; toSign: SwapToSign | null }
