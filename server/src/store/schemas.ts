/**
 * Single source of truth for store data shapes.
 * Imported by the API (validation) and the React app (`@schemas`) so the admin
 * panel and the server always agree on what a valid product is.
 */
import { z } from 'zod';

// ---------- vocabularies (stored as keys, shown via LABELS) ----------
export const PRODUCT_TYPES = ['chandelier', 'pendant', 'wall', 'ceiling', 'table', 'floor', 'lit_decor', 'decor', 'vase'] as const;
export const MATERIALS = ['marble', 'spanish_marble', 'stone', 'alabaster', 'quartz', 'crystal', 'glass', 'blown_glass', 'brass', 'steel', 'stainless_steel', 'ceramic', 'leather', 'horsehair', 'fabric', 'wood', 'swarovski'] as const;
export const COLORS = ['white', 'beige', 'grey', 'black', 'green', 'purple', 'yellow', 'gold', 'clear', 'amber', 'honey', 'coffee', 'pink', 'tea', 'multi'] as const;
export const FINISHES = ['aged_brass', 'polished_brass', 'brushed_brass', 'gold', 'matte_black', 'chrome', 'silver', 'none'] as const;
export const BULBS = ['E27', 'E14', 'G9', 'GU10', 'LED', 'other'] as const;
export const STOCK_MODES = ['manual', 'qoyod', 'on_order'] as const;
export const ROLES = ['owner', 'manager', 'operations'] as const;

export type ProductType = (typeof PRODUCT_TYPES)[number];
export type Material = (typeof MATERIALS)[number];
export type Color = (typeof COLORS)[number];
export type Finish = (typeof FINISHES)[number];
export type Bulb = (typeof BULBS)[number];
export type StockMode = (typeof STOCK_MODES)[number];
export type Role = (typeof ROLES)[number];

