import {
  concatHex,
  encodeAbiParameters,
  formatUnits,
  keccak256,
  parseUnits,
  sliceHex,
  toHex,
  type Address,
  type Hex,
} from 'viem'

export interface YieldSpaceParams {
  /** Positive WAD-scaled sensitivity (uint64) */
  sensitivity: bigint
  /** Annual rate floor scaled by WAD (uint64) */
  rateFloor: bigint
  /** Maker swap fee in basis points, strictly < 10,000 (uint16) */
  feeBps: number
}

export interface SwapOrder {
  maker: Address
  traits: bigint
  data: Hex
}

const UINT64_MAX = (1n << 64n) - 1n

/** Encode YieldSpaceCurveConfig (uint64 sensitivity || uint64 rateFloor || uint16 feeBps) = 18 bytes */
export function encodeYieldSpaceParams(params: YieldSpaceParams): Hex {
  if (params.sensitivity <= 0n || params.sensitivity > UINT64_MAX) {
    throw new Error('Sensitivity must be a positive value fitting in 64 bits.')
  }
  if (params.rateFloor < 0n || params.rateFloor > UINT64_MAX) {
    throw new Error('Rate floor must be non-negative and fit in 64 bits.')
  }
  if (!Number.isInteger(params.feeBps) || params.feeBps < 0 || params.feeBps >= 10_000) {
    throw new Error('Fee basis points must be an integer between 0 and 9,999.')
  }
  return concatHex([
    toHex(params.sensitivity, { size: 8 }),
    toHex(params.rateFloor, { size: 8 }),
    toHex(params.feeBps, { size: 2 }),
  ])
}

/** Decode 18-byte YieldSpaceCurveConfig payload; returns null for custom curve formats */
export function decodeYieldSpaceParams(data: Hex): YieldSpaceParams | null {
  if (data.length !== 38) return null
  const sensitivity = BigInt(sliceHex(data, 0, 8))
  const rateFloor = BigInt(sliceHex(data, 8, 16))
  const feeBps = Number(BigInt(sliceHex(data, 16, 18)))
  if (sensitivity === 0n || feeBps >= 10_000) return null
  return { sensitivity, rateFloor, feeBps }
}

export function encodeSwapOrder(order: SwapOrder): Hex {
  return encodeAbiParameters(
    [
      {
        type: 'tuple',
        components: [
          { name: 'maker', type: 'address' },
          { name: 'traits', type: 'uint256' },
          { name: 'data', type: 'bytes' },
        ],
      },
    ],
    [order],
  )
}

export function computeOrderHash(order: SwapOrder): Hex {
  return keccak256(encodeSwapOrder(order))
}

export function parseAmount(value: string, decimals: number): bigint {
  const trimmed = value.trim()
  if (!trimmed) return 0n
  if (!new RegExp(`^(?:\\d+)(?:\\.\\d{0,${decimals}})?$`).test(trimmed)) {
    throw new Error(`Enter a valid amount with at most ${decimals} decimal places.`)
  }
  return parseUnits(trimmed, decimals)
}

export function formatTokenAmount(
  value: bigint | undefined,
  decimals: number,
  maximumFractionDigits = 4,
): string {
  if (value === undefined) return '—'
  if (value === 0n) return '0'
  const numericValue = Number(formatUnits(value, decimals))
  if (numericValue > 0 && numericValue < 0.0001) return '< 0.0001'
  return numericValue.toLocaleString('en-US', { maximumFractionDigits })
}

export function formatDateUtc(timestampSec: number): string {
  return new Date(timestampSec * 1000).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export function formatDateTimeUtc(timestampSec: number): string {
  return new Date(timestampSec * 1000).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
    timeZoneName: 'short',
  })
}

export function formatCountdown(targetSec: number, nowSec: number): string {
  const diff = Math.floor(targetSec - nowSec)
  if (diff <= 0) return '0m'
  const days = Math.floor(diff / 86_400)
  const hours = Math.floor((diff % 86_400) / 3_600)
  const minutes = Math.floor((diff % 3_600) / 60)
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${Math.max(1, minutes)}m`
}

export function shortAddress(address: string): string {
  if (address.length < 12) return address
  return `${address.slice(0, 6)}…${address.slice(-4)}`
}

export function formatTokenTotals(entries: { token: { address: Address; decimals: number; symbol: string }; amount: bigint }[]): string {
  const totals = new Map<string, typeof entries[number]>()
  for (const { token, amount } of entries) {
    const id = token.address.toLowerCase()
    totals.set(id, { token, amount: (totals.get(id)?.amount ?? 0n) + amount })
  }
  return [...totals.values()].filter(({ amount }) => amount !== 0n).map(({ token, amount }) => {
    const ambiguous = [...totals.values()].some(other => other.token.address !== token.address && other.token.symbol === token.symbol)
    return `${formatTokenAmount(amount, token.decimals)} ${token.symbol}${ambiguous ? ' (' + shortAddress(token.address) + ')' : ''}`
  }).join(' · ') || '0'
}
