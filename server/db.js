import pg from 'pg'

const { Pool } = pg
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Configure it locally or in Vercel project settings.')
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('neon.tech') ? { rejectUnauthorized: false } : undefined,
})
pool.on('error', (error) => console.error('Unexpected Postgres pool error:', error))

export async function initializeDatabase() {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS profiles (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      class_name TEXT NOT NULL,
      roll_number TEXT NOT NULL,
      photo TEXT NOT NULL,
      descriptor TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      gender TEXT NOT NULL DEFAULT '',
      UNIQUE(class_name, roll_number)
    )`)
    await pool.query(`CREATE TABLE IF NOT EXISTS attendance (
      student_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in_time TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (student_id, date)
    )`)
    console.log('Postgres connected and tables are ready.')
  } catch (error) {
    console.error('Postgres connection or schema initialization failed:', error)
    throw error
  }
}
