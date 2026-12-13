import type { RealtimeChannel } from '@supabase/supabase-js'
import { DEVICE_ID, MAX_POINTS } from '../product'
import { db, isDemoMode } from './supabase'

export type Reading = { value: number; created_at: string }
export type Status = 'disconnected' | 'connecting' | 'connected' | 'error'
export type PowerUpdate = { success: boolean; localOnly: boolean }

type ConnectOptions = {
  onInit: (rows: Reading[]) => void
  onReading: (row: Reading) => void
  onStatus: (status: Status) => void
}

let activeChannel: RealtimeChannel | null = null
let liveChannel: RealtimeChannel | null = null

/* upload.py가 DB를 거치지 않고 바로 방송하는 실시간 기울기 (upload.py의 LIVE_TOPIC과 같은 이름) */
const LIVE_TOPIC = `lamp-tilt-${DEVICE_ID}`
const LIVE_EVENT = 'tilt'
/** 이 시간 안에 실시간 값이 왔으면 1초마다 쌓이는 DB 기록은 화면에 쓰지 않는다 (늦게 온 옛 값이 끼지 않게) */
const LIVE_FRESH_MS = 2000

function createDemoReading(): Reading {
  return {
    value: 2048,
    created_at: new Date().toISOString(),
  }
}

function isReading(value: unknown): value is Reading {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    typeof candidate.value === 'number' &&
    Number.isFinite(candidate.value) &&
    typeof candidate.created_at === 'string' &&
    Number.isFinite(Date.parse(candidate.created_at))
  )
}

export async function connectSensor({
  onInit,
  onReading,
  onStatus,
}: ConnectOptions): Promise<void> {
  onStatus('connecting')

  if (isDemoMode || db === null) {
    onInit([])
    onReading(createDemoReading())
    onStatus('connected')
    return
  }

  let readingTable: 'sensor_readings' | 'readings' = 'sensor_readings'
  try {
    let { data, error } = await db
      .from('sensor_readings')
      .select('value, created_at')
      .eq('device_id', DEVICE_ID)
      .order('created_at', { ascending: false })
      .limit(MAX_POINTS)

    if (error?.code === 'PGRST205') {
      readingTable = 'readings'
      const legacyResult = await db
        .from(readingTable)
        .select('value, created_at')
        .order('created_at', { ascending: false })
        .limit(MAX_POINTS)
      data = legacyResult.data
      error = legacyResult.error
      if (!error) {
        console.info(
          'sensor_readings 테이블이 없어 기존 readings 테이블을 사용합니다.',
        )
      }
    }
    if (error) throw error
    onInit((data ?? []).reverse())

    let lastLiveAt = 0
    let lastLiveStamp = 0
    liveChannel = db
      .channel(LIVE_TOPIC)
      .on('broadcast', { event: LIVE_EVENT }, ({ payload }) => {
        const value = Number(payload?.value)
        const stamp = Number(payload?.t)
        if (!Number.isFinite(value)) return
        // 여러 요청을 겹쳐 보내므로 순서가 뒤바뀌어 온 옛 값은 버린다.
        if (Number.isFinite(stamp)) {
          if (stamp <= lastLiveStamp) return
          lastLiveStamp = stamp
        }
        lastLiveAt = Date.now()
        onReading({ value, created_at: new Date(Number.isFinite(stamp) ? stamp : Date.now()).toISOString() })
      })
      .subscribe()

    activeChannel = db
      .channel(`sensor-readings-${DEVICE_ID}`)
      .on(
        'postgres_changes',
        readingTable === 'sensor_readings'
          ? {
          event: 'INSERT',
          schema: 'public',
          table: readingTable,
          filter: `device_id=eq.${DEVICE_ID}`,
            }
          : {
              event: 'INSERT',
              schema: 'public',
              table: readingTable,
            },
        (payload) => {
          if (isReading(payload.new)) {
            if (Date.now() - lastLiveAt < LIVE_FRESH_MS) return
            onReading({
              value: payload.new.value,
              created_at: payload.new.created_at,
            })
          } else {
            console.error('센서 데이터 형식이 올바르지 않습니다.', payload.new)
          }
        },
      )
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') onStatus('connected')
        if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          console.error(`Supabase Realtime 연결 실패: ${state}`)
          onStatus('error')
        }
      })
  } catch (error) {
    onStatus('error')
    throw error
  }
}

export async function disconnectSensor(): Promise<void> {
  if (liveChannel !== null && db !== null) {
    const channel = liveChannel
    liveChannel = null
    await db.removeChannel(channel)
  }
  if (activeChannel !== null && db !== null) {
    const channel = activeChannel
    activeChannel = null
    await db.removeChannel(channel)
  }
}

export async function setLedPower(on: boolean): Promise<PowerUpdate> {
  if (isDemoMode || db === null) return { success: true, localOnly: true }

  const { error } = await db.from('device_state').upsert(
    {
      device_id: DEVICE_ID,
      led_on: on,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'device_id' },
  )

  if (error) {
    if (error.code === 'PGRST205') {
      console.warn('device_state 테이블이 없어 전원 상태는 이 화면에서만 변경됩니다.')
      return { success: true, localOnly: true }
    }
    console.error('device_state 전원 값을 저장하지 못했습니다.', error)
    return { success: false, localOnly: false }
  }
  return { success: true, localOnly: false }
}

export async function loadPower(): Promise<{ on: boolean; localOnly: boolean }> {
  if (isDemoMode || db === null) return { on: false, localOnly: true }

  const { data, error } = await db
    .from('device_state')
    .select('led_on')
    .eq('device_id', DEVICE_ID)
    .maybeSingle()

  if (error) {
    if (error.code === 'PGRST205') {
      console.warn('device_state 테이블이 없어 전원 상태는 이 화면에서만 변경됩니다.')
      return { on: true, localOnly: true }
    }
    console.error('device_state 전원 값을 불러오지 못했습니다.', error)
    return { on: false, localOnly: false }
  }
  return { on: data?.led_on ?? false, localOnly: false }
}
