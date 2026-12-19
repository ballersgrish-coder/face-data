import { BookOpen, Hash, Trash2 } from 'lucide-react'

export default function ProfileCard({ profile, onDelete, deleting = false }) {
  return <article className="profile-card">
    <img src={profile.photo} alt={`${profile.name} profile`} />
    <div className="profile-info"><h3>{profile.name}</h3><p><BookOpen size={14} /> Class {profile.className}</p><p><Hash size={14} /> Roll no. {profile.rollNumber}</p></div>
    {onDelete && <button className="icon-button delete-button" onClick={() => onDelete(profile)} disabled={deleting} title={`Delete ${profile.name}`} aria-label={`Delete ${profile.name}`}><Trash2 size={16} /></button>}
  </article>
}
