import { api, param, parseBody } from '../../../../lib/http.ts'
import { QuoteOptions } from '../../../../lib/api/plans.ts'
import { activatePlan } from '../../../../lib/services/plans.ts'

export default api(async (event, deps) => activatePlan(deps, deps.auth.wallet(event).wallet, param(event, 'id'), (await parseBody(event, QuoteOptions))?.executionMode), { limited: true })
