import PDFDocument from 'pdfkit'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { origin, user, one, limit, error } from '@/lib/server'
import { check } from '@/lib/shop'
import { localDay } from '@/lib/books'
import path from 'node:path'

export async function POST(req: Request) {
  try {
    origin(req)
    const u = await user(req)
    await limit(req, 'documents', 40, u?.id)
    const data = await req.formData()
    const id = z.string().min(1).max(100).parse(data.get('id'))
    const packing = data.get('kind') === 'packing'
    const o = await one(sql`select * from orders where id=${id}`)
    const staff =
      !!u?.access.manage ||
      !!(packing && u?.access.ship && ['Processing', 'Shipped'].includes(o?.status))
    const guest = !!(o && !o.uid && o.token && o.token === data.get('token'))
    check(o && (staff || (!packing && (guest || (u && o.uid === u.id)))), 'Document unavailable', 404)
    const shop = await one(sql`select store_name from store_settings where id=1`)
    const title = packing ? 'Packing slip' : 'Invoice'
    const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: title + ' ' + id } })
    const chunks: Buffer[] = []
    const done = new Promise<Buffer>((resolve, reject) => {
      doc.on('data', (b) => chunks.push(b))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)
    })
    doc.registerFont(
      'bn',
      path.join(
        process.cwd(),
        'node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff',
      ),
    )
    const text = (v: string, size = 11, bold = false) => {
      const parts = String(v)
        .replace(/[\r\n]+/g, ' ')
        .split(/([\u0980-\u09ff\u200c\u200d]+)/)
        .filter(Boolean)
      parts.forEach((p, i) =>
        doc
          .font(/[\u0980-\u09ff]/.test(p) ? 'bn' : bold ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(size)
          .text(p, { continued: i < parts.length - 1, lineGap: 4 }),
      )
    }
    const money = (v: number) => 'BDT ' + v.toLocaleString('en-US')
    const rule = () => {
      doc.moveDown(0.5)
      doc.moveTo(44, doc.y).lineTo(550, doc.y).strokeColor('#bfd7cd').stroke()
      doc.moveDown(0.7)
    }
    doc.fillColor('#18533e')
    text(shop.store_name, 16, true)
    text(title + '  /  ' + id, 20, true)
    doc.fillColor('#233d34')
    text(
      localDay(o.created_at) +
        '   |   ' +
        o.status +
        '   |   ' +
        o.paid +
        (o.extra.sandbox ? '   |   TEST' : ''),
    )
    rule()
    if (!guest || staff) {
      text(o.customer_name + '   ' + o.phone, 12, true)
      text(o.address + ' · ' + o.delivery_zone)
      rule()
    }
    text(packing ? 'ITEMS TO PACK' : 'ORDER ITEMS', 10, true)
    for (const i of o.items) {
      if (doc.y > 725) doc.addPage()
      text(
        i.qty +
          ' x ' +
          i.name +
          ' (' +
          i.unit +
          ')' +
          (packing ? '' : '   ·   ' + money(i.price) + ' each   /   ' + money(i.price * i.qty)),
      )
    }
    if (!packing) {
      if (doc.y > 650) doc.addPage()
      rule()
      text('Subtotal   ' + money(o.subtotal))
      text('Discount   -' + money(o.discount))
      text('Delivery   ' + money(o.delivery_fee))
      doc.fillColor('#18533e')
      text('Total   ' + money(o.total), 16, true)
      text(o.payment_method + '   |   ' + o.paid)
    }
    doc.end()
    return new Response(new Uint8Array(await done), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition':
          'attachment; filename="' +
          (packing ? 'Packing-' : 'Invoice-') +
          id.replace(/[^a-z0-9-]/gi, '_') +
          '.pdf',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (e) {
    return error(e)
  }
}
