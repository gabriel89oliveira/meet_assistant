import type { SessionStatus } from '@shared/types'

const BADGES: Record<SessionStatus, { label: string; variant: string }> = {
  idle: { label: 'Pronta', variant: '' },
  recording: { label: 'Gravando', variant: 'g4-badge--success' },
  processing: { label: 'Transcrevendo', variant: 'g4-badge--warning' },
  done: { label: 'Concluída', variant: 'g4-badge--success' },
  error: { label: 'Falhou', variant: 'g4-badge--danger' }
}

export function StatusBadge({ status }: { status: SessionStatus }) {
  const b = BADGES[status]
  return <span className={`g4-badge ${b.variant}`}>{b.label}</span>
}
