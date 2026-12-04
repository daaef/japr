<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})
</script>

<template>
  <JournalQueueList
    title="Under Peer Review"
    api-url="/api/editor/journals/under-peer-review"
    detail-path-prefix="/editor/journals"
    empty-message="No manuscripts under peer review."
  />
</template>
