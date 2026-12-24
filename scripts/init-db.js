import dotenv from 'dotenv'
import fs from 'node:fs/promises'
import { getMigrations } from 'better-auth/db/migration'
import { pool, auth } from '../lib/auth.js'
import { starter } from './seed.js'
dotenv.config({ path: ['.env.local', '.env'], quiet: true })
pool.options.connectionString = process.env.DATABASE_URL
try {
  const { runMigrations } = await getMigrations(auth().options)
  await runMigrations()
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    await c.query('select pg_advisory_xact_lock(7916052)')
    await c.query(
      'CREATE TABLE IF NOT EXISTS verdant_migrations(name text primary key, applied timestamptz default now())',
    )
    for (const name of (await fs.readdir('db/migrations')).filter((s) => s.endsWith('.sql')).sort()) {
      if ((await c.query('select 1 from verdant_migrations where name=$1', [name])).rowCount) continue
      await c.query(await fs.readFile('db/migrations/' + name, 'utf8'))
      if (name.startsWith('001') && !(await c.query('select 1 from products limit 1')).rowCount) {
        for (const p of starter)
          await c.query(
            'INSERT INTO products(id,name,category,price,stock,unit,tag,care,description,image) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
            p,
          )
      }
      await c.query('insert into verdant_migrations(name) values($1)', [name])
      console.log('Applied', name)
    }
    await c.query('COMMIT')
  } catch (e) {
    await c.query('ROLLBACK')
    throw e
  } finally {
    c.release()
  }
  console.log('Database ready.')
} finally {
  await pool.end()
}
