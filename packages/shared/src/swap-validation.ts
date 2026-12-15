import { getTransactionDecoder } from '@solana/transactions'
import { getCompiledTransactionMessageDecoder } from '@solana/transaction-messages'

export const swapValidationMessages = {
  invalid_quote: 'The quoted transaction could not be read.',
  invalid_signed_transaction: 'The wallet returned an unreadable transaction.',
  tx_mismatch: 'The signed message differs from the quoted transaction.',
  quote_mismatch: 'The transaction differs from the quote saved for this order.',
  quote_replaced: 'A newer quote is waiting for this order.',
  invalid_wallet_signature: 'The signature does not match the wallet and quote.',
} as const

export class SwapValidationError extends Error {
  constructor(readonly code: keyof typeof swapValidationMessages, readonly difference?: SwapDifference) {
    super(difference ? swapDifferences[difference] : swapValidationMessages[code])
  }
}

const swapDifferences = {
  version: 'The transaction version changed during signing.',
  lifetime: 'The signed transaction uses a different blockhash or nonce.',
  instruction_count: 'The signed transaction has a different number of instructions.',
  message_content: 'The signed transaction contains different message bytes.',
} as const
type SwapDifference = keyof typeof swapDifferences

const transactionDecoder = getTransactionDecoder()
const messageDecoder = getCompiledTransactionMessageDecoder()

interface DecodedSwap {
  transaction: ReturnType<typeof transactionDecoder.decode>
  message: ReturnType<typeof messageDecoder.decode>
}

export function decodeSwapTransaction(encoded: string, source: 'quote' | 'wallet'): DecodedSwap {
  try {
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0))
    const [transaction, end] = transactionDecoder.read(bytes, 0)
    const [message, messageEnd] = messageDecoder.read(transaction.messageBytes, 0)
    if (end !== bytes.length || messageEnd !== transaction.messageBytes.length) throw new Error()
    return { transaction, message }
  } catch {
    throw new SwapValidationError(source === 'quote' ? 'invalid_quote' : 'invalid_signed_transaction')
  }
}

export function compareSwapMessages(quote: DecodedSwap, signed: DecodedSwap): SwapDifference | null {
  const a = quote.transaction.messageBytes
  const b = signed.transaction.messageBytes
  if (a.length === b.length && a.every((byte, index) => byte === b[index])) return null
  if (quote.message.version !== signed.message.version) return 'version'
  if (quote.message.lifetimeToken !== signed.message.lifetimeToken) return 'lifetime'
  if ('instructions' in quote.message && 'instructions' in signed.message &&
    quote.message.instructions.length !== signed.message.instructions.length) return 'instruction_count'
  return 'message_content'
}
