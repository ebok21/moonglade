import { scanDeskHistory, validateHookCode } from './discovery'
import { isAddress, isAddressEqual, zeroAddress, type Address, type Hex } from 'viem'
import {
  aquaAbi,
  erc20Abi,
  hookAbi,
  midnightAbi,
  noteAbi,
  noteFactoryAbi,
  oracleAbi,
  routerAbi,
} from './abis'
import { publicClient } from './client'
import {
  BPS,
  CHAIN,
  CONTRACTS,
  DEADLINE_SECONDS,
  DEFAULT_DESK_HOOK,
  KNOWN_MARKETS,
  MATURITY_BUFFER_SECONDS,
  MARKET_CHAIN_ID,
  MAX_UINT128,
  MAX_UINT256,
  ORACLE_PRICE_SCALE,
  WAD,
  ZERO_BYTES32,
  type TradeMode,
} from './contracts'
import { decodeYieldSpaceParams, encodeSwapOrder, type SwapOrder, type YieldSpaceParams } from './curve'
import { buildTakerTraits } from './traits'

export interface TokenMeta {
  address: Address
  decimals: number
  symbol: string
  name: string
}

export interface CollateralOption {
  index: number
  token: TokenMeta
  lltv: bigint
  liquidationCursor: bigint
  oracle: Address
  oraclePrice: bigint
}

export interface MidnightMarket {
  chainId: bigint
  midnight: Address
  loanToken: Address
  collateralParams: readonly {
    token: Address
    lltv: bigint
    liquidationCursor: bigint
    oracle: Address
  }[]
  maturity: bigint
  rcfThreshold: bigint
  enterGate: Address
  liquidatorGate: Address
}

export interface RiskConfig {
  maxDebt: bigint
  maxMintFront: bigint
  maxBurnCost: bigint
  collateralIndex: bigint
  targetUtilization: bigint
  maxCollateral: bigint
  autoBurn: boolean
}

export interface MakerSetupAllowances {
  hookAuthorized: boolean
  ratifierAuthorized: boolean
  aquaLoanAllowance: bigint
  aquaNoteAllowance: bigint
  hookLoanAllowance: bigint
  hookNoteAllowance: bigint
  hookCollateralAllowance: bigint
}

export interface DeskSnapshot {
  hookAddress: Address
  maker: Address
  noteAddress: Address
  marketId: Hex
  market: MidnightMarket
  loanToken: TokenMeta
  noteToken: TokenMeta
  collateralToken: TokenMeta
  collateralOptions: CollateralOption[]
  selectedCollateralIndex: number
  oracle: Address
  oraclePrice: bigint
  lltv: bigint
  order: SwapOrder
  curve: Address
  curveData: Hex
  yieldSpaceParams: YieldSpaceParams | null
  curveName: 'YieldSpace' | 'Custom curve'
  strategyHash: Hex
  riskConfig: RiskConfig
  desk: {
    rate: number
    feeBps: number
    maturity: number
    cutoffAt: number
    active: boolean
    registered: boolean
    configured: boolean
    isCutoff: boolean
    isMatured: boolean
    open: boolean
    canonicalNote: boolean
  }
  budgets: {
    cashBudget: bigint
    noteBudget: bigint
    makerWalletCash: bigint
    makerWalletNotes: bigint
    makerWalletCollateral: bigint
  }
  makerPosition: {
    debt: bigint
    credit: bigint
    pendingFee: bigint
    postedCollateral: bigint
    allCollaterals: bigint[]
    allowances: MakerSetupAllowances
  }
  noteState: {
    totalSupply: bigint
    totalAssets: bigint
    credit: bigint
    pendingFee: bigint
    payout: bigint
    midnightLoanBalance: bigint
    midnightWithdrawable: bigint
    tickSpacing: number
  }
  user: {
    loanBalance: bigint
    noteBalance: bigint
    collateralBalance: bigint
    postedCollateral: bigint
    allCollaterals: bigint[]
    debt: bigint
    credit: bigint
    pendingFee: bigint
    loanToRouterAllowance: bigint
    noteToRouterAllowance: bigint
    collateralToMidnightAllowance: bigint
    loanToMidnightAllowance: bigint
    ratifierAuthorized: boolean
    hookAuthorized: boolean
    mintAllowance: readonly [bigint, number]
  }
  timestamp: bigint
  blockNumber: bigint
  loadedAt: number
}

export interface DeskQuote {
  amountIn: bigint
  amountOut: bigint
  minimumOutput: bigint
  maximumInput: bigint
  borrowUnits: bigint
  projectedDebt: bigint
  capacity: bigint
  deadline: bigint
  createdAt: number
}

