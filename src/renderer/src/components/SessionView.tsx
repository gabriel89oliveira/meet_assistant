import { useEffect, useState } from 'react'
import { CircleAlert, Download, Info, Square, Circle, Trash2 } from 'lucide-react'
import type { Session } from '@shared/types'
import { formatDateTime, formatDuration, formatTime, mergeSegments } from '@shared/transcript'
import { Icon } from './Icon'
import { StatusBadge } from './StatusBadge'

interface Props {
  session: Session
  otherRecording: boolean
  onStart(): Promise<void>
  onStop(): Promise<void>
  onExport(): Promise<unknown>
  onDelete(): Promise<void>
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [active])
  return now
}

export function SessionView({ session, otherRecording, onStart, onStop, onExport, onDelete }: Props) {
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const recording = session.status === 'recording'
  const now = useNow(recording)
  const messages = mergeSegments(session.segments)

  useEffect(() => setConfirmDelete(false), [session.id])

  const elapsed = session.startedAt
    ? formatDuration((session.endedAt ? Date.parse(session.endedAt) : now) - Date.parse(session.startedAt))
    : null

  const meta = [
    session.startedAt ? `Início ${formatDateTime(session.startedAt).slice(0, 16)}` : 'Ainda não iniciada',
    elapsed,
    session.saveAudio ? 'Com áudio salvo' : 'Só texto'
  ].filter(Boolean)

  const act = async (fn: () => Promise<unknown>): Promise<void> => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  const canDelete = !recording && session.status !== 'processing'

  return (
    <section className="page page--chat">
      <header className="g4-header">
        <div>
          <h1 className="g4-header__title title-with-badge">
            {session.name} <StatusBadge status={session.status} />
          </h1>
          <p className="g4-header__sub">{meta.join(' · ')}</p>
        </div>
        <div className="g4-header__actions">
          {canDelete &&
            (confirmDelete ? (
              <>
                <button className="g4-btn g4-btn--ghost" disabled={busy} onClick={() => setConfirmDelete(false)}>
                  Cancelar
                </button>
                <button className="g4-btn btn-danger" disabled={busy} onClick={() => void act(onDelete)}>
                  <Icon as={Trash2} />
                  Excluir de vez
                </button>
              </>
            ) : (
              <button className="g4-btn" disabled={busy} onClick={() => setConfirmDelete(true)}>
                <Icon as={Trash2} />
                Excluir
              </button>
            ))}
          {session.status === 'idle' && (
            <button
              className="g4-btn g4-btn--primary"
              disabled={busy || otherRecording}
              onClick={() => void act(onStart)}
            >
              <Icon as={Circle} />
              Iniciar gravação
            </button>
          )}
          {recording && (
            <button className="g4-btn g4-btn--primary" disabled={busy} onClick={() => void act(onStop)}>
              <Icon as={Square} />
              Parar gravação
            </button>
          )}
          {session.status === 'done' && (
            <button className="g4-btn g4-btn--primary" disabled={busy} onClick={() => void act(onExport)}>
              <Icon as={Download} />
              Baixar TXT
            </button>
          )}
        </div>
      </header>

      {confirmDelete && (
        <div className="g4-callout">
          <Icon as={Info} />
          <div>
            <strong>Excluir esta sessão?</strong>
            A transcrição e o áudio desta sessão saem do seu computador. Não dá para desfazer.
          </div>
        </div>
      )}
      {session.error && (
        <div className="g4-callout callout-danger">
          <Icon as={CircleAlert} />
          <div>
            <strong>A sessão não terminou</strong>
            {session.error}
          </div>
        </div>
      )}
      {otherRecording && session.status === 'idle' && (
        <div className="g4-callout">
          <Icon as={Info} />
          <div>
            <strong>Já existe outra sessão gravando</strong>
            Pare a gravação atual antes de iniciar esta.
          </div>
        </div>
      )}

      <div className="transcript">
        <div className="g4-chat transcript__column">
          {recording && (
            <p className="recording-line">
              <span className="rec-dot" aria-hidden="true" />
              Gravando há {elapsed}. A transcrição começa quando você parar.
            </p>
          )}
          {messages.length === 0 && !recording && (
            <p className="transcript__empty">
              {session.status === 'idle'
                ? 'Clique em “Iniciar gravação” para começar.'
                : 'Nenhuma fala transcrita nesta sessão.'}
            </p>
          )}
          {messages.map((m, i) =>
            m.speaker === 'Você' ? (
              <div key={i} className="msg msg--me">
                <span className="g4-msg-meta">
                  Você · {formatTime(m.start)}
                </span>
                <div className="g4-msg-user">{m.text}</div>
              </div>
            ) : (
              <div key={i} className="msg">
                <span className="g4-msg-meta">
                  {m.speaker} · {formatTime(m.start)}
                </span>
                <div className="g4-msg-agent">{m.text}</div>
              </div>
            )
          )}
        </div>
      </div>
    </section>
  )
}
