<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Ready for Notice"
    api-url="/api/editor/journals/ready-for-notice"
    detail-path-prefix="/editor/journals"
    empty-message="No manuscripts ready for notice."
  />
</template>
