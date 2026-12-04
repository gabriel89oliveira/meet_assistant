import { join } from 'node:path'
import { BrowserWindow, ipcMain, screen } from 'electron'
import type { Levels, MiniState } from '@shared/types'

const WIDTH = 320
const HEIGHT = 76
const MARGIN = 24

/**
 * Janela flutuante (como a do Google Meet): aparece enquanto uma sessão grava e a janela
 * principal está minimizada ou em segundo plano. Fica por cima de tudo e dá para arrastar.
 */
export class MiniWindow {
  private win: BrowserWindow | null = null
  private state: MiniState | null = null
  /** O usuário fechou no ×: não volta até a próxima gravação. */
  private dismissed = false
  private position: { x: number; y: number } | null = null

  constructor(
    private readonly main: () => BrowserWindow | null,
    private readonly load: (win: BrowserWindow, hash: string) => void
  ) {
    ipcMain.handle('mini:getState', () => this.state)
    ipcMain.on('mini:stop', () => this.main()?.webContents.send('recording:stop-request'))
    ipcMain.on('mini:open', () => this.showMain())
    ipcMain.on('mini:dismiss', () => {
      this.dismissed = true
      this.hide()
    })
    ipcMain.on('recording:levels', (_e, levels: Levels) => {
      if (this.win?.isVisible()) this.win.webContents.send('mini:levels', levels)
    })
  }

  /** Liga os eventos da janela principal. */
  attach(win: BrowserWindow): void {
    const away = (): void => this.update()
    win.on('minimize', away)
    win.on('blur', away)
    win.on('hide', away)
    win.on('focus', () => this.hide())
    win.on('restore', () => this.hide())
    win.on('closed', () => this.destroy())
  }

  /** Sessão que está gravando, ou null quando parou. */
  setRecording(state: MiniState | null): void {
    if (state?.sessionId !== this.state?.sessionId) this.dismissed = false
    this.state = state
    if (!state) {
      this.hide()
      return
    }
    this.win?.webContents.send('mini:state', state)
    this.update()
  }

  private update(): void {
    const main = this.main()
    if (!main || !this.state || this.dismissed) return this.hide()
    if (main.isFocused() && !main.isMinimized()) return this.hide()
    // Clicar na janelinha tira o foco da principal: não é motivo para escondê-la.
    const win = this.ensure()
    if (!win.isVisible()) {
      win.webContents.send('mini:state', this.state)
      win.showInactive()
    }
  }

  private hide(): void {
    if (this.win?.isVisible()) this.win.hide()
  }

  private showMain(): void {
    const main = this.main()
    if (!main) return
    if (main.isMinimized()) main.restore()
    main.show()
    main.focus()
  }

  private ensure(): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const area = screen.getPrimaryDisplay().workArea
    const pos = this.position ?? {
      x: area.x + area.width - WIDTH - MARGIN,
      y: area.y + area.height - HEIGHT - MARGIN
    }
    const win = new BrowserWindow({
      ...pos,
      width: WIDTH,
      height: HEIGHT,
      show: false,
      frame: false,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: true,
      backgroundColor: '#ffffff',
      title: 'Meet Assistant (gravando)',
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        sandbox: false,
        backgroundThrottling: false
      }
    })
    // Por cima também de apps em tela cheia (ex.: a reunião).
    win.setAlwaysOnTop(true, 'floating')
    if (process.platform === 'darwin') win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    win.on('moved', () => {
      const [x, y] = win.getPosition()
      this.position = { x, y }
    })
    win.on('closed', () => {
      this.win = null
    })
    this.load(win, 'mini')
    this.win = win
    return win
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }
}
