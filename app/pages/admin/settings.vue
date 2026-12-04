<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['settings:manage']
})

usePageHeading().value = 'Account Settings'
</script>

<template>
  <SettingsForm role="admin" />
</template>
