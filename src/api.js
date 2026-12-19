const request = async (url, options) => {
  let response
  try { response = await fetch(url, options) }
  catch { throw new Error('Cannot reach the server. Make sure the backend is running on port 3001.') }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(body.error || 'The request could not be completed.')
  }
  return response.status === 204 ? null : response.json()
}

export const getProfiles = () => request('/api/profiles')
export const createProfile = (profile) => request('/api/profiles', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) })
export const updateProfile = (id, profile) => request(`/api/profiles/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(profile) })
export const deleteProfile = (id) => request(`/api/profiles/${id}`, { method: 'DELETE' })
export const getServerToday = () => request('/api/attendance/today')
export const markAttendance = (studentId) => request('/api/attendance/mark', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId }) })
export const getAttendance = (date) => request(`/api/attendance?date=${encodeURIComponent(date)}`)
export const getAttendanceSummary = (date) => request(`/api/attendance/summary?date=${encodeURIComponent(date)}`)
