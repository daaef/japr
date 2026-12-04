<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Declined"
    api-url="/api/editor/journals/declined"
    detail-path-prefix="/editor/journals"
    empty-message="No declined manuscripts."
  />
</template>
