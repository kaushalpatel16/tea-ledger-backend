'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

// Serialize `_id` -> `id` and drop mongo internals so the API shape stays
// identical to what the Angular frontend already expects.
function transform(doc, ret) {
  ret.id = ret._id.toString();
  delete ret._id;
  delete ret.__v;
  return ret;
}
const serialize = { virtuals: false, transform };

// Suppliers who deliver tea/coffee. Managed by admins only.
const vendorSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    // Per-vendor unit prices. Vendors created before this field existed fall back to Settings prices.
    teaPrice: { type: Number, min: 0 },
    coffeePrice: { type: Number, min: 0 },
  },
  { timestamps: true, toJSON: serialize, toObject: serialize },
);

const transactionSchema = new Schema(
  {
    // Every entry belongs to a vendor (enforced by the API for all new/edited entries).
    vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    datetime: { type: Date, required: true, default: Date.now },
    beverageType: { type: String, enum: ['tea', 'coffee'], required: true },
    quantity: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    notes: { type: String, default: '' },
  },
  { timestamps: true, toJSON: serialize, toObject: serialize },
);

const paymentSchema = new Schema(
  {
    vendor: { type: Schema.Types.ObjectId, ref: 'Vendor', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: { type: String, enum: ['cash', 'upi', 'bank'], default: 'cash' },
    date: { type: Date, required: true, default: Date.now },
    notes: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, toJSON: serialize, toObject: serialize },
);

const settingsSchema = new Schema(
  {
    teaPrice: { type: Number, default: 10 },
    coffeePrice: { type: Number, default: 15 },
    updatedAt: { type: Date, default: null },
  },
  { toJSON: serialize, toObject: serialize },
);

// Phone book entries shown in the app's quick-contact menu.
const contactSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
  },
  { timestamps: true, toJSON: serialize, toObject: serialize },
);

// Never leak the password hash to the client.
function userTransform(doc, ret) {
  ret.id = ret._id.toString();
  delete ret._id;
  delete ret.__v;
  delete ret.passwordHash;
  return ret;
}
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['admin', 'member'], default: 'member' },
    active: { type: Boolean, default: true },
    // Whether this user is allowed to change their own password.
    canChangePassword: { type: Boolean, default: true },
    // Whether this user is allowed to add/edit/delete contacts.
    canManageContacts: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: false, transform: userTransform },
    toObject: { virtuals: false, transform: userTransform },
  },
);

// Public "please make me chai" requests. Created without login from the
// request page; status is advanced by signed-in users (Chrome extension).
const chaiRequestSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    chaiType: { type: String, default: 'Masala chai', trim: true, maxlength: 40 },
    cups: { type: Number, default: 1, min: 1, max: 10 },
    sugar: { type: String, default: 'Normal sugar', trim: true, maxlength: 30 },
    status: { type: String, enum: ['requested', 'brewing', 'arrived'], default: 'requested', index: true },
    brewingAt: { type: Date, default: null },
    arrivedAt: { type: Date, default: null },
    // Set once when the requester taps "pachu yaad aapavo" (30+ min without chai).
    remindedAt: { type: Date, default: null },
    handledBy: { type: String, default: '' },
  },
  { timestamps: true, toJSON: serialize, toObject: serialize },
);

const Vendor = mongoose.model('Vendor', vendorSchema);
const ChaiRequest = mongoose.model('ChaiRequest', chaiRequestSchema);
const Transaction = mongoose.model('Transaction', transactionSchema);
const Payment = mongoose.model('Payment', paymentSchema);
const Settings = mongoose.model('Settings', settingsSchema);
const User = mongoose.model('User', userSchema);
const Contact = mongoose.model('Contact', contactSchema);

/** Create a default admin user the first time the app runs (no users exist). */
async function ensureAdmin() {
  const count = await User.countDocuments();
  if (count > 0) return;
  const bcrypt = require('bcryptjs');
  const email = (process.env.ADMIN_EMAIL || 'admin@tealedger.local').toLowerCase();
  const password = process.env.ADMIN_PASSWORD || 'admin123';
  await User.create({
    name: 'Admin',
    email,
    passwordHash: await bcrypt.hash(password, 10),
    role: 'admin',
    active: true,
  });
  // eslint-disable-next-line no-console
  console.log(`Created default admin account → email: ${email}  password: ${password}`);
}

// Cache the connection promise so serverless invocations reuse one connection
// instead of opening a new one on every request.
let connPromise = null;

/** Connect to MongoDB Atlas using the URI from the environment. */
function connect() {
  if (connPromise) return connPromise;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    return Promise.reject(
      new Error(
        'MONGODB_URI is not set. On Vercel add it under Project → Settings → Environment Variables. Locally, put it in backend/.env.',
      ),
    );
  }

  mongoose.set('strictQuery', true);
  connPromise = mongoose
    .connect(uri, { dbName: process.env.MONGODB_DB || 'tea_ledger' })
    .then(async () => {
      await ensureAdmin();
      return mongoose.connection;
    })
    .catch((err) => {
      connPromise = null; // allow a retry on the next request
      throw err;
    });
  return connPromise;
}

/** Return the singleton settings document, creating it with defaults if missing. */
async function getSettings() {
  let s = await Settings.findOne();
  if (!s) {
    s = await Settings.create({ teaPrice: 10, coffeePrice: 15, updatedAt: new Date() });
  }
  return s;
}

module.exports = {
  connect,
  mongoose,
  Transaction,
  Payment,
  Settings,
  User,
  Contact,
  Vendor,
  ChaiRequest,
  getSettings,
};
