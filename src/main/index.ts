import { constants as fsConstants, promises as fs } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  desktopCapturer,
  dialog,
  ipcMain,
  net,
  session as electronSession,
  shell,
  systemPreferences
} from 'electron'
import { safeFileName, sessionToTxt } from '@shared/transcript'
import type { OutputDirInfo, Session, SessionProgress, Settings, TrackId } from '@shared/types'
import { createUniqueDir, removeDirIfEmpty, sessionFolderName, transcriptFileName } from './files'
import { ensureFile, fileExists, MODELS, VAD_MODEL } from './models'
import { Store } from './store'
import { transcribeTracks } from './transcriber'
import { repairWav, WavWriter } from './wav'
import { MiniWindow } from './mini'
import { setupUpdater } from './updater'
import { killAllWhisper } from './whisper'

// macOS 13+: permite capturar o áudio do sistema junto com a tela (ScreenCaptureKit / Core Audio).
if (process.platform === 'darwin') {
  app.commandLine.appendSwitch(
    'enable-features',
    'MacLoopbackAudioForScreenShare,MacCatapLoopbackAudioForScreenShare'
  )
}

let store: Store
let mainWindow: BrowserWindow | null = null
let mini: MiniWindow
const writers = new Map<string, Partial<Record<TrackId, WavWriter>>>()
let queue: Promise<void> = Promise.resolve()

const OS_DIR: Record<string, string> = { win32: 'win', darwin: 'mac', linux: 'linux' }

function whisperBin(): string {
  if (process.env.WHISPER_BIN) return process.env.WHISPER_BIN
  const exe = process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli'
  if (app.isPackaged) return join(process.resourcesPath, 'bin', exe)
  return join(app.getAppPath(), 'resources', 'bin', `${OS_DIR[process.platform]}-${process.arch}`, exe)
}

const modelsDir = (): string => join(app.getPath('userData'), 'models')

const TRACK_FILES: Record<TrackId, string> = { mic: 'microfone.wav', system: 'audio-do-computador.wav' }

const defaultOutputDir = (): string => join(app.getPath('documents'), 'Meet Assistant')

async function outputDirInfo(): Promise<OutputDirInfo> {
  const { outputDir } = await store.getSettings()
  return outputDir ? { path: outputDir, isDefault: false } : { path: defaultOutputDir(), isDefault: true }
}

/** Onde estão o áudio e o TXT da sessão. Sessões antigas guardavam o áudio junto dos dados do app. */
const filesDir = (s: Session): string => s.folder ?? store.sessionDir(s.id)

// BOM para o Bloco de Notas antigo do Windows reconhecer UTF-8 (acentos).
const writeTxt = (file: string, s: Session): Promise<void> => fs.writeFile(file, '\uFEFF' + sessionToTxt(s), 'utf8')

function broadcast(channel: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
}
const progress = (p: SessionProgress): void => broadcast('session:progress', p)
const changed = (id: string): void => broadcast('session:changed', id)

/** Baixa o modelo (se preciso), transcreve e salva. Uma sessão por vez. */
function processSession(id: string): void {
  queue = queue.then(async () => {
    try {
      const s = await store.get(id)
      if (!s) return
      const settings = await store.getSettings()
      const model = MODELS[settings.model]
      const modelPath = join(modelsDir(), model.file)
      const vadPath = join(modelsDir(), VAD_MODEL.file)

      if (!(await fileExists(modelPath))) {
        progress({ sessionId: id, stage: 'download', percent: 0, message: 'Baixando o modelo de transcrição' })
      }
      await ensureFile(vadPath, VAD_MODEL.url, (u) => net.fetch(u))
      await ensureFile(modelPath, model.url, (u) => net.fetch(u), (received, total) => {
        const mb = (n: number): number => Math.round(n / 1_000_000)
        progress({
          sessionId: id,
          stage: 'download',
          percent: total ? Math.round((received / total) * 100) : 0,
          message: `Baixando o modelo de transcrição: ${mb(received)} de ${mb(total) || model.sizeMb} MB`
        })
      })

      progress({ sessionId: id, stage: 'transcribe', percent: 0, message: 'Transcrevendo' })
      const dir = filesDir(s)
      const segments = await transcribeTracks(
        dir,
        s.tracks ?? {},
        {
          whisperBin: whisperBin(),
          modelPath,
          vadModelPath: vadPath,
          threads: Math.max(1, Math.min(8, availableParallelism())),
          noGpu: process.env.WHISPER_NO_GPU === '1'
        },
        (percent) => progress({ sessionId: id, stage: 'transcribe', percent, message: `Transcrevendo: ${percent}%` })
      )

      let tracks = s.tracks
      if (!s.saveAudio) {
        for (const t of Object.values(s.tracks ?? {})) {
          if (t) await fs.rm(join(dir, t.file), { force: true })
        }
        tracks = undefined
      }
      const done = await store.update(id, { status: 'done', segments, tracks, error: undefined })
      if (s.folder) {
        const transcriptFile = transcriptFileName(s.name)
        await writeTxt(join(s.folder, transcriptFile), done)
        await store.update(id, { transcriptFile })
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e)
      await store
        .update(id, { status: 'error', error: `A transcrição falhou: ${message}` })
        .catch(() => undefined)
    } finally {
      changed(id)
    }
  })
}

