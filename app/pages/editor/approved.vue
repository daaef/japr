<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Approved Manuscripts"
    api-url="/api/editor/journals/approved"
    detail-path-prefix="/editor/journals"
    empty-message="No approved manuscripts."
  />
</template>
