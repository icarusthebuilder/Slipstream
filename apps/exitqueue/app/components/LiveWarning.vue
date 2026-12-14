<script setup lang="ts">
/** Shown whenever live mode is selected: real money, mainnet, wallet-signed, no resting orders. */
defineProps<{ maxSizeUsd: number }>()
const confirmed = defineModel<boolean>({ required: true })
</script>

<template>
  <div class="rounded-lg border border-warning p-3 text-sm">
    <p class="font-semibold"><span aria-hidden="true">⚠</span> Live mode uses real funds on Solana mainnet</p>
    <ul class="mt-2 list-disc space-y-1 pl-5 text-muted">
      <li>Sign the Jupiter swap from SOL in your wallet. Your keys and funds stay in your custody.</li>
      <li>Slipstream monitors stop and take-profit levels off-chain. A trigger or an insider sale raises an alert. <span class="text-ink">Sign the exit swap in your wallet to sell.</span></li>
      <li>Size is capped at ${{ maxSizeUsd }} on this server. Simulations are estimates, not guarantees.</li>
    </ul>
    <label class="mt-3 flex items-center gap-2">
      <input v-model="confirmed" type="checkbox" class="h-4 w-4 accent-[var(--color-warning)]" />
      <span>I understand this trade uses real money and can lose value.</span>
    </label>
  </div>
</template>
