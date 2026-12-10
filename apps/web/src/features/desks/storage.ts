import { isAddress, type Address, type Hex } from 'viem'
import { CONTRACTS, DEFAULT_DESK_HOOK, KNOWN_MARKETS } from '../../lib/contracts'
import type { MakerWizardDraft } from './types'

const KNOWN_DESKS_KEY = 'moonglade-known-desks:v1'
const KNOWN_NOTES_KEY = 'moonglade-known-notes:v1'
const KNOWN_MARKETS_KEY = 'moonglade-known-markets:v1'
const WIZARD_DRAFTS_KEY = 'moonglade-maker-drafts:v1'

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
