import { useCallback, useEffect, useState } from 'react'
import { CircleAlert, X } from 'lucide-react'
import type { Session, SessionProgress } from '@shared/types'
import { Icon } from './components/Icon'
import { NavRail, type Section } from './components/NavRail'
import { NewSession } from './components/NewSession'
import { SessionList } from './components/SessionList'
import { SessionView } from './components/SessionView'
import { SettingsView } from './components/SettingsView'
import { UpdateBanner } from './components/UpdateBanner'
import { recorder, type Levels } from './recorder'

type View = { kind: 'new' } | { kind: 'session'; id: string } | { kind: 'settings' }

const cleanError = (e: unknown): string =>
  e instanceof Error
    ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
    : String(e)

export default function App() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [view, setView] = useState<View>({ kind: 'new' })
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setSessions(await window.meet.listSessions())
  }, [])

  const [progress, setProgress] = useState<Record<string, SessionProgress>>({})
  const [levels, setLevels] = useState<Levels>({ mic: 0, system: 0 })

  useEffect(() => {
    void refresh()
    const offProgress = window.meet.onProgress((p) => setProgress((prev) => ({ ...prev, [p.sessionId]: p })))
    const offChanged = window.meet.onSessionChanged(() => void refresh())
    return () => {
      offProgress()
      offChanged()
    }
  }, [refresh])

  /** Executa uma ação e mostra o erro na tela em vez de falhar em silêncio. */
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setError(null)
    try {
      return await action()
    } catch (e) {
      setError(cleanError(e))
      return undefined
    }
  }, [])

  const recording = sessions.some((s) => s.status === 'recording')

  // Nível do microfone e do áudio do computador, para mostrar que a captura está funcionando.
  useEffect(() => {
    if (!recording) return
    const t = setInterval(() => {
      const l = recorder.getLevels()
      setLevels(l)
      window.meet.reportLevels(l)
    }, 120)
    return () => clearInterval(t)
  }, [recording])

  const startRecording = async (id: string): Promise<void> => {
    await run(() => recorder.start(id))
    await refresh()
  }

  const stopRecording = useCallback(
    async (id: string): Promise<void> => {
      await run(async () => {
        await recorder.stop()
        await window.meet.stopSession(id)
      })
      await refresh()
    },
    [run, refresh]
  )

  // "Parar" na janela flutuante.
  const recordingId = sessions.find((s) => s.status === 'recording')?.id
  useEffect(() => {
    if (!recordingId) return
    return window.meet.onStopRequest(() => void stopRecording(recordingId))
  }, [recordingId, stopRecording])
  const current = view.kind === 'session' ? sessions.find((s) => s.id === view.id) : undefined
  const section: Section = view.kind === 'session' ? 'sessions' : view.kind

  const navigate = (s: Section): void => {
    if (s === 'sessions') {
      const first = sessions[0]
      setView(first ? { kind: 'session', id: first.id } : { kind: 'new' })
    } else {
      setView({ kind: s })
    }
  }

  return (
    <div className="app">
      <NavRail current={section} onNavigate={navigate} />
      <SessionList
        sessions={sessions}
        selectedId={view.kind === 'session' ? view.id : undefined}
        onSelect={(id) => setView({ kind: 'session', id })}
      />

      <main className="content">
        <UpdateBanner recording={recording} run={run} />
        {error && (
          <div className="g4-callout callout-danger" role="alert">
            <Icon as={CircleAlert} />
            <div className="grow">
              <strong>Não deu certo</strong>
              {error}
            </div>
            <button className="g4-btn g4-btn--ghost g4-btn--icon" aria-label="Fechar" onClick={() => setError(null)}>
              <Icon as={X} />
            </button>
          </div>
        )}

        {view.kind === 'new' && (
          <NewSession
            disabled={recording}
            onCreate={async (name, saveAudio, startNow) => {
              const created = await run(() => window.meet.createSession(name, saveAudio))
              if (!created) return
              setView({ kind: 'session', id: created.id })
              if (startNow) await startRecording(created.id)
              else await refresh()
            }}
          />
        )}

        {view.kind === 'session' && current && (
          <SessionView
            session={current}
            otherRecording={recording && current.status !== 'recording'}
            levels={levels}
            progress={progress[current.id]}
            onStart={() => startRecording(current.id)}
            onStop={() => stopRecording(current.id)}
            onRetry={async () => {
              await run(() => window.meet.retryTranscription(current.id))
              await refresh()
            }}
            onExport={() => run(() => window.meet.exportTxt(current.id))}
            onOpenFolder={() => run(() => window.meet.openSessionFolder(current.id))}
            onDelete={async () => {
              await run(() => window.meet.deleteSession(current.id))
              setView({ kind: 'new' })
              await refresh()
            }}
          />
        )}

        {view.kind === 'settings' && <SettingsView run={run} />}
      </main>
    </div>
  )
}
