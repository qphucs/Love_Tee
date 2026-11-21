// Vercel Serverless Function: GET /api/v2/me
export default async function handler(req, res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');

  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With, Origin');

  if (req.method === 'OPTIONS') return res.status(204).end();

  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '');

  if (!token) {
    return res.status(401).json({
      type: 'about:blank',
      title: 'Unauthorized',
      status: 401,
      detail: 'Chưa đăng nhập',
    });
  }

  // If token is an email or token_ggl
  const email = token.includes('@') ? token : 'customer@lovetee.vn';

  return res.status(200).json({
    accountId: 8888,
    email,
    fullName: email.split('@')[0],
    role: 'customer',
    status: 'active',
    phone: '0901234567',
    gender: 'other',
    customerId: 8888,
    customerCode: 'CUS_GGL',
    totalPoints: 50,
    avatarUrl: null,
  });
}
