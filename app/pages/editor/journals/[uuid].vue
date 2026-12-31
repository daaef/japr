<script setup lang="ts">
import { REVIEWER_STATUS } from '#shared/constants/reviewerStatus'
import { MANUSCRIPT_STATUS } from '#shared/constants/manuscriptStatus'
import type { ManuscriptStatus } from '#shared/constants/manuscriptStatus'
import { LATE_REVIEW_STATE, editorMayStandIn } from '#shared/constants/lateReview'

const EDITOR_STATUS_LABELS: Partial<Record<ManuscriptStatus, string>> = {
  pending: 'Pending Initial Review',
  'in-progress': 'Editorial Review in Progress',
  under_peer_review: 'Under Peer Review',
  reviewed: 'Peer Review Complete',
  ready_for_managing_editor_notice: 'Ready for Final Decision',
  approved: 'Approved',
  approved_with_comment: 'Approved (with Comment)',
  published: 'Published',
  declined: 'Declined',
  changes_requested: 'Revisions Requested'
}

// Consensus / reviewer cap: keep in sync with server/utils/journalWorkflow.ts
const REVIEW_QUORUM = 3
// Mirrors APPROVAL_MIN_REVIEWS in server/utils/journalWorkflow.ts (spec 4.2.1: two approvals).
const APPROVAL_MIN_REVIEWS = 2

const ASSIGN_REVIEWERS_ALLOWED_STATUSES: ManuscriptStatus[] = [
  MANUSCRIPT_STATUS.IN_PROGRESS,
  MANUSCRIPT_STATUS.UNDER_PEER_REVIEW,
  MANUSCRIPT_STATUS.REVIEWED
]

definePageMeta({
  middleware: ['auth', 'role'],
  requiredPermissions: ['journal:read_queue']
})

const route = useRoute()
const uuid = computed(() => route.params.uuid as string)

// Gate each action by the exact permission its endpoint requires (server/api/editor/journals/
// [uuid]/*.post.ts), not by role name — editor_in_chief and managing_editor hold disjoint
// subsets of these (see shared/constants/permissions.ts systemRoles), so a single role-based
// check let each see actions only the other could actually perform.
const can = useCan()
const canAssignReviewers = computed(() => can('reviewer', 'assign'))
const canApprove = computed(() => can('journal', 'approve'))
const canReject = computed(() => can('journal', 'reject'))
// Sign-off fix 7 (D2): the button only works once the server's minimum is met.
// Owner decisions 2026-12-31 (shared/constants/lateReview.ts): the editor may decide in
// place of reviewers past their deadline, and may approve a corrected version directly.
const editorStandsIn = computed(() => editorMayStandIn(detailData.value.reviewers))
const isCorrectedVersion = computed(() =>
  detailData.value.journal.lateReviewState === LATE_REVIEW_STATE.WITH_AUTHOR
  && detailData.value.journal.approvalStatus === MANUSCRIPT_STATUS.IN_PROGRESS
)
const lateReviewPending = computed(() => detailData.value.journal.lateReviewState === LATE_REVIEW_STATE.PENDING)
const enoughReviewsToApprove = computed(() =>
  detailData.value.consensus.completed >= APPROVAL_MIN_REVIEWS || editorStandsIn.value || isCorrectedVersion.value
)
const canApproveForPublication = computed(() => can('journal', 'publish'))
const canSendApprovalNotice = computed(() => can('journal', 'send_approval_notice'))
const canSendDeclineNotice = computed(() => can('journal', 'send_decline_notice'))
const canRequestRevisions = computed(() => can('journal', 'request_revisions'))

const canEditManuscript = computed(() =>
  canAssignReviewers.value
  || canApprove.value
  || canReject.value
  || canApproveForPublication.value
  || canSendApprovalNotice.value
  || canSendDeclineNotice.value
  || canRequestRevisions.value
)

// Sign-off fix 8 (D3): a reviewer who declined no longer holds a place, so the editor
// can assign a replacement. Only reviewers still pending, reviewing or done count.
const activeReviewerCount = computed(() =>
  detailData.value.reviewers.filter(reviewer => reviewer.status !== REVIEWER_STATUS.DECLINED).length
)

const canAssignReviewersNow = computed(() =>
  canAssignReviewers.value
  && ASSIGN_REVIEWERS_ALLOWED_STATUSES.includes(detailData.value.journal.approvalStatus as ManuscriptStatus)
  && activeReviewerCount.value < REVIEW_QUORUM
)

