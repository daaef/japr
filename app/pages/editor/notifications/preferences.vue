<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})

await navigateTo('/notifications/preferences', { replace: true })
</script>
