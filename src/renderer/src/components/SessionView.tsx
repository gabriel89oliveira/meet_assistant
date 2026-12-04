import { useEffect, useState } from 'react'
import { Circle, CircleAlert, Download, FolderOpen, Info, Mic, RotateCcw, Square, Trash2, Volume2 } from 'lucide-react'
import type { Session, SessionProgress } from '@shared/types'
import type { Levels } from '../recorder'
import { formatDateTime, formatDuration, formatTime, mergeSegments } from '@shared/transcript'
import { Icon } from './Icon'
import { StatusBadge } from './StatusBadge'

interface Props {
  session: Session
  otherRecording: boolean
  levels: Levels
  progress?: SessionProgress
  onStart(): Promise<void>
  onRetry(): Promise<void>
  onStop(): Promise<void>
  onExport(): Promise<unknown>
  onOpenFolder(): Promise<unknown>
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

function LevelMeter({ icon, label, value, active }: { icon: typeof Mic; label: string; value: number; active: boolean }) {
  return (
    <div className="meter">
      <Icon as={icon} />
      <span className="meter__label">{label}</span>
      {active ? (
        <span className="meter__track" role="meter" aria-label={label} aria-valuenow={Math.round(value * 100)}>
          <span className="meter__fill" style={{ width: `${Math.round(value * 100)}%` }} />
        </span>
      ) : (
        <span className="meter__off">Não gravado</span>
      )}
    </div>
  )
}

export function SessionView(props: Props) {
  const { session, otherRecording, levels, progress, onStart, onStop, onRetry, onExport, onOpenFolder, onDelete } = props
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
          {session.status === 'error' && session.tracks && (
            <button className="g4-btn g4-btn--primary" disabled={busy} onClick={() => void act(onRetry)}>
              <Icon as={RotateCcw} />
              Transcrever de novo
            </button>
          )}
          {session.folder && (
            <button className="g4-btn" disabled={busy} onClick={() => void act(onOpenFolder)} title={session.folder}>
              <Icon as={FolderOpen} />
              Abrir pasta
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
            A transcrição e o áudio desta sessão saem do seu computador, inclusive os arquivos que o app salvou na pasta da sessão. Não dá para desfazer.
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
      {session.warnings?.map((w) => (
        <div key={w} className="g4-callout">
          <Icon as={Info} />
          <div>
            <strong>Atenção</strong>
            {w}
          </div>
        </div>
      ))}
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
            <>
              <p className="recording-line">
                <span className="rec-dot" aria-hidden="true" />
                Gravando há {elapsed}. A transcrição começa quando você parar.
              </p>
              <div className="meters">
                <LevelMeter icon={Mic} label="Microfone" value={levels.mic} active={Boolean(session.tracks?.mic)} />
                <LevelMeter
                  icon={Volume2}
                  label="Áudio do computador"
                  value={levels.system}
                  active={Boolean(session.tracks?.system)}
                />
              </div>
            </>
          )}
          {session.status === 'processing' && (
            <div className="g4-card progress-card">
              <div className="progress-card__head">
                <span className="g4-card__title">{progress?.message ?? 'Preparando a transcrição'}</span>
                <span className="progress-card__pct">{progress ? `${progress.percent}%` : ''}</span>
              </div>
              <span className="meter__track">
                <span className="meter__fill" style={{ width: `${progress?.percent ?? 0}%` }} />
              </span>
              <p className="g4-card__desc">
                Roda no seu computador. Pode levar alguns minutos; você pode usar outras sessões enquanto isso.
              </p>
            </div>
          )}
          {messages.length === 0 && !recording && session.status !== 'processing' && (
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
