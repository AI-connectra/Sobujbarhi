import { catalog, env } from '@/lib/server'
import { notFound } from 'next/navigation'
import { cache } from 'react'
import Store from '@/components/Store'
export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ id: string }> }
const get = cache(async (id: string) => {
  const data = await catalog(),
    p = data.products.find((x) => x.id === id)
  if (!p) notFound()
  return {
    data,
    p,
    url: new URL('/products/' + encodeURIComponent(id), env.BETTER_AUTH_URL).href,
    image: new URL(p.image, env.BETTER_AUTH_URL).href,
  }
})
export async function generateMetadata({ params }: Props) {
  const { data, p, url, image } = await get((await params).id)
  return {
    title: p.name + ' · ' + data.settings.store_name,
    description: p.description,
    alternates: { canonical: url },
    openGraph: { title: p.name, description: p.description, images: [image], url },
  }
}
export default async function Product({ params }: Props) {
  const { data, p, url, image } = await get((await params).id)
  const info = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    image,
    description: p.description,
    sku: p.id,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'BDT',
      price: p.price,
      availability: 'https://schema.org/' + (p.stock ? 'InStock' : 'OutOfStock'),
    },
  }
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(info).replace(/</g, '\\u003c') }}
      />
      <Store initial={data} selected={p.id} />
    </>
  )
}
