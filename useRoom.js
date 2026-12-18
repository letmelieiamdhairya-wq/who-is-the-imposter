// Room connection + host-authoritative sync.
// The host applies every action and broadcasts full state. If the host vanishes,
// the next connected player in join order takes over automatically.
import { useCallback, useEffect, useRef, useState } from 'react'
import { openRoom } from './net.js'
import { initState, reduce } from './game.js'

const HOST_TIMEOUT = 10000

export function useRoom(me) {
  const [state, setState] = useState(null)
  const [status, setStatus] = useState('idle') // idle | connecting | in | notfound | error
  const conn = useRef(null)
  const sRef = useRef(null)
  const meRef = useRef(me)
  const seen = useRef(new Map())
  const hostSeen = useRef(0)
  const lastSent = useRef(0)
  const lastPing = useRef(0)
  const timers = useRef([])
  meRef.current = me

  const apply = (s) => { sRef.current = s; setState(s) }
  const send = (m) => conn.current?.send({ ...m, from: meRef.current.id })
  const amHost = () => sRef.current?.hostId === meRef.current.id

  const commit = useCallback((next) => {
    if (!next) return
    next.v = (sRef.current?.v || 0) + 1
    apply(next)
    lastSent.current = Date.now()
    send({ t: 'state', s: next })
  }, [])

  const onMsg = useCallback((m) => {
    const now = Date.now()
    if (m.from) seen.current.set(m.from, now)
    const cur = sRef.current
    if (m.t === 'state') {
      const s = m.s
      if (cur && amHost() && s.hostId !== meRef.current.id) {
        // Two hosts after a hiccup: the earlier-joined one wins.
        const order = cur.players.map((p) => p.id)
        const theirs = order.indexOf(s.hostId)
        if (theirs === -1 || theirs > order.indexOf(meRef.current.id)) { commit(structuredClone(cur)); return }
      }
      hostSeen.current = now
      if (!cur || s.v >= cur.v || s.hostId !== cur.hostId) { apply(s); setStatus('in') }
      return
    }
    if (m.t === 'bye' && cur && m.from === cur.hostId) { hostSeen.current = 0; return }
    if (!cur || !amHost()) return
    if (m.t === 'hello') {
      const n = reduce(cur, { type: 'join', id: m.from, name: m.name, seed: m.seed }, cur.hostId)
      n ? commit(n) : send({ t: 'state', s: cur })
    } else if (m.t === 'act') commit(reduce(cur, m.a, m.from))
    else if (m.t === 'bye') commit(reduce(cur, { type: 'leave', id: m.from }, cur.hostId))
  }, [commit])

  const cleanup = () => {
    timers.current.forEach(clearInterval)
    timers.current = []
    conn.current?.close()
    conn.current = null
    seen.current = new Map()
    apply(null)
  }

  const loop = () => {
    const s = sRef.current
    const me = meRef.current
    if (!s) return
    const now = Date.now()
    if (s.hostId === me.id) {
      let cur = s
      const away = [], back = [], drop = []
      for (const p of cur.players) {
        if (p.id === me.id) continue
        const gap = now - (seen.current.get(p.id) || 0)
        if (!p.away && gap > HOST_TIMEOUT) away.push(p.id)
        else if (p.away && gap < 5000) back.push(p.id)
        if (gap > 25000 && !['reveal', 'clues', 'vote', 'guess', 'result'].includes(cur.phase)) drop.push(p.id)
      }
      if (away.length || back.length || drop.length) {
        const n = reduce(cur, { type: 'presence', away, back, drop }, me.id, now)
        if (n) { commit(n); cur = sRef.current }
      }
      if (cur.deadline && now >= cur.deadline) {
        const n = reduce(cur, { type: 'tick' }, me.id, now)
        if (n) { commit(n); cur = sRef.current }
      }
      if (now - lastSent.current > 3000) { lastSent.current = now; send({ t: 'state', s: cur }) }
    } else {
      if (now - lastPing.current > 3000) { lastPing.current = now; send({ t: 'ping' }) }
      if (now - hostSeen.current > HOST_TIMEOUT) {
        const cand = s.players.find((p) => p.id !== s.hostId && !p.away &&
          (p.id === me.id || now - (seen.current.get(p.id) || 0) < HOST_TIMEOUT))
        if (cand?.id === me.id) {
          s.players.forEach((p) => seen.current.set(p.id, now))
          commit(reduce(s, { type: 'migrate', id: me.id }, me.id, now))
        }
      }
    }
  }

  const connect = useCallback(async (code, create) => {
    cleanup()
    setStatus('connecting')
    const c = openRoom(code, (m) => onMsg(m))
    conn.current = c
    try { await c.ready } catch { setStatus('error'); return }
    const me = meRef.current
    if (create) {
      commit(initState(code, me))
      setStatus('in')
    } else {
      const started = Date.now()
      const hello = () => send({ t: 'hello', name: me.name, seed: me.seed })
      hello()
      const iv = setInterval(() => {
        if (sRef.current) return clearInterval(iv)
        if (Date.now() - started > 14000) { clearInterval(iv); setStatus('notfound'); return }
        hello()
      }, 1500)
      timers.current.push(iv)
    }
    timers.current.push(setInterval(loop, 1000))
  }, [onMsg, commit])

  const dispatch = useCallback((a) => {
    const cur = sRef.current
    if (!cur) return
    if (amHost()) commit(reduce(cur, a, meRef.current.id))
    else send({ t: 'act', a })
  }, [commit])

  const leave = useCallback(() => { send({ t: 'bye' }); cleanup(); setStatus('idle') }, [])

  useEffect(() => {
    const bye = () => send({ t: 'bye' })
    window.addEventListener('pagehide', bye)
    return () => { window.removeEventListener('pagehide', bye); cleanup() }
  }, [])

  return { state, status, connect, dispatch, leave, setStatus }
}
