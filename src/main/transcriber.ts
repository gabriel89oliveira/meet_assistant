import { join } from 'node:path'
import { isHallucination, removeEcho } from '@shared/transcript'
import type { Segment, Speaker, TrackId, TrackInfo } from '@shared/types'
import { snapStart, speechRegions } from './vad'
import { readSamples, SAMPLE_RATE } from './wav'
import { runWhisper, type WhisperOptions, type WhisperSegment } from './whisper'

/** Tenta com GPU; se o motor falhar, tenta de novo só com a CPU. */
async function runWithFallback(opts: WhisperOptions): Promise<WhisperSegment[]> {
  if (opts.noGpu) return runWhisper(opts)
  try {
    return await runWhisper(opts)
  } catch {
    return runWhisper({ ...opts, noGpu: true })
  }
}

const SPEAKERS: Record<TrackId, Speaker> = { mic: 'Você', system: 'Outros' }

export interface TranscribeConfig {
  whisperBin: string
  modelPath: string
  vadModelPath?: string
  threads: number
  /** Força o uso só da CPU. */
  noGpu?: boolean
}

/**
 * Transcreve as trilhas de uma sessão e junta tudo em ordem de horário.
 * `onProgress` recebe de 0 a 100 considerando todas as trilhas.
 */
export async function transcribeTracks(
  dir: string,
  tracks: Partial<Record<TrackId, TrackInfo>>,
  config: TranscribeConfig,
  onProgress?: (percent: number, track: TrackId) => void
): Promise<Segment[]> {
  const entries = (Object.entries(tracks) as [TrackId, TrackInfo][]).filter(([, t]) => t)

  // Lê as trilhas antes para saber o peso de cada uma no progresso e pular as silenciosas.
  const prepared = []
  for (const [id, info] of entries) {
    const wav = join(dir, info.file)
    const samples = await readSamples(wav)
    const regions = speechRegions(samples)
    prepared.push({ id, info, wav, regions, durationMs: (samples.length / SAMPLE_RATE) * 1000 })
  }
  const withSpeech = prepared.filter((p) => p.regions.length > 0)
  const totalMs = withSpeech.reduce((a, p) => a + p.durationMs, 0) || 1

  const segments: Segment[] = []
  let doneMs = 0
  for (const p of withSpeech) {
    const base = Date.parse(p.info.startedAt)
    const result = await runWithFallback({
      bin: config.whisperBin,
      noGpu: config.noGpu,
      model: config.modelPath,
      vadModel: config.vadModelPath,
      wav: p.wav,
      threads: config.threads,
      onProgress: (pct) => onProgress?.(Math.round(((doneMs + (p.durationMs * pct) / 100) / totalMs) * 100), p.id)
    })
    for (const r of result) {
      if (isHallucination(r.text)) continue
      const startMs = snapStart(r.fromMs, r.toMs, p.regions)
      segments.push({
        speaker: SPEAKERS[p.id],
        start: new Date(base + startMs).toISOString(),
        end: new Date(base + Math.max(r.toMs, startMs)).toISOString(),
        text: r.text
      })
    }
    doneMs += p.durationMs
    onProgress?.(Math.round((doneMs / totalMs) * 100), p.id)
  }

  segments.sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  return removeEcho(segments)
}
