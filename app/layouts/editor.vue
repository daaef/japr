<script setup lang="ts">
import type { EditorDashboardSummary } from '#shared/types/dashboard'
import { authClient } from '~~/lib/auth-client'
import { useDashboardNavigation } from '~/composables/useDashboardNavigation'
import { usePageHeading } from '~/composables/usePageHeading'

const pageHeading = usePageHeading()
const { data: currentUser, refresh } = useCurrentUser()
const { dashboardLinkClassDark, dashboardSubLinkClassDark, linkClassDark, useSidebarGroup } = useDashboardNavigation()
const displayName = computed(() => {
  const name = currentUser.value?.user?.name?.trim() ?? ''
  return name.split(/\s+/)[0] ?? ''
})

// One staff dashboard (spec 4.2.1, sign-off fix 15): every menu item below is shown by
// permission, never by role name, so the Roles screen decides what each person sees.
const permissions = computed(() => currentUser.value?.permissions ?? [])
const can = (permission: string) => permissions.value.includes(permission)

const canSeeQueues = computed(() => can('journal:read_queue'))
const showReadyForNotice = computed(() => can('journal:send_approval_notice') || can('journal:approve'))
const canCopyEdit = computed(() => can('journal:copy_edit'))
const canManageEditorialBoard = computed(() => can('editorial_board:manage'))
const canManageUsers = computed(() => can('user:create') || can('user:update') || can('user:delete'))
// Fixed rule: role management stays with administrators (a permission could self-escalate).
const canManageRoles = computed(() => (currentUser.value?.roles ?? []).includes('admin'))
const canManageCategories = computed(() => can('category:manage'))
const canManageRecords = computed(() => can('journal:manage'))
const canViewAudit = computed(() => can('audit:read'))
const canManageSettings = computed(() => can('settings:manage'))
const showPeopleSection = computed(() => canManageEditorialBoard.value || canManageUsers.value || canManageRoles.value)
const showSiteSection = computed(() =>
  canManageCategories.value || canManageRecords.value || canViewAudit.value || canManageSettings.value
)

// Permissions also refresh when the person comes back to this tab, so a change made in
// the Roles screen shows up without signing out (the page guard refreshes on navigation).
const refreshOnFocus = () => { void refresh() }
onMounted(() => window.addEventListener('focus', refreshOnFocus))
onBeforeUnmount(() => window.removeEventListener('focus', refreshOnFocus))

const defaultEditorSummary = (): EditorDashboardSummary => ({
  deskReview: 0,
  legacyPending: 0,
  pendingQueue: 0,
  inProgress: 0,
  underPeerReview: 0,
  reviewed: 0,
  readyForNotice: 0,
  approved: 0,
  copyDesk: 0,
  published: 0,
  changesRequested: 0,
  declined: 0,
  byStatus: {
    desk_review: 0,
    pending: 0,
    'in-progress': 0,
    under_peer_review: 0,
    ready_for_managing_editor_notice: 0,
    approved: 0,
    approved_with_comment: 0,
    published: 0,
    declined: 0,
    changes_requested: 0,
    reviewed: 0
  }
})

const { data: dashboardSummary } = await useFetch<{ summary: EditorDashboardSummary }>('/api/editor/dashboard/summary', {
  key: 'editor-dashboard-summary',
  default: () => ({ summary: defaultEditorSummary() })
})

const summary = computed(() => dashboardSummary.value?.summary ?? defaultEditorSummary())

useHead({
  title: 'JAPR Website | Dashboard'
})

async function signOut() {
  await authClient.signOut()
  await refresh()
  await navigateTo('/')
}

const sidebarOpen = ref(false)
function openSidebar() {
  sidebarOpen.value = true
}
function closeSidebar() {
  sidebarOpen.value = false
}

const journalsGroup = useSidebarGroup([
  '/editor/submissions',
  '/editor/under-peer-review',
  '/editor/in-progress',
  '/editor/reviews',
  '/editor/ready-for-notice',
  '/editor/approved',
  '/editor/published',
  '/editor/revision-requested',
  '/editor/declined',
  '/copy-desk'
])
const notificationsGroup = useSidebarGroup(['/editor/notifications'])
</script>

