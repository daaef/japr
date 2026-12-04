<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Pending Approval"
    api-url="/api/editor/journals/pending"
    detail-path-prefix="/editor/journals"
    empty-message="No pending manuscripts."
  />
</template>