export interface NotePositionState {
  noteAddress: Address
  canonical: boolean
  marketId: Hex
  market: MidnightMarket
  maturity: number
  cutoffAt: number
  isCutoff: boolean
  isMatured: boolean
  loanToken: TokenMeta
  noteToken: TokenMeta
  collaterals: CollateralOption[]
  totalSupply: bigint
  totalAssets: bigint
  payoutPerShare: bigint
  noteCredit: bigint
  notePendingFee: bigint
  midnightLoanBalance: bigint
  midnightWithdrawable: bigint
  timestamp: bigint
  blockNumber: bigint
  loadedAt: number
  user: {
    noteBalance: bigint
    loanBalance: bigint
    loanToMidnightAllowance: bigint
    debt: bigint
    credit: bigint
    pendingFee: bigint
    postedCollaterals: bigint[]
    isHealthy: boolean
    estimatedRedeemAssets: bigint
    redeemSimulatable: boolean
    redeemSimulatedAssets: bigint | null
    redeemSimError: string | null
  }
}

export interface SharedMakerExposure {
  key: string
  maker: Address
  marketId: Hex
  marketLabel: string
  loanToken: TokenMeta
  collateralToken: TokenMeta
  lltv: bigint
  oraclePrice: bigint
  debt: bigint
  credit: bigint
  pendingFee: bigint
  postedCollateral: bigint
  capacity: bigint
  walletCash: bigint
  walletNotes: bigint
  walletCollateral: bigint
  desks: DeskSnapshot[]
}

export interface MakerWizardDraft {
  id: string
  marketId: Hex
  noteAddress?: Address
  hookAddress?: Address
  sensitivity: string
  rateFloorPct: string
  feeBps: string
  virtualLoan: string
  virtualNote: string
  collateralIndex: number
  maxDebt: string
  maxCollateral: string
  targetUtilizationPct: string
  maxMintFront: string
  maxBurnCost: string
  autoBurn: boolean
  txHashes: Record<string, Hex>
  updatedAt: number
}

const storageSuffix = CHAIN.id === MARKET_CHAIN_ID ? '' : `:${CHAIN.id}`
const KNOWN_DESKS_KEY = `moonglade-known-desks:v1${storageSuffix}`
const KNOWN_NOTES_KEY = `moonglade-known-notes:v1${storageSuffix}`
const KNOWN_MARKETS_KEY = `moonglade-known-markets:v1${storageSuffix}`
const WIZARD_DRAFTS_KEY = `moonglade-maker-drafts:v1${storageSuffix}`

const tokenMetaCache = new Map<string, Promise<TokenMeta>>()

function readAddressList(key: string, seeds: readonly Address[]): Address[] {
  const seen = new Map<string, Address>()
  for (const addr of seeds) {
    if (isAddress(addr)) seen.set(addr.toLowerCase(), addr)
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(key)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && isAddress(item)) {
              seen.set(item.toLowerCase(), item)
            }
          }
        }
      }
    } catch {
      // Ignore storage read failures.
    }
  }
  return Array.from(seen.values())
}

function saveAddress(key: string, seeds: readonly Address[], address: Address): Address[] {
  const list = readAddressList(key, [...seeds, address])
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(key, JSON.stringify(list))
    } catch {
      // Ignore storage write failures.
    }
  }
  return list
}

export function getKnownDeskAddresses(): Address[] {
  return readAddressList(KNOWN_DESKS_KEY, [DEFAULT_DESK_HOOK])
}

export function registerKnownDeskAddress(hookAddress: Address): Address[] {
  return saveAddress(KNOWN_DESKS_KEY, [DEFAULT_DESK_HOOK], hookAddress)
}

export function getKnownNoteAddresses(): Address[] {
  return readAddressList(KNOWN_NOTES_KEY, [CONTRACTS.note])
}

export function registerKnownNoteAddress(noteAddress: Address): Address[] {
  return saveAddress(KNOWN_NOTES_KEY, [CONTRACTS.note], noteAddress)
}

export function getKnownMarketIds(): Hex[] {
  const seen = new Map<string, Hex>()
  for (const item of KNOWN_MARKETS) {
    seen.set(item.marketId.toLowerCase(), item.marketId)
  }
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(KNOWN_MARKETS_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item === 'string' && /^0x[0-9a-fA-F]{64}$/.test(item)) {
              seen.set(item.toLowerCase(), item as Hex)
            }
          }
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }
  return Array.from(seen.values())
}

export function registerKnownMarketId(marketId: Hex): Hex[] {
  const list = Array.from(new Set([...getKnownMarketIds(), marketId]))
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(KNOWN_MARKETS_KEY, JSON.stringify(list))
    } catch {
      // Ignore storage errors.
    }
  }
  return list
}

export function getWizardDrafts(): MakerWizardDraft[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(WIZARD_DRAFTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as MakerWizardDraft[]) : []
  } catch {
    return []
  }
}

