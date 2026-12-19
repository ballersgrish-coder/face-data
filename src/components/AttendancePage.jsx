import { useEffect, useMemo, useState } from 'react'
import { BookOpen, CalendarDays, Check, Circle, CircleCheck, ChevronLeft, ChevronRight, Hash, LoaderCircle, Users, X } from 'lucide-react'
import { getAttendance, getAttendanceSummary, getServerToday } from '../api.js'

const dateKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
const dateFromKey = (value) => {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export default function AttendancePage() {
  const [today, setToday] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [visibleMonth, setVisibleMonth] = useState(null)
  const [students, setStudents] = useState([])
  const [summary, setSummary] = useState(null)
  const [loadingToday, setLoadingToday] = useState(true)
  const [loadingAttendance, setLoadingAttendance] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getServerToday().then(({ date }) => {
      if (!active) return
      setToday(date)
      setSelectedDate(date)
      setVisibleMonth(dateFromKey(date))
    }).catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoadingToday(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedDate) return undefined
    let active = true
    setLoadingAttendance(true)
    setError('')
    Promise.all([getAttendance(selectedDate), getAttendanceSummary(selectedDate)])
      .then(([attendance, totals]) => {
        if (!active) return
        setStudents(attendance.students)
        setSummary(totals)
      }).catch((requestError) => { if (active) setError(requestError.message) })
      .finally(() => { if (active) setLoadingAttendance(false) })
    return () => { active = false }
  }, [selectedDate])

  const calendarDays = useMemo(() => {
    if (!visibleMonth) return []
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay())
    return Array.from({ length: 42 }, (_, index) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + index))
  }, [visibleMonth])

  const chooseDate = (day) => {
    setSelectedDate(dateKey(day))
    if (day.getMonth() !== visibleMonth.getMonth() || day.getFullYear() !== visibleMonth.getFullYear()) {
      setVisibleMonth(new Date(day.getFullYear(), day.getMonth(), 1))
    }
  }

  const presentStudents = students.filter((student) => student.status === 'present')
  const absentStudents = students.filter((student) => student.status !== 'present')

  return <>
    <div className="eyebrow"><span className="eyebrow-dot" /> DAILY ROSTER</div>
    <h1>Attendance</h1>
    <p className="page-intro">Review each student’s attendance by date.</p>
    <section className="panel attendance-calendar-panel" aria-label="Attendance calendar">
      <div className="attendance-calendar-heading">
        <div><div className="section-heading"><div className="step-icon"><CalendarDays size={18} /></div><div><h2>Choose a date</h2><p>Attendance is recorded using the server’s date and time.</p></div></div></div>
        {visibleMonth && <div className="calendar-month-controls"><button className="icon-button calendar-nav" type="button" aria-label="Previous month" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1))}><ChevronLeft size={18} /></button><strong>{new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(visibleMonth)}</strong><button className="icon-button calendar-nav" type="button" aria-label="Next month" onClick={() => setVisibleMonth(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1))}><ChevronRight size={18} /></button></div>}
      </div>
      <div className="attendance-calendar-grid" role="grid" aria-label="Calendar dates">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <span className="calendar-weekday" role="columnheader" key={day}>{day}</span>)}
        {calendarDays.map((day) => {
          const key = dateKey(day)
          const classes = ['calendar-day', day.getMonth() !== visibleMonth?.getMonth() ? 'outside-month' : '', key === selectedDate ? 'selected' : '', key === today ? 'today' : ''].filter(Boolean).join(' ')
          return <button className={classes} type="button" role="gridcell" aria-label={new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(day)} aria-pressed={key === selectedDate} key={key} onClick={() => chooseDate(day)}>{day.getDate()}</button>
        })}
      </div>
      <div className="calendar-legend"><span><i className="legend-today" /> Today</span><span><i className="legend-selected" /> Selected date</span>{today && selectedDate !== today && <button type="button" className="today-link" onClick={() => { setSelectedDate(today); setVisibleMonth(dateFromKey(today)) }}>Go to today</button>}</div>
    </section>

    <div className="attendance-list-heading"><div><h2>{selectedDate ? new Intl.DateTimeFormat(undefined, { dateStyle: 'full' }).format(dateFromKey(selectedDate)) : 'Loading attendance date…'}</h2><p>{loadingAttendance ? 'Updating the roster…' : summary ? `${summary.totalPresent} / ${summary.totalRegistered} Present` : 'Attendance summary'}</p></div><span className="count-pill"><Users size={13} /> {summary?.totalRegistered ?? '—'} students</span></div>
    {error && <div className="status-banner error">{error}</div>}
    {(loadingToday || loadingAttendance) ? <div className="empty-state"><LoaderCircle className="spin" size={22} style={{ margin: '0 auto 9px' }} />Loading attendance…</div> : students.length ? <div className="attendance-groups">
      {[{ label: 'Present', status: 'present', people: presentStudents }, { label: 'Absent', status: 'absent', people: absentStudents }].map((group) => group.people.length > 0 && <section className={`attendance-group ${group.status}`} aria-label={`${group.label} students`} key={group.status}>
        <h3 className="attendance-group-heading">{group.label} ({group.people.length})</h3>
        <div className="attendance-grid">{group.people.map((student) => <article className={`attendance-student-card ${group.status}`} key={student.id}>
        <img src={student.photo} alt={`${student.name} profile`} />
        <div className="attendance-student-info"><h3>{student.name} {student.gender === 'Male' ? <span className="gender-symbol" aria-label="Male">♂</span> : student.gender === 'Female' ? <span className="gender-symbol" aria-label="Female">♀</span> : null}</h3><p><BookOpen size={13} /> {student.className}</p><p><Hash size={13} /> Roll {student.rollNumber}</p></div>
        <div className={`attendance-status ${student.status}`}>
          {student.status === 'present' ? <><span className="attendance-status-label"><CircleCheck size={18} strokeWidth={2.6} /> Present</span><small>{student.checkInTime}</small></> : <><span className="attendance-status-label"><Circle size={18} strokeWidth={2.5} /> Absent</span></>}
        </div>
      </article>)}</div>
      </section>)}
    </div> : !error && <div className="empty-state"><div className="empty-icon"><Users size={20} /></div>No students are registered yet.</div>}
  </>
}
