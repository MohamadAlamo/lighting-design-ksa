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
export const ROLES = ['owner', 'general_manager', 'manager', 'data_entry', 'supervisor', 'operations', 'accountant'] as const;
export const PRICE_SOURCES = ['manual', 'qoyod'] as const;
export const REVIEW_STATUSES = ['pending', 'rejected'] as const;
/** pending → (branch manager) manager_ok → (Anas or the owner) approved; either step can reject. */
export const OVERTIME_STATUSES = ['pending', 'manager_ok', 'approved', 'rejected'] as const;
export const ORDER_STATUSES = ['new', 'confirmed', 'preparing', 'out_for_delivery', 'ready_for_pickup', 'completed', 'cancelled'] as const;
export const FULFILMENT = ['delivery', 'pickup'] as const;
/** The three showrooms customers can collect from. Keys are stored on orders and match the branch cards (/cards/branch/<key>/). */
export const SHOWROOMS = {
  'khobar-north': {
    name: { en: 'Lighting Design — Main showroom, Al Khobar', ar: 'لايتنق ديزاين — المعرض الرئيسي، الخبر' },
    address: { en: 'King Khalid Street, Intersection 16, Ash Shamaliyah, Al Khobar', ar: 'شارع الملك خالد، تقاطع 16، حي الشمالية، الخبر' },
    directions: 'https://www.google.com/maps/dir/?api=1&destination=King%20Khalid%20Street%2C%20Ash%20Shamaliyah%2C%20Al%20Khobar%2C%20Saudi%20Arabia',
  },
  'khobar-gate': {
    name: { en: 'Lighting Design + Al Bandariyah, Al Khobar', ar: 'لايتنق ديزاين + البندرية، الخبر' },
    address: { en: 'King Faisal Ibn Abd Al Aziz Road, Al Bandariyah, Al Khobar 31952', ar: 'طريق الملك فيصل بن عبدالعزيز، حي البندرية، الخبر 31952' },
    directions: 'https://www.google.com/maps/dir/?api=1&destination=King%20Faisal%20Ibn%20Abd%20Al%20Aziz%2C%20Al%20Bandariyah%2C%20Al%20Khobar%2031952%2C%20Saudi%20Arabia',
  },
  riyadh: {
    name: { en: 'Lighting Design + Riyadh', ar: 'لايتنق ديزاين + الرياض' },
    address: { en: 'Al Takhassusi Street, Riyadh', ar: 'شارع التخصصي، الرياض' },
    directions: 'https://maps.app.goo.gl/t5qVH1Ysrp1WDvD39',
  },
} as const;
export type ShowroomKey = keyof typeof SHOWROOMS;

/**
 * Cities the company van delivers to, and the showroom that serves each one.
 * Any other city can still order: delivery is then "by arrangement" (shipping agreed with the customer).
 */
export const DELIVERY_CITIES = {
  khobar: { name: { en: 'Al Khobar', ar: 'الخبر' }, showroom: 'khobar-north' },
  dammam: { name: { en: 'Dammam', ar: 'الدمام' }, showroom: 'khobar-north' },
  dhahran: { name: { en: 'Dhahran', ar: 'الظهران' }, showroom: 'khobar-north' },
  riyadh: { name: { en: 'Riyadh', ar: 'الرياض' }, showroom: 'riyadh' },
} as const satisfies Record<string, { name: { en: string; ar: string }; showroom: ShowroomKey }>;
export type CityKey = keyof typeof DELIVERY_CITIES;
export const CITY_KEYS = [...(Object.keys(DELIVERY_CITIES) as CityKey[]), 'other'] as const;
export type DeliveryArea = 'local' | 'arranged';
export const VAT_RATE = 0.15;

