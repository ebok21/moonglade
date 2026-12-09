import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { isAddress, type Address } from 'viem'
import { TxReceiptModal } from '../components/shared/TxReceiptModal'
import { TxStepper } from '../components/shared/TxStepper'
import { WalletSlot } from '../components/shared/WalletSlot'
import { useMakerWizard } from '../hooks/useMakerWizard'
import { KNOWN_MARKETS, WAD } from '../lib/contracts'
import { formatDateUtc, formatTokenAmount, shortAddress } from '../lib/curve'

export function MakerNewDeskPage() {
  const [searchParams] = useSearchParams()
  const draftParam = searchParams.get('draft') ?? undefined
  const wizard = useMakerWizard(draftParam)

  const [uiStep, setUiStep] = useState<1 | 2 | 3>(() => (wizard.hookAddress ? 3 : 1))
  const [customMarketMode, setCustomMarketMode] = useState(
    () => !KNOWN_MARKETS.some((m) => m.marketId.toLowerCase() === wizard.marketId.toLowerCase()),
  )
  const [advancedPricingOpen, setAdvancedPricingOpen] = useState(false)
  const [advancedRiskOpen, setAdvancedRiskOpen] = useState(false)
  const [attachHookInput, setAttachHookInput] = useState('')
  const [attachHookOpen, setAttachHookOpen] = useState(false)

  const loanSymbol = wizard.marketInfo?.loanToken.symbol ?? 'USDC'
  const selectedCollateral =
    wizard.marketInfo?.collaterals[wizard.collateralIndex] ?? wizard.marketInfo?.collaterals[0]
  const collSymbol = selectedCollateral?.token.symbol ?? 'WETH'

  const previewAprDisplay =
    wizard.previewRate !== undefined
      ? `${((Number(wizard.previewRate) / Number(WAD)) * 100).toFixed(2)}% APR`
      : wizard.previewLoading
        ? 'Calculating…'
        : '—'

  function handleAttachHook() {
    const trimmed = attachHookInput.trim()
    if (!isAddress(trimmed)) return
    wizard.setHookAddress(trimmed as Address)
    setAttachHookInput('')
    setAttachHookOpen(false)
  }

  return (
    <div className="mx-auto max-w-[620px] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          to="/maker"
          className="inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink"
        >
          <span aria-hidden="true">←</span>
          Make markets
        </Link>
        {wizard.resolvedNote && (
          <span className="font-mono text-[11px] text-muted">
            Note {shortAddress(wizard.resolvedNote)}
          </span>
        )}
      </div>

      <h1 className="text-[32px] font-medium leading-[1.1] tracking-[-0.025em] text-ink">
        Launch a desk.
      </h1>

      <div className="mt-6 border border-hairline bg-surface">
        <nav aria-label="Desk setup steps" className="grid grid-cols-3 border-b border-hairline">
          {(
            [
              { step: 1 as const, label: '1. Market & Pricing' },
              { step: 2 as const, label: '2. Risk & Collateral' },
              { step: 3 as const, label: '3. Deploy & Launch' },
            ]
          ).map((item) => {
            const active = uiStep === item.step
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => setUiStep(item.step)}
                className={`border-b-2 px-3 py-3.5 text-center text-[12px] transition-colors sm:text-[13px] ${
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

        <div className="p-6 sm:p-8">
          {uiStep === 1 && (
            <div className="space-y-6">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="wizard-market-select" className="text-[13px] font-medium text-ink">
                    Midnight market
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomMarketMode((prev) => !prev)}
                    className="text-[12px] text-accent hover:underline"
                  >
                    {customMarketMode ? 'Choose known market' : 'Enter market ID'}
                  </button>
                </div>

                {customMarketMode ? (
                  <input
                    id="wizard-market-select"
                    type="text"
                    value={wizard.marketId}
                    onChange={(e) => wizard.setMarketId(e.target.value)}
                    placeholder="0x..."
                    className="mt-2 h-11 w-full border border-hairline bg-canvas px-3 font-mono text-[12px] text-ink outline-none focus:border-ink"
                  />
                ) : (
                  <select
                    id="wizard-market-select"
                    value={wizard.marketId}
                    onChange={(e) => wizard.setMarketId(e.target.value)}
                    className="mt-2 h-11 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink"
                  >
                    {KNOWN_MARKETS.map((m) => (
                      <option key={m.marketId} value={m.marketId}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}

                {wizard.marketLoading ? (
                  <p className="mt-2 text-[12px] text-muted">Reading Midnight market…</p>
                ) : wizard.marketError ? (
                  <p className="mt-2 text-[12px] text-[var(--color-danger)]">{wizard.marketError}</p>
                ) : wizard.marketInfo ? (
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
                    <span>
                      {wizard.marketInfo.loanToken.symbol} ·{' '}
                      {wizard.marketInfo.collaterals.map((c) => c.token.symbol).join('/')} · Matures{' '}
                      {formatDateUtc(Number(wizard.marketInfo.market.maturity))}
                    </span>
                    {wizard.resolvedNote ? (
                      <span className="text-ink">Note ready ({shortAddress(wizard.resolvedNote)})</span>
                    ) : (
                      <button
                        type="button"
                        disabled={wizard.busy || !wizard.isConnected || wizard.isWrongChain}
                        onClick={() => void wizard.createCanonicalNote()}
                        className="font-medium text-accent hover:underline disabled:opacity-45"
                      >
                        Deploy canonical note →
                      </button>
                    )}
                  </div>
                ) : null}
              </div>

              <div className="grid gap-4 border-t border-hairline pt-6 sm:grid-cols-3">
                <div>
                  <label htmlFor="wizard-fee-bps" className="block text-[12px] text-muted">
                    Swap fee (bps)
                  </label>
                  <input
                    id="wizard-fee-bps"
                    type="text"
                    inputMode="numeric"
                    value={wizard.feeBps}
                    onChange={(e) => wizard.setFeeBps(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-vloan" className="block text-[12px] text-muted">
                    Cash budget ({loanSymbol})
                  </label>
                  <input
                    id="wizard-vloan"
                    type="text"
                    inputMode="decimal"
                    value={wizard.virtualLoan}
                    onChange={(e) => wizard.setVirtualLoan(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-vnote" className="block text-[12px] text-muted">
                    Note budget (mgNOTE)
                  </label>
                  <input
                    id="wizard-vnote"
                    type="text"
                    inputMode="decimal"
                    value={wizard.virtualNote}
                    onChange={(e) => wizard.setVirtualNote(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-hairline pt-4 text-[13px]">
                <span className="text-muted">Quoted starting rate</span>
                <span className="font-medium text-ink tabular-nums">
                  {wizard.previewError ? 'Unavailable' : previewAprDisplay}
                </span>
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={advancedPricingOpen}
                  onClick={() => setAdvancedPricingOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
                >
                  <span>Advanced curve settings</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${advancedPricingOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {advancedPricingOpen && (
                  <div className="mt-3 grid gap-4 border-t border-hairline pt-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="wizard-sensitivity" className="block text-[12px] text-muted">
                        YieldSpace sensitivity
                      </label>
                      <input
                        id="wizard-sensitivity"
                        type="text"
                        inputMode="decimal"
                        value={wizard.sensitivity}
                        onChange={(e) => wizard.setSensitivity(e.target.value)}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="wizard-rate-floor" className="block text-[12px] text-muted">
                        Minimum rate floor (%)
                      </label>
                      <input
                        id="wizard-rate-floor"
                        type="text"
                        inputMode="decimal"
                        value={wizard.rateFloorPct}
                        onChange={(e) => wizard.setRateFloorPct(e.target.value)}
                        className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                      />
                    </div>
                  </div>
                )}
              </div>

              {wizard.parsedCurve.error && (
                <p className="text-[12px] text-[var(--color-danger)]">{wizard.parsedCurve.error}</p>
              )}

              <div className="flex justify-end border-t border-hairline pt-5">
                <button
                  type="button"
                  disabled={!wizard.resolvedNote || Boolean(wizard.parsedCurve.error)}
                  onClick={() => setUiStep(2)}
                  className="swiss-btn-primary px-6 py-2.5 text-[13px] disabled:opacity-45"
                >
                  Continue to Risk & Collateral →
                </button>
              </div>
            </div>
          )}

          {uiStep === 2 && (
            <div className="space-y-6">
              {wizard.marketInfo && wizard.marketInfo.collaterals.length > 0 && (
                <div>
                  <label htmlFor="wizard-collateral-index" className="block text-[12px] text-muted">
                    Collateral asset
                  </label>
                  <select
                    id="wizard-collateral-index"
                    value={wizard.collateralIndex}
                    onChange={(e) => wizard.setCollateralIndex(Number(e.target.value))}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink"
                  >
                    {wizard.marketInfo.collaterals.map((opt) => (
                      <option key={opt.index} value={opt.index}>
                        {opt.token.symbol} (Max LTV {((Number(opt.lltv) / Number(WAD)) * 100).toFixed(0)}%)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="wizard-max-debt" className="block text-[12px] text-muted">
                    Max shared debt ({loanSymbol})
                  </label>
                  <input
                    id="wizard-max-debt"
                    type="text"
                    inputMode="decimal"
                    value={wizard.maxDebt}
                    onChange={(e) => wizard.setMaxDebt(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-max-coll" className="block text-[12px] text-muted">
                    Max collateral ({collSymbol})
                  </label>
                  <input
                    id="wizard-max-coll"
                    type="text"
                    inputMode="decimal"
                    value={wizard.maxCollateral}
                    onChange={(e) => wizard.setMaxCollateral(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-util-pct" className="block text-[12px] text-muted">
                    Target utilization (%)
                  </label>
                  <input
                    id="wizard-util-pct"
                    type="text"
                    inputMode="decimal"
                    value={wizard.targetUtilizationPct}
                    onChange={(e) => wizard.setTargetUtilizationPct(e.target.value)}
                    className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[14px] text-ink outline-none focus:border-ink tabular-nums"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  aria-expanded={advancedRiskOpen}
                  onClick={() => setAdvancedRiskOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-ink"
                >
                  <span>Advanced guardrails & allowances</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${advancedRiskOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {advancedRiskOpen && (
                  <div className="mt-3 space-y-4 border-t border-hairline pt-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="wizard-max-mint-front" className="block text-[12px] text-muted">
                          Max upfront mint ({loanSymbol})
                        </label>
                        <input
                          id="wizard-max-mint-front"
                          type="text"
                          inputMode="decimal"
                          value={wizard.maxMintFront}
                          onChange={(e) => wizard.setMaxMintFront(e.target.value)}
                          className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                        />
                      </div>
                      <div>
                        <label htmlFor="wizard-max-burn-cost" className="block text-[12px] text-muted">
                          Max burn cost ({loanSymbol})
                        </label>
                        <input
                          id="wizard-max-burn-cost"
                          type="text"
                          inputMode="decimal"
                          value={wizard.maxBurnCost}
                          onChange={(e) => wizard.setMaxBurnCost(e.target.value)}
                          className="mt-1.5 h-10 w-full border border-hairline bg-canvas px-3 text-[13px] text-ink outline-none focus:border-ink tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 text-[12px] text-ink">
                      <label className="flex items-center gap-2">
                        <input
                          id="wizard-auto-burn"
                          type="checkbox"
                          checked={wizard.autoBurn}
                          onChange={(e) => wizard.setAutoBurn(e.target.checked)}
                          className="h-3.5 w-3.5 accent-ink"
                        />
                        Auto-burn returned notes to settle debt
                      </label>
                      <label className="flex items-center gap-2">
                        <input
                          id="wizard-unlimited-allowances"
                          type="checkbox"
                          checked={wizard.useUnlimitedAllowances}
                          onChange={(e) => wizard.setUseUnlimitedAllowances(e.target.checked)}
                          className="h-3.5 w-3.5 accent-ink"
                        />
                        Use unlimited approvals instead of per-desk bounded caps
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {wizard.parsedRisk.error && (
                <p className="text-[12px] text-[var(--color-danger)]">{wizard.parsedRisk.error}</p>
              )}

              <div className="flex items-center justify-between border-t border-hairline pt-5">
                <button
                  type="button"
                  onClick={() => setUiStep(1)}
                  className="swiss-btn-secondary px-4 py-2 text-[13px]"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  disabled={Boolean(wizard.parsedRisk.error)}
                  onClick={() => setUiStep(3)}
                  className="swiss-btn-primary px-6 py-2.5 text-[13px] disabled:opacity-45"
                >
                  Continue to Deploy & Launch →
                </button>
              </div>
            </div>
          )}

          {uiStep === 3 && (
            <div className="space-y-6">
              <dl className="grid grid-cols-2 gap-4 border-b border-hairline pb-5 text-[13px] sm:grid-cols-3">
                <div>
                  <dt className="text-muted">Cash / Note budget</dt>
                  <dd className="mt-1 font-medium text-ink tabular-nums">
                    {wizard.virtualLoan} {loanSymbol} / {wizard.virtualNote}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Max debt</dt>
                  <dd className="mt-1 font-medium text-ink tabular-nums">
                    {wizard.maxDebt} {loanSymbol}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Max collateral</dt>
                  <dd className="mt-1 font-medium text-ink tabular-nums">
                    {wizard.maxCollateral} {collSymbol}
                  </dd>
                </div>
              </dl>

              {!wizard.isConnected ? (
                <div className="flex items-center justify-between gap-4">
                  <span className="text-[13px] text-muted">Connect maker wallet to deploy.</span>
                  <WalletSlot primary />
                </div>
              ) : wizard.isWrongChain ? (
                <button
                  type="button"
                  onClick={() => void wizard.switchToBase()}
                  className="swiss-btn-primary h-11 w-full text-[13px]"
                >
                  Switch network to Base
                </button>
              ) : !wizard.hookAddress ? (
                <div className="space-y-4">
                  <button
                    type="button"
                    disabled={wizard.busy || wizard.pendingDeployment || !wizard.resolvedNote || !wizard.marketInfo?.eligible}
                    onClick={() => void wizard.deployDeskHook()}
                    className="swiss-btn-primary h-11 w-full text-[14px] disabled:opacity-45"
                  >
                    {wizard.pendingDeployment ? 'Recovering deployment receipt…' : wizard.busy ? 'Deploying hook…' : '1. Deploy desk hook contract'}
                  </button>

                  <div>
                    <button
                      type="button"
                      onClick={() => setAttachHookOpen((prev) => !prev)}
                      className="text-[12px] text-muted hover:text-ink hover:underline"
                    >
                      Already deployed a hook? Attach existing address
                    </button>
                    {attachHookOpen && (
                      <div className="mt-2 flex gap-2">
                        <input
                          id="wizard-attach-hook"
                          type="text"
                          value={attachHookInput}
                          onChange={(e) => setAttachHookInput(e.target.value)}
                          placeholder="0x..."
                          className="h-9 flex-1 border border-hairline bg-canvas px-2.5 font-mono text-[12px] text-ink outline-none focus:border-ink"
                        />
                        <button
                          type="button"
                          onClick={handleAttachHook}
                          className="swiss-btn-secondary px-3 text-[12px]"
                        >
                          Attach
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-muted">Desk hook deployed</span>
                    <span className="font-mono text-ink">{shortAddress(wizard.hookAddress)}</span>
                  </div>

                  {wizard.setupChecklist.length > 0 && (
                    <TxStepper title="Onchain authorization & launch" steps={wizard.setupChecklist} />
                  )}

                  {wizard.snap?.desk.open ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                      <span className="text-[13px] font-medium text-ink">
                        Desk is configured and live on Aqua.
                      </span>
                      <Link
                        to={`/maker/desks/${wizard.hookAddress}`}
                        className="swiss-btn-primary px-5 py-2 text-[13px]"
                      >
                        Open desk console →
                      </Link>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={wizard.busy || !wizard.snap || wizard.setupChecklist.length === 0}
                      onClick={() => void wizard.runRemainingSetupSteps()}
                      className="swiss-btn-primary h-11 w-full text-[14px] disabled:opacity-45"
                    >
                      {wizard.busy ? 'Executing setup steps…' : 'Authorize, configure & ship desk'}
                    </button>
                  )}
                </div>
              )}

              {(wizard.error || wizard.status) && (
                <p
                  className={`text-[12px] ${
                    wizard.error ? 'text-[var(--color-danger)]' : 'text-muted'
                  }`}
                >
                  {wizard.error ?? wizard.status}
                </p>
              )}

              <div className="flex items-center justify-between border-t border-hairline pt-4">
                <button
                  type="button"
                  onClick={() => setUiStep(2)}
                  className="swiss-btn-secondary px-4 py-2 text-[13px]"
                >
                  ← Back
                </button>
                {wizard.snap && (
                  <span className="text-[12px] text-muted tabular-nums">
                    Wallet balance:{' '}
                    {formatTokenAmount(
                      wizard.snap.budgets.makerWalletCash,
                      wizard.snap.loanToken.decimals,
                      2,
                    )}{' '}
                    {loanSymbol}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <TxReceiptModal receipt={wizard.receiptModal} onDismiss={wizard.dismissReceipt} />
    </div>
  )
}

export default MakerNewDeskPage