const assignReviewersTooltip = computed(() => {
  if (!canAssignReviewers.value) {
    return "You don't have permission to assign reviewers."
  }

  if (activeReviewerCount.value >= REVIEW_QUORUM) {
    return `Maximum of ${REVIEW_QUORUM} active reviewers already assigned.`
  }

  if (!ASSIGN_REVIEWERS_ALLOWED_STATUSES.includes(detailData.value.journal.approvalStatus as ManuscriptStatus)) {
    return 'Reviewers can only be assigned to manuscripts that are in progress, under peer review, or reviewed.'
  }

  return ''
})

const [
  { data: detailData, refresh: refreshDetail },
  { data: suggestionsData, refresh: refreshSuggestions },
  { data: reviewBundle, refresh: refreshReviews }
] = await Promise.all([
  useFetch<{
    journal: {
      id: string
      title: string
      abstract: string | null
      description: string
      approvalStatus: string
      currentReviewRound: number
      author: string | null
      country: string | null
      institution: string | null
      journalLanguage: string | null
      journalFormat: string | null
      slug: string
      createdAt: string
      updatedAt: string
      copyEditStatus: string | null
      lateReviewState: string | null
      editorDecisionComment: string | null
      changeRequests: Array<{
        field?: string
        current_value?: string | null
        suggested_change?: string
        comment?: string | null
        page?: number | null
        line?: number | null
        original_excerpt?: string | null
        reviewer_id?: string
        round_number?: number | null
        status?: string
        timestamp?: string
      }>
    }
    category: { name: string } | null
    subCategory: { name: string } | null
    subSubCategory: { name: string } | null
    versions: Array<{
      id: string
      versionNumber: string
      title: string
      changesSummary: string | null
      createdAt: string
      status: string
    }>
    reviewers: Array<{
      id: string
      fullname: string
      status: string
      recommendation: string | null
      comment: string | null
      rating: number | null
      assignedAt: string | null
      reviewDeadline: string | null
      deadlineExtensionRequested: boolean
      deadlineExtensionReason: string | null
      deadlineExtendedAt: string | null
      reviewSubmittedAt: string | null
    }>
    consensus: {
      completed: number
      ready: boolean
      suggestion: 'accept' | 'reject' | 'revision' | 'inconclusive' | null
    }
    hasQuorum: boolean
  }>(() => `/api/editor/journals/${uuid.value}`, {
    key: computed(() => `editor-journal-${uuid.value}`),
    default: () => ({
      journal: {
        id: '',
        title: '',
        abstract: null,
        description: '',
        approvalStatus: 'pending',
        currentReviewRound: 1,
        author: null,
        country: null,
        institution: null,
        journalLanguage: null,
        journalFormat: null,
        slug: '',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        copyEditStatus: null,
        lateReviewState: null,
        editorDecisionComment: null,
        changeRequests: []
      },
      category: null,
      subCategory: null,
      subSubCategory: null,
      versions: [],
      reviewers: [],
      consensus: { completed: 0, ready: false, suggestion: null },
      hasQuorum: false
    })
  }),
  useFetch<{
    suggestions: Array<{
      id: string
      fullname: string
      country: string | null
      specialization: string | null
      matchScore: number
    }>
  }>(() => `/api/editor/journals/${uuid.value}/regional-assignment`, {
    default: () => ({
      suggestions: []
    })
  }),
  useFetch<{
    reviews: Array<{
      id: string
      fullname: string
      status: string
      recommendation: string | null
      rating: number | null
      comment: string | null
      criteriaRatings?: {
        originality: number
        methodology: number
        significance: number
        clarity: number
        literatureReview: number
        dataAnalysis: number
      } | null
    }>
  }>(() => `/api/editor/journals/${uuid.value}/enhanced-review`, {
    default: () => ({
      reviews: []
    })
  })
])

const {
  previewTitle,
  previewHtml,
  previewPdfUrl,
  previewPending,
  previewError
} = useManuscriptPreview(uuid, {
  enabled: computed(() => Boolean(detailData.value?.journal?.id))
})

watchEffect(() => {
  usePageHeading().value = detailData.value?.journal?.title || 'Manuscript detail'
})

const selectedReviewerIds = ref<string[]>([])
const approveComment = ref('')
const revisionDetails = ref('')
const lateReviewDetails = ref('')
const lateReviewNote = ref('')
const declineReason = ref('')
const noticeComment = ref('')
const noticeDeclineReason = ref('')

const { loading: actionLoading, message: actionMessage, error: actionError, run: runAction } = useActionHandler()

async function refreshAll() {
  await Promise.all([refreshDetail(), refreshSuggestions(), refreshReviews()])
  await refreshNuxtData('editor-dashboard-summary')
}

