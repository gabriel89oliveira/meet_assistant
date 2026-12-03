import { contextBridge, ipcRenderer } from 'electron'
import type { MeetApi } from '@shared/types'

const api: MeetApi = {
  listSessions: () => ipcRenderer.invoke('sessions:list'),
  getSession: (id) => ipcRenderer.invoke('sessions:get', id),
  createSession: (name, saveAudio) => ipcRenderer.invoke('sessions:create', name, saveAudio),
  startSession: (id) => ipcRenderer.invoke('sessions:start', id),
  stopSession: (id) => ipcRenderer.invoke('sessions:stop', id),
  deleteSession: (id) => ipcRenderer.invoke('sessions:delete', id),
  exportTxt: (id) => ipcRenderer.invoke('sessions:exportTxt', id),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings)
}

contextBridge.exposeInMainWorld('meet', api)
