<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Published Manuscripts"
    api-url="/api/editor/journals/published"
    detail-path-prefix="/editor/journals"
    empty-message="No manuscripts have been published yet."
  />
</template>
