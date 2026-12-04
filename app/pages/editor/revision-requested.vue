<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Revision Requested"
    api-url="/api/editor/journals/revision-requested"
    detail-path-prefix="/editor/journals"
    empty-message="No manuscripts awaiting revision."
  />
</template>
