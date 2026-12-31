<template>
  <div>
    <div data-test="summary">
      {{ summary ?? 'no-data' }}
    </div>
    <div data-test="summary-error">
      {{ summaryError?.message ?? 'no-error' }}
    </div>
    <div data-test="list-error">
      {{ listError?.message ?? 'no-error' }}
    </div>
    <button
      data-test="refresh"
      @click="refreshAll"
    >
      refresh
    </button>
    <div data-test="refreshes">
      {{ refreshes }}
    </div>
  </div>
</template>

<script setup>
// `server: false` leaves both first fetches to the browser, so their handlers
// run in the client bundle. `live: false` leaves the first query no other way
// to its data.
const { data: summary, error: summaryError, refresh } = useAsyncQuery(
  'stats:summary',
  { range: 'day' },
  { server: false, live: false },
)
const { refresh: refreshList } = useAsyncPaginatedQuery(
  'messages:list',
  { channel: 'general' },
  { key: 'e2e:list', server: false, initialNumItems: 5 },
)
// The composable drops a failed fetch once its live query answers, so read what
// Nuxt recorded for the fetch itself.
const { payload } = useNuxtApp()
const listError = computed(() => payload._errors['e2e:list'])

const refreshes = ref(0)
async function refreshAll() {
  await Promise.all([refresh(), refreshList()])
  refreshes.value += 1
}
</script>
