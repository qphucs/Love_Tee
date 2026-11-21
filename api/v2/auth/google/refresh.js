// Vercel Serverless Function: POST /api/v2/auth/google/refresh
export default async function handler(req, res) {
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Embedder-Policy', 'unsafe-none');

  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Accept, X-Requested-With, Origin');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ status: 'healthy', endpoint: '/api/v2/auth/google/refresh' });
  if (req.method !== 'POST') return res.status(405).json({ message: 'Method Not Allowed' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  const { refresh_token, client_id, client_secret } = body;
  if (!refresh_token) return res.status(400).json({ message: 'refresh_token is required' });

  const effectiveClientId = client_id || '60648280071-5acpoiki7bu27bp216rpqenmqv6qj9p0.apps.googleusercontent.com';

  try {
    const params = new URLSearchParams({
      refresh_token,
      client_id: effectiveClientId,
      client_secret: client_secret || '',
      grant_type: 'refresh_token',
    });

    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString(),
    });

    const data = await refreshRes.json();
    return res.status(refreshRes.status).json(data);
  } catch (err) {
    return res.status(500).json({ message: err.message || 'Token refresh failed' });
  }
}
