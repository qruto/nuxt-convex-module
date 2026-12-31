<template>
  <div data-test="async-again">
    {{ greeting ?? 'no-data' }}
  </div>
</template>

<script setup>
// The query `app.vue` reads, under a key of its own. Its setup runs after the
// page's fetch has settled, as a child's does.
const { data: greeting } = useAsyncQuery('greetings:get', {})
</script>
