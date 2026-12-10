import { db, requestPersistentStorage, type FlowPattern, type VaultItem, type VaultKind } from '../../db/db'

export const KIND_INFO: Record<VaultKind, { label: string; emoji: string; hint: string }> = {
  line: { label: 'Line', emoji: '✍️', hint: 'A bar, a phrase, a hook idea — words you wrote.' },
  melody: { label: 'Melody', emoji: '🎵', hint: 'A tune you sang or hummed (audio).' },
  flow: { label: 'Flow', emoji: '🥁', hint: 'A rhythm pattern on the 16-slot grid, with optional audio.' },
  loop: { label: 'Loop', emoji: '🔁', hint: 'An audio file you made, e.g. exported from BandLab.' },
}

export interface NewVaultItem {
  kind: VaultKind
  title: string
  text?: string
  audio?: Blob
  fileName?: string
  flow?: FlowPattern
  feelings: string[]
  source?: string
}

/** Store an item exactly as given. The vault never alters what you save. */
export async function addVaultItem(item: NewVaultItem): Promise<number> {
  const id = await db.transaction('rw', db.blobs, db.vault, async () => {
    const audioId = item.audio ? ((await db.blobs.add({ blob: item.audio })) as number) : undefined
    const row: VaultItem = {
      createdAt: Date.now(),
      kind: item.kind,
      title: item.title.trim(),
      text: item.text,
      audioId,
      mimeType: item.audio?.type,
      fileName: item.fileName,
      flow: item.flow,
      feelings: normalizeFeelings(item.feelings),
      source: item.source,
    }
    return (await db.vault.add(row)) as number
  })
  requestPersistentStorage().catch(() => {})
  return id
}

/** Feeling tags are labels about an item, not its content, so you can change them. */
export async function setFeelings(id: number, feelings: string[]): Promise<void> {
  await db.vault.update(id, { feelings: normalizeFeelings(feelings) })
}

export async function deleteVaultItem(item: VaultItem): Promise<void> {
  await db.transaction('rw', db.blobs, db.vault, async () => {
    if (item.audioId) await db.blobs.delete(item.audioId)
    await db.vault.delete(item.id!)
  })
}

export function normalizeFeelings(list: string[]): string[] {
  return [...new Set(list.map((f) => f.trim().toLowerCase()).filter(Boolean))]
}

export function matchesSearch(item: VaultItem, q: string): boolean {
  const query = q.trim().toLowerCase()
  if (!query) return true
  const hay = [item.title, item.text ?? '', item.fileName ?? '', ...item.feelings].join(' ').toLowerCase()
  return query.split(/\s+/).every((word) => hay.includes(word))
}

export function emptyFlow(bars = 1): boolean[][] {
  return Array.from({ length: bars }, () => Array(16).fill(false))
}
