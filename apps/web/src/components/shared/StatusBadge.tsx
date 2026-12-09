export type BadgeTone = 'active' | 'warning' | 'muted' | 'danger' | 'accent'

const TONE_CLASSES: Record<BadgeTone, string> = {
  active: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  danger: 'border-red-500/35 bg-red-500/10 text-red-700 dark:text-red-300',
  accent: 'border-accent/40 bg-accent-soft text-accent',
  muted: 'border-hairline bg-canvas text-ink-secondary',
}

export function StatusBadge({
  label,
  tone = 'muted',
}: {
  label: string
  tone?: BadgeTone
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          tone === 'active'
            ? 'bg-emerald-500'
            : tone === 'warning'
              ? 'bg-amber-500'
              : tone === 'danger'
                ? 'bg-red-500'
                : tone === 'accent'
                  ? 'bg-accent'
                  : 'bg-ink-muted'
        }`}
        aria-hidden="true"
      />
      {label}
    </span>
  )
}
