import { accuracyJob } from './accuracy.ts'
import { guardJob } from './guard.ts'
import { paperFillsJob } from './paperFills.ts'
import type { Job } from './types.ts'
import { warmJob } from './warm.ts'
import { reconcilePendingSwaps } from '../swaps/reconcile.ts'
import { checkRecoveryRpc } from '../swaps/readiness.ts'
import { log } from '../log.ts'

/**
 * Background jobs. Paper fills and the guard only call CoinGecko when plans are active, accuracy
 * runs hourly, and warmTrending keeps the top 3 trending tokens cached (WARM_TRENDING).
 */
export const recoveryJob: Job = { name: 'swap-confirmations', schedule: '*/10 * * * * *', ready: true, quiet: true,
  description: 'Confirm submitted wallet swaps on Solana.', run: async deps => {
    if (deps.cfg.PHANTOM_RECOVERY_ENABLED && !deps.recoveryRpcReady) {
      deps.recoveryRpcReady = await checkRecoveryRpc(deps.rpc).catch(() => false)
      log('recovery_rpc_check', { ready: deps.recoveryRpcReady })
    }
    return { orders: await reconcilePendingSwaps(deps) }
  } }
export const JOBS: Job[] = [paperFillsJob, guardJob, accuracyJob, warmJob, recoveryJob]
