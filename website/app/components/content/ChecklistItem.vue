<script setup lang="ts">
import { ChecklistKey } from '../../utils/checklist'

const props = defineProps<{ id: string }>()

const list = inject(ChecklistKey)
list?.register(props.id)
const model = computed({
  get: () => list?.checked.value[props.id] ?? false,
  set: value => list?.toggle(props.id, value),
})
</script>

<template>
  <li class="my-0 ps-0">
    <UCheckbox
      v-model="model"
      size="lg"
      class="my-2.5 items-start [&_[data-slot=label]]:leading-7"
    >
      <template #label>
        <span
          class="transition-colors"
          :class="model && 'text-muted'"
        ><slot /></span>
      </template>
    </UCheckbox>
  </li>
</template>
