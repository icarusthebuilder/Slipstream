<script setup lang="ts">
import { ATTRIBUTION } from '@eq/core'
</script>

<template>
  <p class="text-xs text-faint">
    <a :href="ATTRIBUTION.url" target="_blank" rel="noopener" class="underline hover:text-muted">{{ ATTRIBUTION.text }}</a>
    ·
    <a :href="ATTRIBUTION.onchainUrl" target="_blank" rel="noopener" class="underline hover:text-muted">{{ ATTRIBUTION.onchainText }}</a>
  </p>
</template>
