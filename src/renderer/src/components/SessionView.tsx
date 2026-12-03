import { useEffect, useState } from 'react'
import type { Session } from '@shared/types'
import { formatDateTime, mergeSegments } from '@shared/transcript'
import { StatusBadge } from './StatusBadge'

interface Props {
  session: Session
  otherRecording: boolean
  onStart(): Promise<void>
  onStop(): Promise<void>
  onExport(): Promise<unknown>
  onDelete(): Promise<void>
}

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':')
}

function useElapsed(session: Session): string | null {
  const [now, setNow] = useState(Date.now())
  const recording = session.status === 'recording'
  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [recording])
  if (!session.startedAt) return null
  const end = session.endedAt ? Date.parse(session.endedAt) : now
  return formatElapsed(end - Date.parse(session.startedAt))
}

export function SessionView({ session, otherRecording, onStart, onStop, onExport, onDelete }: Props) {
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const elapsed = useElapsed(session)
  const messages = mergeSegments(session.segments)

  useEffect(() => setConfirmDelete(false), [session.id])

  const act = async (fn: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="session-view">
      <header className="session-header">
        <div>
          <h1>
            {session.name} <StatusBadge status={session.status} />
          </h1>
          <p className="muted small">
            {session.startedAt ? `Início: ${formatDateTime(session.startedAt)}` : 'Ainda não iniciada'}
            {session.endedAt && ` · Fim: ${formatDateTime(session.endedAt)}`}
            {elapsed && ` · Duração: ${elapsed}`}
            {session.saveAudio && ' · Áudio será salvo'}
          </p>
        </div>
        <div className="actions">
          {session.status === 'idle' && (
            <button className="primary" disabled={busy || otherRecording} onClick={() => void act(onStart)}>
              ● Iniciar gravação
            </button>
          )}
          {session.status === 'recording' && (
            <button className="danger" disabled={busy} onClick={() => void act(onStop)}>
              ■ Parar
            </button>
          )}
          {session.status === 'done' && (
            <button className="primary" disabled={busy} onClick={() => void act(onExport)}>
              ⬇ Baixar TXT
            </button>
          )}
          {session.status !== 'recording' &&
            session.status !== 'processing' &&
            (confirmDelete ? (
              <>
                <button className="danger" disabled={busy} onClick={() => void act(onDelete)}>
                  Confirmar exclusão
                </button>
                <button disabled={busy} onClick={() => setConfirmDelete(false)}>
                  Cancelar
                </button>
              </>
            ) : (
              <button disabled={busy} onClick={() => setConfirmDelete(true)}>
                Excluir
              </button>
            ))}
        </div>
      </header>

      {session.error && <div className="alert">{session.error}</div>}
      {otherRecording && session.status === 'idle' && (
        <p className="alert">Já existe outra sessão gravando. Pare-a antes de iniciar esta.</p>
      )}

      <div className="transcript">
        {session.status === 'recording' && (
          <p className="recording-banner">
            <span className="dot" /> Gravando {elapsed}. A transcrição será feita quando você parar.
          </p>
        )}
        {messages.length === 0 && session.status !== 'recording' && (
          <p className="muted">
            {session.status === 'idle'
              ? 'Clique em "Iniciar gravação" para começar.'
              : 'Nenhuma fala transcrita nesta sessão.'}
          </p>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.speaker === 'Você' ? 'me' : 'other'}`}>
            <div className="msg-meta">
              <strong>{m.speaker}</strong> · {formatDateTime(m.start)}
            </div>
            <div className="msg-text">{m.text}</div>
          </div>
        ))}
      </div>
    </section>
  )
}
