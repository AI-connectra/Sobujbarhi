import { catalog, env } from '@/lib/server'
export const dynamic = 'force-dynamic'
export default async function sitemap() {
  return ['/', ...(await catalog()).products.map((p) => '/products/' + encodeURIComponent(p.id))].map(
    (s) => ({ url: new URL(s, env.BETTER_AUTH_URL).href }),
  )
}
