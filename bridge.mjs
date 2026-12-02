export default async function handler(req, res) {
  const renderOrigin = process.env.RENDER_API_URL;
  if (!renderOrigin) return res.status(500).json({ error: 'RENDER_API_URL is not configured.' });

  const rawPath = Array.isArray(req.query.path) ? req.query.path.join('/') : (req.query.path || '');
  const cleanPath = rawPath.replace(/^\/+/, '');
  const url = new URL(`/api/${cleanPath}`, renderOrigin);

  try {
    const headers = { 'content-type': 'application/json' };
    if (req.headers.authorization) headers.authorization = req.headers.authorization;
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const upstream = await fetch(url.toString(), {
      method: req.method,
      headers,
      body: hasBody && req.body ? JSON.stringify(req.body) : undefined
    });
    const text = await upstream.text();
    res.status(upstream.status).setHeader('content-type', 'application/json');
    return res.send(text);
  } catch (error) {
    return res.status(502).json({ error: 'Backend unreachable', details: error.message });
  }
}