export function saveWizardDraft(draft: MakerWizardDraft): void {
  if (typeof window === 'undefined') return
  try {
    const existing = getWizardDrafts().filter((item) => item.id !== draft.id)
    const next = [{ ...draft, updatedAt: Date.now() }, ...existing].slice(0, 12)
    window.localStorage.setItem(WIZARD_DRAFTS_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors.
  }
}

export function deleteWizardDraft(draftId: string): void {
  if (typeof window === 'undefined') return
  try {
    const next = getWizardDrafts().filter((item) => item.id !== draftId)
    window.localStorage.setItem(WIZARD_DRAFTS_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors.
  }
}

export async function readTokenMeta(address: Address): Promise<TokenMeta> {
  const cacheKey = address.toLowerCase()
  const existing = tokenMetaCache.get(cacheKey)
  if (existing) return existing

  const promise = (async (): Promise<TokenMeta> => {
    const [decRes, symRes, nameRes] = await Promise.allSettled([
      publicClient.readContract({ address, abi: erc20Abi, functionName: 'decimals' }),
      publicClient.readContract({ address, abi: erc20Abi, functionName: 'symbol' }),
      publicClient.readContract({ address, abi: erc20Abi, functionName: 'name' }),
    ])
    if (decRes.status !== 'fulfilled') {
      throw new Error(`Token metadata unavailable for ${address}.`)
    }
    return {
      address,
      decimals: Number(decRes.value),
      symbol:
        symRes.status === 'fulfilled' && symRes.value
          ? symRes.value
          : `${address.slice(0, 6)}…${address.slice(-4)}`,
      name: nameRes.status === 'fulfilled' && nameRes.value ? nameRes.value : 'ERC20 Token',
    }
  })()

  tokenMetaCache.set(cacheKey, promise)
  return promise
}

async function readCollateralOptions(
  market: MidnightMarket,
  blockNumber: bigint,
): Promise<CollateralOption[]> {
  const at = { blockNumber }
  return Promise.all(
    market.collateralParams.map(async (cp, index) => {
      const [token, priceRes] = await Promise.all([
        readTokenMeta(cp.token),
        publicClient
          .readContract({ address: cp.oracle, abi: oracleAbi, functionName: 'price', ...at })
          .catch(() => 0n),
      ])
      return {
        index,
        token,
        lltv: cp.lltv,
        liquidationCursor: cp.liquidationCursor,
        oracle: cp.oracle,
        oraclePrice: priceRes,
      }
    }),
  )
}

export async function loadMidnightMarket(marketId: Hex): Promise<{
  marketId: Hex
  market: MidnightMarket
  loanToken: TokenMeta
  collaterals: CollateralOption[]
  existingNote: Address | null
  eligible: boolean
  ineligibleReason: string | null
  timestamp: bigint
  blockNumber: bigint
}> {
  const block = await publicClient.getBlock()
  const at = { blockNumber: block.number }
  const market = (await publicClient.readContract({
    address: CONTRACTS.midnight,
    abi: midnightAbi,
    functionName: 'toMarket',
    args: [marketId],
    ...at,
  })) as MidnightMarket

  if (market.midnight === zeroAddress || market.loanToken === zeroAddress) {
    throw new Error('Midnight market not found for this ID.')
  }

  const [loanToken, collaterals, noteAddress] = await Promise.all([
    readTokenMeta(market.loanToken),
    readCollateralOptions(market, block.number),
    publicClient.readContract({
      address: CONTRACTS.factory,
      abi: noteFactoryAbi,
      functionName: 'notes',
      args: [marketId],
      ...at,
    }),
  ])

  let ineligibleReason: string | null = null
  if (market.chainId !== BigInt(MARKET_CHAIN_ID)) {
    ineligibleReason = `Market targets chain ${market.chainId.toString()}, expected ${MARKET_CHAIN_ID}.`
  } else if (!isAddressEqual(market.midnight, CONTRACTS.midnight)) {
    ineligibleReason = 'Market belongs to a different Midnight deployment.'
  } else if (market.enterGate !== zeroAddress || market.liquidatorGate !== zeroAddress) {
    ineligibleReason = 'Gated Midnight markets are not supported by MoongladeNoteFactory.'
  } else if (market.collateralParams.length === 0) {
    ineligibleReason = 'Market has no collateral parameters configured.'
  } else if (block.timestamp >= market.maturity) {
    ineligibleReason = 'Market has already matured.'
  } else if (block.timestamp >= market.maturity - BigInt(MATURITY_BUFFER_SECONDS)) {
    ineligibleReason = 'Market is within the 24-hour pre-maturity cutoff.'
  }

  const existingNote = noteAddress !== zeroAddress ? noteAddress : null
  if (existingNote) registerKnownNoteAddress(existingNote)
  registerKnownMarketId(marketId)

  return {
    marketId,
    market,
    loanToken,
    collaterals,
    existingNote,
    eligible: ineligibleReason === null,
    ineligibleReason,
    timestamp: block.timestamp,
    blockNumber: block.number,
  }
}

export async function loadDeskSnapshot(
  hookAddress: Address,
  account?: Address,
  selectedBlock?: { number: bigint; timestamp: bigint },
): Promise<DeskSnapshot> {
  const block = selectedBlock ?? await publicClient.getBlock()
  const at = { blockNumber: block.number }

  await validateHookCode(hookAddress, block.number)
  const [
    maker,
    noteAddress,
    loanTokenAddr,
    midnightAddr,
    aquaAddr,
    routerAddr,
    order,
    active,
    registered,
    curveCfg,
    riskCfg,
    strategyHash,
  ] = await Promise.all([
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'maker', ...at }),
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'note', ...at }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'loanToken',
      ...at,
    }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'midnight',
      ...at,
    }),
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'aqua', ...at }),
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'router', ...at }),
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'order', ...at }),
    publicClient.readContract({ address: hookAddress, abi: hookAbi, functionName: 'active', ...at }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'isRegistered',
      ...at,
    }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'curveConfig',
      ...at,
    }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'riskConfig',
      ...at,
    }),
    publicClient.readContract({
      address: hookAddress,
      abi: hookAbi,
      functionName: 'strategyHash',
      ...at,
    }),
  ])

  if (
    !isAddressEqual(routerAddr, CONTRACTS.router) ||
    !isAddressEqual(aquaAddr, CONTRACTS.aqua) ||
    !isAddressEqual(midnightAddr, CONTRACTS.midnight)
  ) {
    throw new Error('This hook does not point to Moonglade’s canonical Base router, Aqua, and Midnight.')
  }

  const [market, marketId, maturity, totalSupply, rawTotalAssets, rawPayout, canonicalNote] =
    await Promise.all([
      publicClient.readContract({ address: noteAddress, abi: noteAbi, functionName: 'market', ...at }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'marketId',
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'maturity',
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'totalSupply',
        ...at,
      }),
      publicClient
        .readContract({ address: noteAddress, abi: noteAbi, functionName: 'totalAssets', ...at })
        .catch(() => 0n),
      publicClient
        .readContract({ address: noteAddress, abi: noteAbi, functionName: 'payoutPerShare', ...at })
        .catch(() => 0n),
      publicClient.readContract({
        address: CONTRACTS.factory,
        abi: noteFactoryAbi,
        functionName: 'isMoongladeNote',
        args: [noteAddress],
        ...at,
      }),
    ])

  if (!isAddressEqual(market.loanToken, loanTokenAddr) || market.chainId !== BigInt(MARKET_CHAIN_ID)) {
    throw new Error('Note market metadata does not match this hook and network.')
  }

  if (!canonicalNote || !isAddressEqual(maker, order.maker) && active) throw new Error('Unexpected note registration or order maker.')
  const configured = strategyHash !== ZERO_BYTES32 && curveCfg.curve !== zeroAddress
  if (configured) {
    const canonicalHash = await publicClient.readContract({
      address: CONTRACTS.router,
      abi: routerAbi,
      functionName: 'hash',
      args: [order],
      ...at,
    })
    if (canonicalHash !== strategyHash) {
      throw new Error('Desk order hash mismatch on chain.')
    }
  }

  const [loanToken, noteToken, collateralOptions] = await Promise.all([
    readTokenMeta(loanTokenAddr),
    readTokenMeta(noteAddress),
    readCollateralOptions(market as MidnightMarket, block.number),
  ])

  const selectedIdx = configured ? Number(riskCfg.collateralIndex) : 0
  const selectedCollateral = collateralOptions[selectedIdx] ?? collateralOptions[0]
  if (!selectedCollateral) {
    throw new Error('No collateral options configured on Midnight market.')
  }

  const [
    rateRes,
    aquaBalances,
    makerWalletCash,
    makerWalletNotes,
    makerWalletCollateral,
    makerDebt,
    makerPosView,
    makerAllCollaterals,
    makerHookAuth,
    makerRatifierAuth,
    aquaLoanAllowance,
    aquaNoteAllowance,
    hookLoanAllowance,
    hookNoteAllowance,
    hookCollateralAllowance,
    notePosView,
    midnightLoanBalance,
    midnightWithdrawable,
    tickSpacing,
  ] = await Promise.all([
    active && registered
      ? publicClient
          .readContract({
            address: hookAddress,
            abi: hookAbi,
            functionName: 'currentRate',
            ...at,
          })
          .catch(() => 0n)
      : Promise.resolve(0n),
    registered && strategyHash !== ZERO_BYTES32
      ? publicClient
          .readContract({
            address: CONTRACTS.aqua,
            abi: aquaAbi,
            functionName: 'safeBalances',
            args: [maker, CONTRACTS.router, strategyHash, loanTokenAddr, noteAddress],
            ...at,
          })
          .catch(() => [0n, 0n] as const)
      : Promise.resolve([0n, 0n] as const),
    publicClient.readContract({
      address: loanTokenAddr,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [maker],
      ...at,
    }),
    publicClient.readContract({
      address: noteAddress,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [maker],
      ...at,
    }),
    publicClient.readContract({
      address: selectedCollateral.token.address,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [maker],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'debt',
      args: [marketId, maker],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'updatePositionView',
      args: [market, marketId, maker],
      ...at,
    }),
    Promise.all(
      collateralOptions.map((opt) =>
        publicClient.readContract({
          address: CONTRACTS.midnight,
          abi: midnightAbi,
          functionName: 'collateral',
          args: [marketId, maker, BigInt(opt.index)],
          ...at,
        }),
      ),
    ),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'isAuthorized',
      args: [maker, hookAddress],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'isAuthorized',
      args: [maker, CONTRACTS.ratifier],
      ...at,
    }),
    publicClient.readContract({
      address: loanTokenAddr,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [maker, CONTRACTS.aqua],
      ...at,
    }),
    publicClient.readContract({
      address: noteAddress,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [maker, CONTRACTS.aqua],
      ...at,
    }),
    publicClient.readContract({
      address: loanTokenAddr,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [maker, hookAddress],
      ...at,
    }),
    publicClient.readContract({
      address: noteAddress,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [maker, hookAddress],
      ...at,
    }),
    publicClient.readContract({
      address: selectedCollateral.token.address,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [maker, hookAddress],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'updatePositionView',
      args: [market, marketId, noteAddress],
      ...at,
    }),
    publicClient.readContract({
      address: loanTokenAddr,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [CONTRACTS.midnight],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'withdrawable',
      args: [marketId],
      ...at,
    }),
    publicClient.readContract({
      address: CONTRACTS.midnight,
      abi: midnightAbi,
      functionName: 'tickSpacing',
      args: [marketId],
      ...at,
    }),
  ])

  const maturityNum = Number(maturity)
  const cutoffAt = maturityNum - MATURITY_BUFFER_SECONDS
  const nowSec = Number(block.timestamp)
  const isMatured = nowSec >= maturityNum
  const isCutoff = nowSec >= cutoffAt && !isMatured
  const yieldSpaceParams = decodeYieldSpaceParams(curveCfg.data)
  const isYieldSpace =
    isAddressEqual(curveCfg.curve, CONTRACTS.yieldSpace) && yieldSpaceParams !== null

  const payout = totalSupply === 0n ? WAD : rawPayout
  const feeBps = yieldSpaceParams?.feeBps ?? 0

  let user: DeskSnapshot['user'] = {
    loanBalance: 0n,
    noteBalance: 0n,
    collateralBalance: 0n,
    postedCollateral: 0n,
    allCollaterals: collateralOptions.map(() => 0n),
    debt: 0n,
    credit: 0n,
    pendingFee: 0n,
    loanToRouterAllowance: 0n,
    noteToRouterAllowance: 0n,
    collateralToMidnightAllowance: 0n,
    loanToMidnightAllowance: 0n,
    ratifierAuthorized: false,
    hookAuthorized: false,
    mintAllowance: [0n, 0],
  }

  if (account) {
    const [
      loanBalance,
      noteBalance,
      collateralBalance,
      userAllCollaterals,
      userDebt,
      userPosView,
      loanToRouterAllowance,
      noteToRouterAllowance,
      collateralToMidnightAllowance,
      loanToMidnightAllowance,
      ratifierAuthorized,
      hookAuthorized,
      mintAllowance,
    ] = await Promise.all([
      publicClient.readContract({
        address: loanTokenAddr,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
        ...at,
      }),
      publicClient.readContract({
        address: selectedCollateral.token.address,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
        ...at,
      }),
      Promise.all(
        collateralOptions.map((opt) =>
          publicClient.readContract({
            address: CONTRACTS.midnight,
            abi: midnightAbi,
            functionName: 'collateral',
            args: [marketId, account, BigInt(opt.index)],
            ...at,
          }),
        ),
      ),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'debt',
        args: [marketId, account],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'updatePositionView',
        args: [market, marketId, account],
        ...at,
      }),
      publicClient.readContract({
        address: loanTokenAddr,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, CONTRACTS.router],
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, CONTRACTS.router],
        ...at,
      }),
      publicClient.readContract({
        address: selectedCollateral.token.address,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, CONTRACTS.midnight],
        ...at,
      }),
      publicClient.readContract({
        address: loanTokenAddr,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, CONTRACTS.midnight],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'isAuthorized',
        args: [account, CONTRACTS.ratifier],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'isAuthorized',
        args: [account, hookAddress],
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'borrowAllowances',
        args: [account, hookAddress],
        ...at,
      }),
    ])

    user = {
      loanBalance,
      noteBalance,
      collateralBalance,
      postedCollateral: userAllCollaterals[selectedIdx] ?? 0n,
      allCollaterals: userAllCollaterals,
      debt: userDebt,
      credit: userPosView[0],
      pendingFee: userPosView[1],
      loanToRouterAllowance,
      noteToRouterAllowance,
      collateralToMidnightAllowance,
      loanToMidnightAllowance,
      ratifierAuthorized,
      hookAuthorized,
      mintAllowance,
    }
  }

  registerKnownDeskAddress(hookAddress)
  registerKnownNoteAddress(noteAddress)
  registerKnownMarketId(marketId)

  return {
    hookAddress,
    maker,
    noteAddress,
    marketId,
    market: market as MidnightMarket,
    loanToken,
    noteToken,
    collateralToken: selectedCollateral.token,
    collateralOptions,
    selectedCollateralIndex: selectedIdx,
    oracle: selectedCollateral.oracle,
    oraclePrice: selectedCollateral.oraclePrice,
    lltv: selectedCollateral.lltv,
    order,
    curve: curveCfg.curve,
    curveData: curveCfg.data,
    yieldSpaceParams,
    curveName: isYieldSpace ? 'YieldSpace' : 'Custom curve',
    strategyHash,
    riskConfig: riskCfg,
    desk: {
      rate: Number(rateRes) / 1e16,
      feeBps,
      maturity: maturityNum,
      cutoffAt,
      active,
      registered,
      configured,
      isCutoff,
      isMatured,
      open: active && registered && !isCutoff && !isMatured,
      canonicalNote,
    },
    budgets: {
      cashBudget: aquaBalances[0],
      noteBudget: aquaBalances[1],
      makerWalletCash,
      makerWalletNotes,
      makerWalletCollateral,
    },
    makerPosition: {
      debt: makerDebt,
      credit: makerPosView[0],
      pendingFee: makerPosView[1],
      postedCollateral: makerAllCollaterals[selectedIdx] ?? 0n,
      allCollaterals: makerAllCollaterals,
      allowances: {
        hookAuthorized: makerHookAuth,
        ratifierAuthorized: makerRatifierAuth,
        aquaLoanAllowance,
        aquaNoteAllowance,
        hookLoanAllowance,
        hookNoteAllowance,
        hookCollateralAllowance,
      },
    },
    noteState: {
      totalSupply,
      totalAssets: rawTotalAssets,
      credit: notePosView[0],
      pendingFee: notePosView[1],
      payout,
      midnightLoanBalance,
      midnightWithdrawable,
      tickSpacing,
    },
    user,
    timestamp: block.timestamp,
    blockNumber: block.number,
    loadedAt: Date.now(),
  }
}

