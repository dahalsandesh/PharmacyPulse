/**
 * Extracts client IP, parsed device/OS/browser info, and edge geo headers
 * (Cloudflare Workers/Proxy or Vercel Edge) for immutable security audit logs.
 */

function extractClientIp(req) {
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (cfIp) return String(cfIp).trim();

  const realIp = req.headers?.['x-real-ip'];
  if (realIp) return String(realIp).trim();

  const forwarded = req.headers?.['x-forwarded-for'];
  if (forwarded) return String(forwarded).split(',')[0].trim();

  return req.ip || req.socket?.remoteAddress || '';
}

function parseUserAgent(uaRaw = '') {
  const ua = String(uaRaw || '');
  if (!ua) {
    return { browser: 'Unknown', os: 'Unknown', deviceType: 'unknown', userAgent: '' };
  }

  let os = 'Unknown';
  if (/Android\s?([\d.]+)?/i.test(ua)) {
    const ver = ua.match(/Android\s?([\d.]+)/i)?.[1];
    os = ver ? `Android ${ver}` : 'Android';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    const ver = ua.match(/OS\s([\d_]+)/i)?.[1]?.replace(/_/g, '.');
    os = ver ? `iOS ${ver}` : 'iOS';
  } else if (/Windows NT 10/i.test(ua)) os = 'Windows 10/11';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X\s?([\d_]+)?/i.test(ua)) {
    const ver = ua.match(/Mac OS X\s?([\d_]+)/i)?.[1]?.replace(/_/g, '.');
    os = ver ? `macOS ${ver}` : 'macOS';
  } else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown';
  if (/okhttp/i.test(ua)) browser = 'PharmacyPulse Android App';
  else if (/Edg\/([\d.]+)/i.test(ua)) browser = `Edge ${ua.match(/Edg\/([\d.]+)/i)[1].split('.')[0]}`;
  else if (/OPR\/([\d.]+)/i.test(ua)) browser = `Opera ${ua.match(/OPR\/([\d.]+)/i)[1].split('.')[0]}`;
  else if (/Chrome\/([\d.]+)/i.test(ua) && !/Chromium/i.test(ua)) browser = `Chrome ${ua.match(/Chrome\/([\d.]+)/i)[1].split('.')[0]}`;
  else if (/Firefox\/([\d.]+)/i.test(ua)) browser = `Firefox ${ua.match(/Firefox\/([\d.]+)/i)[1].split('.')[0]}`;
  else if (/Version\/([\d.]+).*Safari/i.test(ua)) browser = `Safari ${ua.match(/Version\/([\d.]+)/i)[1].split('.')[0]}`;
  else if (/curl\/([\d.]+)/i.test(ua)) browser = 'curl';

  let deviceType = 'desktop';
  if (/okhttp/i.test(ua) || /iPhone|Android.*Mobile|Mobile/i.test(ua)) deviceType = 'mobile';
  else if (/iPad|Tablet|Android(?!.*Mobile)/i.test(ua)) deviceType = 'tablet';
  else if (/curl|python|node|postman/i.test(ua)) deviceType = 'api';

  return { browser, os, deviceType, userAgent: ua.slice(0, 300) };
}

function safeDecode(value) {
  if (!value) return '';
  try {
    return decodeURIComponent(String(value));
  } catch {
    return String(value);
  }
}

function extractLocation(req) {
  const h = req.headers || {};
  // Vercel edge headers
  if (h['x-vercel-ip-country'] || h['x-vercel-ip-city']) {
    return {
      city: safeDecode(h['x-vercel-ip-city']),
      region: safeDecode(h['x-vercel-ip-country-region']),
      country: safeDecode(h['x-vercel-ip-country']),
      lat: h['x-vercel-ip-latitude'] ? Number(h['x-vercel-ip-latitude']) : null,
      lon: h['x-vercel-ip-longitude'] ? Number(h['x-vercel-ip-longitude']) : null,
      source: 'vercel',
    };
  }
  // Cloudflare edge headers
  if (h['cf-ipcountry'] || h['cf-ipcity']) {
    return {
      city: safeDecode(h['cf-ipcity']),
      region: safeDecode(h['cf-region']),
      country: safeDecode(h['cf-ipcountry']),
      lat: h['cf-iplatitude'] ? Number(h['cf-iplatitude']) : null,
      lon: h['cf-iplongitude'] ? Number(h['cf-iplongitude']) : null,
      source: 'cloudflare',
    };
  }
  return { city: '', region: '', country: '', lat: null, lon: null, source: '' };
}

function extractRequestMeta(req) {
  return {
    ip: extractClientIp(req),
    device: parseUserAgent(req.headers?.['user-agent'] || ''),
    location: extractLocation(req),
  };
}

module.exports = { extractClientIp, parseUserAgent, extractLocation, extractRequestMeta };