export type ProductType = (typeof PRODUCT_TYPES)[number];
export type Material = (typeof MATERIALS)[number];
export type Color = (typeof COLORS)[number];
export type Finish = (typeof FINISHES)[number];
export type Bulb = (typeof BULBS)[number];
export type StockMode = (typeof STOCK_MODES)[number];
export type Role = (typeof ROLES)[number];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfilment = (typeof FULFILMENT)[number];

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
  // the owner and the general manager publish products and approve product changes; only the owner manages the team
  owner: ['products:read', 'products:write', 'products:publish', 'prices:write', 'discounts:write', 'orders:read', 'orders:write', 'dashboard:read', 'overtime:submit', 'overtime:approve', 'overtime:read', 'users:manage', 'audit:read', 'designs:manage', 'site:manage'],
  general_manager: ['products:read', 'products:write', 'products:publish', 'prices:write', 'discounts:write', 'orders:read', 'orders:write', 'dashboard:read', 'overtime:submit', 'overtime:approve', 'overtime:read', 'audit:read', 'site:manage'],
  // the store manager runs the shop and the website's sections: no overtime and no activity log
  manager: ['products:read', 'products:write', 'prices:write', 'discounts:write', 'orders:read', 'orders:write', 'dashboard:read', 'site:manage'],
  data_entry: ['products:read', 'products:write', 'prices:write'],
  supervisor: ['overtime:submit'],
  operations: ['products:read', 'orders:read', 'orders:write', 'overtime:submit'],
  // sees every approved hour, exports the month and marks it paid; cannot log or approve
  accountant: ['overtime:read', 'overtime:pay'],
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
    priceSource: z.enum(PRICE_SOURCES).default('manual'),
    needsInstallation: z.boolean().default(true),
    /** Optional extras the customer can tick on the product page; price is added per piece (SAR incl. VAT). */
    addons: z
      .object({
        bulbs: z.object({ enabled: z.boolean().default(false), price: z.coerce.number().nonnegative().max(100_000).default(0) }).default({}),
        dimmer: z.object({ enabled: z.boolean().default(false), price: z.coerce.number().nonnegative().max(100_000).default(0) }).default({}),
      })
      .default({}),
    /** Sale on this piece: a percentage off every size and colour, optionally until a date. 0 = no sale. */
    discount: z
      .object({
        percent: z.preprocess((v) => (v === '' || v === null || v === undefined ? 0 : v), z.coerce.number().int().min(0).max(90)),
        endsAt: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.date().optional()),
      })
      .default({ percent: 0 }),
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

/** A discount code the customer types at checkout: a percentage off the order, optionally until a date. */
export const DiscountInput = z.object({
  name: z.string().trim().min(1).max(80),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,24}$/),
  value: z.coerce.number().int().min(1).max(90),
  endsAt: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.coerce.date().optional()),
  active: z.boolean().default(true),
});
export type DiscountInput = z.infer<typeof DiscountInput>;


// ---------- cart & checkout ----------
export const CartLineInput = z.object({
  sku: z.string().min(1).max(80),
  qty: z.coerce.number().int().min(1).max(50),
  bulbs: z.boolean().optional(),
  dimmer: z.boolean().optional(),
});
export const QuoteInput = z.object({
  lines: z.array(CartLineInput).max(40).default([]),
  code: z.preprocess((v) => (v === '' || v === null ? undefined : v), z.string().trim().toUpperCase().max(24).optional()),
});
/** Saudi mobile: 05XXXXXXXX, 5XXXXXXXX, +9665XXXXXXXX or 009665XXXXXXXX → stored as +9665XXXXXXXX. */
export const saPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
  .refine((v) => /^(?:\+966|00966|966|0)?5\d{8}$/.test(v), 'phone')
  .transform((v) => `+966${v.slice(-9)}`);