export async function quoteDeskSwap(
  snapshot: DeskSnapshot,
  account: Address,
  mode: TradeMode,
  amount: bigint,
  slippageBps: number,
): Promise<DeskQuote> {
  if (isAddressEqual(account, snapshot.order.maker)) {
    throw new Error('This wallet operates the desk. Use a separate wallet to trade with it.')
  }
  if (!snapshot.desk.active || !snapshot.desk.registered) {
    throw new Error('This maker desk is currently paused or unregistered on Aqua.')
  }
  if (snapshot.timestamp >= BigInt(snapshot.desk.cutoffAt)) {
    throw new Error('Trading closes one day before maturity. This market is closed.')
  }
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 1000) {
    throw new Error('Slippage must be between 0 and 1,000 basis points.')
  }
  if (amount <= 0n) {
    throw new Error('Enter an amount greater than zero.')
  }

  const exactIn = mode !== 'borrow'
  const tokenIn = mode === 'lend' ? snapshot.loanToken.address : snapshot.noteAddress
  const tokenOut = mode === 'lend' ? snapshot.noteAddress : snapshot.loanToken.address
  const deadline = snapshot.timestamp + BigInt(DEADLINE_SECONDS)
  const openThreshold = exactIn ? 0n : MAX_UINT256

  const [amountIn, amountOut] = await publicClient.readContract({
    address: CONTRACTS.router,
    abi: routerAbi,
    functionName: 'quote',
    account,
    args: [snapshot.order, tokenIn, tokenOut, amount, buildTakerTraits(exactIn, openThreshold, deadline)],
    blockNumber: snapshot.blockNumber,
  })

  const bps = BigInt(slippageBps)
  const minimumOutput = exactIn ? (amountOut * (BPS - bps)) / BPS : amountOut
  const maximumInput = exactIn ? amountIn : (amountIn * (BPS + bps) + BPS - 1n) / BPS
  const shortfall =
    mode === 'borrow' && maximumInput > snapshot.user.noteBalance
      ? maximumInput - snapshot.user.noteBalance
      : 0n
  const borrowUnits =
    shortfall > 0n
      ? await publicClient.readContract({
          address: snapshot.noteAddress,
          abi: noteAbi,
          functionName: 'previewMintUnits',
          args: [shortfall],
          blockNumber: snapshot.blockNumber,
        })
      : 0n

  if (borrowUnits > MAX_UINT128) {
    throw new Error('This mint exceeds the protocol unit limit.')
  }

  const newDebt = borrowUnits > snapshot.user.credit ? borrowUnits - snapshot.user.credit : 0n
  const capacity =
    (((snapshot.user.postedCollateral * snapshot.oraclePrice) / ORACLE_PRICE_SCALE) *
      snapshot.lltv) /
    WAD

  return {
    amountIn,
    amountOut,
    minimumOutput,
    maximumInput,
    borrowUnits,
    projectedDebt: snapshot.user.debt + newDebt,
    capacity,
    deadline,
    createdAt: Date.now(),
  }
}

