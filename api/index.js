import app from '../server/index.js'

export default function handler(req, res) {
  // vercel.json forwards the original API path in the `route` query parameter.
  const route = req.query?.route
  if (typeof route === 'string' && route.startsWith('/api/')) {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(req.query)) {
      if (key === 'route') continue
      for (const item of Array.isArray(value) ? value : [value]) {
        if (item !== undefined) query.append(key, String(item))
      }
    }
    req.url = `${route}${query.size ? `?${query}` : ''}`
  }
  return app(req, res)
}
