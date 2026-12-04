<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['settings:manage']
})

await navigateTo('/notifications/preferences', { replace: true })
</script>
