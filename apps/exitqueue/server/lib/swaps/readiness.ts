import { PublicKey, SolanaJSONRPCError, TransactionInstruction, TransactionMessage, VersionedTransaction, type Connection } from '@solana/web3.js'

const memo = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')

/** Read-only RPC check. This unsigned memo is only simulated; the service never holds a signing key. */
export async function checkRecoveryRpc(rpc: Connection): Promise<boolean> {
  if (await rpc.getGenesisHash() !== '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d') return false
  const recent = await rpc.getSignaturesForAddress(memo, { limit: 5 }, 'finalized')
  const signature = recent.find(tx => !tx.err)?.signature
  if (!signature) return false
  const [historyReadable, statuses, latest, leader] = await Promise.all([
    rpc.getTransaction(signature, { commitment: 'finalized', maxSupportedTransactionVersion: 0 })
      .then(tx => Boolean(tx)).catch(error => error instanceof SolanaJSONRPCError && error.code === -32015),
    rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }),
    rpc.getLatestBlockhash('confirmed'), rpc.getSlotLeader('confirmed'),
  ])
  if (!historyReadable || statuses.value[0]?.confirmationStatus !== 'finalized') return false
  const payerKey = new PublicKey(leader)
  const message = new TransactionMessage({ payerKey, recentBlockhash: latest.blockhash,
    instructions: [new TransactionInstruction({ programId: memo, keys: [], data: Buffer.from('Slipstream RPC check') })],
  }).compileToV0Message()
  const simulation = await rpc.simulateTransaction(new VersionedTransaction(message), { sigVerify: false, commitment: 'confirmed' })
  return simulation.value.err === null
}
