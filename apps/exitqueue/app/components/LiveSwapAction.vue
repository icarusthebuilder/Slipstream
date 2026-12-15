<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import type { SwapToSign } from '@eq/shared'
import { SwapValidationError, swapValidationMessages } from '@eq/shared/swap-validation'
import { api, ApiRequestError } from '~/utils/client.ts'
import { signAndSubmit, type ActionResult } from '~/utils/swap.ts'

const props = defineProps<{ planId: string; action: 'activate' | 'exit'; symbol: string; label: string; disabled?: boolean }>()
const emit = defineEmits<{ filled: []; busy: [value: boolean] }>()
const quote = shallowRef<SwapToSign | null>(null)
const stage = ref<'ready' | 'quoting' | 'signing'>('ready')
const error = ref('')
const retry = ref(false)
const uncertain = ref(false)

function quantity(raw: string, decimals: number | null, symbol: string): string {
  if (decimals == null) return raw + ' base units of ' + symbol
  const digits = raw.padStart(decimals + 1, '0')
  const fraction = decimals ? digits.slice(-decimals).replace(/0+$/, '') : ''
  const whole = decimals ? digits.slice(0, -decimals) : digits
  return whole + (fraction ? '.' + fraction : '') + ' ' + symbol
}

async function advance(): Promise<void> {
  if (props.disabled || stage.value !== 'ready' || uncertain.value) return
  error.value = ''
  const selected = quote.value
  stage.value = selected ? 'signing' : 'quoting'
  emit('busy', true)
  try {
    if (!selected) {
      const response = await api<ActionResult>(`/plans/${props.planId}/${props.action}`, { method: 'POST', timeoutMs: 60_000 })
      if (!response.toSign) throw new Error('No live quote was returned.')
      quote.value = response.toSign
      retry.value = false
      return
    }
    const result = await signAndSubmit(props.planId, selected)
    if (result.status !== 'Success') throw new Error(result.error ?? 'Jupiter reported that the swap failed.')
    emit('filled')
  } catch (cause) {
    quote.value = null
    retry.value = cause instanceof SwapValidationError ||
      (cause instanceof ApiRequestError && Object.hasOwn(swapValidationMessages, cause.code ?? ''))
    uncertain.value = !!selected && cause instanceof ApiRequestError && (cause.status === 0 || cause.status >= 500) && !retry.value
    const detail = cause instanceof Error ? cause.message : 'Unable to complete this action.'
    error.value = uncertain.value ? 'Execution status is unknown. Check your plan and wallet activity before trying again.' :
      retry.value ? 'Swap was not submitted. ' + detail : detail
  } finally {
    stage.value = 'ready'
    emit('busy', false)
  }
}
</script>

<template>
  <div class="mt-4">
    <p v-if="error" role="alert" class="mb-3 rounded-lg border border-critical p-3 text-sm">{{ error }}</p>
    <div v-if="quote" role="status" class="mb-3 text-sm">
      <p>Pay <b>{{ action === 'activate' ? quantity(quote.inAmount, 9, 'SOL') : quantity(quote.inAmount, quote.tokenDecimals, symbol) }}</b></p>
      <p>Estimated receive <b>{{ action === 'activate' ? quantity(quote.outAmount, quote.tokenDecimals, symbol) : quantity(quote.outAmount, 9, 'SOL') }}</b></p>
    </div>
    <button type="button" class="btn" :class="action === 'exit' ? 'btn-danger' : 'btn-primary w-full'" :disabled="disabled || stage !== 'ready' || uncertain" @click="advance">
      {{ stage === 'quoting' ? 'Getting quote…' : stage === 'signing' ? 'Approving swap…' : quote ? 'Review and sign in wallet' : retry ? 'Get a new quote' : label }}
    </button>
  </div>
</template>