/** Simple annualized yield implied by the quoted price and current per-share backing. */
export function executionApr(snapshot: DeskSnapshot, quote: DeskQuote, mode: TradeMode): string {
  const cash = mode === 'lend' ? quote.amountIn : quote.amountOut
  const shares = mode === 'lend' ? quote.amountOut : quote.amountIn
  const remaining = BigInt(snapshot.desk.maturity) - snapshot.timestamp
  if (cash <= 0n || remaining <= 0n || snapshot.noteState.payout <= 0n) return '—'
  const claim = shares * snapshot.noteState.payout / WAD
  const bps = (claim - cash) * 10_000n * 31_536_000n / (cash * remaining)
  return `${(Number(bps) / 100).toFixed(2)}%`
}

export function validateDeskTrade(
  snapshot: DeskSnapshot,
  quote: DeskQuote,
  mode: TradeMode,
  collateralAmount: bigint,
): string | null {
  if (mode === 'lend' && snapshot.user.loanBalance < quote.maximumInput) {
    return `Insufficient ${snapshot.loanToken.symbol} balance.`
  }
  if (mode === 'sell' && snapshot.user.noteBalance < quote.maximumInput) {
    return 'You can only sell notes you already hold.'
  }
  if (mode === 'borrow') {
    if (snapshot.user.collateralBalance < collateralAmount) {
      return `Insufficient ${snapshot.collateralToken.symbol} balance.`
    }
    if (snapshot.user.postedCollateral + collateralAmount > MAX_UINT128) {
      return 'Collateral exceeds the protocol limit.'
    }
    if (snapshot.oraclePrice <= 0n) {
      return 'The collateral oracle is unavailable.'
    }
    const capacity =
      ((((snapshot.user.postedCollateral + collateralAmount) * snapshot.oraclePrice) /
        ORACLE_PRICE_SCALE) *
        snapshot.lltv) /
      WAD
    if (quote.projectedDebt * BPS > capacity * 9000n) {
      return `Add more ${snapshot.collateralToken.symbol} or borrow less. Keep at least 10% collateral headroom.`
    }
  }
  return null
}

