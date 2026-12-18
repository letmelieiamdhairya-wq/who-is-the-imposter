// Transport: Supabase Realtime broadcast in production, BroadcastChannel (same-browser tabs) locally.
import { createClient } from '@supabase/supabase-js'

const URL = import.meta.env.VITE_SUPABASE_URL
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isLocal = !URL || !KEY
let sb

export function openRoom(code, onMsg) {
  if (isLocal) {
    const bc = new BroadcastChannel('imposter-' + code)
    bc.onmessage = (e) => onMsg(e.data)
    return { ready: Promise.resolve(), send: (m) => bc.postMessage(m), close: () => bc.close() }
  }
  sb ||= createClient(URL, KEY, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 } } })
  const ch = sb.channel('imposter-' + code, { config: { broadcast: { self: false } } })
  ch.on('broadcast', { event: 'm' }, ({ payload }) => onMsg(payload))
  const ready = new Promise((resolve, reject) => {
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') resolve()
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(new Error(status))
    })
  })
  return {
    ready,
    send: (m) => ch.send({ type: 'broadcast', event: 'm', payload: m }),
    close: () => sb.removeChannel(ch),
  }
}
