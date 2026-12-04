export type Speaker = 'Você' | 'Outros'

/** Um trecho de fala transcrito. `start` é um horário ISO 8601. */
export interface Segment {
  speaker: Speaker
  start: string
  /** Fim da fala (ISO 8601), quando conhecido. */
  end?: string
  text: string
}

export type TrackId = 'mic' | 'system'

/** Uma trilha de áudio gravada: `mic` vira "Você", `system` vira "Outros". */
export interface TrackInfo {
  /** Nome do arquivo WAV dentro da pasta de arquivos da sessão. */
  file: string
  /** Horário (ISO 8601) do primeiro sample da trilha. */
  startedAt: string
}

export type ProgressStage = 'download' | 'transcribe'

export interface SessionProgress {
  sessionId: string
  stage: ProgressStage
  /** 0 a 100. */
  percent: number
  /** Texto curto para a tela, ex.: "Baixando o modelo (120 de 550 MB)". */
  message: string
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
  tracks?: Partial<Record<TrackId, TrackInfo>>
  /** Pasta onde ficam o áudio e o TXT desta sessão (escolhida nas configurações). */
  folder?: string
  /** Nome do TXT salvo automaticamente em `folder`. */
  transcriptFile?: string
  /** Avisos que não impediram a sessão, ex.: áudio do sistema não capturado. */
  warnings?: string[]
  error?: string
}

/** Nível de 0 a 1 de cada trilha, para os medidores. */
export interface Levels {
  mic: number
  system: number
}

/** O que a janela flutuante mostra enquanto uma sessão grava. */
export interface MiniState {
  sessionId: string
  name: string
  startedAt: string
  tracks: TrackId[]
}

/**
 * Atualização do app.
 * - `ready`: Windows, a versão nova já foi baixada e instala ao reiniciar.
 * - `available`: macOS, há versão nova para baixar na página de Releases.
 */
export type UpdateStatus =
  | { state: 'none' }
  | { state: 'downloading'; version: string; percent: number }
  | { state: 'ready'; version: string }
  | { state: 'available'; version: string; url: string }

export type ModelId = 'large-v3-turbo' | 'small'

export interface Settings {
  model: ModelId
  /** Pasta escolhida para salvar áudio e transcrições. Vazia = pasta padrão. */
  outputDir?: string
}

export interface OutputDirInfo {
  /** Pasta usada nas próximas sessões. */
  path: string
  isDefault: boolean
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
  /** Transcreve de novo uma sessão que falhou, se o áudio ainda existir. */
  retryTranscription(id: string): Promise<Session>
  /** Avisa o processo principal que a captura começou, com as trilhas que de fato abriram. */
  beginCapture(id: string, startedAt: string, tracks: TrackId[], warnings: string[]): Promise<void>
  /** Envia um pedaço de áudio PCM 16 bits, 16 kHz, mono. */
  sendAudio(id: string, track: TrackId, pcm: ArrayBuffer): void
  /** No macOS, pede a permissão do microfone. Retorna false se negada. */
  ensureMicPermission(): Promise<boolean>
  /** Recebe o progresso do download e da transcrição. Retorna a função que cancela a inscrição. */
  onProgress(cb: (p: SessionProgress) => void): () => void
  /** Avisa quando uma sessão muda no processo principal (ex.: transcrição terminou). */
  onSessionChanged(cb: (id: string) => void): () => void
  /** Abre a pasta de arquivos da sessão no Explorer/Finder. */
  openSessionFolder(id: string): Promise<void>
  getOutputDir(): Promise<OutputDirInfo>
  /** Abre o seletor de pastas. Retorna a nova configuração, ou null se cancelado. */
  chooseOutputDir(): Promise<OutputDirInfo | null>
  resetOutputDir(): Promise<OutputDirInfo>
  getSettings(): Promise<Settings>
  getUpdateStatus(): Promise<UpdateStatus>
  onUpdateStatus(cb: (status: UpdateStatus) => void): () => void
  /** Reinicia o app instalando a versão baixada (Windows). */
  installUpdate(): Promise<void>
  /** Abre a página da versão nova no navegador (macOS). */
  openUpdatePage(): Promise<void>
  /** Janela principal: envia os níveis de áudio para a janela flutuante. */
  reportLevels(levels: Levels): void
  /** Janela principal: a janela flutuante pediu para parar a gravação. */
  onStopRequest(cb: () => void): () => void
  /** Janela flutuante. */
  mini: {
    getState(): Promise<MiniState | null>
    onState(cb: (state: MiniState) => void): () => void
    onLevels(cb: (levels: Levels) => void): () => void
    stop(): void
    openMain(): void
    dismiss(): void
  }
  saveSettings(settings: Settings): Promise<Settings>
}
