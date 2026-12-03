import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@shared/types'
import { NewSession } from './components/NewSession'
import { SessionList } from './components/SessionList'
import { SessionView } from './components/SessionView'
import { SettingsView } from './components/SettingsView'

type View = { kind: 'new' } | { kind: 'session'; id: string } | { kind: 'settings' }

export default function App() {
  const [sessions, setSessions] = useState<Session[]>([])
  const [view, setView] = useState<View>({ kind: 'new' })
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setSessions(await window.meet.listSessions())
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  /** Executa uma ação e mostra o erro na tela em vez de falhar em silêncio. */
  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | undefined> => {
    setError(null)
    try {
      return await action()
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
      return undefined
    }
  }, [])

  const recording = sessions.some((s) => s.status === 'recording')
  const current = view.kind === 'session' ? sessions.find((s) => s.id === view.id) : undefined

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">Meet Assistant</div>
        <button className="primary block" onClick={() => setView({ kind: 'new' })}>
          + Nova sessão
        </button>
        <SessionList
          sessions={sessions}
          selectedId={view.kind === 'session' ? view.id : undefined}
          onSelect={(id) => setView({ kind: 'session', id })}
        />
        <button
          className={`link ${view.kind === 'settings' ? 'active' : ''}`}
          onClick={() => setView({ kind: 'settings' })}
        >
          ⚙ Configurações
        </button>
      </aside>

      <main className="content">
        {error && (
          <div className="alert" role="alert">
            {error}
            <button className="link" onClick={() => setError(null)}>
              fechar
            </button>
          </div>
        )}

        {view.kind === 'new' && (
          <NewSession
            disabled={recording}
            onCreate={async (name, saveAudio, startNow) => {
              const created = await run(async () => {
                const s = await window.meet.createSession(name, saveAudio)
                return startNow ? window.meet.startSession(s.id) : s
              })
              await refresh()
              if (created) setView({ kind: 'session', id: created.id })
            }}
          />
        )}

        {view.kind === 'session' && current && (
          <SessionView
            session={current}
            otherRecording={recording && current.status !== 'recording'}
            onStart={async () => {
              await run(() => window.meet.startSession(current.id))
              await refresh()
            }}
            onStop={async () => {
              await run(() => window.meet.stopSession(current.id))
              await refresh()
            }}
            onExport={() => run(() => window.meet.exportTxt(current.id))}
            onDelete={async () => {
              await run(() => window.meet.deleteSession(current.id))
              setView({ kind: 'new' })
              await refresh()
            }}
          />
        )}

        {view.kind === 'session' && !current && <p className="muted">Sessão não encontrada.</p>}

        {view.kind === 'settings' && <SettingsView run={run} />}
      </main>
    </div>
  )
}
