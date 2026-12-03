import type { Session } from '@shared/types'
import { dayLabel, formatTime } from '@shared/transcript'

interface Props {
  sessions: Session[]
  selectedId?: string
  onSelect(id: string): void
}

/** Lista de sessões no padrão ThreadList do G4, agrupada por dia. */
export function SessionList({ sessions, selectedId, onSelect }: Props) {
  const groups = new Map<string, Session[]>()
  for (const s of sessions) {
    const label = dayLabel(s.startedAt ?? s.createdAt)
    groups.set(label, [...(groups.get(label) ?? []), s])
  }

  return (
    <nav className="g4-threads session-panel" aria-label="Sessões">
      <div className="session-panel__head">
        <strong>Sessões</strong>
        <span className="g4-threads__count">{sessions.length}</span>
      </div>
      {sessions.length === 0 && (
        <p className="session-panel__empty">Suas sessões aparecem aqui depois de criadas.</p>
      )}
      {[...groups].map(([label, items]) => (
        <div key={label}>
          <div className="g4-threads__agent">
            {label}
            <span className="g4-threads__count">{items.length}</span>
          </div>
          {items.map((s) => (
            <a
              key={s.id}
              href="#"
              className="g4-thread"
              aria-current={s.id === selectedId ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault()
                onSelect(s.id)
              }}
            >
              <span className="g4-thread__title">{s.name}</span>
              {s.status === 'recording' ? (
                <span className="rec-dot" aria-label="Gravando" />
              ) : (
                <span className="g4-thread__time">{formatTime(s.startedAt ?? s.createdAt)}</span>
              )}
            </a>
          ))}
        </div>
      ))}
    </nav>
  )
}
