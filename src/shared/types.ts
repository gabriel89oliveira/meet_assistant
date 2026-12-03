export type Speaker = 'Você' | 'Outros'

/** Um trecho de fala transcrito. `start` é um horário ISO 8601. */
export interface Segment {
  speaker: Speaker
  start: string
  text: string
}

export type SessionStatus = 'idle' | 'recording' | 'processing' | 'done' | 'error'

export interface Session {
  id: string
  name: string
  createdAt: string
  startedAt?: string
  endedAt?: string
  status: SessionStatus
  /** Se true, a gravação de áudio é mantida após a transcrição. */
  saveAudio: boolean
  segments: Segment[]
  error?: string
}

export type ModelId = 'large-v3-turbo' | 'small'

export interface Settings {
  model: ModelId
}

export const DEFAULT_SETTINGS: Settings = { model: 'large-v3-turbo' }

export interface MeetApi {
  listSessions(): Promise<Session[]>
  getSession(id: string): Promise<Session | null>
  createSession(name: string, saveAudio: boolean): Promise<Session>
  startSession(id: string): Promise<Session>
  stopSession(id: string): Promise<Session>
  deleteSession(id: string): Promise<void>
  /** Abre o diálogo "Salvar como" e grava o TXT. Retorna o caminho ou null se cancelado. */
  exportTxt(id: string): Promise<string | null>
  getSettings(): Promise<Settings>
  saveSettings(settings: Settings): Promise<Settings>
}
