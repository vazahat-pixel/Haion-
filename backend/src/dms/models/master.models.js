/**
 * DMS (Distributor Management System) master data models.
 * Isolated `dms_*` collections — see reference-audit/reuse-matrix.md for why
 * existing Haion models (Dealer, Product, Party, …) are not reused directly.
 */
import mongoose from 'mongoose';
import { tenantModel } from '../../platform/tenant.js';
import { loginIdGuard } from '../../platform/loginGuard.js';

const { Schema } = mongoose;
const STATUS = ['Active', 'Deactive'];

/* Simple lookup masters: brand, category, subcategory, color, city, courier,
 * account, othertax, parameter, coupon, specification, department, … */
export const MASTER_TYPES = [
  'brand', 'category', 'subcategory', 'color', 'state', 'city', 'courier', 'account',
  'othertax', 'parameter', 'coupon', 'specification', 'productdelivery', 'productimage',
];

const masterSchema = new Schema(
  {
    type: { type: String, enum: MASTER_TYPES, required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, trim: true },
    parent: { type: Schema.Types.ObjectId, ref: 'DmsMaster' }, // subcategory → category, city → state
    attrs: { type: Schema.Types.Mixed, default: {} },
    status: { type: String, enum: STATUS, default: 'Active' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'dms_masters' },
);
masterSchema.index({ type: 1, name: 1, parent: 1 }, { unique: true });
export const DmsMaster = tenantModel('DmsMaster', masterSchema);

/* HSN tax master */
const hsnSchema = new Schema(
  {
    chapterNo: String,
    hsnCode: { type: String, required: true, unique: true, trim: true },
    description: String,
    cgst: { type: Number, default: 0, min: 0 },
    sgst: { type: Number, default: 0, min: 0 },
    igst: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: STATUS, default: 'Active' },
  },
  { timestamps: true, collection: 'dms_hsn' },
);
export const DmsHsn = tenantModel('DmsHsn', hsnSchema);

/* Product master */
const productSchema = new Schema(
  {
    productCode: { type: String, required: true, unique: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    category: { type: Schema.Types.ObjectId, ref: 'DmsMaster', required: true },
    subCategory: { type: Schema.Types.ObjectId, ref: 'DmsMaster' },
    brand: { type: Schema.Types.ObjectId, ref: 'DmsMaster', required: true },
    color: { type: String, default: 'NONE' },
    hsnCode: { type: String, trim: true },
    description: String,
    warrantyDays: { type: Number, default: 0 },
    eol: String,
    warrantyTerms: String,
    rewardPoint: { type: Number, default: 0 },
    rewardStartDate: Date,
    rewardEndDate: Date,
    isSerialized: { type: Boolean, default: false }, // IMEI / serial tracked
    status: { type: String, enum: STATUS, default: 'Active' },
  },
  { timestamps: true, collection: 'dms_products' },
);
export const DmsProduct = tenantModel('DmsProduct', productSchema);

/* Location master — HO / Branch / Super Stockist / Distributor / Dealer / Retailer */
export const LOCATION_TYPES = {
  'Head Office': 'HO',
  Branch: 'BR',
  'Super Stockist': 'SS',
  Distributor: 'DS',
  Dealer: 'DL',
  Retailer: 'RT',
  ASP: 'AS',
  'Call Center': 'CC',
  WH: 'WH',
};
const locationSchema = new Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    locationType: { type: String, enum: Object.keys(LOCATION_TYPES), required: true },
    region: { type: String, enum: ['EAST', 'NORTH', 'SOUTH', 'WEST', 'CENTRAL', ''], default: '' },
    attrs: { type: Schema.Types.Mixed, default: {} }, // Service CRM extras (district, helpline, ERP code …)
    state: { type: String, required: true },
    stateCode: { type: String, required: true }, // 2-letter, e.g. UP
    city: { type: String, required: true },
    contactPerson: String,
    phone: String,
    email: String,
    landline: String,
    landmark: String,
    pincode: String,
    stNo: String,
    cstNo: String,
    panNo: String,
    gstNo: String,
    proprietorType: { type: String, enum: ['OWNED', 'PARTNERSHIP', 'NO PAN NUMBER', ''], default: '' },
    tdsPercent: { type: Number, default: 0 },
    bank: {
      accountHolder: String,
      accountNo: String,
      bankName: String,
      bankCity: String,
      ifsc: String,
    },
    billingAddress: { type: String, required: true },
    dispatchAddress: String,
    docPrefix: { type: String, uppercase: true, trim: true }, // "Unique Document Code" e.g. AGR
    parent: { type: Schema.Types.ObjectId, ref: 'DmsLocation', default: null },
    mappedLocations: [{ type: Schema.Types.ObjectId, ref: 'DmsLocation' }], // who may transact with whom
    creditLimit: { type: Number, default: 0 },
    remark: String,
    status: { type: String, enum: STATUS, default: 'Active' },
    history: [{ at: Date, by: String, change: String }],
  },
  { timestamps: true, collection: 'dms_locations' },
);
export const DmsLocation = tenantModel('DmsLocation', locationSchema);

