import type { LucideIcon } from 'lucide-react'

/** Ícone Lucide no padrão G4: 16px, traço 1,75, herda a cor do texto. */
export function Icon({ as: Cmp, label }: { as: LucideIcon; label?: string }) {
  return (
    <Cmp
      className="g4-icon"
      size={16}
      strokeWidth={1.75}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    />
  )
}
