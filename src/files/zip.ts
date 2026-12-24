/**
 * A small ZIP writer and reader. Files are stored as they are, not squeezed,
 * because audio barely shrinks and this keeps it fast. It means a .musicpal
 * file can be renamed to .zip and opened by any computer, with or without MusicPal.
 */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const CHUNK = 4 * 1024 * 1024
const LIMIT = 0xffffffff

/** A fingerprint of the contents. If one byte changes, so does this. Reads a piece at a time to stay light on memory. */
export async function crc32(b: Blob, onBytes?: (n: number) => void): Promise<number> {
  let c = LIMIT
  for (let at = 0; at < b.size; at += CHUNK) {
    const d = new Uint8Array(await b.slice(at, at + CHUNK).arrayBuffer())
    for (let i = 0; i < d.length; i++) c = TABLE[(c ^ d[i]) & 255] ^ (c >>> 8)
    onBytes?.(d.length)
  }
  return (c ^ LIMIT) >>> 0
}

const SIGN = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 }

/** `n` numbers of 2 or 4 bytes, the way ZIP wants them. */
function bytes(...parts: [size: 2 | 4, value: number][]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((a, [s]) => a + s, 0))
  const v = new DataView(out.buffer)
  let at = 0
  for (const [size, value] of parts) {
    if (size === 2) v.setUint16(at, value, true)
    else v.setUint32(at, value, true)
    at += size
  }
  return out
}

export interface ZipInput {
  name: string
  data: Blob
}

export async function zip(files: ZipInput[], onBytes?: (n: number) => void): Promise<Blob> {
  const now = new Date()
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const body: BlobPart[] = []
  const index: BlobPart[] = []
  let at = 0
  let indexSize = 0
  for (const f of files) {
    const name = new TextEncoder().encode(f.name)
    const crc = await crc32(f.data, onBytes)
    // Version 2.0, UTF-8 names, stored.
    const shared: [2 | 4, number][] = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, date], [4, crc], [4, f.data.size], [4, f.data.size], [2, name.length], [2, 0]]
    const head = bytes([4, SIGN.local], ...shared)
    const entry = bytes([4, SIGN.central], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, at])
    body.push(head, name, f.data)
    index.push(entry, name)
    at += head.length + name.length + f.data.size
    indexSize += entry.length + name.length
    if (at + indexSize > LIMIT || files.length > 0xffff) throw new Error('This is over 4 GB, which is too big for one file.')
  }
  const end = bytes([4, SIGN.end], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, indexSize], [4, at], [2, 0])
  return new Blob([...body, ...index, end], { type: 'application/octet-stream' })
}

export interface ZipEntry {
  data: Blob
  crc: number
}

/** Lists what's inside without reading it all into memory. Throws if the file is cut short or isn't ours. */
export async function unzip(file: Blob): Promise<Map<string, ZipEntry>> {
  const broken = () => new Error('This file is damaged or incomplete.')
  const view = async (from: number, to: number) => {
    if (from < 0 || to > file.size) throw broken()
    return new DataView(await file.slice(from, to).arrayBuffer())
  }
  const tail = Math.max(0, file.size - 22 - 0xffff)
  const t = await view(tail, file.size)
  let e = t.byteLength - 22
  while (e >= 0 && t.getUint32(e, true) !== SIGN.end) e--
  if (e < 0) throw broken()
  const count = t.getUint16(e + 10, true)
  const start = t.getUint32(e + 16, true)
  const d = await view(start, start + t.getUint32(e + 12, true))
  const out = new Map<string, ZipEntry>()
  let p = 0
  for (let i = 0; i < count; i++) {
    if (p + 46 > d.byteLength || d.getUint32(p, true) !== SIGN.central) throw broken()
    if (d.getUint16(p + 10, true) !== 0) throw new Error('This file was changed by another app. Use the original.')
    const crc = d.getUint32(p + 16, true)
    const size = d.getUint32(p + 24, true)
    const nameSize = d.getUint16(p + 28, true)
    const at = d.getUint32(p + 42, true)
    if (p + 46 + nameSize > d.byteLength) throw broken()
    const name = new TextDecoder().decode(new Uint8Array(d.buffer, p + 46, nameSize))
    const head = await view(at, at + 30)
    if (head.getUint32(0, true) !== SIGN.local) throw broken()
    const from = at + 30 + head.getUint16(26, true) + head.getUint16(28, true)
    if (from + size > start) throw broken()
    out.set(name, { data: file.slice(from, from + size), crc })
    p += 46 + nameSize + d.getUint16(p + 30, true) + d.getUint16(p + 32, true)
  }
  return out
}