/* Vendor master (domestic + foreign) */
const vendorSchema = new Schema(
  {
    code: { type: String, unique: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    isForeign: { type: Boolean, default: false },
    contactPerson: String,
    phone: String,
    email: String,
    address: String,
    city: String,
    state: String,
    stateCode: String,
    country: { type: String, default: 'India' },
    gstNo: String,
    panNo: String,
    billingAddress: String,
    shippingAddress: String,
    vendorOrigin: String,
    modeOfShipment: String,
    taxRegistration: String,
    fax: String,
    status: { type: String, enum: STATUS, default: 'Active' },
  },
  { timestamps: true, collection: 'dms_vendors' },
);
export const DmsVendor = tenantModel('DmsVendor', vendorSchema);

/* Retail customer master */
const customerSchema = new Schema(
  {
    customerId: { type: String, unique: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true },
    email: String,
    country: { type: String, default: 'India' },
    state: { type: String, required: true },
    stateCode: String,
    city: { type: String, required: true },
    location: { type: Schema.Types.ObjectId, ref: 'DmsLocation', required: true },
    address: String,
    customerType: { type: String, default: 'RETAIL' },
    gstin: String,
    status: { type: String, enum: STATUS, default: 'Active' },
    history: [{ _id: false, at: Date, by: String, change: String }],
  },
  { timestamps: true, collection: 'dms_customers' },
);
export const DmsCustomer = tenantModel('DmsCustomer', customerSchema);

/* Price master: state × location type × product */
const priceSchema = new Schema(
  {
    state: { type: String, required: true },
    locationType: { type: String, enum: Object.keys(LOCATION_TYPES), required: true },
    product: { type: Schema.Types.ObjectId, ref: 'DmsProduct', required: true },
    mrp: { type: Number, default: 0, min: 0 },
    price: { type: Number, required: true, min: 0 },
    status: { type: String, enum: STATUS, default: 'Active' },
  },
  { timestamps: true, collection: 'dms_prices' },
);
priceSchema.index({ state: 1, locationType: 1, product: 1 }, { unique: true });
export const DmsPrice = tenantModel('DmsPrice', priceSchema);

/* Scheme master */
const schemeSchema = new Schema(
  {
    code: { type: String, unique: true },
    name: { type: String, required: true },
    fromDate: { type: Date, required: true },
    toDate: { type: Date, required: true },
    products: [{ type: Schema.Types.ObjectId, ref: 'DmsProduct' }],
    discountType: { type: String, enum: ['PERCENT', 'FLAT', 'FOC'], default: 'FLAT' },
    discountValue: { type: Number, default: 0 },
    applicableOn: { type: String, enum: ['Total Amount', 'Total Qty', ''], default: '' },
    schemeGiven: String,
    remark: String,
    attachment: String,
    status: { type: String, enum: STATUS, default: 'Active' },
  },
  { timestamps: true, collection: 'dms_schemes' },
);
export const DmsScheme = tenantModel('DmsScheme', schemeSchema);

/* DMS user profile — links a Haion login (User) to a DMS user type + location + page rights */
export const DMS_USER_TYPES = [
  'Admin', 'Sales Head', 'Regional Sales Head', 'State Head', 'Area Sales Manager',
  'Territory Sales Manager', 'Sales Executive', 'Location User', 'ISP/ISD', 'Director', 'Employee', 'Office User',
];
/** Short codes the reference shows next to each user type, e.g. "Admin ( ADMIN )". */
export const DMS_USER_TYPE_CODES = {
  Admin: 'ADMIN', 'Sales Head': 'SLH', 'Regional Sales Head': 'RSH', 'State Head': 'STH', 'Area Sales Manager': 'ASM',
  'Territory Sales Manager': 'TSM', 'Sales Executive': 'SE', 'Location User': 'USER', 'ISP/ISD': 'ISP', Director: 'DIR', Employee: 'EMP', 'Office User': 'OFC',
};
export const DMS_REGIONS = ['EAST', 'WEST', 'NORTH', 'SOUTH'];
const profileSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    loginId: { type: String, required: true, unique: true, uppercase: true, trim: true },
    displayName: { type: String, required: true },
    userType: { type: String, enum: DMS_USER_TYPES, required: true },
    location: { type: Schema.Types.ObjectId, ref: 'DmsLocation' },
    department: { type: Schema.Types.ObjectId, ref: 'DmsEntity', default: null }, // Department Master (entity type "department")
    // whom this user reports to; null = directly under the company Admin, missing = not mapped yet (older users)
    reportsTo: { type: Schema.Types.ObjectId, ref: 'DmsProfile', index: true },
    pages: [{ type: String }], // page keys, e.g. "po", "po_approval"; empty + Admin = all
    status: { type: String, enum: STATUS, default: 'Active' },
    profileImg: String, // small data URL (reference: 220 x 220 image)
    // "Update User Permission" tabs in the reference: Region, Location Type, Product Category and Brand.
    // Empty list = no restriction.
    scopes: {
      regions: [{ type: String, enum: DMS_REGIONS }], // zone
      states: [String], // area inside the zone(s)
      cities: [String],
      locationTypes: [String],
      categories: [{ type: Schema.Types.ObjectId, ref: 'DmsMaster' }],
      brands: [{ type: Schema.Types.ObjectId, ref: 'DmsMaster' }],
    },
    history: [{ _id: false, at: Date, by: String, change: String }],
  },
  { timestamps: true, collection: 'dms_profiles' },
);
loginIdGuard(profileSchema, (msg) => Object.assign(new Error(msg), { name: 'DmsError', statusCode: 409, errors: { loginId: [msg] } }));
export const DmsProfile = tenantModel('DmsProfile', profileSchema);
