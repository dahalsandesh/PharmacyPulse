/**
 * Pure EMVCo / NepalQR dynamic payload builder (compatible with Fonepay/NepalPay).
 * Re-encodes static merchant TLV codes preserving Tags 26-51 while injecting live
 * amount Tag 54, optional reference Tag 62, and fresh CRC-16/CCITT Tag 63.
 */

function tlv(tag, value) {
  const len = String(value.length).padStart(2, '0');
  return `${tag}${len}${value}`;
}

export function crc16Ccitt(input) {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function parseEmvTlvTags(raw) {
  const tags = [];
  let cursor = 0;
  while (cursor + 4 <= raw.length) {
    const tag = raw.slice(cursor, cursor + 2);
    const len = Number.parseInt(raw.slice(cursor + 2, cursor + 4), 10);
    if (!Number.isFinite(len) || len < 0 || cursor + 4 + len > raw.length) return null;
    tags.push([tag, raw.slice(cursor + 4, cursor + 4 + len)]);
    cursor += 4 + len;
  }
  return cursor === raw.length && tags.length > 0 ? tags : null;
}

export function buildDynamicPaymentQrPayload({
  storeName = 'PharmacyPulse',
  merchantCode = '',
  providerLabel = 'NPQR',
  bankAccountNumber = '',
  autoFillRemarks = true,
  amountNpr = 0,
  reference = '',
}) {
  const rawTemplate = String(merchantCode || '').trim();
  const amount = Math.max(0.01, Number(amountNpr) || 0).toFixed(2);
  const ref = String(reference || '')
    .replace(/[^A-Za-z0-9\-_ ]/g, '')
    .trim()
    .slice(0, 24);
  const includeRemarks = Boolean(autoFillRemarks && ref);

  if (rawTemplate.startsWith('000201')) {
    const parsed = parseEmvTlvTags(rawTemplate);
    if (parsed) {
      const filtered = parsed.filter(
        ([tag]) => !['00', '01', '54', '62', '63'].includes(tag),
      );
      const out = [['00', '01'], ['01', '12'], ...filtered, ['54', amount]];
      if (!out.some(([t]) => t === '53')) out.push(['53', '524']);
      if (!out.some(([t]) => t === '58')) out.push(['58', 'NP']);
      if (includeRemarks) {
        const existing62 = parsed.find(([t]) => t === '62')?.[1] || '';
        const refSub = tlv('05', ref);
        out.push(['62', existing62.includes(refSub) ? existing62 : `${existing62}${refSub}`]);
      }
      const body = `${out.map(([t, v]) => tlv(t, v)).join('')}6304`;
      return `${body}${crc16Ccitt(body)}`;
    }
  }

  const accountOrId =
    String(bankAccountNumber || '').trim() || rawTemplate || 'PHARMACYPULSE';
  const cleanName = String(storeName || '').trim().slice(0, 25) || 'PharmacyPulse';
  const merchantTag = tlv('00', String(providerLabel || 'NPQR').slice(0, 20)) + tlv('01', accountOrId.slice(0, 40));

  const parts = [
    tlv('00', '01'),
    tlv('01', '12'),
    tlv('26', merchantTag),
    tlv('52', '5912'), // MCC 5912: Drug Stores and Pharmacies
    tlv('53', '524'),  // NPR currency
    tlv('54', amount),
    tlv('58', 'NP'),
    tlv('59', cleanName),
    tlv('60', 'KATHMANDU'),
  ];
  if (includeRemarks) parts.push(tlv('62', tlv('05', ref)));
  const body = `${parts.join('')}6304`;
  return `${body}${crc16Ccitt(body)}`;
}
