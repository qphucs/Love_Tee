// Vercel Serverless Function: POST /api/v2/auth/google/token
export default async function handler(req, res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');

  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With, Origin');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ status: 'healthy', endpoint: '/api/v2/auth/google/token' });
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const { code, client_id, client_secret, redirect_uri } = body;
  if (!code) return res.status(400).json({ message: 'Code is required' });

  const effectiveClientId = client_id || '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';

  try {
    const params = new URLSearchParams({
      code,
      client_id: effectiveClientId,
      client_secret: client_secret || '',
      redirect_uri: redirect_uri || (req.headers.origin ? `${req.headers.origin}/login` : 'https://love-tee.vercel.app/login'),
      grant_type: 'authorization_code',
    });

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const data = await tokenRes.json();
    return res.status(tokenRes.status).json(data);
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Token exchange failed' });
  }
}
