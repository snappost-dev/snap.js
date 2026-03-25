# @snappost/snap-validator

AIUX JSON kontrat doğrulayıcısı. Node.js, Cloudflare Workers ve tarayıcıda çalışır.

## Kurulum

```bash
npm install @snappost/snap-validator
```

## Kullanım

### Node.js / TypeScript

```ts
import { validate } from "@snappost/snap-validator";

const result = validate({
  type: "Hero_v1",
  version: "1.1.0",
  props: {
    title:       "Snappost",
    description: "AI-native blog.",
    cta_label:   "Katıl",
    cta_url:     "/kayit",
    theme:       "dark_gradient",
  },
  edge_slots: {
    greeting:   { source: "user_name", fallback: "---" },
    live_price: {
      source:         "shopify_plan_starter_price",
      ttl_seconds:    300,
      stale_strategy: "serve_stale",
      fallback:       "--.--",
    },
  },
});

if (!result.valid) {
  console.error(result.errors);
  process.exit(1);
}
```

### snap-compiler entegrasyonu (Hetzner)

```ts
import { validate } from "@snappost/snap-validator";

// AI çıktısı geldikten sonra, compile'dan önce çalıştır
const aiOutput = await getAIOutput();
const check = validate(aiOutput);

if (!check.valid) {
  throw new Error(`snap-validator: ${check.summary}`);
}

await compiler.build(aiOutput); // güvenli
```

### Cloudflare Worker olarak deploy

```ts
// worker.ts
import { createWorkerHandler } from "@snappost/snap-validator";
export default createWorkerHandler();
```

```bash
wrangler deploy --entry worker.ts
```

### Yeni organ kaydetme

```ts
import { registerOrgan } from "@snappost/snap-validator";
import { z } from "zod";

registerOrgan("Pricing_v1", z.object({
  type:    z.literal("Pricing_v1"),
  version: z.string(),
  props:   z.object({
    plans: z.array(z.object({
      name:  z.string(),
      price: z.number(),
    })),
  }),
}));
```

## API

| Fonksiyon | Açıklama |
|---|---|
| `validate(json)` | JSON kontratı doğrular, `ValidationResult` döner |
| `createWorkerHandler()` | CF Worker fetch handler üretir |
| `registerOrgan(type, schema)` | Yeni organ tipi kaydeder |

## Build

```bash
npm run build   # dist/ klasörü oluşur
npm test        # Jest testlerini çalıştırır
```
