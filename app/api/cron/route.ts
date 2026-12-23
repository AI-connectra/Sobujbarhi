import { jobs } from '@/lib/jobs'
import { env, error } from '@/lib/server'
export const maxDuration = 60
export async function GET(req: Request) {
  if (!env.CRON_SECRET || req.headers.get('authorization') !== 'Bearer ' + env.CRON_SECRET)
    return new Response(null, { status: 403 })
  try {
    return Response.json(await jobs())
  } catch (e) {
    return error(e)
  }
}
