<script setup lang="ts">
// `::checklist{id="…"}` — a list the reader can tick off and come back to.
// Ticks live in localStorage under the id; Reset clears them. Items are
// `:::checklist-item{id="…"}` blocks so their markdown keeps the prose
// styling. A tick is stored by item id, so items can be added, removed and
// reordered; keep an item's id when its wording changes.
import { ChecklistKey } from '../../utils/checklist'

const props = defineProps<{ id: string }>()

// `v2`: ticks used to be stored by position under `nc-checklist-`.
const STORAGE_PREFIX = 'nc-checklist-v2-'
const key = `${STORAGE_PREFIX}${props.id}`

const checked = useState<Record<string, boolean>>(key, () => ({}))
const ids = ref<string[]>([])

onMounted(() => {
  try {
    const stored = localStorage.getItem(key)
    if (stored) checked.value = JSON.parse(stored) as Record<string, boolean>
  }
  catch {
    // Private mode or bad JSON — start unticked.
  }
})

function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(checked.value))
  }
  catch {
    // Storage blocked: ticks last for the session only.
  }
}

function register(id: string) {
  ids.value.push(id)
}

function toggle(id: string, value: boolean) {
  checked.value = { ...checked.value, [id]: value }
  persist()
}

function reset() {
  checked.value = {}
  persist()
}

const done = computed(() => ids.value.filter(id => checked.value[id]).length)

provide(ChecklistKey, { checked, register, toggle })
</script>

<template>
  <div class="checklist my-5">
    <div class="mb-3 flex items-center justify-between gap-3">
      <span class="font-mono text-xs font-semibold tracking-[0.06em] text-toned">
        {{ done }} / {{ ids.length }} done
      </span>
      <UButton
        label="Reset"
        icon="i-lucide-rotate-ccw"
        color="neutral"
        variant="soft"
        size="xs"
        :disabled="done === 0"
        @click="reset"
      />
    </div>
    <ol class="checklist-items m-0 list-none p-0">
      <slot />
    </ol>
  </div>
</template>
