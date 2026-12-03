import { useEffect, useState } from 'react'
import type { ModelId, Settings } from '@shared/types'

const MODELS: { id: ModelId; title: string; description: string }[] = [
  {
    id: 'large-v3-turbo',
    title: 'Preciso (recomendado)',
    description: 'Modelo large-v3-turbo, ~550 MB. Ótima qualidade em português e boa velocidade.'
  },
  {
    id: 'small',
    title: 'Rápido',
    description: 'Modelo small, ~190 MB. Para computadores mais fracos; erra mais nomes e termos técnicos.'
  }
]

interface Props {
  run<T>(action: () => Promise<T>): Promise<T | undefined>
}

export function SettingsView({ run }: Props) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    void run(() => window.meet.getSettings()).then((s) => s && setSettings(s))
  }, [run])

  if (!settings) return <p className="muted">Carregando…</p>

  const choose = async (model: ModelId): Promise<void> => {
    const result = await run(() => window.meet.saveSettings({ ...settings, model }))
    if (result) {
      setSettings(result)
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
  }

  return (
    <section className="card narrow">
      <h1>Configurações</h1>
      <h2>Modelo de transcrição</h2>
      <p className="muted small">
        A transcrição roda 100% no seu computador. O modelo escolhido é baixado uma única vez, no
        primeiro uso.
      </p>
      {MODELS.map((m) => (
        <label key={m.id} className={`option ${settings.model === m.id ? 'selected' : ''}`}>
          <input
            type="radio"
            name="model"
            checked={settings.model === m.id}
            onChange={() => void choose(m.id)}
          />
          <span>
            <strong>{m.title}</strong>
            <span className="muted small block">{m.description}</span>
          </span>
        </label>
      ))}
      {saved && <p className="ok small">Salvo.</p>}
    </section>
  )
}
