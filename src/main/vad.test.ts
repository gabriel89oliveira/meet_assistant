import { describe, expect, it } from 'vitest'
import { snapStart, speechRegions } from './vad'
import { SAMPLE_RATE } from './wav'

function track(parts: { ms: number; loud: boolean }[]): Int16Array {
  const total = parts.reduce((a, p) => a + (p.ms * SAMPLE_RATE) / 1000, 0)
  const out = new Int16Array(total)
  let i = 0
  for (const p of parts) {
    const n = (p.ms * SAMPLE_RATE) / 1000
    for (let k = 0; k < n; k++, i++) {
      out[i] = p.loud ? Math.round(8000 * Math.sin(k / 5)) : (k % 7) - 3
    }
  }
  return out
}

describe('vad', () => {
  it('finds speech regions', () => {
    const r = speechRegions(
      track([
        { ms: 1000, loud: false },
        { ms: 2000, loud: true },
        { ms: 3000, loud: false },
        { ms: 1500, loud: true },
        { ms: 500, loud: false }
      ])
    )
    expect(r).toHaveLength(2)
    expect(r[0].startMs).toBeGreaterThanOrEqual(960)
    expect(r[0].startMs).toBeLessThanOrEqual(1050)
    expect(r[1].startMs).toBeGreaterThanOrEqual(5960)
    expect(r[1].startMs).toBeLessThanOrEqual(6050)
  })

  it('returns nothing for silence', () => {
    expect(speechRegions(track([{ ms: 3000, loud: false }]))).toEqual([])
  })

  it('snaps a segment start to the first speech inside it', () => {
    const regions = [
      { startMs: 6000, endMs: 10500 },
      { startMs: 19000, endMs: 24000 }
    ]
    expect(snapStart(10560, 19800, regions)).toBe(19000)
    expect(snapStart(6240, 10560, regions)).toBe(6240)
    expect(snapStart(12000, 15000, regions)).toBe(12000)
    // Segmento que pega só a cauda da fala anterior e a maior parte da próxima.
    expect(snapStart(10200, 19800, regions)).toBe(19000)
    // Fala com pausa no meio: mantém o início do primeiro trecho.
    const paused = [
      { startMs: 1000, endMs: 2300 },
      { startMs: 2610, endMs: 4800 }
    ]
    expect(snapStart(1250, 4360, paused)).toBe(1250)
  })
})
