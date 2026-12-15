import { api, param } from '../../../../../lib/http.ts'
import { getSwapProgress } from '../../../../../lib/swaps/progress.ts'

export default api((event, deps) => {
  const { wallet } = deps.auth.wallet(event)
  return getSwapProgress(deps, wallet, param(event, 'id'), param(event, 'signature'))
})
