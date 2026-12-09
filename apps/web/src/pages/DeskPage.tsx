import { TokenIcon } from '../components/shared/TokenIcon'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { formatUnits, type Address } from 'viem'
import { StatusBadge } from '../components/shared/StatusBadge'
import { TxReceiptModal } from '../components/shared/TxReceiptModal'
import { TxStepper } from '../components/shared/TxStepper'
import { WalletSlot } from '../components/shared/WalletSlot'
import { executionApr } from '../lib/desks'
import { useDeskTrade } from '../hooks/useDeskTrade'
import { useNoteRedeem } from '../hooks/useNoteRedeem'
import {
  DEFAULT_DESK_HOOK,
  DEFAULT_SLIPPAGE_BPS,
  explorerAddressUrl,
  WAD,
  type DeskTab,
  type TradeMode,
} from '../lib/contracts'
import {
  formatCountdown,
  formatDateUtc,
  formatTokenAmount,
  shortAddress,
} from '../lib/curve'

function parseInitialTab(value: string | null): DeskTab {
  if (value === 'borrow' || value === 'sell' || value === 'redeem') return value
  return 'lend'
}

export function DeskPage() {
  const { hookAddress: hookParam } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const hookAddress = (hookParam ?? DEFAULT_DESK_HOOK) as Address

  const [tab, setTab] = useState<DeskTab>(() => parseInitialTab(searchParams.get('tab')))
  const [amount, setAmount] = useState(searchParams.get('amount') ?? '')
  const [collateralAmount, setCollateralAmount] = useState('')
  const [slippageBps, setSlippageBps] = useState(DEFAULT_SLIPPAGE_BPS)
  const [detailsOpen, setDetailsOpen] = useState(false)

  // Redeem tab local inputs
  const [redeemShares, setRedeemShares] = useState('')
  const [receiverInput, setReceiverInput] = useState('')
  const [allowDustBurn, setAllowDustBurn] = useState(false)

  useEffect(() => {
    const paramTab = parseInitialTab(searchParams.get('tab'))
    setTab(paramTab)
  }, [searchParams])

  function handleSelectTab(next: DeskTab) {
    setTab(next)
    setAmount('')
    setCollateralAmount('')
    const updated = new URLSearchParams(searchParams)
    updated.set('tab', next)
    updated.delete('amount')
    setSearchParams(updated, { replace: true })
  }

  const tradeMode: TradeMode = tab === 'redeem' ? 'lend' : tab

  const trade = useDeskTrade({
    hookAddress,
    mode: tradeMode,
    amount,
    collateralAmount,
    slippageBps,
  })

  const snap = trade.snapshot
  const noteAddress = snap?.noteAddress ?? '0x0000000000000000000000000000000000000000'

  const redeem = useNoteRedeem({
    noteAddress,
    sharesInput: redeemShares,
    receiverInput,
    allowDustBurn,
  })

  const nowSec = Math.floor(Date.now() / 1000)

  const tradeMaxBalance = useMemo(() => {
    if (!snap) return null
    if (tradeMode === 'lend') {
      return {
        raw: snap.user.loanBalance,
        decimals: snap.loanToken.decimals,
        symbol: snap.loanToken.symbol,
      }
    }
    if (tradeMode === 'sell') {
      return {
        raw: snap.user.noteBalance,
        decimals: snap.noteToken.decimals,
        symbol: snap.noteToken.symbol,
      }
    }
    return null
  }, [snap, tradeMode])

  function setFractionOfBalance(fraction: number, decimals: number, balance: bigint) {
    if (balance <= 0n) return
    const scaled = fraction === 1 ? balance : (balance * BigInt(Math.round(fraction * 100))) / 100n
    const raw = formatUnits(scaled, decimals)
    setAmount(raw)
  }

  function setMaxCollateral() {
    if (!snap || snap.user.collateralBalance <= 0n) return
    const raw = formatUnits(snap.user.collateralBalance, snap.collateralToken.decimals)
    setCollateralAmount(raw)
  }

  function setRedeemFraction(fraction: number) {
    if (!redeem.state || redeem.state.user.noteBalance <= 0n) return
    const bal = redeem.state.user.noteBalance
    const scaled = fraction === 1 ? bal : (bal * BigInt(Math.round(fraction * 100))) / 100n
    setRedeemShares(
      formatUnits(scaled, redeem.state.noteToken.decimals),
    )
  }

  const ltvPct = snap ? ((Number(snap.lltv) / Number(WAD)) * 100).toFixed(0) : '—'

  const showStepper =
    tab !== 'redeem' &&
    trade.steps.length > 1 &&
    (trade.busy || (Boolean(trade.quote) && trade.steps.some((step) => !step.done)))

  return (
    <div className="mx-auto max-w-[580px] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/markets"
          className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink"
        >
          <span aria-hidden="true">←</span>
          Markets
        </Link>

        <div className="flex items-center gap-2.5 text-[12px] text-muted">
          {snap ? (
            <>
              <span className="font-medium text-ink">
                {snap.loanToken.symbol} · {snap.collateralToken.symbol}
              </span>
              <span className="tabular-nums">{formatDateUtc(snap.desk.maturity)}</span>
              {snap.desk.isMatured ? (
                <StatusBadge label="Matured" tone="muted" />
              ) : snap.desk.isCutoff ? (
                <StatusBadge label="24h cutoff" tone="warning" />
              ) : snap.desk.open ? (
                <StatusBadge label="Open" tone="active" />
              ) : (
                <StatusBadge label="Paused" tone="danger" />
              )}
            </>
          ) : (
            <span>Loading desk…</span>
          )}
        </div>
      </div>

      <section className="border border-hairline bg-surface">
        <nav aria-label="Desk action mode" className="grid grid-cols-4 border-b border-hairline">
          {(
            [
              { id: 'lend', label: 'Lend' },
              { id: 'borrow', label: 'Borrow' },
              { id: 'sell', label: 'Sell' },
              { id: 'redeem', label: 'Redeem' },
            ] as const
          ).map((item) => {
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`border-b-2 py-3.5 text-center text-[13px] transition-colors ${
                  active
                    ? 'border-ink font-medium text-ink'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        {tab !== 'redeem' ? (
          <div>
            <div className="p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
                <label htmlFor="trade-amount" className="font-medium text-ink">
                  {tradeMode === 'lend'
                    ? 'Amount to lend'
                    : tradeMode === 'borrow'
                      ? 'Amount to borrow'
                      : 'Notes to sell'}
                </label>

                {tradeMaxBalance && snap && (
                  <div className="flex items-center gap-2 tabular-nums">
                    <span>
                      Wallet:{' '}
                      {formatTokenAmount(tradeMaxBalance.raw, tradeMaxBalance.decimals, 4)}{' '}
                      {tradeMaxBalance.symbol}
                    </span>
                    {tradeMaxBalance.raw > 0n && (
                      <button
                        type="button"
                        onClick={() =>
                          setFractionOfBalance(
                            1,
                            tradeMaxBalance.decimals,
                            tradeMaxBalance.raw,
                          )
                        }
                        className="font-medium text-accent hover:underline"
                      >
                        Max
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-3">
                <input
                  id="trade-amount"
                  name="tradeAmount"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-[38px] font-medium leading-none tracking-[-0.02em] text-ink placeholder:text-muted/40 focus:outline-none tabular-nums sm:text-[44px]"
                />
                <span className="shrink-0 border border-hairline bg-canvas px-3 py-1.5 font-mono text-[12px] font-medium text-ink">
                  {snap && <TokenIcon address={tradeMode === 'sell' ? snap.noteAddress : snap.loanToken.address} canonicalNote={tradeMode === 'sell' && snap.desk.canonicalNote}/>} {' '}
                  {tradeMode === 'sell'
                    ? (snap?.noteToken.symbol ?? 'mgNOTE')
                    : (snap?.loanToken.symbol ?? 'USDC')}
                </span>
              </div>

              {tradeMaxBalance && tradeMaxBalance.raw > 0n && (
                <div className="mt-3 flex items-center gap-2">
                  {[0.25, 0.5, 1].map((frac) => (
                    <button
                      key={frac}
                      type="button"
                      onClick={() =>
                        setFractionOfBalance(
                          frac,
                          tradeMaxBalance.decimals,
                          tradeMaxBalance.raw,
                        )
                      }
                      className="border border-hairline px-2.5 py-1 font-mono text-[11px] text-muted transition-colors hover:border-ink hover:text-ink"
                    >
                      {frac === 1 ? 'Max' : `${Math.round(frac * 100)}%`}
                    </button>
                  ))}
                </div>
              )}

              {tradeMode === 'borrow' && snap && (
                <div className="mt-6 border-t border-hairline pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                    <label htmlFor="collateral-amount" className="font-medium text-ink">
                      Add {snap.collateralToken.symbol} collateral (optional if already funded)
                    </label>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>
                        Posted:{' '}
                        {formatTokenAmount(
                          snap.user.postedCollateral,
                          snap.collateralToken.decimals,
                          4,
                        )}{' '}
                        · Wallet:{' '}
                        {formatTokenAmount(
                          snap.user.collateralBalance,
                          snap.collateralToken.decimals,
                          4,
                        )}
                      </span>
                      {snap.user.collateralBalance > 0n && (
                        <button
                          type="button"
                          onClick={setMaxCollateral}
                          className="font-medium text-accent hover:underline"
                        >
                          Max
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between gap-3">
                    <input
                      id="collateral-amount"
                      name="collateralAmount"
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      value={collateralAmount}
                      onChange={(e) => setCollateralAmount(e.target.value)}
                      placeholder="0.00"
                      className="w-full bg-transparent text-[28px] font-medium leading-none tracking-[-0.02em] text-ink placeholder:text-muted/40 focus:outline-none tabular-nums"
                    />
                    <span className="shrink-0 border border-hairline bg-canvas px-3 py-1 font-mono text-[12px] font-medium text-ink">
                      {snap.collateralToken.symbol}
                    </span>
                  </div>

                  {trade.risk && (
                    <p className="mt-2.5 text-[12px] text-muted tabular-nums">
                      Borrow capacity: {formatTokenAmount(trade.risk.capacity, snap.loanToken.decimals, 2)}{' '}
                      {snap.loanToken.symbol} ({ltvPct}% max LTV). Debt after swap:{' '}
                      {formatTokenAmount(trade.risk.projectedDebt, snap.loanToken.decimals, 2)}{' '}
                      {snap.loanToken.symbol}.
                    </p>
                  )}
                </div>
              )}
            </div>

            {snap && (
              <div className="border-t border-hairline px-6 py-4 text-[13px] sm:px-7">
                <dl className="space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">
                      {tradeMode === 'lend'
                        ? 'Notes to receive'
                        : tradeMode === 'borrow'
                          ? 'Cash to receive'
                          : 'Proceeds to receive'}
                    </dt>
                    <dd className="font-medium text-ink tabular-nums">
                      {trade.isQuoting
                        ? 'Quoting…'
                        : trade.quote
                          ? `${formatTokenAmount(
                              trade.quote.amountOut,
                              tradeMode === 'lend'
                                ? snap.noteToken.decimals
                                : snap.loanToken.decimals,
                              4,
                            )} ${
                              tradeMode === 'lend'
                                ? snap.noteToken.symbol
                                : snap.loanToken.symbol
                            }`
                          : '—'}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted" title="Simple annualized yield at this quote, using current note backing">Implied execution APR</dt>
                    <dd className="text-ink tabular-nums">
                      {trade.quote ? executionApr(snap, trade.quote, tradeMode) : '—'}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Maturity</dt>
                    <dd className="text-ink tabular-nums">{formatDateUtc(snap.desk.maturity)}</dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Available capacity</dt>
                    <dd className="text-ink tabular-nums">
                      {formatTokenAmount(
                        tradeMode === 'lend' ? snap.budgets.noteBudget : snap.budgets.cashBudget,
                        tradeMode === 'lend' ? snap.noteToken.decimals : snap.loanToken.decimals,
                        2,
                      )}{' '}
                      {tradeMode === 'lend' ? snap.noteToken.symbol : snap.loanToken.symbol}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  aria-expanded={detailsOpen}
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  className="mt-3.5 inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-ink"
                >
                  <span>Details</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
                    strokeWidth={1.6}
                  />
                </button>

                {detailsOpen && (
                  <div className="mt-3 space-y-2.5 border-t border-hairline pt-3 text-[12px] text-muted">
                    <div className="flex items-center justify-between gap-4">
                      <span>Slippage tolerance</span>
                      <div className="flex items-center gap-1.5">
                        {[10, 50, 100].map((bps) => (
                          <button
                            key={bps}
                            type="button"
                            onClick={() => setSlippageBps(bps)}
                            className={`border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                              slippageBps === bps
                                ? 'border-ink bg-ink text-canvas'
                                : 'border-hairline text-muted hover:text-ink'
                            }`}
                          >
                            {(bps / 100).toFixed(1)}%
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span>24h pre-maturity cutoff</span>
                      <span className="tabular-nums text-ink">
                        {snap.desk.isCutoff
                          ? 'Trading closed for redemption'
                          : `Closes in ${formatCountdown(snap.desk.cutoffAt, nowSec)}`}
                      </span>
                    </div>

                    {trade.quote && (
                      <div className="flex items-center justify-between gap-4">
                        <span>
                          {tradeMode === 'borrow' ? 'Max input guard' : 'Minimum output'}
                        </span>
                        <span className="tabular-nums text-ink">
                          {tradeMode === 'borrow'
                            ? `${formatTokenAmount(trade.quote.maximumInput, snap.noteToken.decimals, 4)} ${snap.noteToken.symbol}`
                            : `${formatTokenAmount(
                                trade.quote.minimumOutput,
                                tradeMode === 'lend'
                                  ? snap.noteToken.decimals
                                  : snap.loanToken.decimals,
                                4,
                              )} ${
                                tradeMode === 'lend'
                                  ? snap.noteToken.symbol
                                  : snap.loanToken.symbol
                              }`}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-4">
                      <span>Desk hook</span>
                      <a
                        href={explorerAddressUrl(snap.hookAddress)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-link"
                      >
                        {shortAddress(snap.hookAddress)} ↗
                      </a>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span>Note token</span>
                      <a
                        href={explorerAddressUrl(snap.noteAddress)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-link"
                      >
                        {shortAddress(snap.noteAddress)} ↗
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            {showStepper && (
              <div className="border-t border-hairline px-6 py-4 sm:px-7">
                <TxStepper steps={trade.steps} />
              </div>
            )}

            <div className="border-t border-hairline p-6 sm:p-7">
              {(trade.error || trade.status) && (
                <p
                  className={`mb-3 text-[12px] ${
                    trade.error ? 'text-[var(--color-danger)]' : 'text-muted'
                  }`}
                >
                  {trade.error ?? trade.status}
                </p>
              )}

              {!trade.isConnected ? (
                <WalletSlot primary />
              ) : trade.isWrongChain ? (
                <button
                  type="button"
                  onClick={() => void trade.switchToBase()}
                  className="swiss-btn-primary h-12 w-full text-[14px]"
                >
                  Switch network to Base
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!trade.canSubmit}
                  onClick={() => void trade.execute()}
                  className="swiss-btn-primary h-12 w-full text-[14px] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {trade.actionLabel}
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="p-6 sm:p-7">
              <div className="flex items-center justify-between gap-2 text-[12px] text-muted">
                <label htmlFor="redeem-shares" className="font-medium text-ink">
                  Notes to redeem
                </label>

                {redeem.state && (
                  <div className="flex items-center gap-2 tabular-nums">
                    <span>
                      Wallet:{' '}
                      {formatTokenAmount(
                        redeem.state.user.noteBalance,
                        redeem.state.noteToken.decimals,
                        4,
                      )}{' '}
                      {redeem.state.noteToken.symbol}
                    </span>
                    {redeem.state.user.noteBalance > 0n && (
                      <button
                        type="button"
                        onClick={() => setRedeemFraction(1)}
                        className="font-medium text-accent hover:underline"
                      >
                        Max
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-3">
                <input
                  id="redeem-shares"
                  name="redeemShares"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={redeemShares}
                  onChange={(e) => setRedeemShares(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-transparent text-[38px] font-medium leading-none tracking-[-0.02em] text-ink placeholder:text-muted/40 focus:outline-none tabular-nums sm:text-[44px]"
                />
                <span className="shrink-0 border border-hairline bg-canvas px-3 py-1.5 font-mono text-[12px] font-medium text-ink">
                  {redeem.state?.noteToken.symbol ?? snap?.noteToken.symbol ?? 'mgNOTE'}
                </span>
              </div>

              {redeem.state && redeem.state.user.noteBalance > 0n && (
                <div className="mt-3 flex items-center gap-2">
                  {[0.25, 0.5, 1].map((frac) => (
                    <button
                      key={frac}
                      type="button"
                      onClick={() => setRedeemFraction(frac)}
                      className="border border-hairline px-2.5 py-1 font-mono text-[11px] text-muted transition-colors hover:border-ink hover:text-ink"
                    >
                      {frac === 1 ? 'Max' : `${Math.round(frac * 100)}%`}
                    </button>
                  ))}
                </div>
              )}

              {redeem.partialShares && <button className="text-link" type="button" onClick={() => setRedeemShares(redeem.partialShares!)}>
                  Use available liquidity ({redeem.partialShares} shares)
                </button>}
                {redeem.isDustZero && (
                <label className="mt-4 flex items-center gap-2 text-[12px] text-muted">
                  <input
                    id="allow-dust-burn"
                    type="checkbox"
                    checked={allowDustBurn}
                    onChange={(e) => setAllowDustBurn(e.target.checked)}
                    className="h-3.5 w-3.5 accent-ink"
                  />
                  Confirm zero-payout dust burn
                </label>
              )}
            </div>

            {redeem.state && (
              <div className="border-t border-hairline px-6 py-4 text-[13px] sm:px-7">
                <dl className="space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Estimated proceeds</dt>
                    <dd className="font-medium text-ink tabular-nums">
                      {redeem.parsedShares > 0n
                        ? `${formatTokenAmount(
                            redeem.simulatedProceeds ?? redeem.estimatedProceeds,
                            redeem.state.loanToken.decimals,
                            4,
                          )} ${redeem.state.loanToken.symbol}`
                        : '—'}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Maturity status</dt>
                    <dd className="text-ink tabular-nums">
                      {redeem.state.isMatured
                        ? `Matured (${formatDateUtc(redeem.state.maturity)})`
                        : `Matures in ${formatCountdown(redeem.state.maturity, nowSec)}`}
                    </dd>
                  </div>

                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted">Withdrawable liquidity</dt>
                    <dd
                      className={`tabular-nums ${
                        redeem.liquidityShortfall
                          ? 'text-[var(--color-danger)]'
                          : 'text-ink'
                      }`}
                    >
                      {formatTokenAmount(
                        redeem.withdrawableLiquidity,
                        redeem.state.loanToken.decimals,
                        2,
                      )}{' '}
                      {redeem.state.loanToken.symbol}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  aria-expanded={detailsOpen}
                  onClick={() => setDetailsOpen((prev) => !prev)}
                  className="mt-3.5 inline-flex items-center gap-1 text-[12px] text-muted transition-colors hover:text-ink"
                >
                  <span>Details</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${detailsOpen ? 'rotate-180' : ''}`}
                    strokeWidth={1.6}
                  />
                </button>

                {detailsOpen && (
                  <div className="mt-3 space-y-3 border-t border-hairline pt-3 text-[12px] text-muted">
                    <div>
                      <label htmlFor="redeem-receiver" className="block text-muted">
                        Custom recipient address (defaults to connected wallet)
                      </label>
                      <input
                        id="redeem-receiver"
                        name="redeemReceiver"
                        type="text"
                        value={receiverInput}
                        onChange={(e) => setReceiverInput(e.target.value)}
                        placeholder={redeem.receiver ?? '0x...'}
                        className="mt-1.5 h-9 w-full border border-hairline bg-canvas px-2.5 font-mono text-[12px] text-ink outline-none focus:border-ink"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span>Note contract</span>
                      <a
                        href={explorerAddressUrl(redeem.state.noteAddress)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono text-link"
                      >
                        {shortAddress(redeem.state.noteAddress)} ↗
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-hairline p-6 sm:p-7">
              {(redeem.error || redeem.status) && (
                <p
                  className={`mb-3 text-[12px] ${
                    redeem.error ? 'text-[var(--color-danger)]' : 'text-muted'
                  }`}
                >
                  {redeem.error ?? redeem.status}
                </p>
              )}

              {!redeem.isConnected ? (
                <WalletSlot primary />
              ) : redeem.isWrongChain ? (
                <button
                  type="button"
                  onClick={() => void redeem.switchToBase()}
                  className="swiss-btn-primary h-12 w-full text-[14px]"
                >
                  Switch network to Base
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!redeem.canRedeem}
                  onClick={() => void redeem.redeem()}
                  className="swiss-btn-primary h-12 w-full text-[14px] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {redeem.busy ? 'Redeeming…' : 'Redeem at maturity'}
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      <TxReceiptModal
        receipt={trade.receiptModal ?? redeem.receiptModal}
        onDismiss={() => {
          trade.dismissReceipt()
          redeem.dismissReceipt()
        }}
      />
    </div>
  )
}

export default DeskPage

