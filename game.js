// Pure game rules. The host's browser runs these and broadcasts the result.
import { WORDS } from './words.js'

export const TIMES = { reveal: 12, clues: 35, vote: 45, guess: 30, result: 15 }
export const CATEGORIES = Object.keys(WORDS)
export const MAX_PLAYERS = 12
export const OPTIONS = { rounds: [3, 5, 8], clueRounds: [1, 2, 3], category: ['Mixed', ...CATEGORIES] }

const sec = (n) => n * 1000
export const norm = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '')
export const cleanName = (n) => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Anon'
const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const pick = (a) => a[Math.floor(Math.random() * a.length)]

export const speaker = (s) => s.turnOrder[s.turn % s.turnOrder.length]
export const totalTurns = (s) => s.turnOrder.length * s.settings.clueRounds
export const roundPlayers = (s) => s.players.filter((p) => s.turnOrder.includes(p.id))
const voters = (s) => roundPlayers(s).filter((p) => !p.away)
const isLiveGame = (s) => !['lobby', 'end'].includes(s.phase)

export function validateClue(text, word, isImposter) {
  const t = String(text || '').trim().replace(/\s+/g, ' ')
  if (!t) return 'Write a clue first.'
  if (t.split(' ').length > 2) return 'One or two words only.'
  if (t.length > 24) return 'Keep it short.'
  // Never check the imposter's clue against the word — the error itself would leak it.
  if (!isImposter && word && norm(t).includes(norm(word))) return "You can't say the word itself."
  return null
}
const isRight = (g, w) => { const a = norm(g), b = norm(w); return !!a && (a === b || a + 's' === b || a === b + 's' || a + 'es' === b) }

export function initState(code, host) {
  return {
    v: 0, code, hostId: host.id, phase: 'lobby',
    players: [{ id: host.id, name: cleanName(host.name), seed: host.seed, score: 0, away: false, waiting: false }],
    settings: { rounds: 5, clueRounds: 2, category: 'Mixed' },
    round: 0, category: null, word: null, imposterId: null,
    turnOrder: [], turn: 0, clues: [], votes: {}, ready: [],
    deadline: 0, result: null, used: [], notice: null,
  }
}

function startRound(s, now) {
  s.players.forEach((p) => (p.waiting = false))
  const live = s.players.filter((p) => !p.away)
  if (live.length < 3) { s.phase = 'lobby'; s.deadline = 0; s.notice = 'You need at least 3 players.'; return s }
  s.round++
  const cat = s.settings.category === 'Mixed' ? pick(CATEGORIES) : s.settings.category
  let pool = WORDS[cat].filter((w) => !s.used.includes(w))
  if (!pool.length) pool = WORDS[cat]
  s.category = cat
  s.word = pick(pool)
  s.used = [...s.used, s.word].slice(-120)
  s.imposterId = pick(live).id
  s.turnOrder = shuffle(live.map((p) => p.id))
  if (s.turnOrder[0] === s.imposterId) s.turnOrder.push(s.turnOrder.shift()) // imposter never opens
  Object.assign(s, { turn: 0, clues: [], votes: {}, ready: [], result: null, notice: null, phase: 'reveal', deadline: now + sec(TIMES.reveal) })
  return s
}

function skipAway(s) {
  while (s.turn < totalTurns(s)) {
    const id = speaker(s)
    const p = s.players.find((x) => x.id === id)
    if (p && !p.away) break
    s.clues.push({ id, text: null, r: Math.floor(s.turn / s.turnOrder.length) })
    s.turn++
  }
}
function afterTurn(s, now) {
  if (s.turn >= totalTurns(s)) { s.phase = 'vote'; s.votes = {}; s.deadline = now + sec(TIMES.vote) }
  else s.deadline = now + sec(TIMES.clues)
}
function beginClues(s, now) { s.phase = 'clues'; s.turn = 0; skipAway(s); afterTurn(s, now) }
function addClue(s, id, text, now) {
  s.clues.push({ id, text, r: Math.floor(s.turn / s.turnOrder.length) })
  s.turn++
  skipAway(s)
  afterTurn(s, now)
}

function tally(s, now) {
  const counts = {}
  Object.values(s.votes).forEach((t) => (counts[t] = (counts[t] || 0) + 1))
  const max = Math.max(0, ...Object.values(counts))
  const leaders = Object.keys(counts).filter((k) => counts[k] === max)
  const accused = max > 0 && leaders.length === 1 ? leaders[0] : null
  s.result = { accused, counts, caught: accused === s.imposterId, guess: null, guessedRight: false, deltas: {} }
  if (s.result.caught) { s.phase = 'guess'; s.deadline = now + sec(TIMES.guess) }
  else finish(s, now)
}

function finish(s, now) {
  const r = s.result, d = {}
  const add = (id, n) => (d[id] = (d[id] || 0) + n)
  if (!r.caught || r.guessedRight) add(s.imposterId, 3)
  else roundPlayers(s).filter((p) => p.id !== s.imposterId).forEach((p) => add(p.id, 2))
  Object.entries(s.votes).forEach(([v, t]) => { if (t === s.imposterId && v !== s.imposterId) add(v, 1) })
  s.players.forEach((p) => (p.score += d[p.id] || 0))
  r.deltas = d
  s.phase = 'result'
  s.deadline = now + sec(TIMES.result)
}

