import type { SwapToSign } from '@eq/shared'
import { compareSwapMessages, decodeSwapTransaction, SwapValidationError } from '@eq/shared/swap-validation'

export async function signSwapQuote(
  toSign: SwapToSign,
  signTransaction: (encoded: string) => Promise<string>,
): Promise<{ requestId: string; signedTransaction: string; quoteDigest: string }> {
  const quote = decodeSwapTransaction(toSign.transaction, 'quote')
  const hash = await crypto.subtle.digest('SHA-256', Uint8Array.from(quote.transaction.messageBytes))
  const quoteDigest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  const signedTransaction = await signTransaction(toSign.transaction)
  try {
    const signed = decodeSwapTransaction(signedTransaction, 'wallet')
    const difference = compareSwapMessages(quote, signed)
    // Compatible quotes are checked against resolved on-chain account addresses by the server.
    if (difference && toSign.executionMode !== 'phantom_compatible') throw new SwapValidationError('tx_mismatch', difference)
  } catch (error) {
    if (error instanceof SwapValidationError) {
      console.warn('swap_validation_failed', { stage: 'wallet', reason: error.code, difference: error.difference })
    }
    throw error
  }
  return { requestId: toSign.requestId, signedTransaction, quoteDigest }
}
