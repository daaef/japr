<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})

usePageHeading().value = 'Account Settings'
</script>

<template>
  <SettingsForm role="editor" />
</template>