/** Team members sign in with their mobile number (the same way workers do). */
export const LoginInput = z.object({ phone: saPhone, password: z.string().min(8).max(200) });
export const CheckoutInput = QuoteInput.extend({
  lines: z.array(CartLineInput).min(1).max(40),
  customer: z.object({
    name: z.string().trim().min(2).max(80),
    phone: saPhone,
    email: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().toLowerCase().email().max(120).optional()),
  }),
  fulfilment: z.enum(FULFILMENT),
  showroom: z.enum(Object.keys(SHOWROOMS) as [ShowroomKey, ...ShowroomKey[]]).optional(),
  address: z
    .object({
      cityKey: z.enum(CITY_KEYS as unknown as [string, ...string[]]).optional(),
      city: z.string().trim().max(60).default(''), // only typed by the customer when cityKey = other
      district: z.string().trim().max(80).default(''),
      street: z.string().trim().max(120).default(''),
      building: z.string().trim().max(20).default(''),
      shortAddress: z.preprocess((v) => (typeof v === 'string' ? v.replace(/\s/g, '').toUpperCase() : v), z.string().max(8).default('')),
      mapUrl: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().url().max(500).optional()),
    })
    .default({}),
  installation: z.boolean().default(false),
  notes: z.string().trim().max(1000).default(''),
  lang: z.enum(['en', 'ar']).default('en'),
  agree: z.literal(true, { errorMap: () => ({ message: 'agree' }) }),
}).superRefine((c, ctx) => {
  if (c.fulfilment === 'pickup' && !c.showroom) ctx.addIssue({ code: 'custom', path: ['showroom'], message: 'required' });
  if (c.fulfilment === 'delivery') {
    if (!c.address.cityKey) ctx.addIssue({ code: 'custom', path: ['address', 'cityKey'], message: 'required' });
    if (c.address.cityKey === 'other' && !c.address.city) ctx.addIssue({ code: 'custom', path: ['address', 'city'], message: 'required' });
    for (const k of ['district', 'street'] as const)
      if (!c.address[k]) ctx.addIssue({ code: 'custom', path: ['address', k], message: 'required' });
    if (!c.address.shortAddress && !c.address.mapUrl)
      ctx.addIssue({ code: 'custom', path: ['address', 'location'], message: 'short address or map location required' });
    if (c.address.shortAddress && !/^[A-Z]{4}\d{4}$/.test(c.address.shortAddress))
      ctx.addIssue({ code: 'custom', path: ['address', 'shortAddress'], message: 'shortAddress' });
  }
});
export type CheckoutInput = z.infer<typeof CheckoutInput>;
export const OtpRequestInput = z.object({ phone: saPhone });
export const OtpVerifyInput = z.object({ phone: saPhone, code: z.string().trim().regex(/^\d{4,6}$/, 'code') });
export const ProfileInput = z.object({
  name: z.string().trim().max(80).default(''),
  email: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().toLowerCase().email().max(120).optional()),
});
export interface CustomerMe {
  phone: string;
  name: string;
  email: string;
}
export const OrderStatusInput = z.object({ status: z.enum(ORDER_STATUSES), note: z.string().trim().max(500).default('') });

export interface QuoteLine {
  /** sku plus chosen extras, e.g. "B6302|bulbs|dimmer" — one cart line per combination */
  key: string;
  sku: string;
  bulbs?: boolean;
  dimmer?: boolean;
  /** extras per piece, already included in unitPrice */
  addonsPrice?: number;
  slug: string;
  name: Bi;
  variant: Bi;
  color?: Color;
  finish?: Finish;
  image?: string;
  unitPrice: number;
  /** the price per piece before the product's sale (shown crossed out) */
  wasUnitPrice?: number;
  /** the product's sale, in percent */
  discountPct?: number;
  qty: number;
  lineTotal: number;
  needsInstallation: boolean;
  /** null = fine; otherwise why it cannot be ordered as is */
  issue: null | 'unavailable' | 'no_price' | 'not_enough';
  maxQty?: number;
}
export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  discountLabel?: string;
  code?: string;
  codeStatus?: 'applied' | 'invalid' | 'not_applicable';
  total: number;
  vat: number; // VAT included in total
  needsInstallation: boolean;
  ok: boolean;
}
export interface OrderView {
  number: string;
  status: OrderStatus;
  createdAt: string;
  customer: { name: string; phone: string; email?: string };
  fulfilment: Fulfilment;
  showroom?: ShowroomKey;
  address?: { cityKey?: string; city: string; district: string; street: string; building: string; shortAddress: string; mapUrl?: string };
  deliveryArea?: DeliveryArea;
  servedBy?: ShowroomKey;
  installation: boolean;
  notes: string;
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  discountLabel?: string;
  code?: string;
  total: number;
  vat: number;
  payment: { status: 'pending' | 'paid' | 'refunded'; method: string };
  history?: { status: OrderStatus; at: string; by?: string; note?: string }[];
}

