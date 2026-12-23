import dotenv from 'dotenv'
import { pool, auth } from '../lib/auth.js'
dotenv.config({ path: ['.env.local', '.env'], quiet: true })
pool.options.connectionString = process.env.DATABASE_URL
try {
  const email = process.env.OWNER_EMAIL,
    password = process.env.OWNER_PASSWORD
  if (!email || !password || password.length < 14)
    throw Error('Set OWNER_EMAIL and a new OWNER_PASSWORD of at least 14 characters for this command.')
  if ((await pool.query("select 1 from members where role='Owner'")).rowCount)
    throw Error('Owner exists.')
  const { user } = await auth().api.signUpEmail({ body: { name: 'Nursery owner', email, password } })
  if (!user || !(await auth().api.signInEmail({ body: { email, password } })))
    throw Error('Account creation failed')
  await pool.query("INSERT INTO members(id,role) VALUES($1,'Owner')", [user.id])
  console.log('Created owner. Remove bootstrap credentials from your environment.')
} finally {
  await pool.end()
}
