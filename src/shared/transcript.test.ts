import { describe, expect, it } from 'vitest'
import {
  dayLabel,
  formatDateTime,
  formatDuration,
  formatTime,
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
