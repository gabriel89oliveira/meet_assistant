import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { MeetApi, SessionProgress } from '@shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_e: IpcRendererEvent, payload: T): void => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: MeetApi = {
  listSessions: () => ipcRenderer.invoke('sessions:list'),
  getSession: (id) => ipcRenderer.invoke('sessions:get', id),
  createSession: (name, saveAudio) => ipcRenderer.invoke('sessions:create', name, saveAudio),
  startSession: (id) => ipcRenderer.invoke('sessions:start', id),
  stopSession: (id) => ipcRenderer.invoke('sessions:stop', id),
  deleteSession: (id) => ipcRenderer.invoke('sessions:delete', id),
  exportTxt: (id) => ipcRenderer.invoke('sessions:exportTxt', id),
  retryTranscription: (id) => ipcRenderer.invoke('sessions:retry', id),
  beginCapture: (id, startedAt, tracks, warnings) =>
    ipcRenderer.invoke('capture:begin', id, startedAt, tracks, warnings),
  sendAudio: (id, track, pcm) => ipcRenderer.send('capture:audio', id, track, pcm),
  ensureMicPermission: () => ipcRenderer.invoke('permissions:mic'),
  onProgress: (cb) => subscribe<SessionProgress>('session:progress', cb),
  onSessionChanged: (cb) => subscribe<string>('session:changed', cb),
  openSessionFolder: (id) => ipcRenderer.invoke('sessions:openFolder', id),
  getOutputDir: () => ipcRenderer.invoke('outputDir:get'),
  chooseOutputDir: () => ipcRenderer.invoke('outputDir:choose'),
  resetOutputDir: () => ipcRenderer.invoke('outputDir:reset'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings)
}

contextBridge.exposeInMainWorld('meet', api)
