import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { BULBS, COLORS, FINISHES, FULFILMENT, MATERIALS, ORDER_STATUSES, OVERTIME_STATUSES, PRICE_SOURCES, PRODUCT_TYPES, REVIEW_STATUSES, ROLES, SHIFT_TYPES, SHOWROOMS, STOCK_MODES } from './schemas.js';

const bi = { en: { type: String, default: '' }, ar: { type: String, default: '' } };

// ---------- Product ----------
const VariantSchema = new Schema(
  {
    sku: { type: String, required: true },
    name: bi,
    color: { type: String, enum: COLORS },
    finish: { type: String, enum: FINISHES },
    price: { type: Number, required: true, min: 0 }, // SAR, incl. 15% VAT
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
    priceSource: { type: String, enum: PRICE_SOURCES, default: 'manual' }, // where the selling price comes from
    needsInstallation: { type: Boolean, default: true },
    addons: {
      bulbs: { enabled: { type: Boolean, default: false }, price: { type: Number, default: 0 } },
      dimmer: { enabled: { type: Boolean, default: false }, price: { type: Number, default: 0 } },
    },
    /** Approval: changes by people who cannot publish wait here for the owner. */
    review: {
      status: { type: String, enum: [...REVIEW_STATUSES, null] },
      submittedBy: String,
      submittedAt: Date,
      reviewedBy: String,
      reviewedAt: Date,
      note: String,
    },
    pendingChanges: Schema.Types.Mixed, // full new version of a PUBLISHED product, applied when approved
    discount: { percent: { type: Number, default: 0 }, endsAt: Date }, // sale on every size and colour; ends by itself at endsAt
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
    value: { type: Number, required: true }, // percent off the order
    // older discounts may still carry kind / scope / targets / startsAt / usageLimit; only percent codes are used now
    kind: { type: String, default: 'percent' },
    scope: { type: String, default: 'all' },
    targets: [String],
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
    email: { type: String, lowercase: true, trim: true }, // old: sign-in is by mobile now; kept on older accounts only
    name: { type: String, required: true },
    role: { type: String, enum: ROLES, required: true },
    reportsTo: { type: String, default: null }, // the manager above (overtime: a manager sees their own team and every team under it)
    phone: { type: String, unique: true, sparse: true }, // +9665XXXXXXXX: how they sign in
    branch: { type: String, default: null }, // showroom key, for reference only
    passwordHash: { type: String, required: true, select: false },
    passwordEnc: { type: String, select: false }, // encrypted copy, readable by the owner only (secret-box.ts)
    mustChangePassword: { type: Boolean, default: false }, // set when someone else sets the password
    passwordChangedAt: Date,
    sessionVersion: { type: Number, default: 0 }, // bumped on a new mobile or password: older sessions stop working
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

// ---------- Orders ----------
const OrderLineSchema = new Schema(
  {
    key: String, sku: String, slug: String, name: bi, variant: bi, color: String, finish: String, image: String,
    bulbs: Boolean, dimmer: Boolean, addonsPrice: Number,
    unitPrice: Number, wasUnitPrice: Number, discountPct: Number, qty: Number, lineTotal: Number, needsInstallation: Boolean,
    reserved: Boolean, // stock was taken off the variant, so a cancellation gives it back
  },
  { _id: false },
);
const OrderSchema = new Schema(
  {
    number: { type: String, required: true, unique: true },
    token: { type: String, required: true, select: false }, // lets the customer view their own order page
    status: { type: String, enum: ORDER_STATUSES, default: 'new', index: true },
    customer: { name: String, phone: { type: String, index: true }, email: String },
    fulfilment: { type: String, enum: FULFILMENT, required: true },
    showroom: { type: String, enum: Object.keys(SHOWROOMS) },
    address: { cityKey: String, city: String, district: String, street: String, building: String, shortAddress: String, mapUrl: String },
    deliveryArea: { type: String, enum: ['local', 'arranged'] }, // arranged = outside the company van's cities
    servedBy: { type: String, enum: Object.keys(SHOWROOMS) }, // showroom that prepares / delivers the order
    installation: { type: Boolean, default: false },
    notes: String,
    lang: { type: String, default: 'en' },
    customerId: { type: String, index: true }, // set when the customer was signed in
    lines: [OrderLineSchema],
    subtotal: Number,
    discount: { type: Number, default: 0 },
    discountId: String,
    discountLabel: String,
    code: String,
    total: Number,
    vat: Number,
    payment: { status: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' }, method: { type: String, default: 'to_arrange' } },
    history: [{ _id: false, status: String, at: { type: Date, default: Date.now }, by: String, note: String }],
  },
  { timestamps: true },
);
export type Order = InferSchemaType<typeof OrderSchema>;
export const OrderModel = model('Order', OrderSchema);

const CounterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });
export const CounterModel = model('Counter', CounterSchema);

// ---------- Customers (mobile + OTP sign-in) ----------
const CustomerSchema = new Schema(
  {
    phone: { type: String, required: true, unique: true }, // +9665XXXXXXXX
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    lastLoginAt: Date,
  },
  { timestamps: true },
);
export const CustomerModel = model('Customer', CustomerSchema);

const OtpSchema = new Schema({
  phone: { type: String, required: true, index: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
OtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB removes expired codes by itself
export const OtpModel = model('Otp', OtpSchema);

// ---------- Overtime ----------
const WorkerSchema = new Schema(
  {
    name: { type: String, required: true },
    fullName: { type: String, default: '' }, // as on the iqama
    employeeNo: { type: String, default: '' }, // iqama number
    managerId: { type: String, required: true, index: true }, // admin user responsible for this worker
    shift: { type: String, enum: SHIFT_TYPES, default: 'installation' }, // normal hours: overtime is everything outside them
    branch: { type: String, default: '' }, // home branch (a showroom key)
    active: { type: Boolean, default: true },
    phone: { type: String, unique: true, sparse: true }, // +9665XXXXXXXX — worker sign-in
    passwordHash: { type: String, select: false },
    passwordEnc: { type: String, select: false }, // encrypted copy, readable by the owner only (secret-box.ts)
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: Date,
  },
  { timestamps: true },
);
export const WorkerModel = model('Worker', WorkerSchema);

const OvertimeSchema = new Schema(
  {
    workerId: { type: String, required: true, index: true },
    workerName: String, // kept as written at the time, even if the worker is renamed later
    employeeNo: String,
    managerId: { type: String, required: true, index: true },
    managerName: String,
    date: { type: String, required: true, index: true }, // YYYY-MM-DD
    from: String, // HH:mm
    to: String, // HH:mm (earlier than from = past midnight)
    minutes: Number, // overtime minutes: the part of from–to outside the worker's normal hours
    workedMinutes: Number, // the whole of from–to
    before: Number, // overtime before the working day…
    after: Number, // …after it…
    gap: Number, // …and inside the break of a split day
    offDay: Boolean, // weekend or public holiday: all of it is overtime
    holiday: String,
    shift: { type: String, enum: SHIFT_TYPES }, // the worker's hours when it was logged
    place: String, // city where the work was done (khobar, dammam, riyadh, other)
    placeOther: String, // typed in when place is "other"
    note: String,
    loggedBy: String, // name of the person who entered it
    loggedById: String,
    status: { type: String, enum: OVERTIME_STATUSES, default: 'pending', index: true },
    branchManagerId: { type: String, index: true }, // approves first (Fikri, Mahmoud, Saad…); empty = straight to the final approval
    branchManagerName: String,
    managerOkBy: String, // the branch manager's approval…
    managerOkAt: Date, // …then reviewedBy / reviewedAt hold the final one
    reviewedBy: String,
    reviewedAt: Date,
    reviewNote: String,
    paidAt: Date, // set by the accountant once the hours are paid
    paidBy: String,
  },
  { timestamps: true },
);
export const OvertimeModel = model('Overtime', OvertimeSchema);

/** Small settings kept in the database, one document per key (e.g. the working hours used for overtime). */
const SettingSchema = new Schema({ key: { type: String, required: true, unique: true }, value: Schema.Types.Mixed }, { timestamps: true });
export const SettingModel = model('Setting', SettingSchema);

// ---------- Client designs (3D pages, owner only) ----------
const ClientDesignSchema = new Schema(
  {
    token: { type: String, required: true, unique: true }, // the client's link: /d/<token>
    name: { type: String, required: true },
    client: { type: String, default: '' },
    phone: String,
    lang: { type: String, default: 'ar' },
    active: { type: Boolean, default: true }, // off = the link stops working
    versions: [{ _id: false, n: Number, file: String, bytes: Number, at: { type: Date, default: Date.now } }], // newest last
    views: { type: Number, default: 0 },
    lastViewAt: Date,
    likedAt: Date, // the client pressed "I like it" on the current version
    photo: String, // cover photo file
    site: { // shown on /3d under its own id and title, so the client's link and name stay private
      id: { type: String, unique: true, sparse: true },
      show: { type: Boolean, default: false },
      title: { type: String, default: '' },
      text: { type: String, default: '' },
    },
  },
  { timestamps: true },
);
export const ClientDesignModel = model('ClientDesign', ClientDesignSchema);
export type ClientDesignDoc = HydratedDocument<InferSchemaType<typeof ClientDesignSchema>>;

// ---------- Website sections staff can change (gallery, projects, collections) ----------
const SiteItemSchema = new Schema(
  {
    kind: { type: String, required: true, index: true },
    seed: { type: String, unique: true, sparse: true }, // set on what the website had before the admin panel
    title: { type: String, default: '' },
    images: [{ _id: false, src: String, w: Number, h: Number }], // the first is the cover
    focus: { x: { type: Number, default: 50 }, y: { type: Number, default: 50 } }, // the point of the cover that stays in view
    data: { type: Schema.Types.Mixed, default: {} }, // the fields of its kind, checked by SITE_INPUT
    order: { type: Number, default: 0 },
    hidden: { type: Boolean, default: false },
    updatedBy: String,
    deletedAt: { type: Date, default: null }, // in the bin; gone for good after 30 days
    deletedBy: String,
  },
  { timestamps: true, minimize: false },
);
export const SiteItemModel = model('SiteItem', SiteItemSchema);
export type SiteItemDoc = HydratedDocument<InferSchemaType<typeof SiteItemSchema>>;
