import { z } from "zod";

// ─── Zod Şemaları (gerçek tip tanımları) ─────────────────────────────────────

const ThemeSchema = z.enum(["dark_gradient", "light_clean", "brand_color"]);
const StaleStrategySchema = z.enum(["serve_stale", "show_fallback"]);

const EdgeSlotBaseSchema = z.object({
  source:   z.string().min(1),
  fallback: z.string().optional(),
});

const EdgeSlotPriceSchema = EdgeSlotBaseSchema.extend({
  ttl_seconds:    z.number().int().min(30).max(86400),
  stale_strategy: StaleStrategySchema,
});

const Hero_v1_Schema = z.object({
  type:    z.literal("Hero_v1"),
  version: z.string().regex(/^1\.1\.\d+$/, "Beklenen sürüm: 1.1.x"),

  props: z.object({
    title:       z.string().min(1).max(80),
    description: z.string().min(1).max(300),
    cta_label:   z.string().min(1).max(40),
    cta_url:     z.string().startsWith("/", "Göreceli yol olmalı"),
    image_url:   z.string().url().optional(),
    theme:       ThemeSchema,
  }),

  edge_slots: z.object({
    greeting:   EdgeSlotBaseSchema,
    live_price: EdgeSlotPriceSchema,
  }),

  theme_strict:   z.boolean().default(false),
  theme_fallback: z.string().default("dark_gradient"),
});

// ─── Tip çıkarımları (dışa aktarılır) ────────────────────────────────────────

export type Hero_v1Contract   = z.infer<typeof Hero_v1_Schema>;
export type ValidationResult  = {
  valid:    boolean;
  organ:    string;
  version:  string;
  summary:  string;
  errors:   Array<{ field: string; message: string }>;
  warnings: Array<{ field: string; message: string }>;
};

// ─── Organ kaydı ─────────────────────────────────────────────────────────────

const ORGAN_REGISTRY = {
  Hero_v1: Hero_v1_Schema,
} as const;

export type OrganType = keyof typeof ORGAN_REGISTRY;

// ─── Ana validate fonksiyonu ──────────────────────────────────────────────────

export function validate(json: unknown): ValidationResult {
  const warnings: ValidationResult["errors"] = [];

  // Organ tipi belirleme
  if (typeof json !== "object" || json === null || !("type" in json)) {
    return {
      valid:   false,
      organ:   "unknown",
      version: "?",
      summary: "Geçersiz JSON yapısı — 'type' alanı bulunamadı.",
      errors:  [{ field: "root", message: "'type' alanı zorunlu." }],
      warnings: [],
    };
  }

  const organType = (json as Record<string, unknown>).type as string;
  const schema = ORGAN_REGISTRY[organType as OrganType];

  // Bilinmeyen organ — uyarı ver ama bloklama
  if (!schema) {
    warnings.push({
      field:   "type",
      message: `'${organType}' AIUX sözlüğünde tanımlı değil. Yeni bir organ mı?`,
    });

    // Bilinmeyen organ için temel kontrol
    const base = z.object({
      type:    z.string(),
      version: z.string(),
      props:   z.record(z.unknown()),
    }).safeParse(json);

    if (!base.success) {
      return {
        valid:    false,
        organ:    organType,
        version:  "?",
        summary:  "Bilinmeyen organ — temel yapı da geçersiz.",
        errors:   base.error.issues.map(i => ({
          field:   i.path.join("."),
          message: i.message,
        })),
        warnings,
      };
    }

    return {
      valid:    true,
      organ:    organType,
      version:  String((json as Record<string, unknown>).version ?? "?"),
      summary:  `Bilinmeyen organ kabul edildi — ${warnings.length} uyarı.`,
      errors:   [],
      warnings,
    };
  }

  // Bilinen organ — tam Zod doğrulaması
  const result = schema.safeParse(json);

  if (result.success) {
    const data = result.data;

    // Zod'un yakalamadığı iş kuralları (soft warnings)
    if (!data.edge_slots.greeting.fallback) {
      warnings.push({ field: "edge_slots.greeting.fallback", message: "Fallback eksik — UI boş görünebilir." });
    }
    if (!data.edge_slots.live_price.fallback) {
      warnings.push({ field: "edge_slots.live_price.fallback", message: "Fiyat fallback'i eksik." });
    }

    return {
      valid:    true,
      organ:    data.type,
      version:  data.version,
      summary:  `Kontrat geçerli — ${warnings.length} uyarı.`,
      errors:   [],
      warnings,
    };
  }

  // Zod hataları
  const errors = result.error.issues.map(issue => ({
    field:   issue.path.join(".") || "root",
    message: issue.message,
  }));

  return {
    valid:    false,
    organ:    organType,
    version:  String((json as Record<string, unknown>).version ?? "?"),
    summary:  `${errors.length} hata, ${warnings.length} uyarı. Build durduruldu.`,
    errors,
    warnings,
  };
}

// ─── Cloudflare Worker fetch handler (isteğe bağlı) ──────────────────────────

export function createWorkerHandler() {
  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);

      if (request.method === "GET" && url.pathname === "/") {
        return Response.json({
          service:        "@snappost/snap-validator",
          version:        "1.1.0",
          supportedOrgans: Object.keys(ORGAN_REGISTRY),
        });
      }

      if (request.method === "POST" && url.pathname === "/validate") {
        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Geçersiz JSON body." }, { status: 400 });
        }
        const result = validate(body);
        return Response.json(result, { status: result.valid ? 200 : 422 });
      }

      return Response.json({ error: "Bulunamadı." }, { status: 404 });
    },
  };
}

// ─── Yeni organ kaydetme (genişletilebilirlik) ────────────────────────────────

export function registerOrgan(type: string, schema: z.ZodTypeAny) {
  (ORGAN_REGISTRY as Record<string, z.ZodTypeAny>)[type] = schema;
}

export { ThemeSchema, EdgeSlotPriceSchema, Hero_v1_Schema };
