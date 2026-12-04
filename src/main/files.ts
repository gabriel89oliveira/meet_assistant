import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { safeFileName } from '@shared/transcript'

const pad = (n: number): string => String(n).padStart(2, '0')

/** Nome da pasta de uma sessão, ex.: "2026-12-04 14-30 - Reunião de equipe". Horário local. */
export function sessionFolderName(name: string, date: Date): string {
  const stamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}-${pad(date.getMinutes())}`
  // Sem ponto no final: o Windows não aceita pastas terminadas em ponto.
  return `${stamp} - ${safeFileName(name).replace(/[. ]+$/, '') || 'sessao'}`.slice(0, 120)
}

/** Cria uma pasta nova dentro de `base`, acrescentando " (2)", " (3)"... se o nome já existir. */
export async function createUniqueDir(base: string, name: string): Promise<string> {
  await fs.mkdir(base, { recursive: true })
  for (let i = 1; ; i++) {
    const dir = join(base, i === 1 ? name : `${name} (${i})`)
    try {
      await fs.mkdir(dir)
      return dir
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
  }
}

export const transcriptFileName = (sessionName: string): string => `${safeFileName(sessionName)}.txt`

/** Remove a pasta só se estiver vazia (nunca apaga arquivos que o usuário colocou lá). */
export async function removeDirIfEmpty(dir: string): Promise<void> {
  try {
    await fs.rmdir(dir)
  } catch {
    // Não vazia ou já removida.
  }
}
