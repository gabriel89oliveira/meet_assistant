import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { safeFileName, sessionToTxt } from '@shared/transcript'
import type { Settings } from '@shared/types'
import { Store } from './store'

let store: Store

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 760,
    minHeight: 500,
    title: 'Meet Assistant',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: false
    }
  })

  // Links externos abrem no navegador padrão, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return win
}

function registerIpc(): void {
  ipcMain.handle('sessions:list', () => store.list())
  ipcMain.handle('sessions:get', (_e, id: string) => store.get(id))
  ipcMain.handle('sessions:create', (_e, name: string, saveAudio: boolean) =>
    store.create(name, saveAudio)
  )
  ipcMain.handle('sessions:start', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    if (s.status !== 'idle') throw new Error('Esta sessão já foi gravada.')
    return store.update(id, { status: 'recording', startedAt: new Date().toISOString() })
  })
  ipcMain.handle('sessions:stop', async (_e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    if (s.status !== 'recording') return s
    // Etapa 1: ainda não há captura nem transcrição; a sessão é apenas encerrada.
    return store.update(id, { status: 'done', endedAt: new Date().toISOString() })
  })
  ipcMain.handle('sessions:delete', (_e, id: string) => store.delete(id))
  ipcMain.handle('sessions:exportTxt', async (e, id: string) => {
    const s = await store.get(id)
    if (!s) throw new Error('Sessão não encontrada.')
    const win = BrowserWindow.fromWebContents(e.sender)
    const opts = {
      title: 'Salvar transcrição',
      defaultPath: join(app.getPath('documents'), `${safeFileName(s.name)}.txt`),
      filters: [{ name: 'Texto', extensions: ['txt'] }]
    }
    const result = win ? await dialog.showSaveDialog(win, opts) : await dialog.showSaveDialog(opts)
    if (result.canceled || !result.filePath) return null
    // BOM para o Bloco de Notas antigo do Windows reconhecer UTF-8 (acentos).
    await fs.writeFile(result.filePath, '﻿' + sessionToTxt(s), 'utf8')
    return result.filePath
  })
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:save', (_e, settings: Settings) => store.saveSettings(settings))
}

app.whenReady().then(async () => {
  store = new Store(app.getPath('userData'))
  await store.recoverInterrupted()
  registerIpc()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
