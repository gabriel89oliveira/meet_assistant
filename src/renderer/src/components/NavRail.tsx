import { MessageSquareText, Plus, Settings, Sparkles } from 'lucide-react'
import { Icon } from './Icon'

export type Section = 'sessions' | 'new' | 'settings'

interface Props {
  current: Section
  onNavigate(section: Section): void
}

const ITEMS = [
  { id: 'new', label: 'Nova sessão', icon: Plus },
  { id: 'sessions', label: 'Sessões', icon: MessageSquareText }
] as const

export function NavRail({ current, onNavigate }: Props) {
  const item = (id: Section, label: string, icon: typeof Plus) => (
    <button
      key={id}
      className="g4-nav__item"
      aria-label={label}
      title={label}
      aria-current={current === id ? 'page' : undefined}
      onClick={() => onNavigate(id)}
    >
      <Icon as={icon} />
    </button>
  )
  return (
    <nav className="g4-nav" aria-label="Principal">
      <span className="g4-nav__brand nav-brand" title="Meet Assistant" aria-label="Meet Assistant">
        <Icon as={Sparkles} />
      </span>
      {ITEMS.map((i) => item(i.id, i.label, i.icon))}
      <span className="g4-nav__spacer" />
      <span className="g4-nav__sep" />
      {item('settings', 'Configurações', Settings)}
    </nav>
  )
}
