import { useState, type FormEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { type Address } from 'viem'
import { StatusBadge } from '../components/shared/StatusBadge'
import { TxReceiptModal } from '../components/shared/TxReceiptModal'
import { WalletSlot } from '../components/shared/WalletSlot'
import { useMakerDeskOps, type ReconfigureInputs } from '../hooks/useMakerDeskOps'
import { CONTRACTS, DEFAULT_DESK_HOOK, explorerAddressUrl, WAD } from '../lib/contracts'
import { formatDateUtc, formatTokenAmount, shortAddress } from '../lib/curve'

type ManageTab = 'overview' | 'pricing' | 'unwind'

export function MakerDeskManagePage() {
  const { hookAddress: hookParam } = useParams()
  const hookAddress = (hookParam ?? DEFAULT_DESK_HOOK) as Address
  const ops = useMakerDeskOps(hookAddress)
  const snap = ops.snap

  const [tab, setTab] = useState<ManageTab>('overview')
  const [contractsOpen, setContractsOpen] = useState(false)
  const [advancedEditOpen, setAdvancedEditOpen] = useState(false)
  const [initializedFor, setInitializedFor] = useState<string>('')

  const [form, setForm] = useState<ReconfigureInputs>({
    sensitivity: '0.1',
    rateFloorPct: '0.5',
    feeBps: '30',
    virtualLoan: '100',
    virtualNote: '110',
    collateralIndex: 0,
    maxDebt: '100',
    maxCollateral: '1',
    targetUtilizationPct: '80',
    maxMintFront: '100',
    maxBurnCost: '5',
    autoBurn: true,
  })

  const [burnShares, setBurnShares] = useState('')
  const [repayAmount, setRepayAmount] = useState('')
  const [withdrawAmount, setWithdrawAmount] = useState('')
  const [withdrawColIndex, setWithdrawColIndex] = useState(0)

  if (snap && initializedFor !== snap.hookAddress) {
    const loanDec = snap.loanToken.decimals
    const noteDec = snap.noteToken.decimals
    const collDec = snap.collateralToken.decimals
    setInitializedFor(snap.hookAddress)
    setWithdrawColIndex(snap.selectedCollateralIndex)
    setForm({
      sensitivity: snap.yieldSpaceParams
        ? formatTokenAmount(snap.yieldSpaceParams.sensitivity, 18, 4).replace(/,/g, '')
        : '0.1',
      rateFloorPct: snap.yieldSpaceParams
        ? ((Number(snap.yieldSpaceParams.rateFloor) / Number(WAD)) * 100).toFixed(2)
        : '0.5',
      feeBps: String(snap.desk.feeBps),
      virtualLoan: formatTokenAmount(snap.budgets.cashBudget, loanDec, Math.min(loanDec, 6)).replace(/,/g, ''),
      virtualNote: formatTokenAmount(snap.budgets.noteBudget, noteDec, Math.min(noteDec, 6)).replace(/,/g, ''),
      collateralIndex: snap.selectedCollateralIndex,
      maxDebt: formatTokenAmount(snap.riskConfig.maxDebt, loanDec, Math.min(loanDec, 6)).replace(/,/g, ''),
      maxCollateral: formatTokenAmount(snap.riskConfig.maxCollateral, collDec, Math.min(collDec, 6)).replace(/,/g, ''),
      targetUtilizationPct: ((Number(snap.riskConfig.targetUtilization) / Number(WAD)) * 100).toFixed(0),
      maxMintFront: formatTokenAmount(snap.riskConfig.maxMintFront, loanDec, Math.min(loanDec, 6)).replace(/,/g, ''),
      maxBurnCost: formatTokenAmount(snap.riskConfig.maxBurnCost, loanDec, Math.min(loanDec, 6)).replace(/,/g, ''),
      autoBurn: snap.riskConfig.autoBurn,
    })
  }

  function handleReconfigureSubmit(event: FormEvent) {
    event.preventDefault()
    void ops.reconfigureAndShip(form)
  }

  return (
    <div className="mx-auto max-w-[820px] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/maker"
          className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted transition-colors hover:text-ink"
        >
          <span aria-hidden="true">←</span>
          Make markets
        </Link>
        {snap && (
          <Link to={`/desks/${snap.hookAddress}`} className="text-[13px] text-link">
            Open trader view ↗
          </Link>
        )}
      </div>

      {ops.isLoading ? (
        <div className="h-64 border border-hairline bg-surface opacity-60" />
      ) : ops.queryError || !snap ? (
        <div className="border border-hairline bg-surface p-8">
          <p className="text-[15px] text-ink">Unable to load desk snapshot.</p>
          <p className="mt-1 text-[13px] text-ink-muted">{ops.queryError ?? 'Unknown desk address.'}</p>
        </div>
      ) : (
        <>
          <header className="border-b border-hairline pb-6">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[32px] font-medium tracking-[-0.02em] text-ink">
                {snap.loanToken.symbol} · {snap.collateralToken.symbol}
              </h1>
              {snap.desk.isMatured ? (
                <StatusBadge label="Matured" tone="muted" />
              ) : snap.desk.isCutoff ? (
                <StatusBadge label="24h cutoff" tone="warning" />
              ) : snap.desk.open ? (
                <StatusBadge label="Open" tone="active" />
              ) : (
                <StatusBadge label="Paused" tone="danger" />
              )}
            </div>
            <p className="mt-1.5 font-mono text-[12px] text-ink-muted">
              Desk {shortAddress(snap.hookAddress)} · Maker {shortAddress(snap.maker)} · Matures{' '}
              {formatDateUtc(snap.desk.maturity)}
            </p>
          </header>

          {ops.siblingDesks.length > 0 && (
            <div className="mt-6 border border-hairline bg-surface px-5 py-3.5 text-[13px] text-ink-muted">
              Shared Morpho Midnight position is active across{' '}
              <strong className="font-medium text-ink">
                {ops.siblingDesks.length + 1} desks
              </strong>{' '}
              for this maker wallet.
            </div>
          )}

          <div className="mt-6 grid grid-cols-1 border border-hairline bg-surface sm:grid-cols-3">
            <div className="border-b border-hairline p-5 sm:border-b-0 sm:border-r">
              <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">Shared debt</p>
              <p className="mt-1.5 text-[24px] font-medium text-ink tabular-nums">
                {formatTokenAmount(snap.makerPosition.debt, snap.loanToken.decimals, 2)}{' '}
                {snap.loanToken.symbol}
              </p>
            </div>
            <div className="border-b border-hairline p-5 sm:border-b-0 sm:border-r">
              <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">Posted collateral</p>
              <p className="mt-1.5 text-[24px] font-medium text-ink tabular-nums">
                {formatTokenAmount(snap.makerPosition.postedCollateral, snap.collateralToken.decimals, 4)}{' '}
                {snap.collateralToken.symbol}
              </p>
            </div>
            <div className="p-5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-ink-muted">Aqua virtual budgets</p>
              <p className="mt-1.5 text-[15px] font-medium text-ink tabular-nums">
                {formatTokenAmount(snap.budgets.cashBudget, snap.loanToken.decimals, 2)}{' '}
                {snap.loanToken.symbol} /{' '}
                {formatTokenAmount(snap.budgets.noteBudget, snap.noteToken.decimals, 2)}{' '}
                {snap.noteToken.symbol}
              </p>
            </div>
          </div>

          <div className="mt-8 border border-hairline bg-surface">
            <nav aria-label="Desk management tabs" className="grid grid-cols-3 border-b border-hairline">
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  { id: 'pricing', label: 'Pricing & Limits' },
                  { id: 'unwind', label: 'Close / Unwind' },
                ] as const
              ).map((item) => {
                const active = tab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`border-b-2 py-3.5 text-center text-[13px] transition-colors ${
                      active
                        ? 'border-ink font-medium text-ink'
                        : 'border-transparent text-ink-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </nav>

            <div className="p-6 sm:p-8">
              {tab === 'overview' && (
                <div className="space-y-6">
                  <dl className="grid gap-x-8 gap-y-4 text-[13px] sm:grid-cols-2">
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Fixed rate</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {snap.desk.rate > 0 ? `${snap.desk.rate.toFixed(2)}% APR` : '—'}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Swap fee</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {(snap.desk.feeBps / 100).toFixed(2)}%
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Curve model</dt>
                      <dd className="font-medium text-ink">{snap.curveName}</dd>
                    </div>
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Max LTV</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {((Number(snap.lltv) / Number(WAD)) * 100).toFixed(0)}%
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Max debt cap</dt>
                      <dd className="font-medium text-ink tabular-nums">
                        {formatTokenAmount(snap.riskConfig.maxDebt, snap.loanToken.decimals, 2)}{' '}
                        {snap.loanToken.symbol}
                      </dd>
                    </div>
                    <div className="flex justify-between border-b border-hairline pb-2.5">
                      <dt className="text-ink-muted">Auto-burn notes</dt>
                      <dd className="font-medium text-ink">
                        {snap.riskConfig.autoBurn ? 'Enabled' : 'Disabled'}
                      </dd>
                    </div>
                  </dl>

                  <div>
                    <button
                      type="button"
                      aria-expanded={contractsOpen}
                      onClick={() => setContractsOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[12px] text-ink-muted hover:text-ink"
                    >
                      <span>Contracts & permissions</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${contractsOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {contractsOpen && (
                      <div className="mt-3 space-y-2 border-t border-hairline pt-3 text-[12px] text-ink-muted">
                        <div className="flex justify-between">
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
                        <div className="flex justify-between">
                          <span>Canonical mgNOTE</span>
                          <a
                            href={explorerAddressUrl(snap.noteAddress)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-link"
                          >
                            {shortAddress(snap.noteAddress)} ↗
                          </a>
                        </div>
                        <div className="flex justify-between">
                          <span>Aqua router</span>
                          <a
                            href={explorerAddressUrl(CONTRACTS.aqua)}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-link"
                          >
                            {shortAddress(CONTRACTS.aqua)} ↗
                          </a>
                        </div>
                        <div className="flex justify-between">
                          <span>Midnight authorizations</span>
                          <span className="text-ink">
                            Hook: {snap.makerPosition.allowances.hookAuthorized ? 'Yes' : 'No'} ·
                            Ratifier:{' '}
                            {snap.makerPosition.allowances.ratifierAuthorized ? 'Yes' : 'No'}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'pricing' && (
                <form onSubmit={handleReconfigureSubmit} className="space-y-6">
                  {!ops.isConnected ? (
                    <div className="flex items-center justify-between border border-hairline bg-canvas p-4">
                      <span className="text-[13px] text-ink-muted">Connect maker wallet to update strategy.</span>
                      <WalletSlot primary />
                    </div>
                  ) : !ops.isMakerOwner ? (
                    <p className="border border-hairline bg-canvas p-4 text-[13px] text-ink-muted">
                      Connected wallet does not own this desk (maker is {shortAddress(snap.maker)}).
                    </p>
                  ) : null}

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="manage-fee-bps" className="block text-[12px] text-ink-muted">
                        Swap fee (bps)
                      </label>
                      <input
                        id="manage-fee-bps"
                        type="text"
                        value={form.feeBps}
                        onChange={(e) => setForm((f) => ({ ...f, feeBps: e.target.value }))}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="manage-vloan" className="block text-[12px] text-ink-muted">
                        Cash budget ({snap.loanToken.symbol})
                      </label>
                      <input
                        id="manage-vloan"
                        type="text"
                        value={form.virtualLoan}
                        onChange={(e) => setForm((f) => ({ ...f, virtualLoan: e.target.value }))}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="manage-vnote" className="block text-[12px] text-ink-muted">
                        Note budget ({snap.noteToken.symbol})
                      </label>
                      <input
                        id="manage-vnote"
                        type="text"
                        value={form.virtualNote}
                        onChange={(e) => setForm((f) => ({ ...f, virtualNote: e.target.value }))}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <label htmlFor="manage-max-debt" className="block text-[12px] text-ink-muted">
                        Max shared debt ({snap.loanToken.symbol})
                      </label>
                      <input
                        id="manage-max-debt"
                        type="text"
                        value={form.maxDebt}
                        onChange={(e) => setForm((f) => ({ ...f, maxDebt: e.target.value }))}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="manage-max-coll" className="block text-[12px] text-ink-muted">
                        Max collateral ({snap.collateralToken.symbol})
                      </label>
                      <input
                        id="manage-max-coll"
                        type="text"
                        value={form.maxCollateral}
                        onChange={(e) => setForm((f) => ({ ...f, maxCollateral: e.target.value }))}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="manage-util-pct" className="block text-[12px] text-ink-muted">
                        Target utilization (%)
                      </label>
                      <input
                        id="manage-util-pct"
                        type="text"
                        value={form.targetUtilizationPct}
                        onChange={(e) =>
                          setForm((f) => ({ ...f, targetUtilizationPct: e.target.value }))
                        }
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      aria-expanded={advancedEditOpen}
                      onClick={() => setAdvancedEditOpen((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[12px] text-ink-muted hover:text-ink"
                    >
                      <span>Advanced curve & mint limits</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 transition-transform ${advancedEditOpen ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {advancedEditOpen && (
                      <div className="mt-3 space-y-4 border-t border-hairline pt-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label htmlFor="manage-sensitivity" className="block text-[12px] text-ink-muted">
                              Sensitivity
                            </label>
                            <input
                              id="manage-sensitivity"
                              type="text"
                              value={form.sensitivity}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, sensitivity: e.target.value }))
                              }
                              className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                            />
                          </div>
                          <div>
                            <label htmlFor="manage-rate-floor" className="block text-[12px] text-ink-muted">
                              Rate floor (%)
                            </label>
                            <input
                              id="manage-rate-floor"
                              type="text"
                              value={form.rateFloorPct}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, rateFloorPct: e.target.value }))
                              }
                              className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                            />
                          </div>
                          <div>
                            <label htmlFor="manage-max-mint-front" className="block text-[12px] text-ink-muted">
                              Max mint front ({snap.loanToken.symbol})
                            </label>
                            <input
                              id="manage-max-mint-front"
                              type="text"
                              value={form.maxMintFront}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, maxMintFront: e.target.value }))
                              }
                              className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                            />
                          </div>
                          <div>
                            <label htmlFor="manage-max-burn-cost" className="block text-[12px] text-ink-muted">
                              Max burn cost ({snap.loanToken.symbol})
                            </label>
                            <input
                              id="manage-max-burn-cost"
                              type="text"
                              value={form.maxBurnCost}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, maxBurnCost: e.target.value }))
                              }
                              className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                            />
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-[12px] text-ink">
                          <input
                            id="manage-auto-burn"
                            type="checkbox"
                            checked={form.autoBurn}
                            onChange={(e) => setForm((f) => ({ ...f, autoBurn: e.target.checked }))}
                            className="h-3.5 w-3.5 accent-ink"
                          />
                          Auto-burn returned notes
                        </label>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={!ops.isMakerOwner || ops.busy || ops.isWrongChain}
                    className="swiss-btn-primary h-11 w-full text-[13px] disabled:opacity-45"
                  >
                    {ops.busy ? 'Updating desk…' : 'Reconfigure & ship strategy'}
                  </button>
                </form>
              )}

              {tab === 'unwind' && (
                <div className="space-y-6">
                  {!ops.isMakerOwner && (
                    <p className="border border-hairline bg-canvas p-4 text-[13px] text-ink-muted">
                      Connect the maker owner wallet ({shortAddress(snap.maker)}) to pause or unwind.
                    </p>
                  )}

                  <div className="flex flex-col justify-between gap-4 border-b border-hairline pb-5 sm:flex-row sm:items-center">
                    <div>
                      <p className="text-[14px] font-medium text-ink">1. Pause & dock desk</p>
                      <p className="mt-0.5 text-[12px] text-ink-muted">
                        Deactivates hook callbacks and zeroes Aqua strategy budgets.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={
                        !ops.isMakerOwner ||
                        ops.busy ||
                        (!snap.desk.active && !snap.desk.registered)
                      }
                      onClick={() => void ops.pauseAndDock()}
                      className="swiss-btn-secondary px-4 py-2 text-[13px] disabled:opacity-45"
                    >
                      {!snap.desk.active && !snap.desk.registered ? 'Paused & docked' : 'Pause & dock'}
                    </button>
                  </div>

                  <div className="space-y-4 border-b border-hairline pb-5">
                    <div>
                      <p className="text-[14px] font-medium text-ink">2. Settle shared debt</p>
                      <p className="mt-0.5 text-[12px] text-ink-muted tabular-nums">
                        Held notes: {formatTokenAmount(snap.budgets.makerWalletNotes, snap.noteToken.decimals, 4)}{' '}
                        {snap.noteToken.symbol} · Shared debt:{' '}
                        {formatTokenAmount(snap.makerPosition.debt, snap.loanToken.decimals, 4)}{' '}
                        {snap.loanToken.symbol}
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="unwind-burn-shares" className="block text-[12px] text-ink-muted">
                          Burn {snap.noteToken.symbol} to cancel debt
                        </label>
                        <div className="mt-1.5 flex gap-2">
                          <input
                            id="unwind-burn-shares"
                            type="text"
                            value={burnShares}
                            onChange={(e) => setBurnShares(e.target.value)}
                            placeholder="0.00"
                            className="h-10 min-w-0 flex-1 border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={!ops.isMakerOwner || ops.busy || snap.budgets.makerWalletNotes === 0n}
                            onClick={() => void ops.burnNotesToCancelDebt(burnShares)}
                            className="swiss-btn-primary px-4 text-[12px] disabled:opacity-45"
                          >
                            Burn
                          </button>
                        </div>
                      </div>

                      <div>
                        <label htmlFor="unwind-repay-debt" className="block text-[12px] text-ink-muted">
                          Repay {snap.loanToken.symbol} debt directly
                        </label>
                        <div className="mt-1.5 flex gap-2">
                          <input
                            id="unwind-repay-debt"
                            type="text"
                            value={repayAmount}
                            onChange={(e) => setRepayAmount(e.target.value)}
                            placeholder="0.00"
                            className="h-10 min-w-0 flex-1 border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={!ops.isMakerOwner || ops.busy || snap.makerPosition.debt === 0n}
                            onClick={() => void ops.repaySharedDebt(repayAmount)}
                            className="swiss-btn-secondary px-4 text-[12px] disabled:opacity-45"
                          >
                            Repay
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[14px] font-medium text-ink">3. Withdraw collateral</p>
                        <p className="mt-0.5 text-[12px] text-ink-muted tabular-nums">
                          Posted:{' '}
                          {formatTokenAmount(
                            snap.makerPosition.allCollaterals[withdrawColIndex] ??
                              snap.makerPosition.postedCollateral,
                            snap.collateralOptions[withdrawColIndex]?.token.decimals ??
                              snap.collateralToken.decimals,
                            4,
                          )}{' '}
                          {snap.collateralOptions[withdrawColIndex]?.token.symbol ??
                            snap.collateralToken.symbol}
                        </p>
                      </div>

                      {snap.collateralOptions.length > 1 && (
                        <select
                          aria-label="Collateral asset to withdraw"
                          value={withdrawColIndex}
                          onChange={(e) => setWithdrawColIndex(Number(e.target.value))}
                          className="h-9 border border-hairline bg-canvas px-2.5 text-[12px] text-ink"
                        >
                          {snap.collateralOptions.map((opt) => (
                            <option key={opt.index} value={opt.index}>
                              {opt.token.symbol}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="mt-3 flex gap-2">
                      <input
                        id="unwind-withdraw-coll"
                        type="text"
                        value={withdrawAmount}
                        onChange={(e) => setWithdrawAmount(e.target.value)}
                        placeholder="0.00"
                        className="h-10 min-w-0 flex-1 border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                      <button
                        type="button"
                        disabled={!ops.isMakerOwner || ops.busy}
                        onClick={() => void ops.withdrawSharedCollateral(withdrawColIndex, withdrawAmount)}
                        className="swiss-btn-secondary px-4 text-[12px] disabled:opacity-45"
                      >
                        Withdraw
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {(ops.error || ops.status) && (
                <p
                  className={`mt-5 border-t border-hairline pt-4 text-[12px] ${
                    ops.error ? 'text-[var(--color-danger)]' : 'text-ink-muted'
                  }`}
                >
                  {ops.error ?? ops.status}
                </p>
              )}
            </div>
          </div>
        </>
      )}

      <TxReceiptModal receipt={ops.receiptModal} onDismiss={ops.dismissReceipt} />
    </div>
  )
}

export default MakerDeskManagePage