// ---------- API response shapes ----------
export interface ProductCard {
  slug: string;
  sku: string;
  name: Bi;
  type: ProductType;
  materials: Material[];
  image?: string;
  priceFrom: number; // after the sale, if any
  compareAt?: number; // the price before the sale
  discountPct?: number;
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
// ---------- overtime ----------
/** Working-hour patterns. Installation crews: one block with lunch inside it. Showroom and warehouse: a split day. */
export const SHIFT_TYPES = ['installation', 'split'] as const;
export type ShiftType = (typeof SHIFT_TYPES)[number];
/** Where the hours were worked: the company's branches (the same keys as the showrooms). */
export const BRANCH_KEYS = Object.keys(SHOWROOMS) as [ShowroomKey, ...ShowroomKey[]];
/** Where the hours were worked: a city, or another place typed in. */
export const WORK_PLACES = ['khobar', 'dammam', 'riyadh', 'other'] as const;
export type WorkPlace = (typeof WORK_PLACES)[number];
export const WORK_PLACE_NAMES: Record<WorkPlace, { en: string; ar: string }> = {
  khobar: { en: 'Al Khobar', ar: 'الخبر' },
  dammam: { en: 'Dammam', ar: 'الدمام' },
  riyadh: { en: 'Riyadh', ar: 'الرياض' },
  other: { en: 'Other', ar: 'أخرى' },
};
/** The city a branch is in, used as the default place of work. */
export const BRANCH_CITY: Record<ShowroomKey, WorkPlace> = { 'khobar-north': 'khobar', 'khobar-gate': 'khobar', riyadh: 'riyadh' };
/** Short branch names for staff screens (the showroom names above are for customers). */
export const BRANCH_NAMES: Record<ShowroomKey, { en: string; ar: string }> = {
  'khobar-north': { en: 'Al Khobar North', ar: 'الخبر الشمالية' },
  'khobar-gate': { en: 'Al Bandariyah', ar: 'البندرية' },
  riyadh: { en: 'Riyadh', ar: 'الرياض' },
};

/** Where a team member (admin panel account) is based: a branch, or an installation team that works on site. */
export const STAFF_PLACE_KEYS = [...BRANCH_KEYS, 'install-khobar', 'install-riyadh'] as const;
export type StaffPlace = (typeof STAFF_PLACE_KEYS)[number];
export const STAFF_PLACE_NAMES: Record<StaffPlace, { en: string; ar: string }> = {
  ...BRANCH_NAMES,
  'install-khobar': { en: 'Installation team – Khobar', ar: 'فريق تركيب – الخبر' },
  'install-riyadh': { en: 'Installation team – Riyadh', ar: 'فريق تركيب – الرياض' },
};

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time');
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date');
const shiftWindow = z.tuple([hhmm, hhmm]).refine(([a, b]) => a < b, 'window');
export const ShiftSettingsInput = z.object({
  shifts: z.object({
    installation: z.array(shiftWindow).min(1).max(3),
    split: z.array(shiftWindow).min(1).max(3),
  }),
  /** Days off every week, 0 = Sunday … 5 = Friday. Every hour worked on them is overtime. */
  weekend: z.array(z.number().int().min(0).max(6)).max(3),
  /** Public holidays: every hour worked on them is overtime too. */
  holidays: z.array(z.object({ date: isoDay, name: z.string().trim().max(60).default('') })).max(60),
});
export type ShiftSettings = z.infer<typeof ShiftSettingsInput>;
export const DEFAULT_SHIFT_SETTINGS: ShiftSettings = {
  shifts: { installation: [['09:00', '19:00']], split: [['09:00', '12:00'], ['16:00', '22:00']] },
  weekend: [5],
  holidays: [],
};

/** "HH:mm" → minutes after midnight. */
export const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export interface OvertimeSplit {
  worked: number; // every minute between from and to
  overtime: number; // the minutes paid as overtime
  before: number; // before the working day starts
  after: number; // after it ends (including past midnight)
  gap: number; // inside a break of a split day
  offDay: boolean; // weekend or public holiday: everything is overtime
}

/**
 * How much of a stretch of work is overtime. Everything outside the worker's normal hours is overtime;
 * on a day off it all is. An end earlier than the start means the work ran past midnight.
 */
export function splitOvertime(from: string, to: string, windows: readonly (readonly [string, string])[], offDay: boolean): OvertimeSplit {
  const f = toMinutes(from);
  let t = toMinutes(to);
  if (t <= f) t += 24 * 60;
  const worked = t - f;
  if (offDay || !windows.length) return { worked, overtime: worked, before: 0, after: 0, gap: 0, offDay };
  const ws = windows.map(([a, b]) => [toMinutes(a), toMinutes(b)] as const).sort((x, y) => x[0] - y[0]);
  const inside = ws.reduce((sum, [a, b]) => sum + Math.max(0, Math.min(t, b) - Math.max(f, a)), 0);
  const before = Math.max(0, Math.min(t, ws[0][0]) - f);
  const after = Math.max(0, t - Math.max(f, ws[ws.length - 1][1]));
  const overtime = worked - inside;
  return { worked, overtime, before, after, gap: overtime - before - after, offDay: false };
}

/** The weekday of a calendar date (0 = Sunday), independent of the server's time zone. */
export const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export function dayOff(date: string, s: Pick<ShiftSettings, 'weekend' | 'holidays'>): { off: boolean; holiday?: string } {
  const h = s.holidays.find((x) => x.date === date);
  if (h) return { off: true, holiday: h.name || date };
  return { off: s.weekend.includes(weekdayOf(date)) };
}

/** Do two logged stretches of work overlap? Each is a date plus from/to (to earlier than from = next day). */
export function stretchesOverlap(a: { date: string; from: string; to: string }, b: { date: string; from: string; to: string }) {
  const span = (x: typeof a) => {
    const day = Math.round(Date.parse(`${x.date}T00:00:00Z`) / 864e5) * 1440;
    const f = day + toMinutes(x.from);
    let t = day + toMinutes(x.to);
    if (t <= f) t += 1440;
    return [f, t] as const;
  };
  const [af, at] = span(a);
  const [bf, bt] = span(b);
  return af < bt && bf < at;
}

export const WorkerInput = z.object({
  name: z.string().trim().min(2).max(80), // short name, used on buttons
  fullName: z.string().trim().max(120).default(''), // full name as on the iqama
  employeeNo: z.string().trim().max(30).default(''), // iqama number
  managerId: z.string().max(40), // the supervisor who logs this worker's overtime
  shift: z.enum(SHIFT_TYPES).default('installation'),
  branch: z.enum(BRANCH_KEYS),
  active: z.boolean().default(true),
  /** Worker sign-in (to see their own overtime): mobile number + a password set by the owner. */
  phone: z.preprocess((v) => (v === '' || v === null ? undefined : v), saPhone.optional()),
  password: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(6).max(100).optional()), // empty = keep the current one
});
/** Changing your own password: the current one, then the new one. */
export const ChangePasswordInput = z.object({ current: z.string().min(1).max(200), next: z.string().min(10).max(200) });
export const WorkerChangePasswordInput = z.object({ current: z.string().min(1).max(100), next: z.string().min(6).max(100) });
export const WorkerLoginInput = z.object({ phone: saPhone, password: z.string().min(1).max(100) });
export const OvertimeInput = z.object({
  workerIds: z.array(z.string().max(40)).min(1).max(50),
  date: isoDay,
  from: hhmm, // when the work actually started…
  to: hhmm, // …and ended: the overtime is worked out from the worker's normal hours
  place: z.enum(WORK_PLACES),
  placeOther: z.string().trim().max(80).default(''), // typed in when place is "other"
  note: z.string().trim().max(300).default(''),
}).refine((x) => x.place !== 'other' || x.placeOther.length >= 2, { path: ['placeOther'], message: 'required' });
export const OvertimeReviewInput = z.object({
  ids: z.array(z.string().max(40)).min(1).max(200),
  status: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(300).default(''),
});
export interface WorkerView {
  id: string; name: string; fullName: string; employeeNo: string; managerId: string; managerName: string; active: boolean; phone?: string; canLogin: boolean;
  shift: ShiftType; branch: ShowroomKey | '';
}
export interface OvertimeView {
  id: string; workerId: string; workerName: string; employeeNo: string; managerId: string; managerName: string;
  date: string; from: string; to: string;
  minutes: number; // overtime minutes
  workedMinutes?: number; before?: number; after?: number; gap?: number; offDay?: boolean; holiday?: string;
  place?: WorkPlace; placeOther?: string; shift?: ShiftType; note: string;
  status: (typeof OVERTIME_STATUSES)[number]; reviewedBy?: string; reviewedAt?: string; reviewNote?: string; createdAt: string;
  branchManagerId?: string; branchManagerName?: string; managerOkBy?: string; managerOkAt?: string;
  paidAt?: string; paidBy?: string; loggedBy?: string; loggedById?: string;
}

