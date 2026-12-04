<script setup lang="ts">

definePageMeta({
  layout: 'editor',
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})

await navigateTo('/copy-desk', { replace: true })
</script>

<template>
  <div />
</template>
