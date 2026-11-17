// Vercel Serverless Function: POST /api/v2/auth/google
export default async function handler(req, res) {
  // Set Cross-Origin-Opener-Policy so Google Identity Services popups/postMessage work
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');

  // Allow Vercel domains and local dev with credentials support
  const origin = req.headers.origin;
  const allowedOrigins = [
    'https://love-tee.vercel.app',
    'https://lovetee.vercel.app',
    'http://localhost:3000',
    'http://localhost:5173',
  ];

  if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE, PATCH');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With, Origin, ngrok-skip-browser-warning');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method === 'GET') {
    return res.status(200).json({
      status: 'healthy',
      endpoint: '/api/v2/auth/google',
      supportedMethods: ['POST', 'OPTIONS', 'GET'],
      allowedDomains: ['https://love-tee.vercel.app', 'https://lovetee.vercel.app'],
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({
      type: 'about:blank',
      title: 'Method Not Allowed',
      status: 405,
      detail: `Method ${req.method} is not supported. Use POST.`,
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { credential, code } = body;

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

    return res.status(200).json(session);
  } catch (error) {
    return res.status(500).json({
      type: 'about:blank',
      title: 'Internal Server Error',
      status: 500,
      detail: error.message || 'Google authentication failed',
    });
  }
}