// ---------- dashboard ----------
export interface DashboardView {
  today: { orders: number; revenue: number; net: number; vat: number };
  yesterday: { orders: number; revenue: number };
  /** the period on screen: the last 7 or 30 days (by day), 3 months (by week) or this year (by month) */
  period: { key: '7' | '30' | '90' | 'year'; bucket: 'day' | 'week' | 'month'; from: string; orders: number; revenue: number; net: number; vat: number; avg: number };
  /** the same length of time just before it (for this year: last year up to the same day) */
  previous: { orders: number; revenue: number };
  /** one point per day / week / month; prev = the same point in the period before */
  series: { start: string; revenue: number; orders: number; prev: number }[];
  /** orders as they stand right now; completed counts this period only */
  statusNow: { new: number; inProgress: number; ready: number; completed: number };
  topProducts: { sku: string; name: { en: string; ar: string }; qty: number; revenue: number }[];
  byBranch: { key: string; orders: number; revenue: number }[];
  byCity: { city: string; orders: number; revenue: number }[];
  recent: OrderView[];
}

// ---------- monthly report ----------
export interface SalesTotals {
  orders: number; pieces: number;
  revenue: number; net: number; vat: number; avg: number; // revenue = incl. VAT, after discounts
  discount: number;
  paid: number; // incl. VAT, orders marked as paid
  cancelled: number; cancelledValue: number; // not part of the sales above
}
export interface OvertimeTotals { approved: number; waiting: number; paid: number } // hours
export interface MonthReport {
  month: string; // YYYY-MM
  /** the month is still running: the month before is counted up to the same day, so the two compare fairly */
  running: boolean;
  days: number; // days counted (all of the month, or up to today)
  previousMonth: string;
  sales: SalesTotals;
  previous: SalesTotals;
  series: { start: string; revenue: number; orders: number; prev: number }[];
  products: { sku: string; name: { en: string; ar: string }; qty: number; revenue: number }[];
  branches: { key: string; orders: number; revenue: number }[];
  /** city:<key>, pickup:<showroom>, or the name a customer typed */
  places: { key: string; orders: number; revenue: number }[];
  codes: { code: string; orders: number; discount: number }[];
  /** only for people who may see all overtime */
  overtime?: {
    total: OvertimeTotals; previousApproved: number;
    teams: ({ manager: string; workers: number } & OvertimeTotals)[];
    workers: ({ name: string; manager: string } & OvertimeTotals)[];
  };
}

