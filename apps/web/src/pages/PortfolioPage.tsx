import { useMemo, useState, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isAddress, isAddressEqual, type Address } from 'viem'
import { useAccount } from 'wagmi'
import { StatusBadge } from '../components/shared/StatusBadge'
import { TxReceiptModal } from '../components/shared/TxReceiptModal'
import { WalletSlot } from '../components/shared/WalletSlot'
import { useBorrowerPosition } from '../hooks/useBorrowerPosition'
import { useNoteRedeem } from '../hooks/useNoteRedeem'
import { CHAIN } from '../lib/contracts'
import { formatDateUtc, formatTokenAmount, shortAddress } from '../lib/curve'
import {
  discoverAllDesks,
  getKnownNoteAddresses,
  loadNoteRedemptionState,
  registerKnownNoteAddress,
  type DeskSnapshot,
  type NotePositionState,
} from '../lib/desks'

function RedeemDialog({
  noteAddress,
  open,
  onOpenChange,
}: {
  noteAddress: Address
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [sharesInput, setSharesInput] = useState('')
  const [receiverInput, setReceiverInput] = useState('')
  const [allowDustBurn, setAllowDustBurn] = useState(false)

  const redeem = useNoteRedeem({
    noteAddress,
    sharesInput,
    receiverInput,
    allowDustBurn,
  })

  const state = redeem.state

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[100] bg-ink/35 backdrop-blur-[2px]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-[460px] -translate-x-1/2 -translate-y-1/2 border border-hairline bg-surface p-6 shadow-xl">
          <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
            <div>
              <Dialog.Title className="text-[18px] font-medium tracking-tight text-ink">
                Redeem {state?.noteToken.symbol ?? 'mgNOTE'}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-[13px] text-ink-muted">
                Burn matured notes to withdraw {state?.loanToken.symbol ?? 'loan'} proceeds.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button type="button" aria-label="Close modal" className="p-1 text-ink-muted hover:text-ink">
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </Dialog.Close>
          </div>

          {state && (
            <div className="mt-5 space-y-4">
              <div>
                <div className="flex items-center justify-between text-[12px] text-ink-muted">
                  <label htmlFor={`dialog-redeem-${noteAddress}`} className="font-medium text-ink">
                    Shares to redeem
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setSharesInput(
                        formatTokenAmount(
                          state.user.noteBalance,
                          state.noteToken.decimals,
                          Math.min(state.noteToken.decimals, 6),
                        ).replace(/,/g, ''),
                      )
                    }
                    className="text-accent hover:underline tabular-nums"
                  >
                    Max ({formatTokenAmount(state.user.noteBalance, state.noteToken.decimals, 4)})
                  </button>
                </div>
                <input
                  id={`dialog-redeem-${noteAddress}`}
                  type="text"
                  inputMode="decimal"
                  value={sharesInput}
                  onChange={(e) => setSharesInput(e.target.value)}
                  placeholder="0.00"
                  className="mt-2 h-11 w-full border border-hairline bg-canvas px-3 text-[16px] text-ink outline-none focus:border-ink tabular-nums"
                />
              </div>

              <div>
                <label
                  htmlFor={`dialog-receiver-${noteAddress}`}
                  className="block text-[12px] text-ink-muted"
                >
                  Recipient (optional)
                </label>
                <input
                  id={`dialog-receiver-${noteAddress}`}
                  type="text"
                  value={receiverInput}
                  onChange={(e) => setReceiverInput(e.target.value)}
                  placeholder={redeem.receiver ?? '0x...'}
                  className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-ink"
                />
              </div>

              <dl className="space-y-2 border-t border-hairline pt-3 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Estimated proceeds</dt>
                  <dd className="font-medium text-ink tabular-nums">
                    {redeem.parsedShares > 0n
                      ? `${formatTokenAmount(
                          redeem.simulatedProceeds ?? redeem.estimatedProceeds,
                          state.loanToken.decimals,
                          4,
                        )} ${state.loanToken.symbol}`
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-muted">Withdrawable liquidity</dt>
                  <dd className="text-ink tabular-nums">
                    {formatTokenAmount(redeem.withdrawableLiquidity, state.loanToken.decimals, 2)}{' '}
                    {state.loanToken.symbol}
                  </dd>
                </div>
              </dl>

              {redeem.isDustZero && (
                <label className="flex items-center gap-2 text-[12px] text-ink-muted">
                  <input
                    id={`dialog-dust-${noteAddress}`}
                    type="checkbox"
                    checked={allowDustBurn}
                    onChange={(e) => setAllowDustBurn(e.target.checked)}
                    className="h-3.5 w-3.5 accent-ink"
                  />
                  Confirm zero-payout dust burn
                </label>
              )}

              {(redeem.error || redeem.status) && (
                <p
                  className={`text-[12px] ${
                    redeem.error ? 'text-[var(--color-danger)]' : 'text-ink-muted'
                  }`}
                >
                  {redeem.error ?? redeem.status}
                </p>
              )}

              <button
                type="button"
                disabled={!redeem.canRedeem}
                onClick={() => void redeem.redeem()}
                className="swiss-btn-primary h-11 w-full text-[13px] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {redeem.busy ? 'Redeeming…' : 'Confirm redemption'}
              </button>
            </div>
          )}

          <TxReceiptModal receipt={redeem.receiptModal} onDismiss={redeem.dismissReceipt} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function BorrowPositionRow({ state }: { state: NotePositionState }) {
  const borrower = useBorrowerPosition(state)
  const [repayAmount, setRepayAmount] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [collateralIndex, setCollateralIndex] = useState(0)

  const activeCollateral = state.collaterals[collateralIndex] ?? state.collaterals[0]
  const postedAmount = state.user.postedCollaterals[collateralIndex] ?? 0n

  return (
    <article className="border border-hairline bg-surface p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h3 className="text-[17px] font-medium text-ink">
              {state.loanToken.symbol} debt · Market {shortAddress(state.marketId)}
            </h3>
            <StatusBadge
              label={state.user.isHealthy ? 'Healthy' : 'At risk'}
              tone={state.user.isHealthy ? 'active' : 'danger'}
            />
          </div>
          <p className="mt-1 text-[12px] text-ink-muted tabular-nums">
            Matures {formatDateUtc(state.maturity)} · Debt:{' '}
            <strong className="font-medium text-ink">
              {formatTokenAmount(state.user.debt, state.loanToken.decimals, 4)}{' '}
              {state.loanToken.symbol}
            </strong>
            {activeCollateral && (
              <>
                {' '}
                · Collateral:{' '}
                <strong className="font-medium text-ink">
                  {formatTokenAmount(postedAmount, activeCollateral.token.decimals, 4)}{' '}
                  {activeCollateral.token.symbol}
                </strong>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 border-t border-hairline pt-4 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-[12px] text-ink-muted">
            <label htmlFor={`repay-${state.marketId}`} className="font-medium text-ink">
              Repay debt
            </label>
            {state.user.debt > 0n && (
              <button
                type="button"
                onClick={() =>
                  setRepayAmount(
                    formatTokenAmount(
                      state.user.debt,
                      state.loanToken.decimals,
                      Math.min(state.loanToken.decimals, 6),
                    ).replace(/,/g, ''),
                  )
                }
                className="text-accent hover:underline"
              >
                Max debt
              </button>
            )}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              id={`repay-${state.marketId}`}
              type="text"
              inputMode="decimal"
              value={repayAmount}
              onChange={(e) => setRepayAmount(e.target.value)}
              placeholder="0.00"
              className="h-10 min-w-0 flex-1 border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
            />
            <button
              type="button"
              disabled={borrower.busy || state.user.debt === 0n}
              onClick={() => void borrower.repayDebt(repayAmount)}
              className="swiss-btn-primary px-4 text-[12px] disabled:opacity-45"
            >
              Repay
            </button>
          </div>
        </div>

        {activeCollateral && (
          <div>
            <div className="flex items-center justify-between text-[12px] text-ink-muted">
              <label htmlFor={`withdraw-${state.marketId}`} className="font-medium text-ink">
                Withdraw {activeCollateral.token.symbol}
              </label>
              <div className="flex items-center gap-2">
                {state.collaterals.length > 1 && (
                  <select
                    aria-label="Collateral asset"
                    value={collateralIndex}
                    onChange={(e) => setCollateralIndex(Number(e.target.value))}
                    className="border border-hairline bg-canvas px-1.5 py-0.5 text-[11px] text-ink"
                  >
                    {state.collaterals.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {opt.token.symbol}
                      </option>
                    ))}
                  </select>
                )}
                {postedAmount > 0n && (
                  <button
                    type="button"
                    onClick={() =>
                      setWithdrawAmount(
                        formatTokenAmount(
                          postedAmount,
                          activeCollateral.token.decimals,
                          Math.min(activeCollateral.token.decimals, 6),
                        ).replace(/,/g, ''),
                      )
                    }
                    className="text-accent hover:underline"
                  >
                    Max
                  </button>
                )}
              </div>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                id={`withdraw-${state.marketId}`}
                type="text"
                inputMode="decimal"
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(e.target.value)}
                placeholder="0.00"
                className="h-10 min-w-0 flex-1 border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
              />
              <button
                type="button"
                disabled={borrower.busy || postedAmount === 0n}
                onClick={() => void borrower.withdrawCollateral(activeCollateral.index, withdrawAmount)}
                className="swiss-btn-secondary px-4 text-[12px] disabled:opacity-45"
              >
                Withdraw
              </button>
            </div>
          </div>
        )}
      </div>

      {(borrower.error || borrower.status) && (
        <p
          className={`mt-3 text-[12px] ${
            borrower.error ? 'text-[var(--color-danger)]' : 'text-ink-muted'
          }`}
        >
          {borrower.error ?? borrower.status}
        </p>
      )}

      <TxReceiptModal receipt={borrower.receiptModal} onDismiss={borrower.dismissReceipt} />
    </article>
  )
}

export function PortfolioPage() {
  const { address, isConnected } = useAccount()
  const queryClient = useQueryClient()
  const [trackOpen, setTrackOpen] = useState(false)
  const [trackAddress, setTrackAddress] = useState('')
  const [trackError, setTrackError] = useState<string | null>(null)
  const [redeemTarget, setRedeemTarget] = useState<Address | null>(null)

  const portfolioQuery = useQuery({
    queryKey: ['portfolio-positions', CHAIN.id, address ?? 'anon'],
    queryFn: async () => {
      const { desks } = await discoverAllDesks()
      const knownNotes = getKnownNoteAddresses()
      const settled = await Promise.allSettled(
        knownNotes.map((noteAddr) => loadNoteRedemptionState(noteAddr, address)),
      )
      const notes = settled
        .filter((r): r is PromiseFulfilledResult<NotePositionState> => r.status === 'fulfilled')
        .map((r) => r.value)
      return { desks, notes }
    },
    staleTime: 15_000,
    refetchInterval: 30_000,
  })

  const desks = useMemo(() => portfolioQuery.data?.desks ?? [], [portfolioQuery.data?.desks])
  const notes = useMemo(() => portfolioQuery.data?.notes ?? [], [portfolioQuery.data?.notes])

  const activeLending = useMemo(
    () => notes.filter((n) => n.user.noteBalance > 0n),
    [notes],
  )

  const activeBorrowing = useMemo(() => {
    const seenMarkets = new Set<string>()
    return notes.filter((n) => {
      const hasDebtOrCol =
        n.user.debt > 0n || n.user.postedCollaterals.some((amount) => amount > 0n)
      if (!hasDebtOrCol) return false
      const key = n.marketId.toLowerCase()
      if (seenMarkets.has(key)) return false
      seenMarkets.add(key)
      return true
    })
  }, [notes])

  const totalNotesDisplay = useMemo(() => {
    if (!isConnected) return '—'
    if (activeLending.length === 0) return '0.00'
    const first = activeLending[0]
    const sum = activeLending.reduce((acc, item) => acc + item.user.noteBalance, 0n)
    return `${formatTokenAmount(sum, first.noteToken.decimals, 2)} ${
      activeLending.length === 1 ? first.noteToken.symbol : 'notes'
    }`
  }, [activeLending, isConnected])

  const totalDebtDisplay = useMemo(() => {
    if (!isConnected) return '—'
    if (activeBorrowing.length === 0) return '0.00'
    const first = activeBorrowing[0]
    const sum = activeBorrowing.reduce((acc, item) => acc + item.user.debt, 0n)
    return `${formatTokenAmount(sum, first.loanToken.decimals, 2)} ${
      activeBorrowing.length === 1 ? first.loanToken.symbol : ''
    }`.trim()
  }, [activeBorrowing, isConnected])

  function findDeskForNote(noteAddress: Address): DeskSnapshot | undefined {
    return desks.find((d) => isAddressEqual(d.noteAddress, noteAddress))
  }

  function handleTrackNote(event: FormEvent) {
    event.preventDefault()
    const trimmed = trackAddress.trim()
    if (!isAddress(trimmed)) {
      setTrackError('Enter a valid 0x note token address on Base.')
      return
    }
    registerKnownNoteAddress(trimmed as Address)
    setTrackAddress('')
    setTrackError(null)
    setTrackOpen(false)
    void queryClient.invalidateQueries({ queryKey: ['portfolio-positions', CHAIN.id] })
  }

  return (
    <div className="mx-auto max-w-[920px] px-4 py-10 sm:px-6 sm:py-14">
      <header className="flex flex-col gap-6 border-b border-hairline pb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
            Portfolio · Base
          </p>
          <h1 className="mt-2 text-[34px] font-medium leading-[1.08] tracking-[-0.025em] text-ink sm:text-[42px]">
            Your positions.
          </h1>
          <p className="mt-2.5 max-w-[54ch] text-[15px] leading-[1.55] text-ink-muted">
            Redeem matured lending notes, exit early on open desks, or repay debt and withdraw
            collateral.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void portfolioQuery.refetch()}
            aria-label="Refresh portfolio"
            className="swiss-btn-secondary px-3 py-2 text-[13px]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${portfolioQuery.isFetching ? 'animate-spin' : ''}`} />
          </button>

          <Dialog.Root open={trackOpen} onOpenChange={setTrackOpen}>
            <Dialog.Trigger asChild>
              <button type="button" className="swiss-btn-secondary px-4 py-2 text-[13px]">
                <Plus className="h-3.5 w-3.5" strokeWidth={1.6} />
                Track note
              </button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-[100] bg-ink/35 backdrop-blur-[2px]" />
              <Dialog.Content className="fixed left-1/2 top-1/2 z-[110] w-[calc(100%-2rem)] max-w-[440px] -translate-x-1/2 -translate-y-1/2 border border-hairline bg-surface p-6 shadow-xl">
                <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4">
                  <div>
                    <Dialog.Title className="text-[18px] font-medium tracking-tight text-ink">
                      Track note contract
                    </Dialog.Title>
                    <Dialog.Description className="mt-1 text-[13px] text-ink-muted">
                      Add any MoongladeNote contract address to monitor its balance and maturity.
                    </Dialog.Description>
                  </div>
                  <Dialog.Close asChild>
                    <button type="button" aria-label="Close modal" className="p-1 text-ink-muted hover:text-ink">
                      <X className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </Dialog.Close>
                </div>

                <form onSubmit={handleTrackNote} className="mt-5 space-y-4">
                  <div>
                    <label
                      htmlFor="track-note-address"
                      className="block font-mono text-[11px] uppercase tracking-[0.12em] text-ink-muted"
                    >
                      Note address
                    </label>
                    <input
                      id="track-note-address"
                      type="text"
                      value={trackAddress}
                      onChange={(e) => {
                        setTrackAddress(e.target.value)
                        setTrackError(null)
                      }}
                      placeholder="0x..."
                      className="mt-2 h-11 w-full border border-hairline bg-canvas px-3 font-mono text-[13px] text-ink outline-none focus:border-ink"
                    />
                    {trackError && (
                      <p className="mt-2 text-[12px] text-[var(--color-danger)]">{trackError}</p>
                    )}
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <Dialog.Close asChild>
                      <button type="button" className="swiss-btn-secondary px-4 py-2 text-[13px]">
                        Cancel
                      </button>
                    </Dialog.Close>
                    <button type="submit" className="swiss-btn-primary px-5 py-2 text-[13px]">
                      Add note
                    </button>
                  </div>
                </form>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </header>

      <div className="mt-8 grid grid-cols-1 border border-hairline bg-surface sm:grid-cols-2">
        <div className="border-b border-hairline p-6 sm:border-b-0 sm:border-r">
          <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">Total mgNOTE balance</p>
          <p className="mt-2 text-[28px] font-medium tracking-tight text-ink tabular-nums">
            {totalNotesDisplay}
          </p>
        </div>
        <div className="p-6">
          <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">Total borrow debt</p>
          <p className="mt-2 text-[28px] font-medium tracking-tight text-ink tabular-nums">
            {totalDebtDisplay}
          </p>
        </div>
      </div>

      {!isConnected ? (
        <div className="mt-8 flex flex-col items-start justify-between gap-4 border border-hairline bg-surface p-7 sm:flex-row sm:items-center">
          <div>
            <p className="text-[15px] font-medium text-ink">Connect wallet to view balances</p>
            <p className="mt-1 text-[13px] text-ink-muted">
              Balances, redeemable notes, and Midnight debt load directly from Base mainnet.
            </p>
          </div>
          <WalletSlot primary />
        </div>
      ) : (
        <>
          <section className="mt-10">
            <h2 className="text-[18px] font-medium tracking-tight text-ink">Lending notes</h2>
            {portfolioQuery.isLoading ? (
              <div className="mt-4 h-28 border border-hairline bg-surface opacity-60" />
            ) : activeLending.length === 0 ? (
              <div className="mt-4 flex flex-col items-start justify-between gap-3 border border-hairline bg-surface p-6 sm:flex-row sm:items-center">
                <p className="text-[14px] text-ink-muted">No note balances held in this wallet.</p>
                <Link to="/markets" className="text-[13px] text-accent underline underline-offset-4">
                  Explore live desks →
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {activeLending.map((note) => {
                  const desk = findDeskForNote(note.noteAddress)
                  return (
                    <article
                      key={note.noteAddress}
                      className="flex flex-col justify-between gap-5 border border-hairline bg-surface p-6 sm:flex-row sm:items-center"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-[17px] font-medium text-ink">
                            {note.noteToken.symbol} · {note.loanToken.symbol}
                          </h3>
                          <StatusBadge
                            label={note.isMatured ? 'Matured' : 'Pre-maturity'}
                            tone={note.isMatured ? 'active' : 'muted'}
                          />
                        </div>
                        <p className="mt-1 text-[13px] text-ink-muted tabular-nums">
                          Balance:{' '}
                          <strong className="font-medium text-ink">
                            {formatTokenAmount(note.user.noteBalance, note.noteToken.decimals, 4)}{' '}
                            {note.noteToken.symbol}
                          </strong>{' '}
                          · Est. payout:{' '}
                          {formatTokenAmount(
                            note.user.estimatedRedeemAssets,
                            note.loanToken.decimals,
                            2,
                          )}{' '}
                          {note.loanToken.symbol} · Matures {formatDateUtc(note.maturity)}
                        </p>
                      </div>

                      <div className="flex items-center gap-3">
                        {desk && !desk.desk.isCutoff && desk.desk.open && (
                          <Link
                            to={`/desks/${desk.hookAddress}?tab=sell`}
                            className="swiss-btn-secondary px-4 py-2 text-[13px]"
                          >
                            Exit early
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setRedeemTarget(note.noteAddress)}
                          className="swiss-btn-primary px-5 py-2 text-[13px]"
                        >
                          Redeem
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          <section className="mt-10">
            <h2 className="text-[18px] font-medium tracking-tight text-ink">Borrowing positions</h2>
            {portfolioQuery.isLoading ? (
              <div className="mt-4 h-28 border border-hairline bg-surface opacity-60" />
            ) : activeBorrowing.length === 0 ? (
              <div className="mt-4 flex flex-col items-start justify-between gap-3 border border-hairline bg-surface p-6 sm:flex-row sm:items-center">
                <p className="text-[14px] text-ink-muted">No active debt or posted collateral.</p>
                <Link to="/markets" className="text-[13px] text-accent underline underline-offset-4">
                  Borrow on a desk →
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {activeBorrowing.map((pos) => (
                  <BorrowPositionRow key={pos.marketId} state={pos} />
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {redeemTarget && (
        <RedeemDialog
          noteAddress={redeemTarget}
          open={Boolean(redeemTarget)}
          onOpenChange={(open) => {
            if (!open) setRedeemTarget(null)
          }}
        />
      )}
    </div>
  )
}

export default PortfolioPage

