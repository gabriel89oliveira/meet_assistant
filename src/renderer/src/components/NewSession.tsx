import { useState, type FormEvent } from 'react'
import { Circle, Info } from 'lucide-react'
import { Icon } from './Icon'

interface Props {
  disabled: boolean
  onCreate(name: string, saveAudio: boolean, startNow: boolean): Promise<void>
}

export function NewSession({ disabled, onCreate }: Props) {
  const [name, setName] = useState('')
  const [saveAudio, setSaveAudio] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (startNow: boolean): Promise<void> => {
    if (!name.trim() || busy) return
    setBusy(true)
    try {
      await onCreate(name, saveAudio, startNow)
      setName('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="page"
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        void submit(true)
      }}
    >
      <header className="g4-header">
        <div>
          <h1 className="g4-header__title">Nova sessão</h1>
          <p className="g4-header__sub">
            Grava o seu microfone e o áudio do computador. A transcrição roda no seu computador
            quando você parar.
          </p>
        </div>
      </header>

      {disabled && (
        <div className="g4-callout">
          <Icon as={Info} />
          <div>
            <strong>Já existe uma sessão gravando</strong>
            Pare a gravação atual antes de iniciar outra.
          </div>
        </div>
      )}

      <section className="g4-section">
        <label className="g4-field">
          <span className="g4-field__label">Nome da sessão</span>
          <input
            className="g4-input"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Reunião com cliente X"
            maxLength={120}
          />
          <span className="g4-field__help">Aparece no histórico e no nome do arquivo TXT.</span>
        </label>
      </section>

      <section className="g4-section">
        <div className="g4-card g4-card--row">
          <div>
            <div className="g4-card__title">Salvar a gravação de áudio</div>
            <div className="g4-card__desc">
              Guarda o áudio junto com a transcrição. Desligado, só o texto fica salvo.
            </div>
          </div>
          <label className="g4-switch">
            <input
              type="checkbox"
              role="switch"
              aria-label="Salvar a gravação de áudio"
              checked={saveAudio}
              onChange={(e) => setSaveAudio(e.target.checked)}
            />
            <span className="g4-switch__track" />
          </label>
        </div>
      </section>

      <div className="form-actions">
        <button
          type="button"
          className="g4-btn"
          disabled={busy || !name.trim()}
          onClick={() => void submit(false)}
        >
          Só criar
        </button>
        <button type="submit" className="g4-btn g4-btn--primary" disabled={disabled || busy || !name.trim()}>
          <Icon as={Circle} />
          Iniciar gravação
        </button>
      </div>
      <p className="form-note">Você pode parar quando quiser. O texto fica pronto alguns minutos depois.</p>
    </form>
  )
}
