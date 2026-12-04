<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="In Progress"
    api-url="/api/editor/journals/in-progress"
    detail-path-prefix="/editor/journals"
    empty-message="No in-progress manuscripts."
  />
</template>
