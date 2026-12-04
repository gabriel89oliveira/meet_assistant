import { describe, expect, it } from 'vitest'
import {
  compareVersions,
  formatClock,
  dayLabel,
  formatDateTime,
  formatDuration,
  formatTime,
  isHallucination,
  removeEcho,
  mergeSegments,
  safeFileName,
  sessionToTxt
} from './transcript'
import type { Session } from './types'

const t = (h: number, m: number, s: number): string => new Date(2026, 11, 3, h, m, s).toISOString()

describe('transcript', () => {
  it('formats local date/time as dd/mm/yyyy HH:MM:SS', () => {
    expect(formatDateTime(t(14, 2, 5))).toBe('03/12/2026 14:02:05')
  })

  it('sorts by time and merges consecutive same-speaker segments', () => {
    const merged = mergeSegments([
      { speaker: 'Outros', start: t(14, 0, 10), text: 'Bom dia!' },
      { speaker: 'Você', start: t(14, 0, 0), text: 'Bom dia,' },
      { speaker: 'Você', start: t(14, 0, 3), text: ' pessoal. ' },
      { speaker: 'Outros', start: t(14, 0, 12), text: '   ' }
    ])
    expect(merged).toEqual([
      { speaker: 'Você', start: t(14, 0, 0), text: 'Bom dia, pessoal.' },
      { speaker: 'Outros', start: t(14, 0, 10), text: 'Bom dia!' }
    ])
  })

  it('starts a new message after a long pause from the same speaker', () => {
    const merged = mergeSegments([
      { speaker: 'Outros', start: t(14, 0, 0), end: t(14, 0, 4), text: 'Primeira fala.' },
      { speaker: 'Outros', start: t(14, 0, 5), end: t(14, 0, 8), text: 'Continua.' },
      { speaker: 'Outros', start: t(14, 0, 12), end: t(14, 0, 15), text: 'Outra pessoa.' }
    ])
    expect(merged.map((m) => m.text)).toEqual(['Primeira fala. Continua.', 'Outra pessoa.'])
    expect(merged[0].end).toBe(t(14, 0, 8))
  })

  it('renders a chat-style TXT', () => {
    const session: Session = {
      id: '1',
      name: 'Reunião',
      createdAt: t(13, 59, 0),
      startedAt: t(14, 0, 0),
      endedAt: t(14, 30, 0),
      status: 'done',
      saveAudio: false,
      segments: [
        { speaker: 'Você', start: t(14, 0, 0), text: 'Olá' },
        { speaker: 'Outros', start: t(14, 0, 4), text: 'Oi' }
      ]
    }
    expect(sessionToTxt(session).split('\r\n')).toEqual([
      'Sessão: Reunião',
      'Início: 03/12/2026 14:00:00',
      'Fim: 03/12/2026 14:30:00',
      '',
      '[03/12/2026 14:00:00] Você: Olá',
      '[03/12/2026 14:00:04] Outros: Oi',
      ''
    ])
  })

  it('makes file names safe', () => {
    expect(safeFileName('a/b:c?')).toBe('a_b_c_')
    expect(safeFileName('   ')).toBe('transcricao')
  })
})

describe('short formats', () => {
  const now = new Date(2026, 11, 3, 15, 0, 0)
  it('labels days', () => {
    expect(dayLabel(new Date(2026, 11, 3, 9).toISOString(), now)).toBe('Hoje')
    expect(dayLabel(new Date(2026, 11, 2, 23).toISOString(), now)).toBe('Ontem')
    expect(dayLabel(new Date(2026, 10, 3).toISOString(), now)).toBe('3 de nov.')
    expect(dayLabel(new Date(2025, 4, 9).toISOString(), now)).toBe('9 de maio de 2025')
  })
  it('formats durations', () => {
    expect(formatDuration(45_000)).toBe('45 s')
    expect(formatDuration(12 * 60_000 + 5_000)).toBe('12 min 5 s')
    expect(formatDuration(3_600_000 + 3 * 60_000)).toBe('1 h 3 min')
    expect(formatTime(new Date(2026, 0, 1, 9, 5).toISOString())).toBe('09:05')
  })
})

describe('echo and hallucinations', () => {
  const at = (s: number): string => new Date(2026, 11, 3, 14, 0, s).toISOString()
  it('drops mic segments that repeat what the system track said', () => {
    const segs = [
      { speaker: 'Você' as const, start: at(1), end: at(4), text: 'Bom dia, pessoal. Vamos começar?' },
      { speaker: 'Outros' as const, start: at(6), end: at(10), text: 'Bom dia. A entrega continua prevista para o dia 15.' },
      { speaker: 'Você' as const, start: at(6), end: at(7), text: 'Bom dia.' },
      { speaker: 'Você' as const, start: at(7), end: at(10), text: 'A entrega continua prevista para o dia 15' },
      { speaker: 'Você' as const, start: at(13), end: at(16), text: 'Ótimo. E a integração?' }
    ]
    expect(removeEcho(segs).map((s) => `${s.speaker}: ${s.text}`)).toEqual([
      'Você: Bom dia, pessoal. Vamos começar?',
      'Outros: Bom dia. A entrega continua prevista para o dia 15.',
      'Você: Ótimo. E a integração?'
    ])
  })
  it('keeps everything when there is no system track', () => {
    const segs = [{ speaker: 'Você' as const, start: at(1), text: 'Oi' }]
    expect(removeEcho(segs)).toEqual(segs)
  })
  it('detects common Whisper hallucinations', () => {
    expect(isHallucination('Legendas pela comunidade de Amara.org')).toBe(true)
    expect(isHallucination(' Obrigado por assistir.')).toBe(true)
    expect(isHallucination(' ... ')).toBe(true)
    expect(isHallucination('Obrigado por assistir a apresentação, João')).toBe(false)
    expect(isHallucination('Bom dia, pessoal.')).toBe(false)
  })
})

describe('formatClock', () => {
  it('mostra minutos:segundos e horas quando passar de 1 h', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(247_000)).toBe('4:07')
    expect(formatClock(3_729_000)).toBe('1:02:09')
  })
})

describe('compareVersions', () => {
  it('compara número a número, com ou sem "v"', () => {
    expect(compareVersions('0.1.10', '0.1.9')).toBeGreaterThan(0)
    expect(compareVersions('v0.2.0', '0.1.2')).toBeGreaterThan(0)
    expect(compareVersions('0.1.2', 'v0.1.2')).toBe(0)
    expect(compareVersions('0.1.2', '1.0.0')).toBeLessThan(0)
  })
})