type Bi = { en: string; ar: string };
export const LABELS: {
  type: Record<ProductType, Bi>;
  material: Record<Material, Bi>;
  color: Record<Color, Bi & { hex: string }>;
  finish: Record<Finish, Bi & { hex: string }>;
  bulb: Record<Bulb, Bi>;
} = {
  type: {
    chandelier: { en: 'Chandeliers', ar: 'ثريات' },
    pendant: { en: 'Pendants', ar: 'مصابيح معلّقة' },
    wall: { en: 'Wall lights', ar: 'مصابيح جدارية' },
    ceiling: { en: 'Ceiling lights', ar: 'مصابيح سقفية' },
    table: { en: 'Table lamps', ar: 'مصابيح طاولة' },
    floor: { en: 'Floor lamps', ar: 'مصابيح أرضية' },
    lit_decor: { en: 'Lit decor', ar: 'ديكور مضيء' },
    decor: { en: 'Décor objects', ar: 'قطع ديكور' },
    vase: { en: 'Vases', ar: 'مزهريات' },
  },
  material: {
    marble: { en: 'Natural marble', ar: 'رخام طبيعي' },
    spanish_marble: { en: 'Spanish marble', ar: 'رخام إسباني' },
    stone: { en: 'Natural stone', ar: 'حجر طبيعي' },
    alabaster: { en: 'Alabaster', ar: 'ألباستر' },
    quartz: { en: 'Quartz', ar: 'كوارتز' },
    crystal: { en: 'Crystal', ar: 'كريستال' },
    glass: { en: 'Glass', ar: 'زجاج' },
    blown_glass: { en: 'Blown glass', ar: 'زجاج منفوخ' },
    brass: { en: 'Brass', ar: 'نحاس' },
    steel: { en: 'Steel', ar: 'حديد' },
    stainless_steel: { en: 'Stainless steel', ar: 'فولاذ مقاوم للصدأ' },
    ceramic: { en: 'Ceramic', ar: 'سيراميك' },
    leather: { en: 'Leather', ar: 'جلد' },
    horsehair: { en: 'Natural horsehair', ar: 'شعر حصان طبيعي' },
    fabric: { en: 'Fabric', ar: 'قماش' },
    wood: { en: 'Wood', ar: 'خشب' },
    swarovski: { en: 'Swarovski crystal', ar: 'كريستال سواروفسكي' },
  },
  color: {
    white: { en: 'White', ar: 'أبيض', hex: '#efe9df' },
    beige: { en: 'Beige', ar: 'بيج', hex: '#d8c3a0' },
    grey: { en: 'Grey', ar: 'رمادي', hex: '#8f8a84' },
    black: { en: 'Black', ar: 'أسود', hex: '#1d1a17' },
    green: { en: 'Green', ar: 'أخضر', hex: '#3f5b45' },
    purple: { en: 'Purple', ar: 'بنفسجي', hex: '#5d3f6a' },
    yellow: { en: 'Yellow gradient', ar: 'أصفر متدرج', hex: '#d9b05b' },
    gold: { en: 'Gold', ar: 'ذهبي', hex: '#c9a55a' },
    clear: { en: 'Clear', ar: 'شفاف', hex: '#cfd6d6' },
    amber: { en: 'Amber', ar: 'كهرماني', hex: '#b9752f' },
    honey: { en: 'Honey', ar: 'عسلي', hex: '#c8913a' },
    coffee: { en: 'Coffee', ar: 'قهوة', hex: '#6b4a32' },
    pink: { en: 'Pink', ar: 'وردي', hex: '#c98a9a' },
    tea: { en: 'Tea', ar: 'شاي', hex: '#a8642e' },
    multi: { en: 'Multicolor', ar: 'متعدد الألوان', hex: 'conic-gradient(#c9a55a,#3f5b45,#5d3f6a,#c9a55a)' },
  },
  finish: {
    aged_brass: { en: 'Aged brass', ar: 'نحاس معتّق', hex: '#9a7340' },
    polished_brass: { en: 'Polished brass', ar: 'نحاس لامع', hex: '#d4af5f' },
    brushed_brass: { en: 'Brushed brass', ar: 'نحاس مطفي', hex: '#b8975a' },
    gold: { en: 'Gold', ar: 'ذهبي', hex: '#c9a55a' },
    matte_black: { en: 'Matte black', ar: 'أسود مطفي', hex: '#2a2622' },
    chrome: { en: 'Chrome', ar: 'كروم', hex: '#c4c7c9' },
    silver: { en: 'Silver', ar: 'فضي', hex: '#b9bcbf' },
    none: { en: '—', ar: '—', hex: 'transparent' },
  },
  bulb: {
    E27: { en: 'E27', ar: 'E27' },
    E14: { en: 'E14', ar: 'E14' },
    G9: { en: 'G9', ar: 'G9' },
    GU10: { en: 'GU10', ar: 'GU10' },
    LED: { en: 'Integrated LED', ar: 'LED مدمج' },
    other: { en: 'Other', ar: 'أخرى' },
  },
};

// ---------- permissions ----------
export const PERMISSIONS = {
  owner: ['products:read', 'products:write', 'prices:write', 'discounts:write', 'users:manage', 'audit:read'],
  manager: ['products:read', 'products:write', 'prices:write', 'discounts:write', 'audit:read'],
  operations: ['products:read'],
} as const satisfies Record<Role, readonly string[]>;
export type Permission = (typeof PERMISSIONS)[Role][number];
export const can = (role: Role, perm: Permission) => (PERMISSIONS[role] as readonly string[]).includes(perm);

// ---------- input schemas ----------
const biText = (max: number, required = true) =>
  z.object({
    en: required ? z.string().trim().min(1).max(max) : z.string().trim().max(max).default(''),
    ar: required ? z.string().trim().min(1).max(max) : z.string().trim().max(max).default(''),
  });
const optNum = z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.number().nonnegative().optional());
/** Qoyod item numbers are kept exactly as written there (they may contain spaces, *, parentheses). */
const sku = z.string().min(2).max(80).refine((v) => v.trim().length >= 2 && !/[\u0600-\u06FF]/.test(v), 'item number as in Qoyod, no Arabic words');

