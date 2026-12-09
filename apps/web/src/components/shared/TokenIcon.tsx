import type { Address } from 'viem'
import { CONTRACTS, MARKET_CHAIN_ID } from '../../lib/contracts'

const artwork = new Map([
  [`${MARKET_CHAIN_ID}:${CONTRACTS.usdc.toLowerCase()}`, 'usdc'],
  [`${MARKET_CHAIN_ID}:${CONTRACTS.weth.toLowerCase()}`, 'weth'],
  [`${MARKET_CHAIN_ID}:${CONTRACTS.note.toLowerCase()}`, 'mgnote'],
])

export function TokenIcon({address, canonicalNote = false}: {address: Address; canonicalNote?: boolean}) {
  const name = artwork.get(`${MARKET_CHAIN_ID}:${address.toLowerCase()}`) ?? (canonicalNote ? 'mgnote' : undefined)
  if (!name) return <span aria-hidden="true" className="inline-grid size-6 place-items-center rounded-full border border-hairline text-xs">◇</span>
  return <img alt="" width="24" height="24" className="inline-block size-6 shrink-0 align-middle"
    src={`/tokens/${name}-64.png`} srcSet={`/tokens/${name}-128.png 2x, /tokens/${name}-256.png 3x`}/>
}
