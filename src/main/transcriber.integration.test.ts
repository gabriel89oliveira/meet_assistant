/**
 * Teste com o whisper.cpp de verdade. Só roda quando estas variáveis existem:
 *   WHISPER_BIN    caminho do whisper-cli
 *   WHISPER_MODEL  caminho de um modelo ggml (ex.: ggml-small-q5_1.bin)
 *   WHISPER_VAD    caminho do modelo VAD (ggml-silero-v5.1.2.bin)
 * Opcional: WHISPER_NO_GPU=1 para usar só a CPU (máquinas virtuais sem GPU).
 */
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { mergeSegments, normalizeWords } from '@shared/transcript'
import { transcribeTracks } from './transcriber'

const { WHISPER_BIN, WHISPER_MODEL, WHISPER_VAD } = process.env
const enabled = Boolean(WHISPER_BIN && WHISPER_MODEL && WHISPER_VAD)

describe.runIf(enabled)('transcribeTracks (whisper.cpp real)', () => {
  it('transcreve as duas trilhas, remove o eco e intercala as falas', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'meet-int-'))
    try {
      const fixtures = join(__dirname, '../../test/fixtures')
      await copyFile(join(fixtures, 'conversa-microfone-com-eco.wav'), join(dir, 'mic.wav'))
      await copyFile(join(fixtures, 'conversa-sistema.wav'), join(dir, 'system.wav'))
      const t0 = new Date(2026, 11, 3, 14, 0, 0)
      const progress: number[] = []
      const segments = await transcribeTracks(
        dir,
        {
          mic: { file: 'mic.wav', startedAt: t0.toISOString() },
          system: { file: 'system.wav', startedAt: t0.toISOString() }
        },
        { whisperBin: WHISPER_BIN!, modelPath: WHISPER_MODEL!, vadModelPath: WHISPER_VAD, threads: Math.min(4, availableParallelism()), noGpu: process.env.WHISPER_NO_GPU === '1' },
        (p) => progress.push(p)
      )
      const chat = mergeSegments(segments)
      const lines = chat.map((s) => `${s.speaker} @${(Date.parse(s.start) - t0.getTime()) / 1000}s: ${s.text}`)
      console.log(lines.join('\n'))

      expect(chat.map((s) => s.speaker)).toEqual(['Você', 'Outros', 'Você', 'Outros'])
      const words = chat.map((s) => normalizeWords(s.text))
      expect(words[0]).toContain('cronograma')
      expect(words[1]).toContain('janeiro')
      expect(words[2]).toContain('integracao')
      expect(words[3]).toContain('acesso')
      const startsAt = chat.map((s) => (Date.parse(s.start) - t0.getTime()) / 1000)
      expect(startsAt[0]).toBeGreaterThanOrEqual(0.5)
      expect(startsAt[0]).toBeLessThan(2)
      expect(startsAt[1]).toBeGreaterThan(5)
      expect(startsAt[1]).toBeLessThan(7)
      expect(startsAt[2]).toBeGreaterThan(12)
      expect(startsAt[2]).toBeLessThan(14)
      expect(startsAt[3]).toBeGreaterThan(18)
      expect(startsAt[3]).toBeLessThan(20)
      expect(progress.at(-1)).toBe(100)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  }, 300_000)
})