export const VariantInput = z.object({
  sku,
  name: biText(60, false).default({ en: '', ar: '' }),
  color: z.enum(COLORS).optional(),
  finish: z.enum(FINISHES).optional(),
  price: z.coerce.number().nonnegative().max(1_000_000), // 0 = price not set yet (shown as «price on request»)
  compareAtPrice: optNum,
  stock: optNum,
  images: z.array(z.string()).default([]),
  dims: z
    .object({ height: z.union([z.literal('adjustable'), optNum]), width: optNum, shade: optNum, canopy: optNum, projection: optNum, cable: optNum, weight: optNum })
    .default({}),
  bulb: z
    .object({
      type: z.enum(BULBS).optional(),
      included: z.boolean().optional(),
      count: optNum,
      watt: optNum,
      colorTemp: z.union([z.coerce.number().int().positive(), z.literal('tunable')]).optional(),
      voltage: z.string().max(20).optional(),
      dimmable: z.boolean().optional(),
    })
    .default({}),
});

export const ProductInput = z
  .object({
    sku,
    slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/, 'lowercase letters, numbers and dashes'),
    name: biText(120),
    description: biText(2000, false).default({ en: '', ar: '' }),
    type: z.enum(PRODUCT_TYPES),
    materials: z.array(z.enum(MATERIALS)).max(5).default([]),
    images: z.array(z.string()).default([]),
    published: z.boolean().default(false),
    featured: z.boolean().default(false),
    stockMode: z.enum(STOCK_MODES).default('manual'),
    needsInstallation: z.boolean().default(true),
    variants: z.array(VariantInput).min(1, 'at least one variant'),
  })
  .superRefine((p, ctx) => {
    const seen = new Set<string>();
    p.variants.forEach((v, i) => {
      if (seen.has(v.sku)) ctx.addIssue({ code: 'custom', path: ['variants', i, 'sku'], message: 'duplicate variant SKU' });
      seen.add(v.sku);
    });
  });
export type ProductInput = z.infer<typeof ProductInput>;
export type VariantInput = z.infer<typeof VariantInput>;

export const DiscountInput = z
  .object({
    name: z.string().trim().min(1).max(80),
    code: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/).optional()),
    kind: z.enum(['percent', 'fixed']),
    value: z.coerce.number().positive(),
    scope: z.enum(['all', 'type', 'product']),
    targets: z.array(z.string()).default([]),
    startsAt: z.coerce.date().optional(),
    endsAt: z.coerce.date().optional(),
    usageLimit: optNum,
    active: z.boolean().default(true),
  })
  .refine((d) => d.kind !== 'percent' || d.value <= 90, { path: ['value'], message: 'max 90%' })
  .refine((d) => d.scope === 'all' || d.targets.length > 0, { path: ['targets'], message: 'pick at least one' })
  .refine((d) => !d.startsAt || !d.endsAt || d.endsAt > d.startsAt, { path: ['endsAt'], message: 'must be after start' });
export type DiscountInput = z.infer<typeof DiscountInput>;

export const LoginInput = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(8).max(200) });
export const AdminUserInput = z.object({
  email: z.string().trim().toLowerCase().email(),
  name: z.string().trim().min(1).max(80),
  role: z.enum(ROLES),
  password: z.string().min(10).max(200),
});

// ---------- API response shapes ----------
export interface ProductCard {
  slug: string;
  sku: string;
  name: Bi;
  type: ProductType;
  materials: Material[];
  image?: string;
  priceFrom: number;
  compareAt?: number;
  colors: Color[];
  availability: 'in_stock' | 'on_order' | 'sold_out';
  isNew: boolean;
}
export interface Facets {
  types: Record<string, number>;
  materials: Record<string, number>;
  colors: Record<string, number>;
  finishes: Record<string, number>;
  total: number;
}
export interface AdminMe {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: readonly string[];
}
