import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { pool, initializeDatabase } from './db.js'

const app = express()
const port = Number(process.env.PORT || 3001)
await initializeDatabase()
app.use(cors())
app.use(express.json({ limit: '12mb' }))

const publicProfile = (row) => ({
  id: row.id, name: row.name, className: row.class_name,
  rollNumber: row.roll_number, photo: row.photo, gender: row.gender || '', createdAt: row.created_at,
})
const descriptorFrom = (row) => typeof row.descriptor === 'string' ? JSON.parse(row.descriptor) : row.descriptor
const isUniqueViolation = (error) => error.code === '23505'

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))
app.get('/api/profiles', async (_req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM profiles ORDER BY created_at DESC, id DESC')
    res.json(rows.map((row) => ({ ...publicProfile(row), descriptor: descriptorFrom(row) })))
  } catch (error) { next(error) }
})
app.post('/api/profiles', async (req, res) => {
  const { name, className, rollNumber, photo, gender, descriptor } = req.body || {}
  if (![name, className, rollNumber, photo].every((v) => typeof v === 'string' && v.trim())) return res.status(400).json({ error: 'Please complete all fields and capture a photo.' })
  if (!['Male', 'Female'].includes(gender)) return res.status(400).json({ error: 'Please select Male or Female.' })
  if (!photo.startsWith('data:image/')) return res.status(400).json({ error: 'Please provide a valid photo.' })
  if (!Array.isArray(descriptor) || descriptor.length !== 128 || descriptor.some((v) => !Number.isFinite(v))) return res.status(400).json({ error: 'A valid face descriptor is required. Try capturing again.' })
  try {
    const { rows } = await pool.query('INSERT INTO profiles (name, class_name, roll_number, photo, descriptor, gender) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *', [name.trim(), className.trim(), rollNumber.trim(), photo, JSON.stringify(descriptor), gender])
    return res.status(201).json({ ...publicProfile(rows[0]), descriptor: descriptorFrom(rows[0]) })
  } catch (error) {
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'That roll number is already registered in this class.' })
    console.error(error); return res.status(500).json({ error: 'Could not save this profile.' })
  }
})
app.put('/api/profiles/:id', async (req, res) => {
  const { name, className, rollNumber, photo, gender, descriptor } = req.body || {}
  if (![name, className, rollNumber, photo].every((v) => typeof v === 'string' && v.trim())) return res.status(400).json({ error: 'Please complete all fields and capture a photo.' })
  if (!['Male', 'Female'].includes(gender)) return res.status(400).json({ error: 'Please select Male or Female.' })
  if (!photo.startsWith('data:image/')) return res.status(400).json({ error: 'Please provide a valid photo.' })
  if (!Array.isArray(descriptor) || descriptor.length !== 128 || descriptor.some((v) => !Number.isFinite(v))) return res.status(400).json({ error: 'A valid face descriptor is required. Try capturing again.' })
  try {
    const id = Number(req.params.id)
    const { rows } = await pool.query('UPDATE profiles SET name=$1, class_name=$2, roll_number=$3, photo=$4, descriptor=$5, gender=$6 WHERE id=$7 RETURNING *', [name.trim(), className.trim(), rollNumber.trim(), photo, JSON.stringify(descriptor), gender, id])
    if (!rows[0]) return res.status(404).json({ error: 'Profile not found.' })
    return res.json({ ...publicProfile(rows[0]), descriptor: descriptorFrom(rows[0]) })
  } catch (error) {
    if (isUniqueViolation(error)) return res.status(409).json({ error: 'That roll number is already registered in this class.' })
    console.error(error); return res.status(500).json({ error: 'Could not update this profile.' })
  }
})
app.delete('/api/profiles/:id', async (req, res) => {
  try {
    const result = await pool.query('DELETE FROM profiles WHERE id=$1', [Number(req.params.id)])
    if (!result.rowCount) return res.status(404).json({ error: 'Profile not found.' })
    res.status(204).end()
  } catch (error) { console.error(error); res.status(500).json({ error: 'Could not delete this profile.' }) }
})
const serverDateTime = () => {
  const now = new Date(); const pad = (value) => String(value).padStart(2, '0')
  return { date: `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`, checkInTime: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` }
}
const validDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false
  const [y,m,d] = value.split('-').map(Number); const parsed = new Date(Date.UTC(y,m-1,d))
  return parsed.getUTCFullYear()===y && parsed.getUTCMonth()===m-1 && parsed.getUTCDate()===d
}
const attendanceDate = (req, res) => {
  const date = req.query.date
  if (!validDate(date)) { res.status(400).json({ error: 'Provide a valid date in YYYY-MM-DD format.' }); return null }
  return date
}
app.get('/api/attendance/today', (_req,res) => res.json({ date: serverDateTime().date }))
app.post('/api/attendance/mark', async (req,res) => {
  const studentId = Number(req.body?.studentId)
  if (!Number.isInteger(studentId) || studentId<=0) return res.status(400).json({ error: 'A valid student ID is required.' })
  try {
    const profile = await pool.query('SELECT id FROM profiles WHERE id=$1',[studentId])
    if (!profile.rowCount) return res.status(404).json({ error: 'Student profile not found.' })
    const {date,checkInTime}=serverDateTime()
    const result=await pool.query('INSERT INTO attendance (student_id,date,check_in_time) VALUES ($1,$2,$3) ON CONFLICT (student_id,date) DO NOTHING RETURNING check_in_time',[studentId,date,checkInTime])
    if (result.rowCount) return res.status(201).json({status:'marked',date,check_in_time:result.rows[0].check_in_time})
    const existing=await pool.query('SELECT check_in_time FROM attendance WHERE student_id=$1 AND date=$2',[studentId,date])
    return res.json({status:'already-marked',date,check_in_time:existing.rows[0].check_in_time})
  } catch(error) { console.error(error); return res.status(500).json({error:'Could not record attendance.'}) }
})
app.get('/api/attendance', async (req,res) => {
  const date=attendanceDate(req,res); if(!date)return
  try { const {rows}=await pool.query(`SELECT p.id,p.name,p.class_name AS "className",p.roll_number AS "rollNumber",p.gender,p.photo,a.check_in_time AS "checkInTime",CASE WHEN a.student_id IS NULL THEN 'absent' ELSE 'present' END AS status FROM profiles p LEFT JOIN attendance a ON a.student_id=p.id AND a.date=$1 ORDER BY p.created_at DESC,p.id DESC`,[date]); res.json({date,students:rows}) }
  catch(error){console.error(error);res.status(500).json({error:'Could not retrieve attendance.'})}
})
app.get('/api/attendance/summary', async (req,res) => {
  const date=attendanceDate(req,res); if(!date)return
  try { const {rows}=await pool.query(`SELECT COUNT(p.id)::int AS "totalRegistered",COUNT(a.student_id)::int AS "totalPresent" FROM profiles p LEFT JOIN attendance a ON a.student_id=p.id AND a.date=$1`,[date]); const row=rows[0]; res.json({date,totalRegistered:row.totalRegistered,totalPresent:row.totalPresent,totalAbsent:row.totalRegistered-row.totalPresent}) }
  catch(error){console.error(error);res.status(500).json({error:'Could not retrieve attendance summary.'})}
})
app.use((err,_req,res,_next)=>{console.error(err);res.status(err.status||500).json({error:err.type==='entity.too.large'?'That photo is too large. Please capture another.':'Something went wrong.'})})
export default app

if (process.env.VERCEL !== '1') {
  app.listen(port,()=>console.log(`Student profile API listening at http://localhost:${port}`))
}
