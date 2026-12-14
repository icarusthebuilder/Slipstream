<template>
  <div class="app-shell mx-auto flex min-h-screen flex-col px-4 sm:px-8">
    <AppHeader />
    <main class="flex-1 py-6"><slot /></main>
    <AppFooter />
    <WalletPicker />
  </div>
</template>

<style>
.app-shell {
  --color-accent: #f5f3f5;
  --color-muted: #c0bec7;
  --color-faint: #aaa7b3;
  --color-rule: #343239;
  --color-raised: #26242b;
  max-width: 1480px;
  background: #0b0b0d;
  color: #f5f3f5;
}
body:has(.app-shell) { background: #0b0b0d; }
.app-shell main:has(> .market-home) { padding-top: 4px; }
</style>