export async function loadNoteRedemptionState(
  noteAddress: Address,
  account?: Address,
): Promise<NotePositionState> {
  const block = await publicClient.getBlock()
  const at = { blockNumber: block.number }

  const [market, marketId, maturity, loanAddr, totalSupply, rawTotalAssets, rawPayout, canonical] =
    await Promise.all([
      publicClient.readContract({ address: noteAddress, abi: noteAbi, functionName: 'market', ...at }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'marketId',
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'maturity',
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'loanToken',
        ...at,
      }),
      publicClient.readContract({
        address: noteAddress,
        abi: noteAbi,
        functionName: 'totalSupply',
        ...at,
      }),
      publicClient
        .readContract({ address: noteAddress, abi: noteAbi, functionName: 'totalAssets', ...at })
        .catch(() => 0n),
      publicClient
        .readContract({ address: noteAddress, abi: noteAbi, functionName: 'payoutPerShare', ...at })
        .catch(() => 0n),
      publicClient.readContract({
        address: CONTRACTS.factory,
        abi: noteFactoryAbi,
        functionName: 'isMoongladeNote',
        args: [noteAddress],
        ...at,
      }),
    ])

  const [loanToken, noteToken, collaterals, notePosView, midnightLoanBalance, midnightWithdrawable] =
    await Promise.all([
      readTokenMeta(loanAddr),
      readTokenMeta(noteAddress),
      readCollateralOptions(market as MidnightMarket, block.number),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'updatePositionView',
        args: [market, marketId, noteAddress],
        ...at,
      }),
      publicClient.readContract({
        address: loanAddr,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [CONTRACTS.midnight],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'withdrawable',
        args: [marketId],
        ...at,
      }),
    ])

  const maturityNum = Number(maturity)
  const cutoffAt = maturityNum - MATURITY_BUFFER_SECONDS
  const nowSec = Number(block.timestamp)
  const isMatured = nowSec >= maturityNum
  const isCutoff = nowSec >= cutoffAt && !isMatured
  const payoutPerShare = totalSupply === 0n ? WAD : rawPayout

  let user: NotePositionState['user'] = {
    noteBalance: 0n,
    loanBalance: 0n,
    loanToMidnightAllowance: 0n,
    debt: 0n,
    credit: 0n,
    pendingFee: 0n,
    postedCollaterals: collaterals.map(() => 0n),
    isHealthy: true,
    estimatedRedeemAssets: 0n,
    redeemSimulatable: false,
    redeemSimulatedAssets: null,
    redeemSimError: null,
  }

  if (account) {
    const [
      noteBalance,
      loanBalance,
      loanToMidnightAllowance,
      debt,
      posView,
      postedCollaterals,
      isHealthy,
    ] = await Promise.all([
      publicClient.readContract({
        address: noteAddress,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
        ...at,
      }),
      publicClient.readContract({
        address: loanAddr,
        abi: erc20Abi,
        functionName: 'balanceOf',
        args: [account],
        ...at,
      }),
      publicClient.readContract({
        address: loanAddr,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [account, CONTRACTS.midnight],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'debt',
        args: [marketId, account],
        ...at,
      }),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'updatePositionView',
        args: [market, marketId, account],
        ...at,
      }),
      Promise.all(
        collaterals.map((c) =>
          publicClient.readContract({
            address: CONTRACTS.midnight,
            abi: midnightAbi,
            functionName: 'collateral',
            args: [marketId, account, BigInt(c.index)],
            ...at,
          }),
        ),
      ),
      publicClient.readContract({
        address: CONTRACTS.midnight,
        abi: midnightAbi,
        functionName: 'isHealthy',
        args: [market, marketId, account],
        ...at,
      }),
    ])

    const estimatedRedeemAssets =
      totalSupply > 0n && noteBalance > 0n ? (noteBalance * notePosView[0]) / totalSupply : 0n

    let redeemSimulatable = false
    let redeemSimulatedAssets: bigint | null = null
    let redeemSimError: string | null = null

    if (isMatured && noteBalance > 0n) {
      try {
        const sim = await publicClient.simulateContract({
          address: noteAddress,
          abi: noteAbi,
          functionName: 'redeem',
          args: [noteBalance, account],
          account,
          blockNumber: block.number,
        })
        redeemSimulatable = true
        redeemSimulatedAssets = sim.result
      } catch (err) {
        redeemSimulatable = false
        redeemSimError = err instanceof Error ? err.message : 'Redemption simulation reverted.'
      }
    }

    user = {
      noteBalance,
      loanBalance,
      loanToMidnightAllowance,
      debt,
      credit: posView[0],
      pendingFee: posView[1],
      postedCollaterals,
      isHealthy,
      estimatedRedeemAssets,
      redeemSimulatable,
      redeemSimulatedAssets,
      redeemSimError,
    }
  }

  registerKnownNoteAddress(noteAddress)

  return {
    noteAddress,
    canonical,
    marketId,
    market: market as MidnightMarket,
    maturity: maturityNum,
    cutoffAt,
    isCutoff,
    isMatured,
    loanToken,
    noteToken,
    collaterals,
    totalSupply,
    totalAssets: rawTotalAssets,
    payoutPerShare,
    noteCredit: notePosView[0],
    notePendingFee: notePosView[1],
    midnightLoanBalance,
    midnightWithdrawable,
    timestamp: block.timestamp,
    blockNumber: block.number,
    loadedAt: Date.now(),
    user,
  }
}

