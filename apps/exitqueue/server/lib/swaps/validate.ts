import { ed25519 } from '@noble/curves/ed25519'
import { ComputeBudgetProgram, MessageV0, TransactionMessage, VersionedTransaction, type Connection, type TransactionInstruction } from '@solana/web3.js'
import { badRequest } from '../errors.ts'
import { resolveTables, type StoredRecoveryQuote } from './build.ts'
import { isWalletAssertion } from './wallet-assertion.ts'

const reject = (message: string) => badRequest(message, 'incompatible_wallet_change')
const compute = (ix: TransactionInstruction) => ix.programId.equals(ComputeBudgetProgram.programId)

function sameInstruction(original: TransactionInstruction, signed: TransactionInstruction): boolean {
  return original.programId.equals(signed.programId) && original.data.equals(signed.data) &&
    original.keys.length === signed.keys.length && original.keys.every((key, index) => {
      const other = signed.keys[index]!
      return key.pubkey.equals(other.pubkey) && key.isWritable === other.isWritable && key.isSigner === other.isSigner
    })
}

function validateBudget(instructions: TransactionInstruction[], cap: number): void {
  const budget = instructions.filter(compute)
  const limit = budget.find(ix => ix.data[0] === 2 && ix.data.length === 5)
  const price = budget.find(ix => ix.data[0] === 3 && ix.data.length === 9)
  if (budget.length !== 2 || !limit || !price || budget.some(ix => ix.keys.length)) throw reject('Unexpected compute budget instructions.')
  const units = limit.data.readUInt32LE(1)
  const fee = (BigInt(units) * price.data.readBigUInt64LE(1) + 999999n) / 1000000n
  if (!units || units > 1_400_000 || fee > BigInt(cap)) throw reject('The signed compute budget exceeds the reviewed limit.')
}

function readV0(encoded: string): VersionedTransaction {
  try {
    const wire = Buffer.from(encoded, 'base64')
    if (wire.length > 1232) throw new Error()
    const transaction = VersionedTransaction.deserialize(wire)
    if (!wire.equals(Buffer.from(transaction.serialize())) || transaction.version !== 0) throw new Error()
    return transaction
  } catch { throw reject('Unreadable v0 transaction.') }
}

export async function validateRecoverySwap(rpc: Connection, built: string, signed: string, wallet: string, quote: StoredRecoveryQuote): Promise<VersionedTransaction> {
  const original = readV0(built).message as MessageV0
  const transaction = readV0(signed)
  const message = transaction.message as MessageV0
  const payer = message.staticAccountKeys[0]
  if (message.header.numRequiredSignatures !== 1 || payer?.toBase58() !== wallet || !payer.equals(original.staticAccountKeys[0]!) ||
    original.recentBlockhash !== message.recentBlockhash || !ed25519.verify(transaction.signatures[0]!, message.serialize(), payer.toBytes())) {
    throw reject('The wallet, blockhash or signature differs from the reviewed quote.')
  }
  const tables = await resolveTables(rpc, original.addressTableLookups.map(lookup => lookup.accountKey))
  if (message.addressTableLookups.some(lookup => !tables.some(table => table.key.equals(lookup.accountKey)))) throw reject('The wallet introduced an unknown lookup table.')
  const originalKeys = original.getAccountKeys({ addressLookupTableAccounts: tables })
  const signedKeys = message.getAccountKeys({ addressLookupTableAccounts: tables })
  const currentPermissions = new Map<string, string>()
  for (let i = 0; i < signedKeys.length; i++) {
    const key = signedKeys.get(i)!.toBase58()
    if (currentPermissions.has(key)) throw reject('Duplicate account in signed transaction.')
    currentPermissions.set(key, `${message.isAccountSigner(i)}/${message.isAccountWritable(i)}`)
  }
  for (let i = 0; i < originalKeys.length; i++) {
    const key = originalKeys.get(i)!.toBase58()
    if (currentPermissions.get(key) !== `${original.isAccountSigner(i)}/${original.isAccountWritable(i)}`) throw reject('A quoted account or its permissions changed.')
    currentPermissions.delete(key)
  }
  if ([...currentPermissions.values()].some(role => role !== 'false/false')) throw reject('The wallet added a writable account or signer.')
  const unpack = (msg: MessageV0) => TransactionMessage.decompile(msg, { addressLookupTableAccounts: tables }).instructions
  const expected = unpack(original).filter(ix => !compute(ix))
  const received = unpack(message)
  validateBudget(received, quote.maxNetworkFeeLamports)
  let index = 0
  for (const ix of received) {
    if (compute(ix)) continue
    if (expected[index] && sameInstruction(expected[index]!, ix)) index++
    else if (!isWalletAssertion(ix)) throw reject('The wallet changed a swap instruction or introduced an unsupported instruction.')
  }
  if (index !== expected.length) throw reject('A quoted swap instruction is missing.')
  const fee = (await rpc.getFeeForMessage(message)).value
  if (fee === null || fee > quote.maxNetworkFeeLamports || await rpc.getBlockHeight('confirmed') > quote.lastValidBlockHeight) {
    throw badRequest('The quote expired or its network fee exceeds the displayed limit.', 'quote_expired')
  }
  const simulation = await rpc.simulateTransaction(transaction, { commitment: 'confirmed', sigVerify: true })
  if (simulation.value.err) throw badRequest('Solana simulation rejected this signed swap.', 'simulation_failed')
  return transaction
}
