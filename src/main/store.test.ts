import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Store } from './store'

let dir: string
let store: Store

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'meet-store-'))
  store = new Store(dir)
})
afterEach(() => rm(dir, { recursive: true, force: true }))

describe('Store', () => {
  it('creates, lists (newest first), updates and deletes sessions', async () => {
    const a = await store.create('  Primeira  ', false)
    await new Promise((r) => setTimeout(r, 5))
    const b = await store.create('Segunda', true)
    expect(a.name).toBe('Primeira')
    expect((await store.list()).map((s) => s.id)).toEqual([b.id, a.id])

    const updated = await store.update(a.id, { status: 'recording' })
    expect(updated.status).toBe('recording')
    expect((await store.get(a.id))?.status).toBe('recording')

    await store.delete(a.id)
    expect(await store.get(a.id)).toBeNull()
    expect(await readdir(join(dir, 'sessions'))).toEqual([b.id])
  })

  it('rejects empty names and path-like ids', async () => {
    await expect(store.create('   ', false)).rejects.toThrow()
    expect(() => store.sessionDir('../../etc')).toThrow()
  })

  it('marks interrupted recordings as errors on startup', async () => {
    const s = await store.create('X', false)
    await store.update(s.id, { status: 'recording', startedAt: new Date().toISOString() })
    await store.recoverInterrupted()
    const after = await store.get(s.id)
    expect(after?.status).toBe('error')
    expect(after?.endedAt).toBeDefined()
  })

  it('ignores corrupt session files and returns default settings', async () => {
    const s = await store.create('ok', false)
    await writeFile(join(store.sessionDir(s.id), 'session.json'), '{corrupt')
    expect(await store.list()).toEqual([])
    expect(await store.getSettings()).toEqual({ model: 'large-v3-turbo' })
    await store.saveSettings({ model: 'small' })
    expect(await store.getSettings()).toEqual({ model: 'small' })
  })
})
