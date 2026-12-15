import { createHash } from 'node:crypto'
import { ed25519 } from '@noble/curves/ed25519'
import bs58 from 'bs58'
import { compareSwapMessages, decodeSwapTransaction, SwapValidationError } from '@eq/shared/swap-validation'
import { badRequest } from './errors.ts'
import { log } from './log.ts'

export function validateSignedSwap(built: string, signed: string, wallet: string, quoteDigest?: string): void {
  try {
    const quote = decodeSwapTransaction(built, 'quote')
    const response = decodeSwapTransaction(signed, 'wallet')
    const bytes = Uint8Array.from(quote.transaction.messageBytes)
    if (quoteDigest && createHash('sha256').update(bytes).digest('hex') !== quoteDigest) {
      throw new SwapValidationError('quote_mismatch')
    }
    const difference = compareSwapMessages(quote, response)
    if (difference) throw new SwapValidationError('tx_mismatch', difference)
    const signature = Object.entries(response.transaction.signatures).find(([address]) => address === wallet)?.[1]
    if (!signature || !ed25519.verify(Uint8Array.from(signature), bytes, bs58.decode(wallet))) {
      throw new SwapValidationError('invalid_wallet_signature')
    }
  } catch (error) {
    if (!(error instanceof SwapValidationError)) throw error
    log('swap_validation_failed', { stage: 'submit', reason: error.code, difference: error.difference })
    throw badRequest(error.message, error.code)
  }
}
