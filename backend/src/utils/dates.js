/**
 * Shared Nepal timezone (Asia/Kathmandu) date boundary utilities for FEFO expiry safety
 * and business-day DailyReport aggregation.
 */
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');

dayjs.extend(utc);
dayjs.extend(timezone);

const NEPAL_TZ = 'Asia/Kathmandu';

function startOfTodayNepal(now = new Date()) {
  return dayjs(now).tz(NEPAL_TZ).startOf('day').toDate();
}

function endOfTodayNepal(now = new Date()) {
  return dayjs(now).tz(NEPAL_TZ).endOf('day').toDate();
}

function parseExpiryDate(expiryDate) {
  if (expiryDate instanceof Date) return expiryDate;
  if (typeof expiryDate === 'string' && /^\d{1,2}\/\d{4}$/.test(expiryDate.trim())) {
    const [month, year] = expiryDate.trim().split('/');
    return dayjs(`${year}-${month.padStart(2, '0')}-01`).endOf('month').toDate();
  }
  return new Date(expiryDate);
}

function isBatchExpired(expiryDate, now = new Date()) {
  if (!expiryDate) return false;
  return new Date(expiryDate).getTime() < startOfTodayNepal(now).getTime();
}

module.exports = { NEPAL_TZ, startOfTodayNepal, endOfTodayNepal, parseExpiryDate, isBatchExpired };