export function aggregateMakerExposure(desks: DeskSnapshot[]): SharedMakerExposure[] {
  const grouped = new Map<string, SharedMakerExposure>()

  for (const desk of desks) {
    const key = `${desk.maker.toLowerCase()}:${desk.marketId.toLowerCase()}`
    const existing = grouped.get(key)
    if (existing) {
      existing.desks.push(desk)
      continue
    }

    const capacity =
      (((desk.makerPosition.postedCollateral * desk.oraclePrice) / ORACLE_PRICE_SCALE) *
        desk.lltv) /
      WAD

    grouped.set(key, {
      key,
      maker: desk.maker,
      marketId: desk.marketId,
      marketLabel: `${desk.loanToken.symbol} / ${desk.collateralToken.symbol}`,
      loanToken: desk.loanToken,
      collateralToken: desk.collateralToken,
      lltv: desk.lltv,
      oraclePrice: desk.oraclePrice,
      debt: desk.makerPosition.debt,
      credit: desk.makerPosition.credit,
      pendingFee: desk.makerPosition.pendingFee,
      postedCollateral: desk.makerPosition.postedCollateral,
      capacity,
      walletCash: desk.budgets.makerWalletCash,
      walletNotes: desk.budgets.makerWalletNotes,
      walletCollateral: desk.budgets.makerWalletCollateral,
      desks: [desk],
    })
  }

  return Array.from(grouped.values())
}

export async function discoverAllDesks() {
  const history = await scanDeskHistory()
  for (const note of history.notes) registerKnownNoteAddress(note)
  const uniqueHooks = [...new Set([
    ...getKnownDeskAddresses(), ...history.events.flatMap(event => event.hook ? [event.hook] : [])
  ].map(address => address.toLowerCase() as Address))]
  const block = await publicClient.getBlock({ blockNumber: BigInt(history.tip) })
  const results = await Promise.allSettled(uniqueHooks.map((addr) => loadDeskSnapshot(addr, undefined, block)))
  const desks: DeskSnapshot[] = []
  const failed: Array<{ hookAddress: Address; reason: string }> = []

  results.forEach((res, idx) => {
    const hookAddress = uniqueHooks[idx]
    if (res.status === 'fulfilled') {
      desks.push(res.value)
    } else {
      failed.push({
        hookAddress,
        reason: res.reason instanceof Error ? res.reason.message : 'Unable to load desk state.',
      })
    }
  })

  return { desks, failed, history }
}

export async function buildAquaShipCalldata(desk: DeskSnapshot) {
  return encodeSwapOrder(desk.order)
}
