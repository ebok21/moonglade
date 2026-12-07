import { BaseError, ContractFunctionRevertedError } from 'viem'

const remedies: Record<string, string> = {
  MoongladeRouter__MarketClosed: 'Trading closes one day before maturity. This market is closed.',
  MoongladeDeskHook__MarketClosed: 'This market is inside the 24-hour pre-maturity cutoff or matured.',
  MoongladeDeskHook__StrategyInactive: 'This maker desk is currently paused or unconfigured.',
  MoongladeDeskHook__StrategyActive: 'Deactivate and dock the active strategy before reconfiguring.',
  MoongladeDeskHook__InvalidHook: 'The maker strategy changed. Refresh your quote.',
  MoongladeDeskHook__Unauthorized: 'Only the maker wallet that owns this desk can perform this action.',
  MoongladeDeskHook__InvalidRiskLimits:
    'Check collateral index, utilization (strictly between 0% and 100%), and debt/collateral caps.',
  MoongladeDeskHook__CollateralLimit:
    'Required collateral exceeds this desk maxCollateral risk cap.',
  MoongladeRouter__InsufficientLiquidity:
    'The desk has insufficient virtual liquidity. Try a smaller amount.',
  YieldSpaceCurve__InsufficientLiquidity:
    'The desk has insufficient virtual liquidity. Try a smaller amount.',
  YieldSpaceCurve__InsufficientPrecision:
    'This amount is too small relative to virtual reserves. Increase the amount.',
  YieldSpaceCurve__RateFloor:
    'This trade reaches the maker rate floor. Try a smaller amount.',
  YieldSpaceCurve__InvalidParameters:
    'Invalid YieldSpace parameters: sensitivity must be > 0 and fee < 10,000 bps.',
  YieldSpaceCurve__InvalidReserves:
    'Virtual note reserve face value must meet or exceed virtual loan-token reserve.',
  YieldSpaceCurve__InvalidExponent:
    'Sensitivity × remaining time to maturity exceeds 1. Lower sensitivity.',
  MoongladeDeskHook__FrontExceedsLimit:
    'The mint float exceeds the desk maxMintFront limit. Try a smaller amount.',
  MoongladeDeskHook__DebtLimit:
    'The desk has reached its maker maxDebt cap. Try a smaller trade.',
  MoongladeNote__MarketNotMatured:
    'Redemption opens at maturity. Hold mgNOTE until the maturity timestamp or exit early through a live desk.',
  MoongladeNote__MarketMatured: 'This market has matured; new credit cannot be minted.',
  MoongladeNote__ZeroShares: 'Enter a nonzero amount of mgNOTE shares.',
  MoongladeNote__BorrowExpired:
    'Your scoped borrowing consent expired. Refresh and approve it again.',
  MoongladeNote__BorrowAllowanceExceeded:
    'The mint exceeds your scoped borrow budget. Refresh your quote.',
  MoongladeNote__UnitsExceedLimit:
    'Mint terms moved beyond your approved unit limit. Refresh your quote.',
  MoongladeNoteFactory__GatedMarket:
    'Gated Midnight markets are unsupported by MoongladeNoteFactory.',
  MoongladeNoteFactory__MarketMatured:
    'Cannot deploy a new wrapper for a market that has already matured.',
  MoongladeNoteFactory__InvalidChain:
    'Market chainId does not match the connected Base network.',
  UnhealthyBorrower:
    'Resulting debt exceeds collateral capacity. Add collateral or repay/borrow less.',
  Unauthorized: 'A required scoped permission is missing. Complete the authorization step first.',
  ERC20InsufficientBalance: 'Insufficient token balance for this action. Refresh balances.',
  ERC20InsufficientAllowance: 'Token approval is insufficient. Complete the approval step first.',
  TakerTraitsInsufficientMinOutputAmount:
    'The price moved beyond your minimum output. Request a new quote.',
  TakerTraitsExceedingMaxInputAmount:
    'The price moved beyond your maximum input. Request a new quote.',
  TakerTraitsDeadlineExpired: 'The quote expired. Request a new quote.',
  SafeTransferFromFailed: 'Token transfer failed. Verify wallet balance and allowance.',
  StrategiesMustBeImmutable: 'Dock the prior strategy on Aqua before shipping a replacement.',
}

export function friendlyError(error: unknown): string {
  if (error instanceof BaseError) {
    const reverted = error.walk((cause) => cause instanceof ContractFunctionRevertedError)
    if (reverted instanceof ContractFunctionRevertedError && reverted.data?.errorName) {
      const name = reverted.data.errorName
      return (
        remedies[name] ||
        `The contract rejected this action (${name}). Refresh state and parameters.`
      )
    }
    if (/rejected|denied/i.test(error.shortMessage)) {
      return 'Wallet request cancelled. Any already-confirmed setup transactions remain on chain.'
    }
    return error.shortMessage
  }
  return error instanceof Error ? error.message : 'The request failed. Refresh and try again.'
}
