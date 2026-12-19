import { useEffect, useRef, useState } from 'react'
import { Camera as CameraIcon, CameraOff, RefreshCw } from 'lucide-react'

export default function Camera({ onReady, className = '' }) {
  const videoRef = useRef(null)
  const [state, setState] = useState('starting')
  const [error, setError] = useState('')

  useEffect(() => {
    let stream
    let active = true
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setState('error'); setError('This browser cannot access a camera. Try a modern browser over localhost.'); return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        if (!active) { stream.getTracks().forEach((track) => track.stop()); return }
        videoRef.current.srcObject = stream
        await videoRef.current.play()
        if (active) { setState('ready'); onReady?.(videoRef.current) }
      } catch (e) {
        if (!active) return
        setState('error')
        setError(e.name === 'NotAllowedError' || e.name === 'SecurityError' ? 'Camera access is blocked. Allow camera permission in your browser settings, then try again.' : e.name === 'NotFoundError' ? 'No camera was found. Connect a camera and try again.' : 'The camera could not start. Check that it is not being used by another app.')
      }
    }
    start()
    return () => { active = false; stream?.getTracks().forEach((track) => track.stop()) }
  }, [onReady])

  return <div className={`camera-frame ${className}`}>
    <video ref={videoRef} className={state === 'ready' ? 'camera-video' : 'hidden'} autoPlay muted playsInline />
    {state !== 'ready' && <div className="camera-placeholder">{state === 'error' ? <CameraOff size={28} /> : <RefreshCw size={25} className="spin" />}<span>{state === 'error' ? error : 'Starting your camera…'}</span>{state === 'error' && <small>Camera access works on localhost or a secure connection.</small>}</div>}
    {state === 'ready' && <div className="camera-live"><span className="live-dot" /> LIVE</div>}
  </div>
}

export function CaptureButton({ onClick, disabled }) { return <button className="button button-primary" onClick={onClick} disabled={disabled}><CameraIcon size={17} /> Capture photo</button> }
