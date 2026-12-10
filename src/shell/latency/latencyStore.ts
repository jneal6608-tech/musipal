import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../../db/db'
import type { Method } from './analysis'

export interface DeviceFingerprint {
  input: string
  output: string
}

export interface Calibration {
  offsetMs: number
  spreadMs: number
  hits: number
  method: Method
  measuredAt: number
  device: DeviceFingerprint | null
}

export async function getCalibration(): Promise<Calibration | null> {
  return ((await db.kv.get('latency'))?.value as Calibration | undefined) ?? null
}

export async function saveCalibration(c: Calibration): Promise<void> {
  await db.kv.put({ key: 'latency', value: c })
}

export async function clearCalibration(): Promise<void> {
  await db.kv.delete('latency')
}

/** undefined while loading, null if never calibrated. */
export function useCalibration(): Calibration | null | undefined {
  return useLiveQuery(getCalibration, [])
}

/** The latency to subtract from every timing measurement (0 if not calibrated yet). */
export async function getLatencyOffsetMs(): Promise<number> {
  return (await getCalibration())?.offsetMs ?? 0
}

/**
 * Names of the current default mic and speaker/headphone output.
 * (Chrome only reveals the names after the mic has been allowed.)
 */
export async function getDeviceFingerprint(): Promise<DeviceFingerprint | null> {
  if (!navigator.mediaDevices?.enumerateDevices) return null
  const devices = await navigator.mediaDevices.enumerateDevices()
  const pick = (kind: MediaDeviceKind) => {
    const list = devices.filter((d) => d.kind === kind)
    const d = list.find((x) => x.deviceId === 'default') ?? list[0]
    return d?.label ?? ''
  }
  const fp = { input: pick('audioinput'), output: pick('audiooutput') }
  if (!fp.input && !fp.output) return null
  return fp
}

export function looksBluetooth(label: string): boolean {
  return /bluetooth|airpods|buds|\bbt\b|wireless|headset.*hands-free/i.test(label)
}

/** Watches for headphones/speakers being plugged in or out. */
export function useDeviceStatus() {
  const cal = useCalibration()
  const [current, setCurrent] = useState<DeviceFingerprint | null>(null)

  useEffect(() => {
    let alive = true
    const refresh = () => getDeviceFingerprint().then((fp) => alive && setCurrent(fp))
    refresh()
    navigator.mediaDevices?.addEventListener('devicechange', refresh)
    return () => {
      alive = false
      navigator.mediaDevices?.removeEventListener('devicechange', refresh)
    }
  }, [])

  const changed = !!(cal && cal.device && current && (cal.device.output !== current.output || cal.device.input !== current.input))
  const bluetooth = !!current && looksBluetooth(current.output)
  return { calibration: cal, current, changed, bluetooth }
}
