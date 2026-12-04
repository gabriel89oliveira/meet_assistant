import { useEffect, useState } from 'react'
import { Download, RefreshCw, Sparkles, X } from 'lucide-react'
import type { UpdateStatus } from '@shared/types'
import { Icon } from './Icon'

interface Props {
  recording: boolean
  run<T>(action: () => Promise<T>): Promise<T | undefined>
}

/** Aviso de versão nova: pronta para instalar (Windows) ou disponível para baixar (macOS). */
export function UpdateBanner({ recording, run }: Props) {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'none' })
  const [hidden, setHidden] = useState<string | null>(null)

  useEffect(() => {
    void window.meet.getUpdateStatus().then(setStatus)
    return window.meet.onUpdateStatus(setStatus)
  }, [])

  if (status.state !== 'ready' && status.state !== 'available') return null
  if (hidden === status.version) return null

  return (
    <div className="g4-callout update-banner" role="status">
      <Icon as={Sparkles} />
      <div className="grow">
        <strong>Versão {status.version} disponível</strong>
        {status.state === 'ready'
          ? recording
            ? 'Já foi baixada. Ela é instalada quando você fechar o app, ou reinicie depois de parar a gravação.'
            : 'Já foi baixada. Reinicie para instalar, ou ela é instalada quando você fechar o app.'
          : 'Baixe o instalador novo e instale por cima. Seu histórico e suas configurações continuam.'}
      </div>
      {status.state === 'ready' ? (
        <button className="g4-btn g4-btn--primary" disabled={recording} onClick={() => void run(() => window.meet.installUpdate())}>
          <Icon as={RefreshCw} />
          Reiniciar e atualizar
        </button>
      ) : (
        <button className="g4-btn g4-btn--primary" onClick={() => void run(() => window.meet.openUpdatePage())}>
          <Icon as={Download} />
          Baixar
        </button>
      )}
      <button className="g4-btn g4-btn--ghost g4-btn--icon" aria-label="Agora não" title="Agora não" onClick={() => setHidden(status.version)}>
        <Icon as={X} />
      </button>
    </div>
  )
}