function nextRound(s, now) {
  if (s.round >= s.settings.rounds) { s.phase = 'end'; s.deadline = 0; return s }
  return startRound(s, now)
}

function checkProgress(s, now) {
  const P = (id) => s.players.find((p) => p.id === id)
  if (s.phase === 'reveal') {
    if (voters(s).every((p) => s.ready.includes(p.id))) beginClues(s, now)
  } else if (s.phase === 'clues') {
    const p = P(speaker(s))
    if (!p || p.away) addClue(s, speaker(s), null, now)
  } else if (s.phase === 'vote') {
    const live = voters(s)
    if (live.length && live.every((p) => s.votes[p.id])) tally(s, now)
  } else if (s.phase === 'guess') {
    const imp = P(s.imposterId)
    if (!imp || imp.away) finish(s, now)
  }
  if (isLiveGame(s) && s.players.filter((p) => !p.away).length < 2) {
    s.phase = 'lobby'; s.deadline = 0; s.notice = 'Not enough players left — back to the lobby.'
  }
  return s
}

// Returns a new state, or null if the action is invalid.
export function reduce(s0, a, by, now = Date.now()) {
  if (!s0) return null
  const s = structuredClone(s0)
  const host = by === s.hostId
  const P = (id) => s.players.find((p) => p.id === id)

  switch (a.type) {
    case 'join': {
      const p = P(a.id)
      if (p) { p.away = false; if (a.name) p.name = cleanName(a.name); return s }
      if (s.players.length >= MAX_PLAYERS) return null
      s.players.push({ id: a.id, name: cleanName(a.name), seed: a.seed || 0, score: 0, away: false, waiting: isLiveGame(s) })
      return s
    }
    case 'leave':
    case 'kick': {
      if (!host && by !== a.id) return null
      if (a.id === s.hostId && a.type === 'kick') return null
      const p = P(a.id)
      if (!p) return null
      if (!isLiveGame(s) || p.waiting || a.type === 'kick') s.players = s.players.filter((x) => x.id !== a.id)
      else p.away = true
      return checkProgress(s, now)
    }
    case 'presence': {
      if (!host) return null
      let changed = false
      for (const id of a.away || []) { const p = P(id); if (p && !p.away) { p.away = true; changed = true } }
      for (const id of a.back || []) { const p = P(id); if (p && p.away) { p.away = false; changed = true } }
      if (a.drop?.length) {
        const n = s.players.length
        s.players = s.players.filter((p) => !a.drop.includes(p.id) || p.id === s.hostId)
        changed ||= n !== s.players.length
      }
      return changed ? checkProgress(s, now) : null
    }
    case 'settings': {
      if (!host || s.phase !== 'lobby') return null
      for (const [k, v] of Object.entries(a.settings || {})) if (OPTIONS[k]?.includes(v)) s.settings[k] = v
      return s
    }
    case 'start': {
      if (!host || isLiveGame(s)) return null
      s.players.forEach((p) => (p.score = 0))
      s.round = 0
      return startRound(s, now)
    }
    case 'ready': {
      if (s.phase !== 'reveal' || !s.turnOrder.includes(by)) return null
      if (!s.ready.includes(by)) s.ready.push(by)
      return checkProgress(s, now)
    }
    case 'clue': {
      if (s.phase !== 'clues' || speaker(s) !== by) return null
      if (validateClue(a.text, s.word, by === s.imposterId)) return null
      addClue(s, by, String(a.text).trim().replace(/\s+/g, ' '), now)
      return s
    }
    case 'vote': {
      if (s.phase !== 'vote' || !s.turnOrder.includes(by) || a.target === by || !s.turnOrder.includes(a.target)) return null
      s.votes[by] = a.target
      return checkProgress(s, now)
    }
    case 'guess': {
      if (s.phase !== 'guess' || by !== s.imposterId) return null
      s.result.guess = String(a.text || '').trim().slice(0, 30)
      s.result.guessedRight = isRight(a.text, s.word)
      finish(s, now)
      return s
    }
    case 'next': {
      if (!host || s.phase !== 'result') return null
      return nextRound(s, now)
    }
    case 'lobby': {
      if (!host || s.phase !== 'end') return null
      s.phase = 'lobby'; s.round = 0; s.players.forEach((p) => (p.score = 0))
      return s
    }
    case 'tick': {
      if (!host || !s.deadline || now < s.deadline) return null
      if (s.phase === 'reveal') beginClues(s, now)
      else if (s.phase === 'clues') addClue(s, speaker(s), null, now)
      else if (s.phase === 'vote') tally(s, now)
      else if (s.phase === 'guess') finish(s, now)
      else if (s.phase === 'result') return nextRound(s, now)
      else return null
      return s
    }
    case 'migrate': {
      if (by !== a.id || !P(a.id)) return null
      const old = P(s.hostId)
      if (old) old.away = true
      s.hostId = a.id
      if (s.deadline && s.deadline < now + 5000) s.deadline = now + 5000
      return checkProgress(s, now)
    }
  }
  return null
}
