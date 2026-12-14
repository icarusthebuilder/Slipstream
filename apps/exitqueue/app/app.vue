<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '~/composables/useSession.ts'

const route = useRoute()
useSession()
useHead({
  title: computed(() => (typeof route.meta.title === 'string' ? route.meta.title : '')),
  titleTemplate: (title?: string) => (title ? `${title} · Slipstream` : 'Slipstream · How deep is your exit?'),
})
</script>

<template>
  <NuxtLayout>
    <NuxtPage :page-key="(r) => r.fullPath" />
  </NuxtLayout>
</template>