export interface AdminMe {
  id: string;
  phone: string; // the mobile they sign in with
  name: string;
  role: Role;
  permissions: readonly string[];
  /** true after someone else set this person's password: they must choose their own before going on */
  mustChangePassword?: boolean;
}
/** What the owner sees when looking up someone's password. */
export interface PasswordView {
  password: string | null; // null: not available (set before this feature, or no key on the server)
  ownChoice: boolean; // the person has changed it themselves
  changedAt?: string | null;
}

// ---------- team (admin users) ----------
const blankToUndef = (v: unknown) => (v === '' || v === null ? undefined : v);
const blankToNull = (v: unknown) => (v === '' ? null : v);
export const AdminUserInput = z.object({
  name: z.string().trim().min(1).max(80),
  role: z.enum(ROLES),
  password: z.string().min(10).max(200),
  reportsTo: z.preprocess(blankToUndef, z.string().max(40).optional()), // the manager above this person
  phone: saPhone, // the mobile is how they sign in
  branch: z.preprocess(blankToUndef, z.enum(STAFF_PLACE_KEYS).optional()),
});
export type AdminUserInput = z.infer<typeof AdminUserInput>;

/** Edit a team member. Send only what changes; '' clears the branch. A new mobile or password signs that person out everywhere. */
export const AdminUserUpdate = z
  .object({
    name: z.string().trim().min(1).max(80),
    password: z.string().min(10).max(200),
    phone: saPhone,
    branch: z.preprocess(blankToNull, z.union([z.null(), z.enum(STAFF_PLACE_KEYS)])),
    role: z.enum(ROLES),
    active: z.boolean(),
    reportsTo: z.string().max(40),
  })
  .partial();
