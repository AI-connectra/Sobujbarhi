import sharp from 'sharp'
import { put } from '@vercel/blob'
import { sql } from 'drizzle-orm'
import { one, limit, user, origin, services, error } from '@/lib/server'
import { check } from '@/lib/shop'
import { randomUUID } from 'node:crypto'
export async function GET(req: Request) {
  try {
    const id = new URL(req.url).searchParams.get('id') || ''
    const p = await one(sql`select * from photos where id=${id}`)
    check(p, 'Unknown image', 404)
    if (!p.public) {
      const u = await user(req)
      check(u && (u.access.manage || u.id === p.uid), 'Private image', 403)
    }
    if (p.url && p.public) return Response.redirect(p.url)
    return new Response(new Uint8Array(p.bytes), {
      headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-store' },
    })
  } catch (e) {
    return error(e)
  }
}
export async function POST(req: Request) {
  try {
    origin(req)
    const u = await user(req)
    check(u, 'Sign in', 401)
    await limit(req, 'upload', 15, u.id)
    check(Number(req.headers.get('content-length') || 0) <= 4100000, 'Use a photo under 4 MB')
    const f = await req.formData(),
      photo = f.get('file'),
      pub = f.get('purpose') === 'product'
    check(!pub || u.access.stock, 'Staff only', 403)
    check(
      photo instanceof File &&
        photo.size <= 4000000 &&
        ['image/jpeg', 'image/webp', 'image/png'].includes(photo.type),
      'Use a JPG, PNG or WebP under 4 MB',
    )
    const folder = String(f.get('folder') || 'Unfiled')
    if (pub) check(await one(sql`select name from folders where name=${folder}`), 'Unknown folder')
    const buf = Buffer.from(await photo.arrayBuffer())
    const input = sharp(buf, { limitInputPixels: 32000000 })
    check(['jpeg', 'png', 'webp'].includes((await input.metadata()).format || ''), 'Unsupported photo')
    const bytes = await input
      .rotate()
      .resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer()
    const id = randomUUID()
    const url =
      pub && services().blob
        ? (await put('nursery/' + id + '.webp', bytes, { access: 'public', contentType: 'image/webp' }))
            .url
        : null
    await one(
      sql`insert into photos(id,uid,public,bytes,url,folder,filename) values(${id},${u.id},${pub},${url ? null : bytes},${url},${pub ? folder : 'Unfiled'},${pub ? photo.name.slice(0, 140) : 'Private'}) returning id`,
    )
    return Response.json({ src: '/api/photo?id=' + id })
  } catch (e) {
    return error(e)
  }
}
