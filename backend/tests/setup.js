import { createRequire } from 'module';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';

const require = createRequire(import.meta.url);
const Pharmacy = require('../src/models/Pharmacy');
const User = require('../src/models/User');
const Medicine = require('../src/models/Medicine');
const Batch = require('../src/models/Batch');
const Customer = require('../src/models/Customer');
const { generateToken } = require('../src/middleware/auth');
const { createApp } = require('../src/app');

let replSet;
let app;

export async function startTestDb() {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long';
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(replSet.getUri('pharmacypulse_test'));
  app = createApp();
  return app;
}

export async function stopTestDb() {
  await mongoose.disconnect();
  if (replSet) await replSet.stop();
}

export async function clearTestDb() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function seedTenant({
  name = 'Nepal Health Pharmacy',
  email = 'admin@test.np',
  role = 'admin',
  vatEnabled = false,
  allowPriceOverride = false,
} = {}) {
  const pharmacy = await Pharmacy.create({
    name,
    billingSettings: { vatEnabled, allowPriceOverride },
  });
  const user = await User.create({
    name: `${name} User`,
    email,
    password: 'Password@123',
    role,
    pharmacyId: pharmacy._id,
  });
  const token = generateToken(user._id);
  return { pharmacy, user, token, authHeader: `Bearer ${token}` };
}

export async function seedMedicineWithBatches(pharmacyId, medOverrides = {}, batches = []) {
  const medicine = await Medicine.create({
    pharmacyId,
    name: 'Paracetamol 500mg',
    genericName: 'Acetaminophen',
    barcode: '8901234567890',
    category: 'essential',
    unit: 'strip',
    sellingPrice: 20,
    ...medOverrides,
  });
  const createdBatches = [];
  for (const b of batches) {
    createdBatches.push(
      await Batch.create({
        pharmacyId,
        medicineId: medicine._id,
        batchNumber: b.batchNumber || 'B-1',
        expiryDate: b.expiryDate,
        purchasePrice: b.purchasePrice ?? 12,
        sellingPrice: b.sellingPrice ?? medicine.sellingPrice,
        initialQuantity: b.quantity ?? 10,
        quantity: b.quantity ?? 10,
        status: b.status || 'active',
      }),
    );
  }
  return { medicine, batches: createdBatches };
}

export async function seedCustomer(pharmacyId, overrides = {}) {
  return Customer.create({
    pharmacyId,
    name: 'Sita Sharma',
    phone: '9800000001',
    udharoBalance: 0,
    ...overrides,
  });
}

export function api() {
  return request(app);
}
