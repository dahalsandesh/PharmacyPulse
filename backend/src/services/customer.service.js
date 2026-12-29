/**
 * Atomic Customer Khata (Udharo) settlement service.
 */
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const { toPaisa, fromPaisa } = require('../utils/money');
const { BillingError } = require('./fifo.service');

async function settleCustomerUdharo({
  pharmacyId,
  customerId,
  amount,
  paymentMethod = 'cash',
  notes = '',
  actorId = null,
}) {
  const amountPaisa = toPaisa(amount);
  if (amountPaisa <= 0) {
    throw new BillingError('Settlement amount must be greater than zero', 400, 'INVALID_AMOUNT');
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const customer = await Customer.findOne({ _id: customerId, pharmacyId }).session(session);
    if (!customer) {
      throw new BillingError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
    }

    const currentPaisa = toPaisa(customer.udharoBalance);
    if (amountPaisa > currentPaisa) {
      throw new BillingError(
        `Amount exceeds pending balance (NPR ${fromPaisa(currentPaisa).toFixed(2)})`,
        400,
        'EXCEEDS_BALANCE',
      );
    }

    const nextBalance = fromPaisa(currentPaisa - amountPaisa);
    customer.udharoBalance = nextBalance;
    await customer.save({ session });

    const [entry] = await CustomerLedger.create(
      [
        {
          pharmacyId,
          customerId: customer._id,
          entryType: 'settlement',
          amount: -fromPaisa(amountPaisa),
          balanceAfter: nextBalance,
          paymentMethod,
          notes: String(notes || 'Udharo payment received').trim(),
          actorId,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    return { customer, entry };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

module.exports = { settleCustomerUdharo };
