<script setup lang="ts">
defineProps<{
  role: string
}>()
</script>

<template>
  <UBadge
    color="neutral"
    variant="subtle"
  >
    {{ roleLabel(role) }}
  </UBadge>
</template>
