import { SAMPLE_RATE } from './wav'

export interface Region {
  startMs: number
  endMs: number
}

const FRAME_MS = 30

/**
 * Detector de fala simples por energia. Serve para dizer se uma trilha tem
 * som e para ajustar o início de cada fala; quem decide o que é fala para a
 * transcrição é o VAD do Whisper.
 */
export function speechRegions(samples: Int16Array, minSilenceMs = 400, minSpeechMs = 150): Region[] {
  const frame = Math.round((SAMPLE_RATE * FRAME_MS) / 1000)
  const rms: number[] = []
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let sum = 0
    for (let j = i; j < i + frame; j++) sum += samples[j] * samples[j]
    rms.push(Math.sqrt(sum / frame))
  }
  if (rms.length === 0) return []

  // Limiar adaptativo: bem acima do ruído de fundo, com um piso absoluto.
  const sorted = [...rms].sort((a, b) => a - b)
  const noise = sorted[Math.floor(sorted.length * 0.1)]
  const threshold = Math.max(noise * 3, 250)

  const regions: Region[] = []
  let start = -1
  let lastLoud = -1
  rms.forEach((v, i) => {
    if (v >= threshold) {
      if (start < 0) start = i
      lastLoud = i
    } else if (start >= 0 && (i - lastLoud) * FRAME_MS >= minSilenceMs) {
      regions.push({ startMs: start * FRAME_MS, endMs: (lastLoud + 1) * FRAME_MS })
      start = -1
    }
  })
  if (start >= 0) regions.push({ startMs: start * FRAME_MS, endMs: (lastLoud + 1) * FRAME_MS })
  return regions.filter((r) => r.endMs - r.startMs >= minSpeechMs)
}

/**
 * O Whisper às vezes começa uma fala no fim da anterior, no meio do silêncio.
 * Move o início para o primeiro trecho de som dentro do segmento, ignorando a
 * cauda curta de uma fala que começou antes dele.
 */
export function snapStart(fromMs: number, toMs: number, regions: Region[], tailMs = 600): number {
  const overlapping = regions
    .map((r) => ({ r, overlap: Math.min(toMs, r.endMs) - Math.max(fromMs, r.startMs) }))
    .filter((o) => o.overlap > 0)
  if (overlapping.length === 0) return fromMs
  const [first, second] = overlapping
  const isTail =
    second !== undefined &&
    first.r.startMs < fromMs &&
    first.overlap < tailMs &&
    second.overlap > first.overlap
  const chosen = isTail ? overlapping[1].r : first.r
  return Math.max(fromMs, chosen.startMs)
}
