<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Reviewed Manuscripts"
    api-url="/api/editor/journals/reviewed"
    detail-path-prefix="/editor/journals"
    empty-message="No reviewed manuscripts awaiting decision."
  />
</template>
