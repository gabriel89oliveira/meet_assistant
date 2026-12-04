import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { createUniqueDir, removeDirIfEmpty, sessionFolderName } from './files'

describe('sessionFolderName', () => {
  it('usa data, hora local e um nome seguro', () => {
    const d = new Date(2026, 11, 4, 9, 5)
    expect(sessionFolderName('Reunião: equipe/RH.', d)).toBe('2026-12-04 09-05 - Reunião_ equipe_RH')
  })
})

describe('createUniqueDir / removeDirIfEmpty', () => {
  it('não reaproveita uma pasta existente e só remove pasta vazia', async () => {
    const base = await fs.mkdtemp(join(tmpdir(), 'meet-files-'))
    const a = await createUniqueDir(join(base, 'sub'), 'x')
    const b = await createUniqueDir(join(base, 'sub'), 'x')
    expect(a).toBe(join(base, 'sub', 'x'))
    expect(b).toBe(join(base, 'sub', 'x (2)'))
    await fs.writeFile(join(a, 'keep.txt'), 'oi')
    await removeDirIfEmpty(a)
    await removeDirIfEmpty(b)
    await expect(fs.stat(a)).resolves.toBeTruthy()
    await expect(fs.stat(b)).rejects.toThrow()
    await fs.rm(base, { recursive: true, force: true })
  })
})
