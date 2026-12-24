export default function robots() {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: new URL('/sitemap.xml', process.env.BETTER_AUTH_URL || 'http://localhost:3000').href,
  }
}
