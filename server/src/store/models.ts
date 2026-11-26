import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { BULBS, COLORS, FINISHES, MATERIALS, PRODUCT_TYPES, ROLES, STOCK_MODES } from './schemas.js';

const bi = { en: { type: String, default: '' }, ar: { type: String, default: '' } };

// ---------- Product ----------
const VariantSchema = new Schema(
  {
    sku: { type: String, required: true },
    name: bi,
    color: { type: String, enum: COLORS },
    finish: { type: String, enum: FINISHES },
    price: { type: Number, required: true, min: 0 }, // SAR, incl. 15% VAT
    compareAtPrice: Number,
    stock: Number, // only meaningful when stockMode = manual
    images: [String],
    dims: { height: Schema.Types.Mixed, // cm, or 'adjustable' for hanging pieces
      width: Number, shade: Number, canopy: Number, projection: Number, cable: Number, weight: Number },
    bulb: {
      type: { type: String, enum: BULBS },
      included: Boolean,
      count: Number,
      watt: Number,
      colorTemp: Schema.Types.Mixed, // number (K) or 'tunable'
      voltage: String,
      dimmable: Boolean,
    },
  },
  { _id: true },
);

const ProductSchema = new Schema(
  {
    sku: { type: String, required: true, unique: true },
    slug: { type: String, required: true, unique: true },
    name: bi,
    description: bi,
    type: { type: String, enum: PRODUCT_TYPES, required: true, index: true },
    materials: [{ type: String, enum: MATERIALS }],
    images: [String],
    published: { type: Boolean, default: false, index: true },
    featured: { type: Boolean, default: false },
    stockMode: { type: String, enum: STOCK_MODES, default: 'manual' },
    needsInstallation: { type: Boolean, default: true },
    variants: { type: [VariantSchema], validate: [(v: unknown[]) => v.length > 0, 'at least one variant'] },
  },
  { timestamps: true },
);
ProductSchema.index({ 'variants.sku': 1 }, { unique: true, sparse: true });
ProductSchema.index({ 'name.en': 'text', 'name.ar': 'text', sku: 'text' });

export type Product = InferSchemaType<typeof ProductSchema>;
export type ProductDoc = HydratedDocument<Product>;
export const ProductModel = model('Product', ProductSchema);

// ---------- Discount ----------
const DiscountSchema = new Schema(
  {
    name: { type: String, required: true },
    code: { type: String, unique: true, sparse: true }, // empty = automatic discount
    kind: { type: String, enum: ['percent', 'fixed'], required: true },
    value: { type: Number, required: true },
    scope: { type: String, enum: ['all', 'type', 'product'], required: true },
    targets: [String], // product types or product ids
    startsAt: Date,
    endsAt: Date,
    usageLimit: Number,
    used: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const DiscountModel = model('Discount', DiscountSchema);

// ---------- Admin users ----------
const AdminUserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    passwordHash: { type: String, required: true, select: false },
    active: { type: Boolean, default: true },
    lastLoginAt: Date,
  },
  { timestamps: true },
);
export const AdminUserModel = model('AdminUser', AdminUserSchema);

// ---------- Audit log ----------
const AuditSchema = new Schema({
  actor: { id: String, name: String, role: String },
  action: { type: String, required: true }, // e.g. product.update, price.change, discount.create
  entity: String,
  entityId: String,
  summary: String,
  before: Schema.Types.Mixed,
  after: Schema.Types.Mixed,
  at: { type: Date, default: Date.now, index: true },
});
export const AuditModel = model('AuditLog', AuditSchema);
