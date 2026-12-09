<script setup lang="ts">
import { extractApiErrorMessage } from '~/utils/extractApiErrorMessage'

definePageMeta({
  layout: 'editor',
  middleware: ['auth', 'role'],
  requiredPermissions: ['user:create', 'user:update', 'user:delete']
})

usePageHeading().value = 'Users'

const form = reactive({
  fullname: '',
  username: '',
  email: '',
  country: '',
  institution: '',
  roleIds: [] as string[]
})

const { data: usersData, refresh } = await useFetch<{
  users: Array<{
    id: string
    fullname: string
    email: string
    isActive: boolean
    assignments: Array<{ roleId: string, roleName: string }>
  }>
}>('/api/users', {
  default: () => ({ users: [] })
})

const { data: rolesData } = await useFetch<{
  roles: Array<{
    id: string
    name: string
  }>
}>('/api/roles', {
  default: () => ({ roles: [] })
})

const roleItems = computed(() => rolesData.value.roles.map(role => ({
  label: roleLabel(role.name),
  value: role.id
})))

const message = ref('')
const errorMessage = ref('')
const loading = ref(false)

async function createUser() {
  loading.value = true
  message.value = ''
  errorMessage.value = ''

  try {
    const result = await $fetch<{ emailSent: boolean }>('/api/users', {
      method: 'POST',
      body: {
        ...form,
        country: form.country || null,
        institution: form.institution || null
      }
    })

    form.fullname = ''
    form.username = ''
    form.email = ''
    form.country = ''
    form.institution = ''
    form.roleIds = []
    await refresh()
    message.value = result.emailSent
      ? 'User created. We emailed them a link to set their own password.'
      : 'User created, but we couldn\'t send their welcome email. Ask them to use "Forgot password" on the sign-in page to set a password.'
  } catch (error) {
    errorMessage.value = extractApiErrorMessage(error, 'Unable to create user.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="space-y-6">
    <UCard>
      <template #header>
        <h5 class="text-base font-semibold text-highlighted mb-0">
          Create user
        </h5>
      </template>

      <form @submit.prevent="createUser">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <UFormField
            label="Full name"
            name="fullname"
          >
            <UInput
              v-model="form.fullname"
              type="text"
              placeholder="Full name"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Username"
            name="username"
          >
            <UInput
              v-model="form.username"
              type="text"
              placeholder="Username"
              class="w-full"
            />
          </UFormField>
          <UFormField
            label="Email"
            name="email"
          >
            <UInput
              v-model="form.email"
              type="email"
              placeholder="Email"
              class="w-full"
            />
          </UFormField>
          <p class="text-sm text-muted">
            The new person will receive an email with a link to set their own password.
          </p>
          <UFormField
            label="Country"
            name="country"
          >
            <CountrySelect
              id="country"
              v-model="form.country"
              variant="dashboard"
            />
          </UFormField>
          <UFormField
            label="Institution"
            name="institution"
          >
            <UInput
              v-model="form.institution"
              type="text"
              placeholder="Institution"
              class="w-full"
            />
          </UFormField>
        </div>

        <UFormField
          label="Assign roles"
          name="roleIds"
          class="mt-5"
        >
          <UCheckboxGroup
            v-model="form.roleIds"
            :items="roleItems"
            orientation="horizontal"
          />
        </UFormField>

        <UAlert
          v-if="message"
          color="success"
          variant="subtle"
          icon="i-lucide-circle-check"
          class="mt-5"
          :title="message"
        />
        <UAlert
          v-if="errorMessage"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          class="mt-5"
          :title="errorMessage"
        />

        <UButton
          type="submit"
          color="primary"
          class="mt-5"
          :loading="loading"
          :disabled="loading"
        >
          Create user
        </UButton>
      </form>
    </UCard>

    <UCard>
      <template #header>
        <h5 class="text-base font-semibold text-highlighted mb-0">
          Users
        </h5>
      </template>

      <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <UCard
          v-for="user in usersData.users"
          :key="user.id"
        >
          <div class="mb-3">
            <JournalStatusBadge :status="user.isActive ? 'active' : 'suspended'" />
          </div>
          <h3 class="font-medium text-highlighted">
            <NuxtLink
              :to="`/admin/users/${user.id}`"
              class="hover:text-primary"
            >
              {{ user.fullname }}
            </NuxtLink>
          </h3>
          <p class="text-xs text-muted mt-1">
            {{ user.email }}
          </p>
          <div class="mt-3 flex flex-wrap gap-1">
            <UBadge
              v-for="assignment in user.assignments"
              :key="assignment.roleId"
              color="neutral"
              variant="subtle"
            >
              {{ roleLabel(assignment.roleName) }}
            </UBadge>
          </div>
          <div class="mt-4 pt-3 border-t border-stone-100 flex gap-2">
            <UButton
              :to="`/admin/users/${user.id}`"
              color="primary"
              variant="outline"
              size="xs"
            >
              Edit
            </UButton>
          </div>
        </UCard>
      </div>
    </UCard>
  </div>
</template>
