import pg from 'pg'
import { betterAuth } from 'better-auth'
export const pool = (globalThis.verdantPool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 6,
  idleTimeoutMillis: 12000,
  connectionTimeoutMillis: 8000,
}))
export function requireConfig() {
  const origin = new URL(process.env.BETTER_AUTH_URL || 'http://invalid')
  if (origin.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname))
    throw Error('Use HTTPS outside local development.')
  if (
    !process.env.DATABASE_URL ||
    !process.env.BETTER_AUTH_URL ||
    (process.env.BETTER_AUTH_SECRET?.length || 0) < 32
  )
    throw Error('Configure DATABASE_URL, BETTER_AUTH_URL and BETTER_AUTH_SECRET first.')
}
let service
export function auth() {
  requireConfig()
  return (service ??= betterAuth({
    database: pool,
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    emailAndPassword: { enabled: true, minPasswordLength: 10, maxPasswordLength: 100 },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 80,
      customRules: { '/sign-in/email': { window: 60, max: 8 } },
    },
    advanced: { useSecureCookies: process.env.BETTER_AUTH_URL.startsWith('https:') },
    session: { expiresIn: 60 * 60 * 12, updateAge: 60 * 60 },
  }))
}
