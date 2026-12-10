import { useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isAddress, type Address } from 'viem'
import { StatusBadge } from '../components/shared/StatusBadge'
import { WAD } from '../lib/contracts'
import { formatDateUtc, formatTokenAmount, shortAddress } from '../lib/curve'
import { discoverAllDesks, registerKnownDeskAddress, type DeskSnapshot } from '../lib/desks'
import { queryKeys } from '../lib/queryKeys'

type DeskFilter = 'all' | 'open' | 'inactive'

function formatLtv(lltv: bigint): string {
  const pct = (Number(lltv) / Number(WAD)) * 100
  return Number.isFinite(pct) && pct > 0 ? `${pct.toFixed(0)}%` : '—'
}

function DeskStatusBadge({ desk }: { desk: DeskSnapshot }) {
  if (desk.desk.isMatured) return <StatusBadge label="Matured" tone="muted" />
  if (desk.desk.isCutoff) return <StatusBadge label="24h cutoff" tone="warning" />
  if (desk.desk.open) return <StatusBadge label="Open" tone="active" />
  return <StatusBadge label="Paused" tone="danger" />
}

export function MarketsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<DeskFilter>('all')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [customHook, setCustomHook] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)

  const discovery = useQuery({
    queryKey: queryKeys.desks.all(),
    queryFn: discoverAllDesks,
    staleTime: 15_000,
    refetchInterval: 30_000,
    retry: 1,
  })

  const allDesks = discovery.data?.desks ?? []
  const failedDesks = discovery.data?.failed ?? []

  const visibleDesks = allDesks.filter((desk) => {
    if (filter === 'open') return desk.desk.open
    if (filter === 'inactive') return !desk.desk.open
    return true
  })

  function handleAddCustomDesk(event: FormEvent) {
    event.preventDefault()
    const trimmed = customHook.trim()
    if (!isAddress(trimmed)) {
      setCustomError('Enter a valid 0x contract address on Base.')
      return
    }
    registerKnownDeskAddress(trimmed as Address)
    setCustomHook('')
    setCustomError(null)
    setDialogOpen(false)
    void queryClient.invalidateQueries({ queryKey: queryKeys.desks.all() })
  }

  return (
    <div className="mx-auto max-w-[960px] px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-col gap-6 border-b border-hairline pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            Fixed-term markets · Base
          </p>
          <h1 className="mt-2 text-[34px] font-medium leading-[1.08] tracking-[-0.025em] text-ink sm:text-[42px]">
            Choose a desk.
          </h1>
          <p className="mt-2.5 max-w-[54ch] text-[15px] leading-[1.55] text-ink-muted">
            Fixed-rate lending and borrowing settled on Morpho Midnight. Pick a live desk to trade
            or redeem notes at maturity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                className="swiss-btn-secondary px-4 py-2 text-[13px]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                Custom desk
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[100] bg-ink/35 backdrop-blur-[2px]" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 border border-hairline bg-surface p-6 shadow-xl">
                <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
                  <div>
                    <Dialog.Title className="text-[18px] font-medium tracking-tight text-ink">
                      Track custom desk
                    </Dialog.Title>
                    <Dialog.Description className="mt-1 text-[13px] text-ink-muted">
                      Load any MoongladeDeskHook contract deployed on Base mainnet.
                    </Dialog.Description>
                  </div>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label="Close modal"
                      className="p-1 text-ink-muted hover:text-ink"
                    >
                      <X className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </Dialog.Close>
                </div>

                <form onSubmit={handleAddCustomDesk} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="custom-desk-address"
                      className="block font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted"
                    >
                      Desk hook address
                    </label>
                    <input
                      id="custom-desk-address"
                      name="customDeskAddress"
                      type="text"
                      value={customHook}
                      onChange={(e) => {
                        setCustomHook(e.target.value)
                        setCustomError(null)
                      }}
                      placeholder="0x..."
                      className="mt-2 h-11 w-full border border-hairline bg-canvas px-3 font-mono text-[13px] text-ink outline-none focus:border-ink"
                    />
                    {customError && (
                      <p className="mt-2 text-[12px] text-[var(--color-danger)]">{customError}</p>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Dialog.Close asChild>
                      <button type="button" className="swiss-btn-secondary px-4 py-2 text-[13px]">
                        Cancel
                      </button>
                    </Dialog.Close>
                    <button type="submit" className="swiss-btn-primary px-5 py-2 text-[13px]">
                      Add desk
                    </button>
                  </div>
                </form>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline py-4">
        <div className="flex items-center gap-5 text-[13px]">
          {(
            [
              { id: 'all', label: 'All desks' },
              { id: 'open', label: 'Open' },
              { id: 'inactive', label: 'Cutoff / Paused' },
            ] as const
          ).map((item) => {
            const active = filter === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`border-b pb-1 transition-colors ${
                  active
                    ? 'border-ink font-medium text-ink'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-4 text-[13px]">
          <span className="tabular-nums text-ink-muted">
            {discovery.isLoading
              ? 'Loading desks…'
              : `${visibleDesks.length} ${visibleDesks.length === 1 ? 'desk' : 'desks'}`}
          </span>
          <button
            type="button"
            onClick={() => void discovery.refetch()}
            aria-label="Refresh markets"
            className="inline-flex items-center gap-1.5 text-ink-muted hover:text-ink"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${discovery.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link to="/portfolio" className="text-link">
            Portfolio →
          </Link>
        </div>
      </div>

      {discovery.isError ? (
        <div className="mt-8 border border-hairline bg-surface p-8">
          <p className="text-[15px] font-medium text-ink">Unable to reach Base RPC.</p>
          <p className="mt-1 text-[13px] text-ink-muted">
            Check your network connection and retry reading onchain desks.
          </p>
        </div>
      ) : discovery.isLoading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {[0, 1].map((idx) => (
            <div key={idx} className="h-[268px] border border-hairline bg-surface p-7 opacity-60" />
          ))}
        </div>
      ) : visibleDesks.length === 0 ? (
        <div className="mt-8 border border-hairline bg-surface p-8">
          <p className="text-[15px] text-ink">No desks match this filter.</p>
          {filter !== 'all' && (
            <button
              type="button"
              onClick={() => setFilter('all')}
              className="mt-3 text-[13px] text-accent underline underline-offset-4"
            >
              Show all desks
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          {visibleDesks.map((desk) => (
            <article
              key={desk.hookAddress}
              className="flex flex-col justify-between border border-hairline bg-surface p-6 transition-colors hover:border-ink/40 sm:p-7"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-[20px] font-medium tracking-tight text-ink">
                        {desk.loanToken.symbol} · {desk.collateralToken.symbol}
                      </h2>
                      <DeskStatusBadge desk={desk} />
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-ink-muted">
                      Desk {shortAddress(desk.hookAddress)} · Maker {shortAddress(desk.maker)}
                    </p>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-y-5 gap-x-6 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Fixed rate</p>
                    <p className="mt-1 text-[26px] font-medium leading-none tracking-tight text-ink tabular-nums">
                      {desk.desk.rate > 0 ? `${desk.desk.rate.toFixed(2)}%` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Fee</p>
                    <p className="mt-2 text-[15px] font-medium text-ink tabular-nums">
                      {(desk.desk.feeBps / 100).toFixed(2)}%
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Maturity</p>
                    <p className="mt-2 whitespace-nowrap text-[15px] font-medium text-ink tabular-nums">
                      {formatDateUtc(desk.desk.maturity)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.1em] text-ink-muted">Curve</p>
                    <p className="mt-2 text-[15px] font-medium text-ink">{desk.curveName}</p>
                  </div>
                </div>
              </div>

              <div className="mt-6 border-t border-hairline pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-ink-muted">
                  <span className="tabular-nums">
                    Cash budget:{' '}
                    <strong className="font-medium text-ink">
                      {formatTokenAmount(desk.budgets.cashBudget, desk.loanToken.decimals, 2)}{' '}
                      {desk.loanToken.symbol}
                    </strong>
                  </span>
                  <span className="tabular-nums">
                    Max LTV:{' '}
                    <strong className="font-medium text-ink">{formatLtv(desk.lltv)}</strong>
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">
                  Live rate reflects current onchain swap curve and remaining desk budgets.
                </p>

                <Link
                  to={`/desks/${desk.hookAddress}`}
                  className="swiss-btn-primary mt-5 flex h-11 w-full items-center justify-between px-4 text-[13px]"
                >
                  <span>Select desk</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {failedDesks.length > 0 && (
        <p className="mt-6 font-mono text-[11px] text-ink-muted">
          {failedDesks.length} custom address(es) could not be read as a desk hook (
          {failedDesks.map((f) => shortAddress(f.hookAddress)).join(', ')}).
        </p>
      )}
    </div>
  )
}

export default MarketsPage

