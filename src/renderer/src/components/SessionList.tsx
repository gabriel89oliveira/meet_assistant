import type { Session } from '@shared/types'
import { formatDateTime } from '@shared/transcript'
import { StatusBadge } from './StatusBadge'

interface Props {
  sessions: Session[]
  selectedId?: string
  onSelect(id: string): void
}

export function SessionList({ sessions, selectedId, onSelect }: Props) {
  return (
    <nav className="session-list">
      <div className="section-title">Histórico</div>
      {sessions.length === 0 && <p className="muted small">Nenhuma sessão ainda.</p>}
      <ul>
        {sessions.map((s) => (
          <li key={s.id}>
            <button
              className={`session-item ${s.id === selectedId ? 'selected' : ''}`}
              onClick={() => onSelect(s.id)}
            >
              <span className="name">{s.name}</span>
              <span className="meta">
                {formatDateTime(s.startedAt ?? s.createdAt).slice(0, 16)}
                <StatusBadge status={s.status} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