function assignReviewers() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/assign-reviewers`, {
      method: 'POST',
      body: {
        journalId: uuid.value,
        reviewerUserIds: selectedReviewerIds.value
      }
    })
    await refreshAll()
  }, 'Reviewer assignments updated.', 'Unable to assign reviewers.')
}

function toggleReviewerSelection(reviewerId: string, checked: boolean | 'indeterminate') {
  if (checked === true) {
    if (!selectedReviewerIds.value.includes(reviewerId)) {
      selectedReviewerIds.value.push(reviewerId)
    }
  } else {
    selectedReviewerIds.value = selectedReviewerIds.value.filter(id => id !== reviewerId)
  }
}

const showReadyForNotice = computed(() => detailData.value.journal.approvalStatus === 'ready_for_managing_editor_notice')
// Decision actions show once every reviewer has responded, or once the two-review minimum
// is met while a third reviewer is still out (sign-off fix 7, owners' meeting rule).
const showReviewedActions = computed(() =>
  detailData.value.journal.approvalStatus === 'reviewed'
  || (detailData.value.journal.approvalStatus === 'under_peer_review'
    && (detailData.value.consensus.completed >= APPROVAL_MIN_REVIEWS || editorStandsIn.value))
  || isCorrectedVersion.value
)
const showPublicationAction = computed(() =>
  ['approved', 'approved_with_comment'].includes(detailData.value.journal.approvalStatus)
    && detailData.value.journal.copyEditStatus !== 'ready_for_publication'
    && !lateReviewPending.value
)
const pendingExtensionRequests = computed(() =>
  detailData.value.reviewers.filter(reviewer => reviewer.deadlineExtensionRequested)
)

const pendingReviewerChangeRequests = computed(() =>
  (detailData.value.journal.changeRequests ?? []).filter(
    (request) =>
      request.status === 'pending'
      && (request.round_number == null || request.round_number === detailData.value.journal.currentReviewRound)
  )
)

// Mirrors the v-if on every section below — status alone no longer decides visibility, so
// the empty-state message needs the same permission checks or it can stay hidden behind a
// blank card when the status matches but the viewer lacks every relevant permission.
const hasVisibleEditorialAction = computed(() =>
  showPublicationAction.value
  || lateReviewPending.value
  || pendingExtensionRequests.value.length > 0
  || showReadyForNotice.value
  || showReviewedActions.value
)

// Advisory reviewer-consensus surfaced from the API (getReviewConsensus). The managing
// editor still confirms every terminal decision via the buttons below — this only labels
// the case. Quorum is defined at the top of the script.
const CONSENSUS_DISPLAY: Record<'accept' | 'reject' | 'revision' | 'inconclusive', { label: string, color: 'success' | 'error' | 'warning' | 'info', hint: string }> = {
  accept: { label: 'Accept', color: 'success', hint: 'All reviewers recommended acceptance.' },
  reject: { label: 'Reject', color: 'error', hint: 'All reviewers recommended rejection.' },
  revision: { label: 'Revision', color: 'warning', hint: 'At least one reviewer asked for changes.' },
  inconclusive: { label: 'Inconclusive', color: 'info', hint: 'Reviewers were split — your call decides this one.' }
}
const consensusDisplay = computed(() => {
  const suggestion = detailData.value.consensus.suggestion
  return suggestion ? CONSENSUS_DISPLAY[suggestion] : null
})
// A replacement is needed when declines leave too few reviewers to reach the two-review minimum.
const needsReplacementReviewer = computed(() =>
  detailData.value.reviewers.some(reviewer => reviewer.status === REVIEWER_STATUS.DECLINED)
  && activeReviewerCount.value < APPROVAL_MIN_REVIEWS
  && ['in-progress', 'under_peer_review', 'reviewed'].includes(detailData.value.journal.approvalStatus)
)

function approveForPublication() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/approve-for-publication`, {
      method: 'POST',
      body: { comment: approveComment.value || null }
    })
    await refreshAll()
  }, 'Manuscript marked ready for publication.', 'Unable to approve this manuscript for publication.')
}

function approveExtension(reviewerId: string) {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/approve-extension`, {
      method: 'POST',
      body: {
        reviewerId,
        extensionDays: 7
      }
    })
    await refreshAll()
  }, 'Reviewer deadline extension approved.', 'Unable to approve deadline extension.')
}

function sendApprovalNotice() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/send-approval-notice`, {
      method: 'POST',
      body: { comment: noticeComment.value || null }
    })
    await refreshAll()
  }, 'Approval notice sent to the author.', 'Unable to send approval notice.')
}

