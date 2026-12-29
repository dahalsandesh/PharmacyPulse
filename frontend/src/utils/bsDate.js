/**
 * Dual Bikram Sambat (BS) + Gregorian (AD) date formatting for thermal slips & estimates.
 */
import dayjs from 'dayjs';
import NepaliDate from 'nepali-date-converter';

export function adToBsParts(input = new Date()) {
  const date = input instanceof Date ? input : new Date(input);
  const valid = Number.isFinite(date.getTime()) ? date : new Date();
  const adFormatted = dayjs(valid).format('YYYY-MM-DD hh:mm A');
  try {
    const nd = new NepaliDate(valid);
    return {
      bsFormatted: `${nd.format('YYYY-MM-DD')} BS`,
      bsReadable: `${nd.format('DD MMMM YYYY', 'en')} BS`,
      adFormatted: `${adFormatted} AD`,
    };
  } catch {
    return {
      bsFormatted: '',
      bsReadable: '',
      adFormatted: `${adFormatted} AD`,
    };
  }
}
