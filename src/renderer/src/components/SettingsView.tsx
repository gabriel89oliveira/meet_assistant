import { useEffect, useState } from 'react'
import { Folder, Gauge, Zap } from 'lucide-react'
import type { ModelId, OutputDirInfo, Settings } from '@shared/types'
import { Icon } from './Icon'

const MODELS = [
  {
    id: 'large-v3-turbo',
    title: 'Preciso',
    description: 'large-v3-turbo, 550 MB. Melhor qualidade em português. Recomendado.',
    icon: Gauge
  },
  {
    id: 'small',
    title: 'Rápido',
    description: 'small, 190 MB. Para computadores mais fracos. Erra mais nomes e termos técnicos.',
    icon: Zap
  }
] as const satisfies readonly { id: ModelId; title: string; description: string; icon: unknown }[]

interface Props {
  run<T>(action: () => Promise<T>): Promise<T | undefined>
}

export function SettingsView({ run }: Props) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [saved, setSaved] = useState(false)
  const [outputDir, setOutputDir] = useState<OutputDirInfo | null>(null)
  const [dirSaved, setDirSaved] = useState(false)

  useEffect(() => {
    void run(() => window.meet.getSettings()).then((s) => s && setSettings(s))
    void run(() => window.meet.getOutputDir()).then((d) => d && setOutputDir(d))
  }, [run])

  if (!settings) return null

  const updateDir = async (action: () => Promise<OutputDirInfo | null>): Promise<void> => {
    const result = await run(action)
    if (result) {
      setOutputDir(result)
      setDirSaved(true)
      setTimeout(() => setDirSaved(false), 1500)
    }
  }

  const choose = async (model: ModelId): Promise<void> => {
    const result = await run(() => window.meet.saveSettings({ ...settings, model }))
    if (result) {
      setSettings(result)
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    }
  }

  return (
    <section className="page">
      <header className="g4-header">
        <div>
          <h1 className="g4-header__title">Configurações</h1>
          <p className="g4-header__sub">Valem para as próximas sessões.</p>
        </div>
      </header>
      <section className="g4-section">
        <h2 className="g4-section__title">Modelo de transcrição</h2>
        <p className="g4-section__desc">
          Roda só no seu computador, sem enviar áudio para a internet. O modelo escolhido é baixado
          uma vez, no primeiro uso.
          {saved && <span className="saved"> Salvo.</span>}
        </p>
        <div className="g4-options">
          {MODELS.map((m) => (
            <label key={m.id} className="g4-option">
              <input
                type="radio"
                name="model"
                checked={settings.model === m.id}
                onChange={() => void choose(m.id)}
              />
              <span className="g4-option__icon">
                <Icon as={m.icon} />
              </span>
              <span className="g4-option__body">
                <span className="g4-option__title">{m.title}</span>
                <span className="g4-option__desc block">{m.description}</span>
              </span>
              <span className="g4-option__radio" aria-hidden="true" />
            </label>
          ))}
        </div>
      </section>
      <section className="g4-section">
        <h2 className="g4-section__title">Pasta dos arquivos</h2>
        <p className="g4-section__desc">
          Cada sessão ganha uma pasta com a transcrição em TXT e, se você escolher guardar, o áudio.
          {dirSaved && <span className="saved"> Salvo.</span>}
        </p>
        {outputDir && (
          <div className="g4-card folder-card">
            <span className="g4-option__icon">
              <Icon as={Folder} />
            </span>
            <span className="folder-card__body">
              <span className="g4-option__title">{outputDir.isDefault ? 'Pasta padrão' : 'Pasta escolhida'}</span>
              <span className="folder-card__path" title={outputDir.path}>
                {outputDir.path}
              </span>
            </span>
            <span className="folder-card__actions">
              {!outputDir.isDefault && (
                <button className="g4-btn g4-btn--ghost" onClick={() => void updateDir(() => window.meet.resetOutputDir())}>
                  Usar a padrão
                </button>
              )}
              <button className="g4-btn" onClick={() => void updateDir(() => window.meet.chooseOutputDir())}>
                Escolher pasta
              </button>
            </span>
          </div>
        )}
      </section>
    </section>
  )
}
