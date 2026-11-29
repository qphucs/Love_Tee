import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_LOVE_QUOTES,
  getDailyQuoteIndex,
  getTodayLoveQuote,
  formatQuoteForShare,
} from './loveQuote.js';

test('getDailyQuoteIndex produces stable, valid indices for specific dates', () => {
  const idx1 = getDailyQuoteIndex('2026-11-28');
  const idx2 = getDailyQuoteIndex('2026-11-28');
  assert.equal(idx1, idx2, 'Same date should yield exact same quote index');
  assert.ok(idx1 >= 0 && idx1 < CURATED_LOVE_QUOTES.length, 'Index must be within bounds');

  const idxNextDay = getDailyQuoteIndex('2026-11-29');
  assert.ok(idxNextDay >= 0 && idxNextDay < CURATED_LOVE_QUOTES.length);
});

test('getTodayLoveQuote returns complete quote object with author and bilingual text', () => {
  const quote = getTodayLoveQuote('2026-11-28');
  assert.ok(quote.quote, 'English quote must be present');
  assert.ok(quote.quoteVi, 'Vietnamese quote translation must be present');
  assert.ok(quote.author, 'Author must be present');
  assert.equal(quote.date, '2026-11-28');
});

test('formatQuoteForShare generates attractive sharing text', () => {
  const formatted = formatQuoteForShare({
    quote: 'Being deeply loved gives you strength.',
    quoteVi: 'Được ai đó yêu sâu sắc cho bạn sức mạnh.',
    author: 'Lao Tzu',
  });
  assert.ok(formatted.includes('Được ai đó yêu sâu sắc'));
  assert.ok(formatted.includes('Lao Tzu'));
  assert.ok(formatted.includes('LoveTee'));
});
