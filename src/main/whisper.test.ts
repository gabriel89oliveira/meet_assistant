import { mkdtemp, rm, writeFile, chmod } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseWhisperJson, runWhisper } from './whisper'

describe('whisper', () => {
  it('parses whisper.cpp JSON output', () => {
    const raw = JSON.stringify({
      transcription: [
        { offsets: { from: 1000, to: 2500 }, text: ' Olá.' },
        { offsets: { from: 3000, to: 3100 }, text: '  ' }
      ]
    })
    expect(parseWhisperJson(raw)).toEqual([{ fromMs: 1000, toMs: 2500, text: 'Olá.' }])
  })

  it.skipIf(process.platform === 'win32')('kills an engine that stops responding', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'whisper-stall-'))
    try {
      const fake = join(dir, 'fake-whisper')
      await writeFile(fake, '#!/bin/sh\nsleep 30\n')
      await chmod(fake, 0o755)
      const started = Date.now()
      await expect(
        runWhisper({ bin: fake, model: 'm', wav: join(dir, 'a.wav'), threads: 1, stallMs: 300 })
      ).rejects.toThrow('travou')
      expect(Date.now() - started).toBeLessThan(5000)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
