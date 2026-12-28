<script setup lang="ts">
// The state of an OAuth sign-in that came back to this page.
const { flowError } = useOauth()
const route = useRoute()
</script>

<template>
  <p data-test="flow">
    {{ flowError?.error ?? 'none' }}
  </p>
  <p data-test="query">
    {{ JSON.stringify(route.query) }}
  </p>
</template>
