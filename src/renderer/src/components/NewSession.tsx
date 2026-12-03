import { useState, type FormEvent } from 'react'

interface Props {
  disabled: boolean
  onCreate(name: string, saveAudio: boolean, startNow: boolean): Promise<void>
}

export function NewSession({ disabled, onCreate }: Props) {
  const [name, setName] = useState('')
  const [saveAudio, setSaveAudio] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent, startNow: boolean): Promise<void> => {
    e.preventDefault()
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
    <form className="card narrow" onSubmit={(e) => void submit(e, true)}>
      <h1>Nova sessão</h1>
      {disabled && <p className="alert">Já existe uma sessão gravando. Pare-a antes de iniciar outra.</p>}
      <label className="field">
        <span>Nome da sessão</span>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ex.: Reunião com cliente X"
          maxLength={120}
        />
      </label>
      <label className="check">
        <input type="checkbox" checked={saveAudio} onChange={(e) => setSaveAudio(e.target.checked)} />
        Salvar a gravação de áudio junto com a transcrição
      </label>
      <div className="actions">
        <button type="submit" className="primary" disabled={disabled || busy || !name.trim()}>
          ● Iniciar gravação
        </button>
        <button
          type="button"
          disabled={busy || !name.trim()}
          onClick={(e) => void submit(e, false)}
        >
          Só criar
        </button>
      </div>
    </form>
  )
}
