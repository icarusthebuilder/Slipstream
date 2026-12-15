import { randomUUID } from 'node:crypto'
import { AddressLookupTableAccount, ComputeBudgetProgram, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction, type Connection } from '@solana/web3.js'
import { z } from 'zod'
import bs58 from 'bs58'
import type { JupiterClient } from '../jupiter.ts'
import { unavailable } from '../errors.ts'

const wireInstruction = z.object({
  programId: z.string(), accounts: z.array(z.object({ pubkey: z.string(), isSigner: z.boolean(), isWritable: z.boolean() })), data: z.string(),
})
const units = z.string().regex(/^[1-9]\d*$/)
const buildResponse = z.object({
  inputMint: z.string(), outputMint: z.string(), inAmount: units, outAmount: units, otherAmountThreshold: units,
  swapInstruction: wireInstruction, setupInstructions: z.array(wireInstruction),
  cleanupInstruction: wireInstruction.nullish(), otherInstructions: z.array(wireInstruction).nullish(),
  tipInstruction: wireInstruction.nullish(), addressesByLookupTableAddress: z.record(z.string(), z.array(z.string())).nullish(),
  blockhashWithMetadata: z.object({ blockhash: z.array(z.number().int().min(0).max(255)).length(32), lastValidBlockHeight: z.number().int().positive() }),
})
export interface StoredRecoveryQuote {
  minimumOutAmount: string
  inAmount: string
  outAmount: string
  lastValidBlockHeight: number
  maxNetworkFeeLamports: number
  solPriceUsd: number
}

function instruction(raw: z.infer<typeof wireInstruction>): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(raw.programId), data: Buffer.from(raw.data, 'base64'),
    keys: raw.accounts.map(key => ({ ...key, pubkey: new PublicKey(key.pubkey) })),
  })
}

export async function resolveTables(rpc: Connection, keys: PublicKey[]): Promise<AddressLookupTableAccount[]> {
  return Promise.all(keys.map(async key => {
    const table = (await rpc.getAddressLookupTable(key)).value
    if (!table || !table.isActive()) throw unavailable('An address lookup table is unavailable. Request a fresh quote.')
    return table
  }))
}

export async function buildRecoveryQuote(jupiter: JupiterClient, rpc: Connection, input: { inputMint: string; outputMint: string; amount: string; taker: string }, solPriceUsd: number) {
  const response = buildResponse.parse(await jupiter.build(input))
  if (response.inputMint !== input.inputMint || response.outputMint !== input.outputMint || response.inAmount !== input.amount ||
    BigInt(response.otherAmountThreshold) > BigInt(response.outAmount) || response.tipInstruction) {
    throw unavailable('Jupiter returned an incompatible quote.')
  }
  const tables = await resolveTables(rpc, Object.keys(response.addressesByLookupTableAddress ?? {}).map(address => new PublicKey(address)))
  const route = [...response.setupInstructions, response.swapInstruction, ...(response.cleanupInstruction ? [response.cleanupInstruction] : []), ...(response.otherInstructions ?? [])]
  const message = new TransactionMessage({
    payerKey: new PublicKey(input.taker), recentBlockhash: bs58.encode(Uint8Array.from(response.blockhashWithMetadata.blockhash)),
    instructions: [ComputeBudgetProgram.setComputeUnitLimit({ units: 1_400_000 }), ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1000 }), ...route.map(instruction)],
  }).compileToV0Message(tables)
  const transaction = new VersionedTransaction(message).serialize()
  if (transaction.length > 1232 || message.header.numRequiredSignatures !== 1) throw unavailable('This route cannot fit a compatible wallet transaction.')
  const recovery: StoredRecoveryQuote = { inAmount: input.amount, outAmount: response.outAmount, minimumOutAmount: response.otherAmountThreshold,
    lastValidBlockHeight: response.blockhashWithMetadata.lastValidBlockHeight, maxNetworkFeeLamports: 15000, solPriceUsd }
  return { requestId: randomUUID(), transaction: Buffer.from(transaction).toString('base64'), router: 'Metis', ...recovery, recovery }
}
