import type { InjectionKey, Ref } from 'vue'

/** What `::checklist` provides to each `:::checklist-item`. Ticks are kept by item id. */
export const ChecklistKey: InjectionKey<{
  checked: Ref<Record<string, boolean>>
  register: (id: string) => void
  toggle: (id: string, value: boolean) => void
}> = Symbol('checklist')
