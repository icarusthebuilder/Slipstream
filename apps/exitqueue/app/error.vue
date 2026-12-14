<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()
useHead(() => ({ title: props.error.statusCode === 404 ? 'Not found · Slipstream' : 'Error · Slipstream' }))

function returnHome(): Promise<void> {
  return clearError({ redirect: '/' })
}
</script>

<template>
  <AppShell>
    <ErrorNotice :status-code="error.statusCode" :recover="returnHome" />
  </AppShell>
</template>
