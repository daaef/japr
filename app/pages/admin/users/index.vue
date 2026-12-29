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
  roleIds: [] as string[],
  isTestAccount: false
})

const { data: usersData, refresh } = await useFetch<{
  users: Array<{
    id: string
    fullname: string
    email: string
    isActive: boolean
    isTestAccount: boolean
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
    form.isTestAccount = false
    await refreshTestCount()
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

// ---- Deleting accounts ----
const { data: currentUser } = useCurrentUser()
const myId = computed(() => currentUser.value?.user?.id)
const isTest = (u: { isTestAccount: boolean }) => u.isTestAccount === true

const { data: testData, refresh: refreshTestCount } = await useFetch<{ count: number }>('/api/admin/test-accounts', {
  default: () => ({ count: 0 })
})

type Pending = { kind: 'one', id: string, name: string, test: boolean } | { kind: 'cleanup' }
const pending = ref<Pending | null>(null)
const confirmOpen = computed({ get: () => pending.value !== null, set: (v) => { if (!v) pending.value = null } })
const deleting = ref(false)

async function confirmDelete() {
  if (!pending.value) return
  deleting.value = true
  message.value = ''
  errorMessage.value = ''
  try {
    if (pending.value.kind === 'one') {
      await $fetch(`/api/users/${pending.value.id}`, { method: 'DELETE' })
      message.value = `${pending.value.name}'s account was deleted.`
    } else {
      const r = await $fetch<{ deleted: number, skipped: { email: string, reason: string }[] }>('/api/admin/test-accounts', { method: 'DELETE' })
      message.value = `Deleted ${r.deleted} test ${r.deleted === 1 ? 'account' : 'accounts'}.`
        + (r.skipped.length ? ` ${r.skipped.length} could not be deleted: ${r.skipped.map(s => `${s.email} (${s.reason})`).join('; ')}` : '')
    }
    await Promise.all([refresh(), refreshTestCount()])
  } catch (error) {
    errorMessage.value = extractApiErrorMessage(error, 'We couldn\'t delete this account. Please try again.')
  } finally {
    deleting.value = false
    pending.value = null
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

        <UCheckbox
          v-model="form.isTestAccount"
          class="mt-5"
          label="This is a test account"
          description="Test accounts can later be deleted together with everything they submitted or reviewed. This can't be changed after the account is created."
        />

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
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h5 class="text-base font-semibold text-highlighted mb-0">
            Users
          </h5>
          <UButton
            v-if="testData.count > 0"
            color="error"
            variant="outline"
            size="sm"
            icon="i-lucide-trash-2"
            @click="pending = { kind: 'cleanup' }"
          >
            Clean up test accounts ({{ testData.count }})
          </UButton>
        </div>
      </template>

      <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <UCard
          v-for="user in usersData.users"
          :key="user.id"
        >
          <div class="mb-3 flex gap-2">
            <JournalStatusBadge :status="user.isActive ? 'active' : 'suspended'" />
            <UBadge
              v-if="isTest(user)"
              color="warning"
              variant="subtle"
            >
              Test account
            </UBadge>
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
            <UButton
              v-if="user.id !== myId"
              color="error"
              variant="ghost"
              size="xs"
              @click="pending = { kind: 'one', id: user.id, name: user.fullname, test: isTest(user) }"
            >
              Delete
            </UButton>
          </div>
        </UCard>
      </div>
    </UCard>

    <UModal
      v-model:open="confirmOpen"
      :title="pending?.kind === 'cleanup' ? 'Delete all test accounts?' : `Delete ${pending?.kind === 'one' ? pending.name : ''}'s account?`"
    >
      <template #body>
        <p
          v-if="pending?.kind === 'cleanup'"
          class="text-sm"
        >
          This permanently deletes {{ testData.count }} test {{ testData.count === 1 ? 'account' : 'accounts' }}, together with every manuscript and review they have. Your own account is never included. This can't be undone.
        </p>
        <p
          v-else-if="pending?.kind === 'one' && pending.test"
          class="text-sm"
        >
          This is a test account. Deleting it also deletes every manuscript and review it has. This can't be undone.
        </p>
        <p
          v-else
          class="text-sm"
        >
          This permanently deletes the account. People with manuscripts or reviews on record can't be deleted; suspend them instead. This can't be undone.
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="outline"
            :disabled="deleting"
            @click="pending = null"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            :loading="deleting"
            :disabled="deleting"
            @click="confirmDelete"
          >
            Delete permanently
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
