import type { SessionStatus } from '@shared/types'

const LABELS: Record<SessionStatus, string> = {
  idle: 'Pronta',
  recording: 'Gravando',
  processing: 'Transcrevendo',
  done: 'Concluída',
  error: 'Erro'
}

export function StatusBadge({ status }: { status: SessionStatus }) {
  return <span className={`badge badge-${status}`}>{LABELS[status]}</span>
}
