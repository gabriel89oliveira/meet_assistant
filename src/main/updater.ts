import { app, ipcMain, net, shell } from 'electron'
import { autoUpdater } from 'electron-updater'
import { compareVersions } from '@shared/transcript'
import type { UpdateStatus } from '@shared/types'

const REPO = 'gabriel89oliveira/meet_assistant'
const FIRST_CHECK_MS = 15_000
const EVERY_MS = 4 * 60 * 60 * 1000

/**
 * Atualização pelas Releases do GitHub.
 * - Windows: baixa sozinho em segundo plano e instala ao fechar o app (ou no botão "Reiniciar").
 * - macOS: sem certificado pago da Apple o sistema não deixa o app se trocar sozinho, então
 *   só avisa que há versão nova, com um botão para baixar.
 */
export function setupUpdater(opts: { broadcast(status: UpdateStatus): void; isRecording(): boolean }): void {
  let status: UpdateStatus = { state: 'none' }
  const set = (s: UpdateStatus): void => {
    status = s
    opts.broadcast(s)
  }

  ipcMain.handle('update:get', () => status)
  ipcMain.handle('update:install', () => {
    if (status.state !== 'ready') return
    if (opts.isRecording()) throw new Error('Pare a gravação antes de atualizar.')
    autoUpdater.quitAndInstall(true, true)
  })
  ipcMain.handle('update:open', async () => {
    if (status.state === 'available') await shell.openExternal(status.url)
  })

  if (!app.isPackaged || process.env.MEET_NO_UPDATE === '1') return

  let check: () => Promise<void>
  if (process.platform === 'win32') {
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.logger = null
    autoUpdater.on('download-progress', (p) => {
      const version = status.state === 'downloading' ? status.version : ''
      set({ state: 'downloading', version, percent: Math.round(p.percent) })
    })
    autoUpdater.on('update-available', (info) => set({ state: 'downloading', version: info.version, percent: 0 }))
    autoUpdater.on('update-downloaded', (info) => set({ state: 'ready', version: info.version }))
    autoUpdater.on('error', () => {
      if (status.state === 'downloading') set({ state: 'none' })
    })
    check = async () => {
      if (status.state === 'ready' || status.state === 'downloading') return
      await autoUpdater.checkForUpdates()
    }
  } else {
    check = async () => {
      const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' }
      })
      if (!res.ok) return
      const release = (await res.json()) as { tag_name?: string; html_url?: string }
      const version = release.tag_name?.replace(/^v/, '')
      const url = release.html_url
      if (!version || !url?.startsWith(`https://github.com/${REPO}/`)) return
      if (compareVersions(version, app.getVersion()) > 0) set({ state: 'available', version, url })
    }
  }

  // Sem internet ou GitHub fora do ar: tenta de novo na próxima rodada.
  const safeCheck = (): void => void check().catch(() => undefined)
  setTimeout(safeCheck, FIRST_CHECK_MS)
  setInterval(safeCheck, EVERY_MS)
}
