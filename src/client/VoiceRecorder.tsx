import { useEffect, useRef, useState } from 'react'
import { formatDuration } from '../shared/doc'
import { api, errorText } from './api'
import { IconMic } from './icons'

const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
const MAX_SECONDS = 2 * 60 * 60

type State = 'idle' | 'asking' | 'recording' | 'saving' | 'unsaved'

const microphoneError = (error: unknown): string => {
  const name = (error as DOMException)?.name
  if (name === 'NotAllowedError') return 'The microphone is blocked. Allow it for this page in your browser, then try again.'
  if (name === 'NotFoundError') return 'No microphone was found.'
  return 'The microphone could not be started. Another app may be using it.'
}

interface Props {
  onRecorded: (src: string, seconds: number, writeOut: boolean) => void
  onBusy: (busy: boolean) => void
}

/** Records a voice note. A recording that cannot be saved is kept so it can be tried again. */
export function VoiceRecorder({ onRecorded, onBusy }: Props) {
  const [state, setState] = useState<State>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const discard = useRef(false)
  const alive = useRef(true)
  const writeOut = useRef(false)
  const finished = useRef<{ file: Blob; seconds: number } | null>(null)

  useEffect(() => onBusy(state !== 'idle'), [state, onBusy])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      discard.current = true
      if (recorder.current?.state === 'recording') recorder.current.stop()
    }
  }, [])

  const save = async () => {
    if (!finished.current) return
    setState('saving')
    setError(null)
    try {
      const src = await api.addRecording(finished.current.file)
      if (!alive.current) return
      onRecorded(src, finished.current.seconds, writeOut.current)
      finished.current = null
      setState('idle')
    } catch (err) {
      setError(errorText(err))
      setState('unsaved')
    }
  }

  const start = async () => {
    setError(null)
    setState('asking')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) return stream.getTracks().forEach((t) => t.stop())
      const tracks = stream.getTracks()
      const active = new MediaRecorder(stream, {
        mimeType: FORMATS.find((f) => MediaRecorder.isTypeSupported(f)),
        audioBitsPerSecond: 32_000
      })
      const chunks: Blob[] = []
      const startedAt = performance.now()
      const elapsed = () => (performance.now() - startedAt) / 1000
      const clock = window.setInterval(() => {
        setSeconds(elapsed())
        if (elapsed() > MAX_SECONDS) active.stop()
      }, 250)
      active.ondataavailable = (event) => chunks.push(event.data)
      // Also runs when the microphone is unplugged, so what was said until then is kept.
      active.onstop = () => {
        window.clearInterval(clock)
        tracks.forEach((t) => t.stop())
        if (discard.current) {
          if (alive.current) setState('idle')
          return
        }
        finished.current = { file: new Blob(chunks, { type: active.mimeType }), seconds: Math.max(1, Math.round(elapsed())) }
        void save()
      }
      discard.current = false
      writeOut.current = false
      recorder.current = active
      active.start(1000)
      setSeconds(0)
      setState('recording')
    } catch (err) {
      stream?.getTracks().forEach((t) => t.stop())
      setError(microphoneError(err))
      setState('idle')
    }
  }

  const throwAway = () => {
    discard.current = true
    finished.current = null
    setError(null)
    if (recorder.current?.state === 'recording') recorder.current.stop()
    else setState('idle')
  }

  return (
    <>
      <button
        type="button"
        className="insert-btn"
        onClick={() => void start()}
        disabled={state !== 'idle'}
        title="Record a voice note"
        aria-label="Record a voice note"
      >
        <IconMic size={17} />
        <span aria-hidden="true">Record</span>
      </button>
      {(state !== 'idle' || error) && (
        <div className="recorder-bar" role={error ? 'alert' : 'status'}>
          {error && <span>{error}</span>}
          {state === 'asking' && <span>Waiting for the microphone…</span>}
          {state === 'saving' && <span>Saving your voice note…</span>}
          {state === 'recording' && (
            <>
              <span className="rec-dot" aria-hidden="true" />
              <span aria-live="off">Recording {formatDuration(seconds)}</span>
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  writeOut.current = true
                  recorder.current?.stop()
                }}
              >
                Stop and write it out
              </button>
              <button type="button" className="btn-soft" onClick={() => recorder.current?.stop()}>
                Keep only the sound
              </button>
            </>
          )}
          {state === 'unsaved' && (
            <button type="button" className="btn-primary" onClick={() => void save()}>
              Try again
            </button>
          )}
          {(state === 'recording' || state === 'unsaved') && (
            <button type="button" className="btn-soft" onClick={throwAway}>
              Discard
            </button>
          )}
          {state === 'idle' && error && (
            <button type="button" className="btn-soft" onClick={() => setError(null)}>
              Dismiss
            </button>
          )}
        </div>
      )}
    </>
  )
}
