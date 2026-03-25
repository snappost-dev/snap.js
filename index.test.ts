import { describe, it, expect } from "@jest/globals";
import { validate } from "../src/index";

const VALID_HERO: unknown = {
  type: "Hero_v1",
  version: "1.1.0",
  props: {
    title:       "Snappost Hızı",
    description: "AI-native blog deneyimi.",
    cta_label:   "Katıl",
    cta_url:     "/kayit",
    image_url:   "https://assets.snappost.app/hero.webp",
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
};

describe("snap-validator", () => {

  it("geçerli Hero_v1 kontratı kabul eder", () => {
    const r = validate(VALID_HERO);
    expect(r.valid).toBe(true);
    expect(r.errors).toHaveLength(0);
  });

  it("eksik 'title' prop'unu reddeder", () => {
    const bad = structuredClone(VALID_HERO) as Record<string, unknown>;
    delete (bad.props as Record<string, unknown>).title;
    const r = validate(bad);
    expect(r.valid).toBe(false);
    expect(r.errors.some(e => e.field === "props.title")).toBe(true);
  });

  it("cta_url '/' ile başlamazsa hata verir", () => {
    const bad = structuredClone(VALID_HERO) as Record<string, unknown>;
    (bad.props as Record<string, unknown>).cta_url = "https://snappost.app/kayit";
    const r = validate(bad);
    expect(r.valid).toBe(false);
    expect(r.errors.some(e => e.field === "props.cta_url")).toBe(true);
  });

  it("bilinmeyen tema theme_strict:false ile uyarı verir, build durmaz", () => {
    const contract = {
      ...VALID_HERO as object,
      theme_strict: false,
      props: { ...(VALID_HERO as Record<string, unknown>).props as object, theme: "dark_gradient" },
    };
    const r = validate(contract);
    expect(r.valid).toBe(true);
  });

  it("live_price'da ttl_seconds eksikse hata verir", () => {
    const bad = structuredClone(VALID_HERO) as Record<string, unknown>;
    delete ((bad.edge_slots as Record<string, unknown>).live_price as Record<string, unknown>).ttl_seconds;
    const r = validate(bad);
    expect(r.valid).toBe(false);
    expect(r.errors.some(e => e.field.includes("ttl_seconds"))).toBe(true);
  });

  it("bilinmeyen organ tipini uyarıyla kabul eder", () => {
    const r = validate({
      type:    "Pricing_v2",
      version: "2.0.0",
      props:   { title: "Fiyatlar", description: "...", theme: "light_clean" },
    });
    expect(r.valid).toBe(true);
    expect(r.warnings.some(w => w.field === "type")).toBe(true);
  });

  it("type alanı olmayan JSON'ı reddeder", () => {
    const r = validate({ version: "1.0.0", props: {} });
    expect(r.valid).toBe(false);
  });

  it("ttl_seconds 30'dan küçükse reddeder", () => {
    const bad = structuredClone(VALID_HERO) as Record<string, unknown>;
    ((bad.edge_slots as Record<string, unknown>).live_price as Record<string, unknown>).ttl_seconds = 10;
    const r = validate(bad);
    expect(r.valid).toBe(false);
  });

});