export type AdminUserUpdate = z.infer<typeof AdminUserUpdate>;

// ---------- client designs (3D pages the owner uploads and sends to a client) ----------
export const DESIGN_LANGS = ['ar', 'en'] as const;
export const MAX_DESIGN_MB = 50;
export const ClientDesignInput = z.object({
  name: z.string().trim().min(2).max(80), // the client sees it above the design
  client: z.string().trim().max(80).default(''), // only the owner sees it
  phone: z.preprocess(blankToUndef, saPhone.optional()),
  lang: z.enum(DESIGN_LANGS).default('ar'), // language of the page around the design
});
export type ClientDesignInput = z.infer<typeof ClientDesignInput>;
export const ClientDesignUpdate = ClientDesignInput.partial().extend({
  phone: z.preprocess(blankToNull, z.union([z.null(), saPhone])).optional(),
  active: z.boolean().optional(),
  site: z.object({ show: z.boolean(), title: z.string().trim().max(60), text: z.string().trim().max(160) }).optional(),
});
/** A design as the owner sees it. */
export interface ClientDesignView {
  id: string; token: string; name: string; client: string; phone: string; lang: 'ar' | 'en'; active: boolean;
  version: number; sizeMb: number; createdAt: string; updatedAt: string;
  views: number; lastViewAt?: string; likedAt?: string;
  photo?: string; // address of the cover photo
  site: { show: boolean; title: string; text: string };
}
/** What the client's page gets: nothing about who the client is. */
export interface SharedDesign { name: string; lang: 'ar' | 'en'; version: number; file: string; sizeMb: number; liked: boolean }
/** A design the owner chose to show on /3d. */
export interface SiteDesign { id: string; title: string; text: string; photo: string; file: string; sizeMb: number }

// ---------- product sale ----------
/** The sale percentage that applies right now (0 when there is none or it has ended). */
export function liveSalePercent(d?: { percent?: number | null; endsAt?: Date | string | null } | null, now = new Date()): number {
  const pct = Math.round(Number(d?.percent ?? 0));
  if (!(pct > 0)) return 0;
  if (d?.endsAt && new Date(d.endsAt).getTime() <= now.getTime()) return 0;
  return Math.min(pct, 90);
}
/** A piece's price after the sale, rounded to the riyal. The shop, the cart and checkout all use this. */
export const salePrice = (price: number, pct: number) => (pct > 0 ? Math.round(price * (1 - pct / 100)) : price);