function sendDeclineNotice() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/send-decline-notice`, {
      method: 'POST',
      body: { reason: noticeDeclineReason.value }
    })
    await refreshAll()
  }, 'Decline notice sent to the author.', 'Unable to send decline notice.')
}

function approve() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/approve`, {
      method: 'POST',
      body: {
        comment: approveComment.value || null
      }
    })
    await refreshAll()
  }, 'Manuscript approved.', 'Unable to approve this manuscript.')
}

function requestRevisions() {
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/request-revisions`, {
      method: 'POST',
      body: {
        details: revisionDetails.value
      }
    })
    await refreshAll()
  }, 'Revision request sent.', 'Unable to request revisions.')
}

function decideLateReview(decision: 'send_to_author' | 'keep_approved') {
  const body = decision === 'send_to_author'
    ? { decision, details: lateReviewDetails.value }
    : { decision, note: lateReviewNote.value || undefined }
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/late-review`, { method: 'POST', body })
    lateReviewDetails.value = ''
    lateReviewNote.value = ''
    await refreshAll()
  }, decision === 'send_to_author'
    ? 'The author has been asked to revise the manuscript.'
    : 'The manuscript stays approved and can go on to publication.',
  'We could not save your decision. Please refresh the page and try again.')
}

function declineManuscript() {
  if (!confirm('Decline this manuscript? The author will be told of the decision.')) {
    return
  }
  return runAction(async () => {
    await $fetch(`/api/editor/journals/${uuid.value}/decline`, {
      method: 'POST',
      body: {
        reason: declineReason.value
      }
    })
    await refreshAll()
  }, 'Manuscript declined.', 'Unable to decline this manuscript.')
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <UCard>
      <template #header>
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <UBadge
              v-if="detailData.category?.name"
              color="primary"
              variant="subtle"
              class="mb-3"
            >
              {{ detailData.category.name }}
            </UBadge>
            <h3 class="mb-2 font-serif text-2xl font-semibold text-highlighted">
              {{ detailData.journal.title || 'Manuscript detail' }}
            </h3>
            <p class="mb-0 text-sm text-muted">
              {{ detailData.journal.abstract || detailData.journal.description }}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <EditorPingMenu :journal-id="uuid" />
            <JournalStatusBadge :status="detailData.journal.approvalStatus" :label-overrides="EDITOR_STATUS_LABELS" />
          </div>
        </div>
      </template>

      <UAlert
        v-if="detailData.journal.editorDecisionComment"
        color="warning"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        class="mb-4"
        :title="`Latest editorial note: ${detailData.journal.editorDecisionComment}`"
      />

      <div class="grid gap-4" style="grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
        <div>
          <p class="mb-1 text-sm text-muted">Author</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.journal.author || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Institution</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.journal.institution || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Country</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.journal.country || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Language</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.journal.journalLanguage || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Category</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.category?.name || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Subcategory</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.subCategory?.name || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Sub-subcategory</p>
          <p class="mb-0 font-semibold text-highlighted">{{ detailData.subSubCategory?.name || 'Not recorded' }}</p>
        </div>
        <div>
          <p class="mb-1 text-sm text-muted">Submitted</p>
          <p class="mb-0 font-semibold text-highlighted">{{ new Date(detailData.journal.createdAt).toLocaleString() }}</p>
        </div>
      </div>
    </UCard>

    <UCard :ui="{ body: 'p-0' }">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-base font-semibold text-highlighted">
            Document preview
          </h4>
          <UBadge color="warning" variant="subtle" icon="i-lucide-shield">
            Watermarked &amp; protected
          </UBadge>
        </div>
      </template>
      <div class="h-150 overflow-hidden border-y border-default">
        <div v-if="previewPending" class="flex h-full items-center justify-center text-muted">
          Loading preview...
        </div>

        <div v-else-if="previewError" class="flex h-full items-center justify-center px-4 text-center text-muted">
          {{ previewError }}
        </div>

        <iframe
          v-else-if="previewPdfUrl"
          :src="previewPdfUrl"
          class="h-full w-full border-0"
          :title="previewTitle"
        />

        <iframe
          v-else-if="previewHtml"
          :srcdoc="previewHtml"
          class="h-full w-full border-0 bg-white"
          sandbox=""
          :title="previewTitle"
        />

        <div v-else class="flex h-full items-center justify-center text-muted">
          <div class="text-center">
            <UIcon name="i-lucide-file-x" class="mx-auto mb-2 size-12 text-dimmed" />
            <p>Preview not available</p>
            <p class="mt-1 text-sm">The manuscript file may not be uploaded yet.</p>
          </div>
        </div>
      </div>
    </UCard>

    <div v-if="canEditManuscript" class="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <UCard v-if="canAssignReviewers" class="xl:col-span-7">
        <template #header>
          <h4 class="text-base font-semibold text-highlighted">
            Reviewer suggestions
          </h4>
        </template>
        <div class="grid gap-3">
          <UCheckbox
            v-for="reviewer in suggestionsData.suggestions"
            :key="reviewer.id"
            :model-value="selectedReviewerIds.includes(reviewer.id)"
            :disabled="!canAssignReviewersNow"
            class="mb-3 rounded-2xl border border-default p-4"
            @update:model-value="checked => toggleReviewerSelection(reviewer.id, checked)"
          >
            <template #label>
              <p class="font-semibold text-toned">{{ reviewer.fullname }}</p>
              <p class="text-sm text-muted">{{ reviewer.specialization || reviewer.country || 'No profile summary' }}</p>
              <p class="text-xs text-muted">Match score {{ reviewer.matchScore }}</p>
            </template>
          </UCheckbox>

          <p
            v-if="!suggestionsData.suggestions.length"
            class="text-sm text-muted"
          >
            No reviewer suggestions available yet.
          </p>
        </div>

        <PermissionGatedAction
          :allowed="canAssignReviewersNow"
          :tooltip="assignReviewersTooltip"
          color="primary"
          class="mt-3 rounded-full"
          :disabled="actionLoading"
          @click="assignReviewers"
        >
          Assign selected reviewers
        </PermissionGatedAction>
      </UCard>

      <UCard class="xl:col-span-5">
        <template #header>
          <h4 class="text-base font-semibold text-highlighted">
            Editorial actions
          </h4>
        </template>

        <div
          v-if="consensusDisplay || needsReplacementReviewer"
          class="mb-5 rounded-2xl border border-default bg-elevated p-4"
        >
          <h5 class="mb-2 text-sm font-semibold text-highlighted">
            Reviewer consensus
          </h5>
          <template v-if="consensusDisplay">
            <div class="mb-2 flex flex-wrap items-center gap-2">
              <UBadge :color="consensusDisplay.color" variant="subtle">
                Suggested: {{ consensusDisplay.label }}
              </UBadge>
              <span class="text-sm text-muted">
                {{ detailData.consensus.completed }} of {{ REVIEW_QUORUM }} reviews in
              </span>
            </div>
            <p class="mb-0 text-sm text-muted">
              {{ consensusDisplay.hint }} This is advisory — confirm the outcome below.
            </p>
          </template>
          <p v-else class="mb-0 text-sm text-muted">
            Waiting on reviews: {{ detailData.consensus.completed }} of {{ REVIEW_QUORUM }} completed.
            A decision can be made once {{ APPROVAL_MIN_REVIEWS }} are in.
          </p>
          <UAlert
            v-if="needsReplacementReviewer"
            color="warning"
            variant="subtle"
            icon="i-lucide-user-plus"
            class="mt-3"
            title="More reviews needed"
            description="A reviewer declined, so fewer than 2 reviews can be completed. Assign a replacement reviewer before deciding."
          />
        </div>

        <div
          v-if="lateReviewPending"
          class="mb-5 rounded-2xl border border-warning-200 bg-warning-50 p-4"
        >
          <h5 class="mb-2 text-sm font-semibold text-highlighted">
            Late review waiting for your decision
          </h5>
          <p class="mb-3 text-sm text-muted">
            A reviewer raised a concern after this manuscript was approved. Read their review and
            suggestions below, then decide. The manuscript will not be published until you do.
          </p>
          <UFormField v-if="canRequestRevisions" label="What the author should change">
            <UTextarea v-model="lateReviewDetails" :rows="4" class="mb-3 w-full" />
          </UFormField>
          <div class="mb-4 flex flex-wrap gap-2">
            <PermissionGatedAction
              :allowed="canRequestRevisions"
              tooltip="You don't have permission to request revisions."
              color="warning"
              class="rounded-full"
              :disabled="actionLoading || lateReviewDetails.trim().length < 10"
              @click="decideLateReview('send_to_author')"
            >
              Send to the author for revision
            </PermissionGatedAction>
          </div>
          <UFormField v-if="canApprove" label="Note for the record (optional)">
            <UTextarea v-model="lateReviewNote" :rows="2" class="mb-3 w-full" />
          </UFormField>
          <PermissionGatedAction
            :allowed="canApprove"
            tooltip="You don't have permission to approve manuscripts."
            color="neutral"
            variant="outline"
            class="rounded-full"
            :disabled="actionLoading"
            @click="decideLateReview('keep_approved')"
          >
            Keep approved
          </PermissionGatedAction>
        </div>

        <UAlert
          v-if="isCorrectedVersion"
          color="info"
          variant="subtle"
          icon="i-lucide-file-check"
          class="mb-5"
          title="Corrected version received"
          description="The author revised this manuscript after a late review. You can approve it directly; the earlier reviews still count."
        />

        <UAlert
          v-else-if="editorStandsIn && detailData.consensus.completed < APPROVAL_MIN_REVIEWS && showReviewedActions"
          color="info"
          variant="subtle"
          icon="i-lucide-clock-alert"
          class="mb-5"
          title="Reviewers past their deadline"
          description="The remaining reviewers have not finished in time. You may decide in their place, based on the reviews already in."
        />

        <div
          v-if="showPublicationAction"
          class="mb-5 rounded-2xl border border-success-100 bg-success-50 p-4"
        >
          <h5 class="mb-2 text-sm font-semibold text-highlighted">
            Publication handoff
          </h5>
          <p class="mb-3 text-sm text-muted">
            Mark this approved manuscript ready for the copy desk publication queue.
          </p>
          <UFormField v-if="canApproveForPublication" label="Publication note (optional)">
            <UTextarea v-model="approveComment" :rows="3" class="mb-3 w-full" />
          </UFormField>
          <PermissionGatedAction
            :allowed="canApproveForPublication"
            tooltip="Only a publication manager can mark manuscripts ready for publication."
            color="success"
            class="rounded-full"
            :disabled="actionLoading"
            @click="approveForPublication"
          >
            Approve for publication
          </PermissionGatedAction>
        </div>

        <div
          v-if="pendingExtensionRequests.length"
          class="mb-5 rounded-2xl border border-info-100 bg-info-50 p-4"
        >
          <h5 class="mb-2 text-sm font-semibold text-highlighted">
            Deadline extension requests
          </h5>
          <div
            v-for="reviewer in pendingExtensionRequests"
            :key="reviewer.id"
            class="mb-3 rounded-lg bg-default p-3"
          >
            <p class="mb-1 font-semibold text-highlighted">{{ reviewer.fullname }}</p>
            <p class="mb-2 text-sm text-muted">{{ reviewer.deadlineExtensionReason || 'No reason provided.' }}</p>
            <PermissionGatedAction
              :allowed="canAssignReviewers"
              tooltip="You don't have permission to manage reviewer deadlines."
              color="info"
              variant="outline"
              size="sm"
              :disabled="actionLoading"
              @click="approveExtension(reviewer.id)"
            >
              Approve 7-day extension
            </PermissionGatedAction>
          </div>
        </div>

        <div
          v-if="showReadyForNotice"
          class="mb-5 rounded-2xl border border-primary-100 bg-primary-50 p-4"
        >
          <h5 class="mb-2 text-sm font-semibold text-highlighted">
            Managing editor notice
          </h5>
          <p class="mb-3 text-sm text-muted">
            Peer review is complete. Send the final publication decision to the author.
          </p>
          <UFormField v-if="canSendApprovalNotice" label="Approval comment (optional)">
            <UTextarea v-model="noticeComment" :rows="3" class="mb-3 w-full" />
          </UFormField>
          <div class="mb-4 flex flex-wrap gap-2">
            <PermissionGatedAction
              :allowed="canSendApprovalNotice"
              tooltip="Only a managing editor can send approval notices."
              color="primary"
              class="rounded-full"
              :disabled="actionLoading"
              @click="sendApprovalNotice"
            >
              Send approval notice
            </PermissionGatedAction>
          </div>
          <UFormField v-if="canSendDeclineNotice" label="Decline reason">
            <UTextarea v-model="noticeDeclineReason" :rows="3" class="mb-3 w-full" />
          </UFormField>
          <PermissionGatedAction
            :allowed="canSendDeclineNotice"
            tooltip="Only a managing editor can send decline notices."
            color="error"
            class="rounded-full"
            :disabled="actionLoading || noticeDeclineReason.trim().length < 5"
            @click="sendDeclineNotice"
          >
            Send decline notice
          </PermissionGatedAction>

          <div class="mt-5 border-t border-primary-200 pt-5">
            <UFormField v-if="canRequestRevisions" label="Revision request">
              <UTextarea v-model="revisionDetails" :rows="4" class="w-full" />
            </UFormField>
            <PermissionGatedAction
              :allowed="canRequestRevisions"
              tooltip="You don't have permission to request revisions."
              color="primary"
              variant="outline"
              class="mt-3 rounded-full"
              :disabled="actionLoading"
              @click="requestRevisions"
            >
              Request revisions
            </PermissionGatedAction>
          </div>
        </div>

        <template v-if="showReviewedActions">
          <div class="mb-5">
            <UFormField v-if="canApprove" label="Approval comment">
              <UTextarea v-model="approveComment" :rows="3" class="w-full" />
            </UFormField>
            <PermissionGatedAction
              :allowed="canApprove"
              tooltip="You don't have permission to approve this manuscript."
              color="primary"
              class="mt-3 rounded-full"
              :disabled="actionLoading || !enoughReviewsToApprove"
              @click="approve"
            >
              Approve manuscript
            </PermissionGatedAction>
            <p v-if="canApprove && !enoughReviewsToApprove" class="mt-2 text-sm text-muted">
              Approval opens once at least {{ APPROVAL_MIN_REVIEWS }} reviews are completed
              ({{ detailData.consensus.completed }} so far), or once the remaining reviewers are past their deadline.
            </p>
          </div>

          <div class="mb-5">
            <UFormField v-if="canRequestRevisions" label="Revision request">
              <UTextarea v-model="revisionDetails" :rows="4" class="w-full" />
            </UFormField>
            <PermissionGatedAction
              :allowed="canRequestRevisions"
              tooltip="You don't have permission to request revisions."
              color="primary"
              variant="outline"
              class="mt-3 rounded-full"
              :disabled="actionLoading"
              @click="requestRevisions"
            >
              Request revisions
            </PermissionGatedAction>
          </div>

          <div class="mb-5">
            <UFormField v-if="canReject" label="Decline reason">
              <UTextarea v-model="declineReason" :rows="4" class="w-full" />
            </UFormField>
            <PermissionGatedAction
              :allowed="canReject"
              tooltip="You don't have permission to decline this manuscript."
              color="error"
              class="mt-3 rounded-full"
              :disabled="actionLoading"
              @click="declineManuscript"
            >
              Decline manuscript
            </PermissionGatedAction>
          </div>
        </template>

        <p
          v-if="!hasVisibleEditorialAction"
          class="mb-0 text-sm text-muted"
        >
          Editorial decisions unlock after peer review is complete.
        </p>

        <UAlert
          v-if="actionMessage"
          color="success"
          variant="subtle"
          icon="i-lucide-circle-check"
          class="mt-4"
          :title="actionMessage"
        />

        <UAlert
          v-if="actionError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          class="mt-4"
          :title="actionError"
        />
      </UCard>
    </div>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <UCard>
        <template #header>
          <h4 class="text-base font-semibold text-highlighted">
            Current reviewer records
          </h4>
        </template>
        <div class="grid gap-3">
          <div
            v-for="reviewer in detailData.reviewers"
            :key="reviewer.id"
            class="mb-3 rounded-2xl border border-default p-4"
          >
            <div class="flex items-center justify-between gap-3">
              <p class="font-semibold text-toned">{{ reviewer.fullname }}</p>
              <JournalStatusBadge :status="reviewer.status" />
            </div>
            <p
              v-if="reviewer.recommendation"
              class="mt-2 text-sm text-muted"
            >
              Recommendation: {{ recommendationLabel(reviewer.recommendation) }}
            </p>
            <p class="mt-2 text-sm text-muted">
              Assigned: {{ reviewer.assignedAt ? new Date(reviewer.assignedAt).toLocaleDateString() : 'Not recorded' }}
              · Deadline: {{ reviewer.reviewDeadline ? new Date(reviewer.reviewDeadline).toLocaleDateString() : 'Not set' }}
            </p>
            <p
              v-if="reviewer.deadlineExtendedAt"
              class="mt-1 text-sm text-success"
            >
              Deadline extended {{ new Date(reviewer.deadlineExtendedAt).toLocaleDateString() }}
            </p>
          </div>
          <p
            v-if="!detailData.reviewers.length"
            class="text-sm text-muted"
          >
            No reviewer records yet.
          </p>
        </div>
      </UCard>

      <UCard>
        <template #header>
          <h4 class="text-base font-semibold text-highlighted">
            Peer review bundle
          </h4>
        </template>
        <div class="grid gap-4">
          <div
            v-for="review in reviewBundle.reviews"
            :key="review.id"
            class="mb-3 rounded-2xl border border-default p-4"
          >
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p class="font-semibold text-highlighted">{{ review.fullname }}</p>
                <p
                  v-if="review.recommendation"
                  class="text-sm text-muted"
                >
                  Recommendation:
                  <UBadge color="primary" variant="subtle">{{ recommendationLabel(review.recommendation) }}</UBadge>
                </p>
              </div>
              <JournalStatusBadge :status="review.status" />
            </div>

            <div v-if="review.criteriaRatings" class="mb-4 space-y-3">
              <p class="text-sm font-medium text-toned">Criteria Ratings (0-5):</p>
              <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Originality:</span>
                  <UProgress :model-value="review.criteriaRatings.originality" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.originality }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Methodology:</span>
                  <UProgress :model-value="review.criteriaRatings.methodology" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.methodology }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Significance:</span>
                  <UProgress :model-value="review.criteriaRatings.significance" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.significance }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Clarity:</span>
                  <UProgress :model-value="review.criteriaRatings.clarity" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.clarity }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Literature:</span>
                  <UProgress :model-value="review.criteriaRatings.literatureReview" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.literatureReview }}</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="w-28 shrink-0 text-sm text-muted">Data Analysis:</span>
                  <UProgress :model-value="review.criteriaRatings.dataAnalysis" :max="5" color="primary" size="sm" class="flex-1" />
                  <span class="w-6 shrink-0 text-right text-sm font-medium text-highlighted">{{ review.criteriaRatings.dataAnalysis }}</span>
                </div>
              </div>

              <div class="flex items-center gap-2 border-t border-default pt-2">
                <span class="font-medium text-toned">Overall Rating:</span>
                <span class="text-lg font-bold text-highlighted">{{ review.rating }}</span>
                <span class="text-muted">/5</span>
              </div>
            </div>

            <p
              v-if="review.comment"
              class="whitespace-pre-wrap rounded-lg bg-muted p-3 text-sm text-toned"
            >
              {{ review.comment }}
            </p>
          </div>

          <p
            v-if="!reviewBundle.reviews.length"
            class="text-sm text-muted"
          >
            No peer review submissions yet.
          </p>
        </div>
      </UCard>
    </div>

    <UCard v-if="pendingReviewerChangeRequests.length">
      <template #header>
        <h4 class="text-base font-semibold text-highlighted">
          Reviewer change requests
        </h4>
      </template>
      <div class="grid gap-4">
        <div
          v-for="(request, index) in pendingReviewerChangeRequests"
          :key="`reviewer-change-${index}`"
          class="rounded-2xl border border-warning-200 bg-warning-50 p-4"
        >
          <p class="font-semibold capitalize text-toned">
            {{ request.field === 'manuscript_content' ? 'Manuscript content' : request.field }}
          </p>
          <div
            v-if="request.field === 'manuscript_content'"
            class="mt-2 text-sm text-muted"
          >
            <p v-if="request.page">
              Page: {{ request.page }}<span v-if="request.line">, line {{ request.line }}</span>
            </p>
            <p v-else-if="request.line">Line: {{ request.line }}</p>
            <p v-if="request.original_excerpt" class="mt-1">
              Original excerpt: <span class="italic">{{ request.original_excerpt }}</span>
            </p>
          </div>
          <p class="mt-2 text-sm text-muted">
            Current: {{ request.current_value || '—' }}
          </p>
          <p class="text-sm text-muted">
            Suggested: {{ request.suggested_change }}
          </p>
          <p v-if="request.comment" class="mt-2 text-sm text-muted">
            Comment: {{ request.comment }}
          </p>
        </div>
      </div>
    </UCard>

    <UCard>
      <template #header>
        <h4 class="text-base font-semibold text-highlighted">
          Version history
        </h4>
      </template>
      <div class="grid gap-3">
        <div
          v-for="version in detailData.versions"
          :key="version.id"
          class="rounded-2xl border border-default bg-elevated p-4"
        >
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="font-semibold text-toned">Version {{ version.versionNumber }}</p>
              <p class="text-sm text-muted">{{ new Date(version.createdAt).toLocaleString() }}</p>
              <p
                v-if="version.changesSummary"
                class="mt-2 text-sm text-muted"
              >
                {{ version.changesSummary }}
              </p>
            </div>
            <JournalStatusBadge :status="version.status" />
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <UButton
              v-if="detailData.journal.slug"
              :to="`/journals/${detailData.journal.slug}/versions`"
              color="primary"
              variant="outline"
              size="sm"
            >
              View version history
            </UButton>
            <UButton
              v-if="detailData.journal.slug && detailData.versions.length > 1"
              :to="`/journals/${detailData.journal.slug}/versions/compare`"
              color="neutral"
              variant="outline"
              size="sm"
            >
              Compare versions
            </UButton>
          </div>
        </div>
      </div>
    </UCard>
  </div>
</template>