async function closeWriters(id: string): Promise<void> {
  const w = writers.get(id)
  writers.delete(id)
  if (w) await Promise.all(Object.values(w).map((x) => x?.close()))
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 780,
    minWidth: 900,
    minHeight: 560,
    title: 'Meet Assistant',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false,
      // A gravação continua mesmo com a janela minimizada ou em segundo plano.
      backgroundThrottling: false
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  loadRenderer(win)
  mainWindow = win
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })
  mini.attach(win)
  return win
}

function loadRenderer(win: BrowserWindow, hash = ''): void {
  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL + (hash ? `#${hash}` : ''))
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'), hash ? { hash } : undefined)
  }
}

function setupCapture(): void {
  // getDisplayMedia no app: entrega a tela inteira (exigida pelo sistema) com o
  // áudio do computador em "loopback". O vídeo é ignorado.
  electronSession.defaultSession.setDisplayMediaRequestHandler(
    (_request, callback) => {
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          if (sources.length === 0) return callback({})
          callback({ video: sources[0], audio: 'loopback' })
        })
        .catch(() => callback({}))
    },
    { useSystemPicker: false }
  )
}

function registerIpc(): void {
  ipcMain.handle('sessions:list', () => store.list())
  ipcMain.handle('sessions:get', (_e, id: string) => store.get(id))
  ipcMain.handle('sessions:create', (_e, name: string, saveAudio: boolean) => store.create(name, saveAudio))

  ipcMain.handle('sessions:start', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    if (s.status !== 'idle') throw new Error('Esta sessão já foi gravada.')
    const all = await store.list()
    if (all.some((x) => x.status === 'recording')) throw new Error('Já existe uma sessão gravando.')
    return store.update(id, { status: 'recording', startedAt: new Date().toISOString() })
  })

  ipcMain.handle(
    'capture:begin',
    async (_e, id: string, startedAt: string, tracks: TrackId[], warnings: string[]) => {
      const s = await store.get(id)
      if (!s || s.status !== 'recording') throw new Error('A sessão não está gravando.')
      const base = (await outputDirInfo()).path
      let dir: string
      try {
        dir = await createUniqueDir(base, sessionFolderName(s.name, new Date(startedAt)))
      } catch (e) {
        await store.update(id, { status: 'idle', startedAt: undefined })
        const reason = e instanceof Error ? e.message : String(e)
        throw new Error(`Não foi possível criar a pasta da sessão em “${base}”. Escolha outra pasta nas Configurações. (${reason})`)
      }
      const w: Partial<Record<TrackId, WavWriter>> = {}
      const info: NonNullable<typeof s.tracks> = {}
      for (const t of tracks) {
        w[t] = new WavWriter(join(dir, TRACK_FILES[t]))
        info[t] = { file: TRACK_FILES[t], startedAt }
      }
      writers.set(id, w)
      await store.update(id, { folder: dir, tracks: info, warnings: warnings.length ? warnings : undefined })
      mini.setRecording({ sessionId: id, name: s.name, startedAt, tracks })
    }
  )

  ipcMain.on('capture:audio', (_e, id: string, track: TrackId, pcm: ArrayBuffer) => {
    writers.get(id)?.[track]?.write(Buffer.from(pcm))
  })

  ipcMain.handle('sessions:stop', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    if (s.status !== 'recording') return s
    mini.setRecording(null)
    await closeWriters(id)
    const updated = await store.update(id, { status: 'processing', endedAt: new Date().toISOString() })
    processSession(id)
    return updated
  })

  ipcMain.handle('sessions:retry', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    if (s.status !== 'error') throw new Error('Só dá para transcrever de novo uma sessão que falhou.')
    const dir = filesDir(s)
    const files = Object.values(s.tracks ?? {}).filter((t) => t !== undefined)
    if (files.length === 0) throw new Error('O áudio desta sessão não existe mais.')
    for (const t of files) {
      if (!(await fileExists(join(dir, t.file)))) throw new Error('O áudio desta sessão não existe mais.')
      await repairWav(join(dir, t.file))
    }
    const updated = await store.update(id, { status: 'processing', error: undefined })
    processSession(id)
    return updated
  })

  ipcMain.handle('sessions:delete', async (_e, id: string) => {
    if (writers.has(id)) mini.setRecording(null)
    await closeWriters(id)
    const s = await store.get(id)
    if (s?.folder) {
      // Apaga só os arquivos que o app criou; outros arquivos na pasta ficam.
      const names = [...Object.values(s.tracks ?? {}).map((t) => t?.file), s.transcriptFile]
      for (const name of names) if (name) await fs.rm(join(s.folder, name), { force: true })
      await removeDirIfEmpty(s.folder)
    }
    await store.delete(id)
  })

  ipcMain.handle('sessions:openFolder', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    const dir = s.folder ?? (await outputDirInfo()).path
    if (!(await fileExists(dir))) throw new Error(`A pasta “${dir}” não existe mais.`)
    const error = await shell.openPath(dir)
    if (error) throw new Error(error)
  })

  ipcMain.handle('outputDir:get', () => outputDirInfo())

  ipcMain.handle('outputDir:choose', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts: Electron.OpenDialogOptions = {
      title: 'Escolher pasta para os arquivos',
      defaultPath: (await outputDirInfo()).path,
      properties: ['openDirectory', 'createDirectory']
    }
    const result = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    const dir = result.filePaths[0]
    if (result.canceled || !dir) return null
    try {
      await fs.access(dir, fsConstants.W_OK)
    } catch {
      throw new Error('O app não tem permissão para gravar nessa pasta. Escolha outra.')
    }
    await store.saveSettings({ ...(await store.getSettings()), outputDir: dir })
    return outputDirInfo()
  })

  ipcMain.handle('outputDir:reset', async () => {
    const { model } = await store.getSettings()
    await store.saveSettings({ model })
    return outputDirInfo()
  })

  ipcMain.handle('sessions:exportTxt', async (e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = {
      title: 'Salvar transcrição',
      defaultPath: join(s.folder ?? app.getPath('documents'), `${safeFileName(s.name)}.txt`),
      filters: [{ name: 'Texto', extensions: ['txt'] }]
    }
    const result = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (result.canceled || !result.filePath) return null
    await writeTxt(result.filePath, s)
    return result.filePath
  })

  ipcMain.handle('permissions:mic', async () => {
    if (process.platform !== 'darwin') return true
    return systemPreferences.askForMediaAccess('microphone')
  })

  ipcMain.handle('settings:get', () => store.getSettings())
  // Só o modelo vem da tela; a pasta muda pelos handlers outputDir:*.
  ipcMain.handle('settings:save', async (_e, settings: Settings) =>
    store.saveSettings({ ...(await store.getSettings()), model: settings.model })
  )
}

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'))
  await store.recoverInterrupted()
  setupCapture()
  registerIpc()
  mini = new MiniWindow(() => mainWindow, loadRenderer)
  setupUpdater({ broadcast: (st) => broadcast('update:status', st), isRecording: () => writers.size > 0 })
  createWindow()

  app.on('activate', () => {
    if (!mainWindow) createWindow()
  })
})

app.on('before-quit', () => killAllWhisper())

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
