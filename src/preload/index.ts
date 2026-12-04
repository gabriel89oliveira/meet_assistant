import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { Levels, MeetApi, MiniState, SessionProgress, UpdateStatus } from '@shared/types'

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
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  getUpdateStatus: () => ipcRenderer.invoke('update:get'),
  onUpdateStatus: (cb) => subscribe<UpdateStatus>('update:status', cb),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openUpdatePage: () => ipcRenderer.invoke('update:open'),
  reportLevels: (levels) => ipcRenderer.send('recording:levels', levels),
  onStopRequest: (cb) => subscribe<void>('recording:stop-request', () => cb()),
  mini: {
    getState: () => ipcRenderer.invoke('mini:getState'),
    onState: (cb) => subscribe<MiniState>('mini:state', cb),
    onLevels: (cb) => subscribe<Levels>('mini:levels', cb),
    stop: () => ipcRenderer.send('mini:stop'),
    openMain: () => ipcRenderer.send('mini:open'),
    dismiss: () => ipcRenderer.send('mini:dismiss')
  }
}

contextBridge.exposeInMainWorld('meet', api)
