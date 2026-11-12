// Vercel Serverless Function: POST /api/v1/auth/google
export default async function handler(req, res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');

  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With, Origin');

  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET') {
    return res.status(200).json({
      success: true,
      endpoint: '/api/v1/auth/google',
      supportedMethods: ['POST', 'OPTIONS'],
      domains: ['https://love-tee.vercel.app', 'https://lovetee.vercel.app'],
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method Not Allowed' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { credential } = body;

    let payload = null;
    if (credential) {
      try {
        const verifyRes = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
          { signal: AbortSignal.timeout(4000) }
        );
        if (verifyRes.ok) {
          payload = await verifyRes.json();
        }
      } catch (err) {
        console.warn('Google tokeninfo fetch error:', err);
      }

      if (!payload) {
        const parts = credential.split('.');
        if (parts.length === 3) {
          const raw = Buffer.from(parts[1], 'base64').toString('utf8');
          payload = JSON.parse(raw);
        }
      }
    }

    const email = (payload?.email || 'customer@lovetee.vn').toLowerCase();
    const fullName = payload?.name || payload?.given_name || email.split('@')[0];
    const avatarUrl = payload?.picture || null;
    const googleSub = payload?.sub || `g_${Date.now()}`;

    const user = {
      accountId: 8888,
      email,
      fullName,
      role: 'customer',
      status: 'active',
      phone: '',
      gender: 'other',
      customerId: 8888,
      customerCode: 'CUS_GGL',
      totalPoints: 50,
      avatarUrl,
      googleSub,
    };

    const session = {
      accessToken: `token_ggl_${Date.now()}`,
      refreshToken: `rt_ggl_${Date.now()}`,
      tokenType: 'Bearer',
      expiresIn: 7200000,
      user,
    };

    return res.status(200).json({
      success: true,
      message: 'Đăng nhập Google thành công',
      data: session,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Xác thực Google thất bại',
    });
  }
}
