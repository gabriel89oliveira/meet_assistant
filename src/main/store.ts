import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_SETTINGS, type Session, type Settings } from '@shared/types'

/**
 * Armazena cada sessão em `<baseDir>/sessions/<id>/session.json`.
 * A pasta da sessão também guardará os arquivos de áudio nas próximas etapas.
 */
export class Store {
  constructor(private readonly baseDir: string) {}

  private get sessionsDir(): string {
    return join(this.baseDir, 'sessions')
  }

  sessionDir(id: string): string {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error(`ID de sessão inválido: ${id}`)
    return join(this.sessionsDir, id)
  }

  private async writeJson(file: string, data: unknown): Promise<void> {
    const tmp = `${file}.tmp`
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8')
    await fs.rename(tmp, file)
  }

  async list(): Promise<Session[]> {
    let ids: string[]
    try {
      ids = await fs.readdir(this.sessionsDir)
    } catch {
      return []
    }
    const sessions = await Promise.all(ids.map((id) => this.get(id).catch(() => null)))
    return sessions
      .filter((s): s is Session => s !== null)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
  }

  async get(id: string): Promise<Session | null> {
    try {
      const raw = await fs.readFile(join(this.sessionDir(id), 'session.json'), 'utf8')
      return JSON.parse(raw) as Session
    } catch {
      return null
    }
  }

  async save(session: Session): Promise<Session> {
    const dir = this.sessionDir(session.id)
    await fs.mkdir(dir, { recursive: true })
    await this.writeJson(join(dir, 'session.json'), session)
    return session
  }

  async create(name: string, saveAudio: boolean): Promise<Session> {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('O nome da sessão é obrigatório.')
    return this.save({
      id: randomUUID(),
      name: trimmed,
      createdAt: new Date().toISOString(),
      status: 'idle',
      saveAudio,
      segments: []
    })
  }

  async update(id: string, patch: Partial<Session>): Promise<Session> {
    const current = await this.get(id)
    if (!current) throw new Error('Sessão não encontrada.')
    return this.save({ ...current, ...patch, id })
  }

  async delete(id: string): Promise<void> {
    await fs.rm(this.sessionDir(id), { recursive: true, force: true })
  }

  /** Sessões que ficaram "gravando" ou "processando" porque o app foi fechado no meio. */
  async recoverInterrupted(): Promise<void> {
    for (const s of await this.list()) {
      if (s.status === 'recording' || s.status === 'processing') {
        await this.update(s.id, {
          status: 'error',
          endedAt: s.endedAt ?? new Date().toISOString(),
          error: s.tracks
            ? 'O app foi fechado antes de terminar. O áudio foi guardado: use “Transcrever de novo”.'
            : 'O app foi fechado antes de terminar.'
        })
      }
    }
  }

  async getSettings(): Promise<Settings> {
    try {
      const raw = await fs.readFile(join(this.baseDir, 'settings.json'), 'utf8')
      return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<Settings>) }
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  async saveSettings(settings: Settings): Promise<Settings> {
    await fs.mkdir(this.baseDir, { recursive: true })
    const merged = { ...DEFAULT_SETTINGS, ...settings }
    await this.writeJson(join(this.baseDir, 'settings.json'), merged)
    return merged
  }
}
