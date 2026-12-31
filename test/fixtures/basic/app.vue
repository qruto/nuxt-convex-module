<template>
  <div>
    <h1>basic</h1>
    <!-- `useQuery` renders undefined during SSR (loading) by design. -->
    <div data-test="live">
      {{ tasks === undefined ? 'live-loading' : 'live-ready' }}
    </div>
    <!-- `useAsyncQuery` puts real data into the SSR HTML. -->
    <div data-test="async-data">
      {{ greeting ?? 'no-data' }}
    </div>
    <!-- The same query from a child, which renders after the page's fetch. -->
    <GreetingAgain />
    <div data-test="async-status">
      {{ status }}
    </div>
    <div data-test="async-error">
      {{ error?.message ?? 'no-error' }}
    </div>
    <!-- Read during SSR too: the server must not open a socket for it. -->
    <div data-test="connection">
      {{ connection.isWebSocketConnected ? 'connected' : 'not-connected' }}
    </div>
  </div>
</template>

<script setup>
// Everything here is auto-imported — that's part of what the e2e asserts.
const tasks = useQuery('tasks:list', {})
const { data: greeting, status, error } = useAsyncQuery('greetings:get', {}, { key: 'e2e:greeting' })
const connection = useConvexConnectionState()
</script>
