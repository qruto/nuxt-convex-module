# Billing: Polar

```bash
npm i @convex-dev/polar@~0.10.0 @polar-sh/checkout@~0.6.0
```

Once `@convex-dev/polar` is in `package.json`, the module registers `<CheckoutLink>` and `<CustomerPortalLink>` globally. Nothing goes in `nuxt.config.ts`.

## Convex side

`@convex-dev/polar` 0.10, which needs `@polar-sh/sdk` 1.x:

1. `convex/convex.config.ts`:

   ```ts
   import polar from '@convex-dev/polar/convex.config.js'
   import { defineApp } from 'convex/server'
   import { v } from 'convex/values'

   const app = defineApp({
     env: {
       POLAR_ORGANIZATION_TOKEN: v.string(),
       POLAR_SERVER: v.optional(v.union(v.literal('sandbox'), v.literal('production'))),
     },
   })
   app.use(polar, {
     env: {
       POLAR_ORGANIZATION_TOKEN: app.env.POLAR_ORGANIZATION_TOKEN,
       POLAR_SERVER: app.env.POLAR_SERVER,
     },
   })
   export default app
   ```

2. Env vars on the deployment:

   ```bash
   npx convex env set POLAR_ORGANIZATION_TOKEN <token>
   npx convex env set POLAR_WEBHOOK_SECRET <secret>
   ```

   `POLAR_SERVER` is `sandbox` (the default) or `production`. The tokens come from the user's Polar dashboard; ask for them, never invent them. In Polar, the webhook endpoint is the deployment's site URL plus `/polar/events`, with the `product.created`, `product.updated`, `subscription.created` and `subscription.updated` events and the API version `2026-10`. Webhook payloads use snake_case fields (`event.data.customer_cancellation_reason`).

3. **`convex/billing.ts`.** Export the actions from one module; the components take it through `:polar-api`.

   ```ts
   import { Polar } from '@convex-dev/polar'
   import { api, components } from './_generated/api'
   import type { DataModel } from './_generated/dataModel'

   export const polar = new Polar<DataModel>(components.polar, {
     getUserInfo: async (ctx) => {
       const user = await ctx.runQuery(api.users.current) // your own query
       return { userId: user._id, email: user.email }
     },
   })

   export const { generateCheckoutLink, generateCustomerPortalUrl } = polar.api()
   ```

4. `convex/http.ts`: `polar.registerRoutes(http)` on an `httpRouter()`, which handles the webhook at `/polar/events`.

## Use

```vue
<script setup lang="ts">
import { api } from '#convex/api'
</script>

<template>
  <CheckoutLink :polar-api="api.billing" :product-ids="[productId]">
    Upgrade
  </CheckoutLink>
  <CustomerPortalLink :polar-api="api.billing" return-url="/account">
    Manage subscription
  </CustomerPortalLink>
</template>
```

The props and the rest of the setup (products, subscriptions, `syncProducts`) are covered in https://nuxt-convex-module.dev/raw/components/polar.md and in `@convex-dev/polar`'s README.
