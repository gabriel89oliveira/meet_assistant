import { useEffect, useState } from 'react'
import { Maximize2, Mic, Square, Volume2, X } from 'lucide-react'
import type { Levels, MiniState } from '@shared/types'
import { formatClock } from '@shared/transcript'
import { Icon } from './Icon'

/** Janela flutuante mostrada enquanto grava com a janela principal minimizada. */
export function MiniView() {
  const [state, setState] = useState<MiniState | null>(null)
  const [levels, setLevels] = useState<Levels>({ mic: 0, system: 0 })
  const [now, setNow] = useState(Date.now())
  const [stopping, setStopping] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('mini-root')
    void window.meet.mini.getState().then((s) => s && setState(s))
    const offState = window.meet.mini.onState((s) => {
      setState(s)
      setStopping(false)
    })
    const offLevels = window.meet.mini.onLevels(setLevels)
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => {
      offState()
      offLevels()
      clearInterval(t)
    }
  }, [])

  if (!state) return null

  const bar = (track: 'mic' | 'system', icon: typeof Mic, label: string) =>
    state.tracks.includes(track) && (
      <span className="mini__level" title={label}>
        <Icon as={icon} />
        <span className="meter__track" role="meter" aria-label={label} aria-valuenow={Math.round(levels[track] * 100)}>
          <span className="meter__fill" style={{ width: `${Math.round(levels[track] * 100)}%` }} />
        </span>
      </span>
    )

  return (
    <div className="mini">
      <div className="mini__info">
        <span className="mini__title">
          <span className="rec-dot" aria-hidden="true" />
          <span className="mini__clock">{formatClock(now - Date.parse(state.startedAt))}</span>
          <span className="mini__name" title={state.name}>
            {state.name}
          </span>
        </span>
        <span className="mini__levels">
          {bar('mic', Mic, 'Microfone')}
          {bar('system', Volume2, 'Áudio do computador')}
        </span>
      </div>
      <button
        className="g4-btn g4-btn--primary mini__stop"
        disabled={stopping}
        onClick={() => {
          setStopping(true)
          window.meet.mini.stop()
        }}
      >
        <Icon as={Square} />
        {stopping ? 'Parando' : 'Parar'}
      </button>
      <span className="mini__side">
        <button
          className="g4-btn g4-btn--ghost g4-btn--icon mini__icon"
          aria-label="Esconder (a gravação continua)"
          title="Esconder (a gravação continua)"
          onClick={() => window.meet.mini.dismiss()}
        >
          <Icon as={X} />
        </button>
        <button
          className="g4-btn g4-btn--ghost g4-btn--icon mini__icon"
          aria-label="Abrir o Meet Assistant"
          title="Abrir o Meet Assistant"
          onClick={() => window.meet.mini.openMain()}
        >
          <Icon as={Maximize2} />
        </button>
      </span>
    </div>
  )
}