<template>
  <div class="relative flex min-h-screen">
    <div
      v-if="sidebarOpen"
      class="fixed inset-0 z-40 bg-gray-900/50 xl:hidden"
      @click="closeSidebar"
    />

    <aside
      class="fixed inset-y-0 start-0 z-50 flex w-64 flex-col bg-brick-950 transition-transform duration-200 xl:translate-x-0"
      :class="sidebarOpen ? 'translate-x-0' : '-translate-x-full'"
    >
      <button
        type="button"
        class="absolute end-2 top-2 z-20 flex size-8 items-center justify-center rounded-full border border-white/20 text-brick-300 hover:border-primary hover:bg-primary hover:text-white xl:hidden"
        aria-label="Close sidebar"
        @click="closeSidebar"
      >
        <UIcon name="i-lucide-x" />
      </button>

      <NuxtLink
        to="/editor"
        class="sticky top-0 z-10 flex items-center gap-2.5 bg-brick-950 px-6 pb-5 pt-7"
      >
        <img
          class="h-11 w-auto shrink-0 rounded-full bg-taupe-50 p-1.5"
          src="/images/japr-logo.png"
          alt="Logo"
        >
        <div>
          <p class="text-sm font-bold tracking-wide text-white">
            JAPR
          </p>
          <p class="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-brick-400">
            Editor Workspace
          </p>
        </div>
      </NuxtLink>

      <nav class="flex-1 overflow-y-auto px-4 pb-6">
        <ul class="flex flex-col gap-3">
          <li v-if="canSeeQueues">
            <NuxtLink
              to="/editor"
              class="flex items-center gap-2 rounded-lg px-4 py-2 capitalize transition-colors"
              :class="dashboardLinkClassDark('/editor', true)"
            >
              <UIcon
                name="i-lucide-layout-grid"
                class="text-xl"
              />
              <span>Dashboard</span>
            </NuxtLink>
          </li>

            <li v-if="canSeeQueues">
              <button
                type="button"
                class="flex w-full items-center gap-2 rounded-lg px-4 py-2 text-start capitalize transition-colors"
                :class="linkClassDark(journalsGroup.isGroupActive)"
                :aria-expanded="journalsGroup.open"
                @click="journalsGroup.toggle"
              >
                <UIcon
                  name="i-lucide-graduation-cap"
                  class="text-xl"
                />
                <span>Journals</span>
                <UIcon
                  name="i-lucide-chevron-right"
                  class="ms-auto shrink-0 transition-transform duration-200"
                  :class="{ 'rotate-90': journalsGroup.open }"
                />
              </button>
              <ul
                v-show="journalsGroup.open"
                class="ms-6 mt-3 flex flex-col gap-3 border-s border-white/10 ps-4"
              >
                <li>
                  <NuxtLink
                    to="/editor/submissions"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/submissions')"
                  >
                    <span>Pending Review</span>
                    <span
                      v-if="summary.pendingQueue"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.pendingQueue }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/under-peer-review"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/under-peer-review')"
                  >
                    <span>Under Peer Review</span>
                    <span
                      v-if="summary.underPeerReview"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.underPeerReview }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/in-progress"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/in-progress')"
                  >
                    <span>In Progress</span>
                    <span
                      v-if="summary.inProgress"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.inProgress }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/reviews"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/reviews')"
                  >
                    <span>Reviewed</span>
                    <span
                      v-if="summary.reviewed"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.reviewed }}
                    </span>
                  </NuxtLink>
                </li>
                <li v-if="showReadyForNotice">
                  <NuxtLink
                    to="/editor/ready-for-notice"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/ready-for-notice')"
                  >
                    <span>Ready for Notice</span>
                    <span
                      v-if="summary.readyForNotice"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.readyForNotice }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/approved"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/approved')"
                  >
                    <span>Approved</span>
                    <span
                      v-if="summary.approved"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.approved }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/published"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/published')"
                  >
                    <span>Published</span>
                    <span
                      v-if="summary.published"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.published }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/revision-requested"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/revision-requested')"
                  >
                    <span>Revision Requested</span>
                    <span
                      v-if="summary.changesRequested"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.changesRequested }}
                    </span>
                  </NuxtLink>
                </li>
                <li>
                  <NuxtLink
                    to="/editor/declined"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/editor/declined')"
                  >
                    <span>Declined</span>
                    <span
                      v-if="summary.declined"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.declined }}
                    </span>
                  </NuxtLink>
                </li>
                <li v-if="canCopyEdit">
                  <NuxtLink
                    to="/copy-desk"
                    class="flex items-center justify-between gap-2 text-sm"
                    :class="dashboardSubLinkClassDark('/copy-desk')"
                  >
                    <span>Copy Desk</span>
                    <span
                      v-if="summary.copyDesk"
                      class="rounded-full bg-white/12 px-2 py-0.5 text-[10.5px] font-bold text-brick-200"
                    >
                      {{ summary.copyDesk }}
                    </span>
                  </NuxtLink>
                </li>
              </ul>
            </li>

          <li v-if="showPeopleSection" class="border-t border-white/10 pt-5">
            <span class="block px-4 text-xs font-semibold uppercase tracking-wide text-marigold-300">People</span>
          </li>
          <li v-if="canManageUsers">
            <NuxtLink
              to="/admin/users"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/users')"
            >
              <UIcon name="i-lucide-user-plus" class="text-xl" />
              <span>Users</span>
            </NuxtLink>
          </li>
          <li v-if="canManageEditorialBoard">
            <NuxtLink
              to="/admin/editorial-board"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/editorial-board')"
            >
              <UIcon name="i-lucide-users" class="text-xl" />
              <span>Editorial board</span>
            </NuxtLink>
          </li>
          <li v-if="canManageRoles">
            <NuxtLink
              to="/admin/roles"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/roles')"
            >
              <UIcon name="i-lucide-shield-check" class="text-xl" />
              <span>Roles and permissions</span>
            </NuxtLink>
          </li>
          <li v-if="showSiteSection" class="border-t border-white/10 pt-5">
            <span class="block px-4 text-xs font-semibold uppercase tracking-wide text-marigold-300">Site</span>
          </li>
          <li v-if="canManageSettings">
            <NuxtLink
              to="/admin"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin', true)"
            >
              <UIcon name="i-lucide-layout-grid" class="text-xl" />
              <span>Site overview</span>
            </NuxtLink>
          </li>
          <li v-if="canManageRecords">
            <NuxtLink
              to="/admin/journals"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/journals')"
            >
              <UIcon name="i-lucide-library" class="text-xl" />
              <span>All manuscripts</span>
            </NuxtLink>
          </li>
          <li v-if="canManageCategories">
            <NuxtLink
              to="/admin/categories"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/categories')"
            >
              <UIcon name="i-lucide-graduation-cap" class="text-xl" />
              <span>Subject categories</span>
            </NuxtLink>
          </li>
          <li v-if="canViewAudit">
            <NuxtLink
              to="/admin/audit/dashboard"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/audit/dashboard')"
            >
              <UIcon name="i-lucide-clipboard-list" class="text-xl" />
              <span>Activity log</span>
            </NuxtLink>
          </li>
          <li v-if="canManageSettings">
            <NuxtLink
              to="/admin/settings"
              class="flex items-center gap-2 rounded-lg px-4 py-2 transition-colors"
              :class="dashboardLinkClassDark('/admin/settings')"
            >
              <UIcon name="i-lucide-settings-2" class="text-xl" />
              <span>Site settings</span>
            </NuxtLink>
          </li>

          <li class="border-t border-white/10 pt-5">
            <span class="block px-4 text-xs font-semibold uppercase tracking-wide text-marigold-300">Settings</span>
          </li>

          <li>
            <button
              type="button"
              class="flex w-full items-center gap-2 rounded-lg px-4 py-2 text-start capitalize transition-colors"
              :class="linkClassDark(notificationsGroup.isGroupActive)"
              :aria-expanded="notificationsGroup.open"
              @click="notificationsGroup.toggle"
            >
              <UIcon
                name="i-lucide-bell"
                class="text-xl"
              />
              <span>Notifications</span>
              <UIcon
                name="i-lucide-chevron-right"
                class="ms-auto shrink-0 transition-transform duration-200"
                :class="{ 'rotate-90': notificationsGroup.open }"
              />
            </button>
            <ul
              v-show="notificationsGroup.open"
              class="ms-6 mt-3 flex flex-col gap-3 border-s border-white/10 ps-4"
            >
              <li>
                <NuxtLink
                  to="/editor/notifications"
                  class="block text-sm"
                  :class="dashboardSubLinkClassDark('/editor/notifications', true)"
                >
                  All Notifications
                </NuxtLink>
              </li>
              <li>
                <NuxtLink
                  to="/editor/notifications/preferences"
                  class="block text-sm"
                  :class="dashboardSubLinkClassDark('/editor/notifications/preferences')"
                >
                  Preferences
                </NuxtLink>
              </li>
            </ul>
          </li>

          <li>
            <NuxtLink
              to="/editor/settings"
              class="flex items-center gap-2 rounded-lg px-4 py-2 capitalize transition-colors"
              :class="dashboardLinkClassDark('/editor/settings')"
            >
              <UIcon
                name="i-lucide-settings"
                class="text-xl"
              />
              <span>Settings</span>
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </aside>

    <div class="flex min-h-screen flex-1 flex-col bg-primary-50 xl:ms-64">
      <div class="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-default bg-default px-4 py-4 sm:px-6">
        <div class="flex items-center gap-4">
          <UButton
            icon="i-lucide-menu"
            color="neutral"
            variant="ghost"
            class="xl:hidden"
            aria-label="Open sidebar"
            @click="openSidebar"
          />
          <div v-if="pageHeading" class="hidden sm:block">
            <p class="text-[11px] font-bold uppercase tracking-wide text-dimmed">
              Editorial Workspace
            </p>
            <h1 class="font-serif text-lg font-semibold text-highlighted">
              {{ pageHeading }}
            </h1>
          </div>
        </div>

        <div class="flex items-center gap-4">
          <NotificationDropdown />

          <DashboardProfileDropdown
            :display-name="displayName"
            :full-name="currentUser.user?.name"
            settings-path="/editor/settings"
            @sign-out="signOut"
          />
        </div>
      </div>

      <main class="min-w-0 flex-1 px-4 py-6 sm:px-6">
        <slot />
      </main>

      <div class="mt-auto flex justify-center rounded-t-2xl bg-default px-5 py-5">
        <p class="text-xs text-dimmed">
          &copy; Copyright {{ new Date().getFullYear() }}, All Right Reserved
        </p>
      </div>
    </div>
  </div>
</template>
