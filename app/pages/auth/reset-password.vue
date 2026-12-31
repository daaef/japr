<script setup lang="ts">
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'
import { authClient } from '~~/lib/auth-client'
import { extractApiErrorMessage } from '~/utils/extractApiErrorMessage'
import { resetPasswordSchema } from '#shared/validation/auth'

definePageMeta({
  layout: 'auth',
  middleware: ['guest']
})

const route = useRoute()
const token = computed(() => typeof route.query.token === 'string' ? route.query.token : '')

const { defineField, handleSubmit, errors } = useForm({
  validationSchema: toTypedSchema(resetPasswordSchema),
  initialValues: { password: '' }
})

const [password, passwordAttrs] = defineField('password')

const errorMessage = ref('')
const linkExpired = ref(false)
const loading = ref(false)

// The sign-in system answers with a short code; say what it means and what to do next.
function describeResetError(code: string | undefined): string {
  if (code === 'PASSWORD_TOO_SHORT') return 'This password is too short. Please choose a longer one.'
  if (code === 'PASSWORD_TOO_LONG') return 'This password is too long. Please choose a shorter one.'
  linkExpired.value = true
  return 'This link has expired or has already been used. Please ask for a new one below.'
}

const resetPassword = handleSubmit(async (values) => {
  if (!token.value) {
    await navigateTo({ path: '/auth/forgot-password', query: { link: 'incomplete' } })
    return
  }

  loading.value = true
  errorMessage.value = ''
  linkExpired.value = false

  try {
    const { error } = await authClient.resetPassword({
      token: token.value,
      newPassword: values.password
    })

    if (error) {
      errorMessage.value = describeResetError(error.code)
      return
    }

    await navigateTo('/auth/success-reset')
  } catch (error) {
    errorMessage.value = extractApiErrorMessage(error, 'We could not save your password. Please try again, or contact the editorial office.')
  } finally {
    loading.value = false
  }
})

onMounted(() => {
  if (!token.value) {
    navigateTo({ path: '/auth/forgot-password', query: { link: 'incomplete' } }, { replace: true })
  }
})
</script>

<template>
  <header class="lg:grid grid-cols-2 min-h-screen">
    <div class="flex flex-1 flex-col justify-center px-4 py-12 sm:px-6 lg:flex-none lg:px-20 xl:px-24">
      <div class="mx-auto w-full max-w-sm lg:w-96">
        <img
          class="h-16 w-auto"
          src="/images/japr-logo.png"
          alt="JAPR"
        >
        <h2 class="mt-7 font-serif text-[26px] leading-tight font-semibold text-highlighted">
          Choose your password
        </h2>
        <p class="mt-2 text-sm text-muted">
          You will sign in with your email address and this password.
        </p>

        <form
          class="mt-6 space-y-6"
          @submit.prevent="resetPassword"
        >
          <UFormField
            label="New password"
            :error="errors.password"
          >
            <UInput
              v-model="password"
              v-bind="passwordAttrs"
              type="password"
              autocomplete="new-password"
              placeholder="••••••••••"
              size="lg"
              class="w-full"
            />
          </UFormField>

          <UAlert
            v-if="errorMessage"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="errorMessage"
          />
          <UButton
            v-if="linkExpired"
            to="/auth/forgot-password"
            color="neutral"
            variant="outline"
            block
          >
            Send me a new link
          </UButton>

          <UButton
            type="submit"
            color="primary"
            size="lg"
            block
            :loading="loading"
          >
            {{ loading ? 'Saving...' : 'Save password' }}
          </UButton>
        </form>
      </div>
    </div>
    <AuthPhotoPanel image="/images/loginImg.png" />
  </header>
</template>
