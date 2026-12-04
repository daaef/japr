<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['settings:manage']
})

await navigateTo('/mail', { replace: true })
</script>

<template>
  <div />
</template>
