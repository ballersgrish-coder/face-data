import { useCallback, useEffect, useRef, useState } from 'react'
import { BadgeCheck, BookOpen, CalendarDays, Camera, Check, CircleAlert, Fingerprint, Hash, Info, LoaderCircle, Pencil, ScanFace, ShieldCheck, Sparkles, UserRoundPlus, Users, X } from 'lucide-react'
import CameraView, { CaptureButton } from './components/Camera.jsx'
import AttendancePage from './components/AttendancePage.jsx'
import ProfileCard from './components/ProfileCard.jsx'
import { createProfile, deleteProfile, getProfiles, markAttendance, updateProfile } from './api.js'
import { compareDescriptors, getDescriptor, loadFaceModels } from './face.js'

const threshold = 0.6

export default function App() {
  const [page, setPage] = useState('register')
  const [profiles, setProfiles] = useState([])
  const [form, setForm] = useState({ name: '', className: '', rollNumber: '', gender: 'Male' })
  const [photo, setPhoto] = useState('')
  const [duplicateProfile, setDuplicateProfile] = useState(null)
  const [editingProfile, setEditingProfile] = useState(null)
  const [returnToCheck, setReturnToCheck] = useState(false)
  const [video, setVideo] = useState(null)
  const [models, setModels] = useState('loading')
  const [modelError, setModelError] = useState('')
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanStatus, setScanStatus] = useState('idle')
  const [match, setMatch] = useState(null)
  const [attendanceResult, setAttendanceResult] = useState(null)
  const [toast, setToast] = useState(null)
  const [loadingProfiles, setLoadingProfiles] = useState(true)
  const [deletingId, setDeletingId] = useState(null)
  const videoRef = useRef(null)
  const lastScanRef = useRef(0)
  const scanBusyRef = useRef(false)
  const scanEnabledRef = useRef(false)
  const lastAttendanceProfileRef = useRef(null)

  const notify = useCallback((message, type = 'success') => {
    setToast({ message, type })
    window.setTimeout(() => setToast(null), 3200)
  }, [])
  const onCameraReady = useCallback((el) => { setVideo(el); videoRef.current = el }, [])
  const recordAttendance = useCallback(async (profileId) => {
    try {
      const result = await markAttendance(profileId)
      setAttendanceResult({ profileId, status: result.status, time: result.check_in_time })
    } catch (error) {
      setAttendanceResult({ profileId, status: 'error', message: error.message })
    }
  }, [])

  const refreshProfiles = useCallback(async () => {
    setLoadingProfiles(true)
    try { setProfiles(await getProfiles()) }
    catch (e) { notify(e.message, 'error') }
    finally { setLoadingProfiles(false) }
  }, [notify])

  useEffect(() => { refreshProfiles() }, [refreshProfiles])
  useEffect(() => {
    let active = true
    loadFaceModels().then(() => { if (active) setModels('ready') }).catch((error) => {
      console.error('Face models failed to load', error)
      if (active) { setModels('error'); setModelError('Face models could not be downloaded. Check your internet connection and reload the page.') }
    })
    return () => { active = false }
  }, [])
  useEffect(() => { scanEnabledRef.current = scanning }, [scanning])

  const capture = () => {
    const el = videoRef.current
    if (!el || el.readyState < 2) { notify('The camera is still starting. Try again in a moment.', 'error'); return }
    const canvas = document.createElement('canvas')
    canvas.width = el.videoWidth; canvas.height = el.videoHeight
    canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height)
    setPhoto(canvas.toDataURL('image/jpeg', 0.88))
  }
  const saveProfile = async (event) => {
    event.preventDefault()
    if (loadingProfiles) { notify('Student profiles are still loading. Try again in a moment.', 'error'); return }
    if (!photo) { notify('Capture a photo before saving your profile.', 'error'); return }
    setBusy(true)
    try {
      if (models !== 'ready') await loadFaceModels()
      const image = new Image()
      image.src = photo
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject })
      const descriptor = await getDescriptor(image)
      if (!descriptor) { notify('No face detected. Use a clear, well-lit photo with one face in view.', 'error'); return }
      if (!editingProfile) {
        let nearest = null
        for (const profile of profiles) {
          const distance = compareDescriptors(descriptor, profile.descriptor)
          if (!nearest || distance < nearest.distance) nearest = { profile, distance }
        }
        if (nearest?.distance <= threshold) {
          setDuplicateProfile(nearest.profile)
          notify('This person is already registered', 'error')
          return
        }
      }
      const saved = editingProfile
        ? await updateProfile(editingProfile.id, { ...form, photo, descriptor })
        : await createProfile({ ...form, photo, descriptor })
      const shouldReturnToCheck = returnToCheck
      if (editingProfile) {
        setProfiles((current) => current.map((profile) => profile.id === saved.id ? saved : profile))
        if (match?.profile.id === saved.id) setMatch({ ...match, profile: saved })
      } else setProfiles((current) => [saved, ...current])
      setForm({ name: '', className: '', rollNumber: '', gender: 'Male' }); setPhoto('')
      setDuplicateProfile(null); setEditingProfile(null)
      setReturnToCheck(false)
      if (shouldReturnToCheck) setPage('check')
      notify(`${saved.name}’s profile has been ${editingProfile ? 'updated' : 'saved'}.`)
    } catch (error) { notify(error.message || 'Face processing failed. Please try again.', 'error') }
    finally { setBusy(false) }
  }
  const editMatchedProfile = (profile, fromCheck = false) => {
    if (fromCheck) { stopScan(); setPage('register') }
    setReturnToCheck(fromCheck)
    setEditingProfile(profile)
    setDuplicateProfile(null)
    setForm({ name: profile.name, className: profile.className, rollNumber: profile.rollNumber, gender: profile.gender || 'Male' })
    setPhoto(profile.photo)
  }
  const cancelEdit = () => {
    if (returnToCheck) setPage('check')
    setReturnToCheck(false)
    setEditingProfile(null); setDuplicateProfile(null)
    setForm({ name: '', className: '', rollNumber: '', gender: 'Male' }); setPhoto('')
  }
  const removeProfile = async (profile) => {
    setDeletingId(profile.id)
    try {
      await deleteProfile(profile.id)
      setProfiles((current) => current.filter((item) => item.id !== profile.id))
      if (match?.profile.id === profile.id) setMatch(null)
      notify(`${profile.name}’s profile was removed.`)
    } catch (error) { notify(error.message, 'error') }
    finally { setDeletingId(null) }
  }

  useEffect(() => {
    if (!scanning || models !== 'ready') return undefined
    let timer
    const scan = async () => {
      if (!scanEnabledRef.current || scanBusyRef.current) return
      if (Date.now() - lastScanRef.current < 1800) return
      const el = videoRef.current
      if (!el || el.readyState < 2) return
      scanBusyRef.current = true
      lastScanRef.current = Date.now()
      try {
        const descriptor = await getDescriptor(el)
        if (!scanEnabledRef.current) return
        if (!descriptor) {
          if (!match) setScanStatus('looking')
        } else if (!profiles.length) {
          lastAttendanceProfileRef.current = null
          setAttendanceResult(null)
          setScanStatus('empty')
        } else {
          let nearest = null
          for (const profile of profiles) {
            const distance = compareDescriptors(descriptor, profile.descriptor)
            if (!nearest || distance < nearest.distance) nearest = { profile, distance }
          }
          if (nearest?.distance <= threshold) {
            setMatch({ profile: nearest.profile, score: Math.round(Math.max(0, (1 - nearest.distance / threshold) * 100)) })
            setScanStatus('matched')
            if (lastAttendanceProfileRef.current !== nearest.profile.id) {
              lastAttendanceProfileRef.current = nearest.profile.id
              setAttendanceResult({ profileId: nearest.profile.id, status: 'marking' })
              recordAttendance(nearest.profile.id)
            }
          } else {
            lastAttendanceProfileRef.current = null
            setAttendanceResult(null)
            setMatch(null); setScanStatus('not-found')
          }
        }
      } catch (error) { console.error('Scan failed', error); setScanStatus('processing-error') }
      finally { scanBusyRef.current = false }
    }
    timer = window.setInterval(scan, 350)
    return () => window.clearInterval(timer)
  }, [scanning, models, profiles, match, recordAttendance])

  const startScan = () => {
    if (models !== 'ready') { setScanStatus('models'); return }
    lastAttendanceProfileRef.current = null; setAttendanceResult(null)
    setMatch(null); setScanStatus('looking'); lastScanRef.current = 0; setScanning(true)
  }
  const stopScan = () => { setScanning(false); setScanStatus('idle') }

  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><div className="brand-icon"><ScanFace size={22} /></div><div><div className="brand-name">Student Profile</div><div className="brand-sub">Recognition system</div></div></div>
      <nav className="nav-tabs" aria-label="Main navigation">
        <button className={`nav-tab ${page === 'register' ? 'active' : ''}`} onClick={() => { stopScan(); setPage('register') }}><UserRoundPlus size={16} /> Register</button>
        <button className={`nav-tab ${page === 'check' ? 'active' : ''}`} onClick={() => { setPage('check'); setScanStatus('idle') }}><ScanFace size={16} /> Check</button>
        <button className={`nav-tab ${page === 'attendance' ? 'active' : ''}`} onClick={() => { stopScan(); setPage('attendance') }}><CalendarDays size={16} /> Attendance</button>
      </nav>
    </header>

    <main className="page">
      {page === 'register' ? <>
        <div className="eyebrow"><span className="eyebrow-dot" /> STUDENT DIRECTORY</div>
        <h1>Build your student directory</h1>
        <p className="page-intro">Register a profile with a photo, then find it instantly with a quick face scan.</p>
        <div className="register-layout">
          <section className="panel form-panel">
            <div className="section-heading"><div className="step-icon"><UserRoundPlus size={18} /></div><div><h2>{editingProfile ? 'Modify student details' : 'Student details'}</h2><p>{editingProfile ? 'Update the matched profile information' : 'Enter the profile information'}</p></div></div>
            {duplicateProfile && <div className="duplicate-notice" role="alert">
              <strong>This person is already registered</strong>
              <div className="duplicate-profile"><img src={duplicateProfile.photo} alt={`${duplicateProfile.name} profile`} /><div><b>{duplicateProfile.name}</b><span>Class / grade: {duplicateProfile.className}</span><span>Roll number: {duplicateProfile.rollNumber}</span><span>Gender: {duplicateProfile.gender || 'Not set'}</span></div></div>
              <button type="button" className="button button-secondary" onClick={() => editMatchedProfile(duplicateProfile)}>Edit / Modify Profile</button>
            </div>}
            <form onSubmit={saveProfile}>
              <div className="field"><label htmlFor="name">Full name</label><input id="name" autoComplete="name" placeholder="e.g. Aanya Sharma" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={100} /></div>
              <div className="field"><label htmlFor="className">Class / grade</label><input id="className" placeholder="e.g. Grade 10 - A" value={form.className} onChange={(e) => setForm({ ...form, className: e.target.value })} required maxLength={50} /></div>
              <div className="field"><label htmlFor="rollNumber">Roll number</label><input id="rollNumber" placeholder="e.g. 24" value={form.rollNumber} onChange={(e) => setForm({ ...form, rollNumber: e.target.value })} required maxLength={30} /></div>
              <div className="field"><label htmlFor="gender">Gender</label><select id="gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} required><option value="Male">Male</option><option value="Female">Female</option></select></div>
              <div className="divider" />
              <div className="section-heading"><div className="step-icon"><Camera size={17} /></div><div><h2>Student photo</h2><p>Look toward the camera in even light</p></div></div>
              {photo ? <img className="capture-preview" src={photo} alt="Captured student preview" /> : <CameraView onReady={onCameraReady} />}
              <div className="camera-actions">
                {photo ? <button type="button" className="button button-secondary" onClick={() => setPhoto('')}><X size={16} /> Retake photo</button> : <CaptureButton onClick={capture} disabled={!video} />}
                {photo && <span className="status-banner success" style={{ margin: 0, flex: 1 }}><Check size={15} /> Photo ready</span>}
              </div>
              <button className="button button-primary button-full" type="submit" disabled={busy || !photo || models === 'loading'}>{busy ? <><LoaderCircle size={16} className="spin" /> Processing profile…</> : models === 'loading' ? <><LoaderCircle size={16} className="spin" /> Loading face recognition…</> : <><BadgeCheck size={17} /> {editingProfile ? 'Update profile' : 'Save profile'}</>}</button>
              {editingProfile && <button type="button" className="button button-secondary button-full" onClick={cancelEdit}>Cancel edit</button>}
              {models === 'error' && <div className="status-banner error"><CircleAlert size={15} /> {modelError}</div>}
              <p className="privacy-note"><ShieldCheck size={14} /> Photos and face data stay in your local database.</p>
            </form>
          </section>
          <section className="panel camera-panel">
            <div className="section-heading"><div className="step-icon"><Fingerprint size={18} /></div><div><h2>Face recognition</h2><p>Automatic face descriptor validation</p></div></div>
            <div className="status-banner success"><Sparkles size={15} /> Face verification runs locally in your browser before saving.</div>
            <div className="divider" />
            <div className="empty-state" style={{ padding: '34px 25px' }}><div className="empty-icon"><Users size={21} /></div><strong style={{ color: '#48616a', display: 'block', marginBottom: 7 }}>One clear face works best</strong><span>Face forward, remove anything covering your face, and use steady lighting.</span></div>
            <div style={{ marginTop: 18 }} className="status-banner"><CircleAlert size={15} /> Each student can be registered once per class and roll number.</div>
          </section>
        </div>
        <div className="list-heading"><h2>Registered students</h2><span className="count-pill">{profiles.length} {profiles.length === 1 ? 'profile' : 'profiles'}</span></div>
        {loadingProfiles ? <div className="empty-state"><LoaderCircle className="spin" size={22} style={{ margin: '0 auto 9px' }} />Loading student directory…</div> : profiles.length ? <div className="profile-grid">{profiles.map((profile) => <ProfileCard key={profile.id} profile={profile} onDelete={removeProfile} deleting={deletingId === profile.id} />)}</div> : <div className="empty-state"><div className="empty-icon"><Users size={20} /></div>No students registered yet. Your saved profiles will appear here.</div>}
      </> : page === 'check' ? <>
        <div className="eyebrow"><span className="eyebrow-dot" /> INSTANT PROFILE LOOKUP</div>
        <h1>Find a student</h1>
        <p className="page-intro">Look at the camera and we’ll match a face to a saved student profile.</p>
        <div className="check-layout">
          <section className="panel check-panel">
            <div className="section-heading"><div className="step-icon"><ScanFace size={18} /></div><div><h2>Live face scan</h2><p>Keep one face centered in the frame</p></div></div>
            <CameraView onReady={onCameraReady} />
            <div className="scan-row"><span className="scan-hint">{scanning ? 'Scanning every moment · 1.8 sec cooldown' : 'Your camera stays on while this page is open.'}</span>{scanning ? <button className="button button-secondary" onClick={stopScan}><X size={16} /> Stop scan</button> : <button className="button button-primary" onClick={startScan} disabled={!video || models === 'loading'}>{models === 'loading' ? <><LoaderCircle size={16} className="spin" /> Loading models</> : <><ScanFace size={16} /> Start scanning</>}</button>}</div>
            {models === 'error' && <div className="status-banner error"><CircleAlert size={15} /> {modelError}</div>}
            {scanStatus === 'empty' && <div className="status-banner"><Users size={15} /> There are no saved profiles to match yet. Register a student first.</div>}
          </section>
          <section className="panel result-panel">
            <div className="section-heading"><div className="step-icon"><BadgeCheck size={18} /></div><div><h2>Scan result</h2><p>Matched student profile</p></div></div>
            {match ? <article className="student-id-card" key={match.profile.id} aria-label={`${match.profile.name} student ID card`}>
              <header className="id-card-header">
                <div className="id-card-brand"><span className="id-card-brand-icon"><ScanFace size={19} /></span><span><strong>STUDENT PROFILE</strong><small>IDENTITY CARD</small></span></div>
                <button type="button" className="id-card-edit" onClick={() => editMatchedProfile(match.profile, true)} title="Edit Profile" aria-label="Edit Profile"><Pencil size={15} /></button>
              </header>
              <div className="id-card-content">
                <div className="id-card-photo-ring"><img className="id-card-photo" src={match.profile.photo} alt={`${match.profile.name} profile`} /></div>
                <div className="id-card-info">
                  <div className="id-card-status"><span className="id-card-verified"><Check size={12} /> Verified · Match Found</span><span className="id-card-score">{match.score}% match</span></div>
                  <h2 className="id-card-name">{match.profile.name} {match.profile.gender === 'Male' ? <span className="gender-symbol" aria-label="Male">♂</span> : match.profile.gender === 'Female' ? <span className="gender-symbol" aria-label="Female">♀</span> : null}</h2>
                  <span className="id-card-role">REGISTERED STUDENT</span>
                  <div className="id-card-fields">
                    <div className="id-card-field"><BookOpen size={14} /><span><small>CLASS / GRADE</small><strong>{match.profile.className}</strong></span></div>
                    <div className="id-card-field"><Hash size={14} /><span><small>ROLL NUMBER</small><strong>{match.profile.rollNumber}</strong></span></div>
                  </div>
                </div>
              </div>
              {attendanceResult?.profileId === match.profile.id && <div className={`id-card-attendance ${attendanceResult.status}`}>
                {attendanceResult.status === 'marked' ? <>✅ Marked Present</> : attendanceResult.status === 'already-marked' ? <><Info size={14} /> Already marked present today at {attendanceResult.time}</> : attendanceResult.status === 'marking' ? <><LoaderCircle size={14} className="spin" /> Marking attendance…</> : <><CircleAlert size={14} /> {attendanceResult.message || 'Attendance could not be recorded.'}</>}
              </div>}
              <footer className="id-card-footer"><span><ShieldCheck size={13} /> FACE VERIFIED</span><span>STUDENT ID</span></footer>
            </article> : <div className="result-placeholder"><div><div className="empty-icon"><ScanFace size={24} /></div><strong style={{ color: '#5c737b', fontSize: 14 }}>{scanStatus === 'not-found' ? 'No matching profile found' : scanStatus === 'looking' ? 'Looking for a face…' : scanStatus === 'processing-error' ? 'Face scan paused' : 'Ready when you are'}</strong><p>{scanStatus === 'not-found' ? 'We found a face, but it doesn’t match any registered student.' : scanStatus === 'looking' ? 'Center your face in the frame and look toward the camera.' : scanStatus === 'processing-error' ? 'The face could not be processed. Adjust the lighting and try again.' : 'Start the live scan and your matched student details will appear here.'}</p></div></div>}
          </section>
        </div>
        <div className="status-banner" style={{ marginTop: 18 }}><ShieldCheck size={15} /> Matching uses a local face descriptor distance threshold of {threshold.toFixed(1)}. Results depend on lighting and camera quality.</div>
      </> : <AttendancePage />}
    </main>
    {toast && <div className={`toast ${toast.type === 'error' ? 'error' : ''}`}><span>{toast.type === 'error' ? <CircleAlert size={17} /> : <Check size={17} />}</span>{toast.message}</div>}
  </div>
}
