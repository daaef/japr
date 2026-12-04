<script setup lang="ts">

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['settings:manage']
})

await navigateTo('/notifications', { replace: true })
</script>
