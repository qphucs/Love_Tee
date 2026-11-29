export const CURATED_LOVE_QUOTES = [
  {
    quote: "Love does not consist in gazing at each other, but in looking outward together in the same direction.",
    quoteVi: "Yêu không phải là nhìn nhau, mà là cùng nhau nhìn về một hướng.",
    author: "Antoine de Saint-Exupéry",
    category: "love",
  },
  {
    quote: "The best thing to hold onto in life is each other.",
    quoteVi: "Điều tuyệt vời nhất để nắm giữ trong cuộc sống này chính là có nhau.",
    author: "Audrey Hepburn",
    category: "love",
  },
  {
    quote: "Being deeply loved by someone gives you strength, while loving someone deeply gives you courage.",
    quoteVi: "Được ai đó yêu sâu sắc cho bạn sức mạnh, còn yêu ai đó sâu sắc cho bạn lòng dũng cảm.",
    author: "Lao Tzu",
    category: "love",
  },
  {
    quote: "The greatest happiness of life is the conviction that we are loved; loved for ourselves, or rather, loved in spite of ourselves.",
    quoteVi: "Hạnh phúc lớn nhất của đời người là niềm tin chắc chắn rằng ta được yêu thương vì chính con người mình.",
    author: "Victor Hugo",
    category: "love",
  },
  {
    quote: "If I know what love is, it is because of you.",
    quoteVi: "Nếu tôi biết thế nào là tình yêu, thì đó là vì bạn.",
    author: "Hermann Hesse",
    category: "love",
  },
  {
    quote: "To love and be loved is to feel the sun from both sides.",
    quoteVi: "Được yêu và biết yêu là cảm nhận ánh mặt trời ấm áp từ cả hai phía.",
    author: "David Viscott",
    category: "love",
  },
  {
    quote: "In all the world, there is no heart for me like yours. In all the world, there is no love for you like mine.",
    quoteVi: "Trên khắp thế gian này, không có trái tim nào dành cho anh như của em. Cũng không có tình yêu nào dành cho em như của anh.",
    author: "Maya Angelou",
    category: "love",
  },
  {
    quote: "Love is composed of a single soul inhabiting two bodies.",
    quoteVi: "Tình yêu là một linh hồn duy nhất cư ngụ trong hai thể xác.",
    author: "Aristotle",
    category: "love",
  },
  {
    quote: "Whatever our souls are made of, his and mine are the same.",
    quoteVi: "Bất kể tâm hồn chúng ta được tạo nên từ thứ gì, tâm hồn anh ấy và tôi đều hòa làm một.",
    author: "Emily Brontë",
    category: "love",
  },
  {
    quote: "Love is when the other person's happiness is more important than your own.",
    quoteVi: "Tình yêu là khi nụ cười và hạnh phúc của người ấy quan trọng hơn cả chính bản thân bạn.",
    author: "H. Jackson Brown Jr.",
    category: "love",
  },
];

/**
 * Returns a deterministic quote index based on the date string (YYYY-MM-DD).
 */
export function getDailyQuoteIndex(dateStr = new Date().toISOString().slice(0, 10)) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash << 5) - hash + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % CURATED_LOVE_QUOTES.length;
}

/**
 * Returns today's curated love quote deterministically.
 */
export function getTodayLoveQuote(dateStr = new Date().toISOString().slice(0, 10)) {
  const index = getDailyQuoteIndex(dateStr);
  return {
    ...CURATED_LOVE_QUOTES[index],
    date: dateStr,
    source: 'LoveTee Curated Inspiration',
  };
}

/**
 * Formats a quote object cleanly for display and clipboard copying.
 */
export function formatQuoteForShare(quoteObj) {
  if (!quoteObj) return '';
  const text = quoteObj.quoteVi || quoteObj.quote;
  const author = quoteObj.author ? ` — ${quoteObj.author}` : '';
  return `“${text}”${author} ❤️ (LoveTee Daily Inspiration)`;
}
