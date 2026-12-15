import { SubmitBody } from '../../../../lib/api/plans.ts'
import { api, param, parseBody } from '../../../../lib/http.ts'
import { submitSwap } from '../../../../lib/services/plans.ts'

/** Live mode: the wallet-signed Jupiter transaction, checked against what Jupiter built, then executed. */
export default api(
  async (event, deps) => {
    const { wallet } = deps.auth.wallet(event)
    const { requestId, signedTransaction, quoteDigest } = await parseBody(event, SubmitBody)
    return submitSwap(deps, wallet, param(event, 'id'), requestId, signedTransaction, quoteDigest)
  },
  { limited: true },
)
