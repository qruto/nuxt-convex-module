import { convexToJson, jsonToConvex, type Value } from 'convex/values'
import { computed, toRef, type ComputedRef } from 'vue'

// PARITY: D-24
/**
 * A plain copy of a query's args. React callers pass a new object on each
 * render; a Vue `ref`, `reactive` or `props` object changes in place, and
 * everything below the composables (the subscription, the pagination state, the
 * Convex client) keeps the args it was given and compares against them later.
 * Reading every field here also has the calling effect track nested changes.
 *
 * @internal
 */
export function plainArgs<Args>(args: Args): Args {
  return jsonToConvex(convexToJson(args as Value)) as Args
}

class Failure {
  readonly error: unknown
  constructor(error: unknown) {
    this.error = error
  }
}

// PARITY: D-02
/**
 * A `computed` whose getter may throw, and that throws on every read. Vue
 * marks a computed clean before its getter runs, so after a throw a plain one
 * hands its previous value to the next reader.
 *
 * @internal
 */
export function throwingComputed<T>(getter: () => T): ComputedRef<T> {
  const outcome = computed(() => {
    try {
      return getter()
    }
    catch (error) {
      return new Failure(error)
    }
  })
  return toRef(() => {
    const value = outcome.value
    if (value instanceof Failure) throw value.error
    return value
  }) as unknown as ComputedRef<T>
}
