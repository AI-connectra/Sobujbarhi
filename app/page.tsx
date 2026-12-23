import { catalog } from '@/lib/server'
import Store from '@/components/Store'
export const dynamic = 'force-dynamic'
export default async function Home() {
  return <Store initial={await catalog()} />
}
