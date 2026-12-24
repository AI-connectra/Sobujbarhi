import { validatePayment } from '@/lib/providers'
import { env, error, limit } from '@/lib/server'
export async function POST(req: Request) {
  const ipn = new URL(req.url).searchParams.has('ipn')
  let state = 'pending'
  try {
    await limit(req, 'payments', 180)
    const d = await req.formData()
    if (d.get('val_id')) state = await validatePayment(String(d.get('val_id')))
    if (ipn) return Response.json({ state })
  } catch (e) {
    if (ipn) return error(e)
    state = 'check'
  }
  return Response.redirect(new URL('/?payment=' + state, env.BETTER_AUTH_URL), 303)
}
