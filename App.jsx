import { useEffect, useMemo, useState } from 'react'
import { useRoom } from './useRoom.js'
import { isLocal } from './net.js'
import { TIMES, OPTIONS, MAX_PLAYERS, speaker, roundPlayers, validateClue } from './game.js'
import Avatar from './Avatar.jsx'

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'
const newCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('')
const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 10)
const exhibit = (i) => String.fromCharCode(65 + i)
const inviteUrl = (code) => `${location.origin}${location.pathname}?room=${code}`

function loadMe() {
  try { const m = JSON.parse(sessionStorage.getItem('imp-me')); if (m?.id) return m } catch {}
  return { id: uid(), name: localStorage.getItem('imp-name') || '', seed: Math.floor(Math.random() * 1e9) }
}

function useNow(active) {
  const [n, setN] = useState(Date.now())
  useEffect(() => { if (!active) return; const i = setInterval(() => setN(Date.now()), 200); return () => clearInterval(i) }, [active])
  return n
}

const Stamp = ({ children, big, className = '' }) => <span className={`stamp ${big ? 'big' : ''} ${className}`}>{children}</span>
const Label = ({ children, className = '' }) => <span className={`label ${className}`}>{children}</span>

export default function App() {
  const [me, setMe] = useState(loadMe)
  const room = useRoom(me)
  const urlCode = useMemo(() => (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), [])

  useEffect(() => {
    sessionStorage.setItem('imp-me', JSON.stringify(me))
    if (me.name) localStorage.setItem('imp-name', me.name)
  }, [me])

  const go = (code, create) => {
    history.replaceState(null, '', '?room=' + code)
    sessionStorage.setItem('imp-room', code)
    room.connect(code, create)
  }
  const leave = () => {
    room.leave()
    sessionStorage.removeItem('imp-room')
    history.replaceState(null, '', location.pathname)
  }

  // Rejoin silently after a refresh.
  useEffect(() => { if (urlCode && me.name && sessionStorage.getItem('imp-room') === urlCode) go(urlCode, false) }, [])

  if (room.status === 'in' && room.state) return <Game s={room.state} me={me} dispatch={room.dispatch} onLeave={leave} />
  return <Home me={me} setMe={setMe} urlCode={urlCode} status={room.status} onGo={go} onReset={() => room.setStatus('idle')} />
}

/* ───────────────────────────── Home ───────────────────────────── */

const LOGO_COLORS = ['#ff4b3e', '#ff9a1f', '#ffd21f', '#5bd33a', '#22c3d6', '#3f8cff', '#9b6bff', '#ff6fb5']
function Logo({ small }) {
  const word = (w, off) => [...w].map((ch, i) => ch === ' ' ? <span key={i} className="sp">{'\u00a0'}</span> : (
    <span key={i} style={{ color: LOGO_COLORS[(i + off) % LOGO_COLORS.length], '--r': `${((i + off) % 3 - 1) * 3}deg`, '--d': `${(i + off) * 40}ms` }}>{ch}</span>
  ))
  return (
    <h1 className={`logo ${small ? 'small' : ''}`} aria-label="Who's the Imposter?">
      <span className="logo-top">{word("Who's the", 0)}</span>
      <span className="logo-main">{word('Imposter', 3)}<span className="qm">?</span></span>
    </h1>
  )
}

const Icon = {
  word: <svg viewBox="0 0 48 48"><rect x="7" y="10" width="34" height="28" rx="6" fill="#ffd21f" stroke="#1b1b1b" strokeWidth="3"/><path d="M15 20h18M15 28h11" stroke="#1b1b1b" strokeWidth="3" strokeLinecap="round"/></svg>,
  clue: <svg viewBox="0 0 48 48"><path d="M8 12a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v15a5 5 0 0 1-5 5H21l-8 8v-8a5 5 0 0 1-5-5z" fill="#5bd33a" stroke="#1b1b1b" strokeWidth="3" strokeLinejoin="round"/><circle cx="17" cy="20" r="2.5" fill="#1b1b1b"/><circle cx="24" cy="20" r="2.5" fill="#1b1b1b"/><circle cx="31" cy="20" r="2.5" fill="#1b1b1b"/></svg>,
  vote: <svg viewBox="0 0 48 48"><circle cx="20" cy="20" r="11" fill="#22c3d6" stroke="#1b1b1b" strokeWidth="3"/><path d="M28 28l11 11" stroke="#1b1b1b" strokeWidth="5" strokeLinecap="round"/><path d="M15 17a6 6 0 0 1 6-4" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none"/></svg>,
}

function Home({ me, setMe, urlCode, status, onGo, onReset }) {
  const [code, setCode] = useState(urlCode)
  const [err, setErr] = useState('')
  const busy = status === 'connecting'
  const need = () => { if (!me.name.trim()) { setErr('Enter your name first!'); return false } setErr(''); return true }
  const create = () => need() && onGo(newCode(), true)
  const join = (c) => { if (!need()) return; if (c.length !== 4) return setErr('Room codes are 4 letters.'); onGo(c, false) }
  const reroll = (d) => setMe({ ...me, seed: (me.seed + d * 7919 + 1e9) % 1e9 })

  return (
    <div className="home">
      <Logo />
      <section className="panel home-panel pop">
        <div className="name-row">
          <input className="text-input" autoFocus value={me.name} maxLength={16} placeholder="Enter your name"
            onChange={(e) => setMe({ ...me, name: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && (urlCode ? join(urlCode) : create())} />
        </div>
        <div className="avatar-box">
          <button className="arrow" onClick={() => reroll(-1)} aria-label="Previous character">‹</button>
          <Avatar seed={me.seed} size={112} className="bob" />
          <button className="arrow" onClick={() => reroll(1)} aria-label="Next character">›</button>
          <button className="dice" onClick={() => setMe({ ...me, seed: Math.floor(Math.random() * 1e9) })} title="Random">🎲</button>
        </div>

        {urlCode ? (
          <button className="btn green big wide" disabled={busy} onClick={() => join(urlCode)}>{busy ? 'Joining…' : `Join room ${urlCode}!`}</button>
        ) : (
          <>
            <button className="btn green big wide" disabled={busy} onClick={create}>{busy ? 'Creating…' : 'Create room!'}</button>
            <form className="join-row" onSubmit={(e) => { e.preventDefault(); join(code) }}>
              <input className="text-input code-input" value={code} maxLength={4} placeholder="CODE" aria-label="Room code"
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} />
              <button className="btn blue" disabled={busy}>Join room</button>
            </form>
          </>
        )}
        {err && <p className="err">{err}</p>}
        {status === 'notfound' && <p className="err">Couldn’t find that room. Check the code! <button className="link" onClick={onReset}>OK</button></p>}
        {status === 'error' && <p className="err">Couldn’t connect. Try again in a moment.</p>}
      </section>

      <section className="how">
        {[[Icon.word, 'Get a word', 'Everyone gets the same secret word, except the imposter, who only sees the category.'],
          [Icon.clue, 'Give a clue', 'Take turns saying one word about it. Not too obvious, not too vague!'],
          [Icon.vote, 'Vote!', 'Find the imposter. If they get caught, they can still win by guessing the word.']].map(([ic, t, d], i) => (
          <div key={t} className="panel how-card pop" style={{ '--d': `${120 + i * 70}ms` }}>
            <div className="how-icon">{ic}</div>
            <h3>{t}</h3><p>{d}</p>
          </div>
        ))}
      </section>
      <footer className="foot">Free · No sign-up · 3–12 players{isLocal && ' · Local test mode'}</footer>
    </div>
  )
}

/* ───────────────────────────── Game shell ───────────────────────────── */

function Game({ s, me, dispatch, onLeave }) {
  const now = useNow(!!s.deadline)
  const P = (id) => s.players.find((p) => p.id === id)
  const meP = P(me.id)
  const ctx = { s, me, meP, P, dispatch, now, isHost: s.hostId === me.id, playing: s.turnOrder.includes(me.id) && !meP?.waiting }

  if (!meP) {
    return (
      <div className="home"><section className="file">
        <h2 className="h">Can’t join this room</h2>
        <p className="muted">The room may be full ({MAX_PLAYERS} max) or you were removed.</p>
        <button className="btn" onClick={onLeave}>Back</button>
      </section></div>
    )
  }

  const Phase = { lobby: Lobby, reveal: Reveal, clues: Clues, vote: Vote, guess: Guess, result: Result, end: End }[s.phase]
  return (
    <div className="shell">
      <TopBar {...ctx} onLeave={onLeave} />
      <main className="stage" key={s.phase + s.round}>
        {meP.waiting && s.phase !== 'lobby' && s.phase !== 'end' && <div className="banner"><b>Spectating.</b> You’ll be dealt in next round.</div>}
        <Phase {...ctx} />
      </main>
      <Ledger {...ctx} />
    </div>
  )
}

const PHASE_NAMES = { lobby: 'Waiting for players', reveal: 'Get your word!', clues: 'Clue time', vote: 'Vote!', guess: 'Last chance!', result: 'Results', end: 'Game over' }

function TopBar({ s, now, onLeave }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const url = inviteUrl(s.code)
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: "Who's the Imposter?", text: `Join my game — case ${s.code}`, url })
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600) }
    } catch {}
  }
  const left = Math.max(0, s.deadline - now)
  const total = (TIMES[s.phase] || 1) * 1000
  return (
    <header className="topbar">
      <div className="case">
        <Label>Room</Label>
        <button className="case-code" onClick={copy} title="Copy invite link">{s.code}<span className="copy">{copied ? 'Link copied' : 'Copy invite'}</span></button>
      </div>
      <div className="phase-name">
        <Label>{s.round > 0 && s.phase !== 'lobby' ? `Round ${s.round} of ${s.settings.rounds}` : 'Lobby'}</Label>
        <span>{PHASE_NAMES[s.phase]}</span>
      </div>
      <button className="link" onClick={onLeave}>Leave</button>
      {s.deadline > 0 && (
        <div className={`timer ${left < 6000 ? 'hot' : ''}`} style={{ '--p': Math.min(1, left / total) }}>
          <span>{Math.ceil(left / 1000)}</span>
        </div>
      )}
    </header>
  )
}

function Ledger({ s, me }) {
  const sorted = [...s.players].sort((a, b) => b.score - a.score)
  const deltas = s.phase === 'result' ? s.result?.deltas || {} : {}
  return (
    <aside className="ledger">
      <div className="ledger-head"><Label>Players</Label><Label>{s.players.length}/{MAX_PLAYERS}</Label></div>
      <ol>
        {sorted.map((p, i) => (
          <li key={p.id} className={`${p.away ? 'away' : ''} ${p.id === me.id ? 'me' : ''}`}>
            <span className="rank">{String(i + 1).padStart(2, '0')}</span>
            <Avatar seed={p.seed} size={32} />
            <span className="nm">{p.name}{p.id === s.hostId && <em> host</em>}{p.away && <em> away</em>}</span>
            {deltas[p.id] ? <span className="delta">+{deltas[p.id]}</span> : null}
            <span className="pts">{p.score}</span>
          </li>
        ))}
      </ol>
    </aside>
  )
}

function Suspect({ p, i, s, me, children, as = 'div', className = '', ...rest }) {
  const Tag = as
  return (
    <Tag className={`suspect ${p.away ? 'away' : ''} ${className}`} style={{ '--i': i }} {...rest}>
      {p.id === s.hostId && <span className="host-tag" title="Host">👑</span>}
      <Avatar seed={p.seed} size={96} className="mug" />
      <div className="suspect-name">{p.name}{p.id === me.id && <span className="you">you</span>}</div>
      {children}
    </Tag>
  )
}

/* ───────────────────────────── Phases ───────────────────────────── */

function Lobby({ s, me, isHost, dispatch, P }) {
  const live = s.players.filter((p) => !p.away).length
  const set = (k, v) => dispatch({ type: 'settings', settings: { [k]: v } })
  const [copied, setCopied] = useState(false)
  const copy = () => navigator.clipboard?.writeText(inviteUrl(s.code)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) })
  return (
    <section>
      <div className="section-head">
        <h2 className="h">Players</h2>
        <p className="muted">Share the code <b className="mono">{s.code}</b> or the invite link. Best played on a call!</p>
      </div>
      <div className="suspects">
        {s.players.map((p, i) => (
          <Suspect key={p.id} p={p} i={i} s={s} me={me}>
            {isHost && p.id !== me.id && <button className="kick" onClick={() => dispatch({ type: 'kick', id: p.id })} aria-label={`Remove ${p.name}`}>×</button>}
          </Suspect>
        ))}
        {s.players.length < MAX_PLAYERS && (
          <button className="suspect empty" onClick={copy}>
            <span className="plus">+</span>
            <span>{copied ? 'Link copied!' : 'Invite friends'}</span>
          </button>
        )}
      </div>

      <div className="settings">
        {[['rounds', 'Rounds'], ['clueRounds', 'Clues each'], ['category', 'Category']].map(([k, label]) => (
          <div key={k} className="setting">
            <Label>{label}</Label>
            <div className="seg">
              {OPTIONS[k].map((v) => (
                <button key={v} className={s.settings[k] === v ? 'on' : ''} disabled={!isHost} onClick={() => set(k, v)}>{v}</button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {s.notice && <p className="err">{s.notice}</p>}
      <div className="cta-row">
        {isHost ? (
          <button className="btn primary big" disabled={live < 3} onClick={() => dispatch({ type: 'start' })}>
            {live < 3 ? `Need ${3 - live} more player${3 - live > 1 ? 's' : ''}` : 'Start game!'}
          </button>
        ) : (
          <p className="waiting"><span className="dot" /> Waiting for {P(s.hostId)?.name || 'the host'} to begin</p>
        )}
      </div>
    </section>
  )
}

function Reveal({ s, me, playing, dispatch }) {
  const imp = me.id === s.imposterId
  const ready = s.ready.includes(me.id)
  const n = roundPlayers(s).filter((p) => !p.away).length
  if (!playing) return <div className="dossier"><p className="lead">The others are checking their word…</p></div>
  return (
    <section className="reveal">
      <div className={`dossier deal ${imp ? 'imp' : ''}`}>
        <div className="dossier-tab">🤫 Don’t show anyone!</div>
        {imp ? (
          <>
            <Stamp big>You’re the imposter!</Stamp>
            <p className="lead">You don’t know the word. All you have is the category:</p>
            <div className="word">{s.category}</div>
            <p className="muted">Listen to the others, then give a clue that sounds like you belong.</p>
          </>
        ) : (
          <>
            <Label>The secret word is</Label>
            <div className="word">{s.word}</div>
            <Label>Category · {s.category}</Label>
            <p className="muted">One person at this table doesn’t know it. Prove you do — without giving it away.</p>
          </>
        )}
      </div>
      <button className="btn primary big" disabled={ready} onClick={() => dispatch({ type: 'ready' })}>
        {ready ? `Waiting for others · ${s.ready.length}/${n}` : 'Got it!'}
      </button>
    </section>
  )
}

function RoleChip({ s, me, playing }) {
  if (!playing) return null
  return me.id === s.imposterId
    ? <div className="role imp"><Label>You are</Label><b>the imposter</b><Label>Category · {s.category}</Label></div>
    : <div className="role"><Label>Your word</Label><b>{s.word}</b><Label>Category · {s.category}</Label></div>
}

function Clues(ctx) {
  const { s, me, P, dispatch, playing } = ctx
  const sp = speaker(s)
  const mine = sp === me.id
  const spP = P(sp)
  const [text, setText] = useState('')
  const err = text ? validateClue(text, s.word, me.id === s.imposterId) : null
  const submit = (e) => { e.preventDefault(); if (!validateClue(text, s.word, me.id === s.imposterId)) { dispatch({ type: 'clue', text }); setText('') } }
  const round = Math.floor(s.turn / s.turnOrder.length) + 1

  return (
    <section>
      <RoleChip {...ctx} />
      <div className={`spotlight ${mine ? 'mine' : ''}`}>
        {spP && <Avatar seed={spP.seed} size={72} />}
        {mine ? (
          <form onSubmit={submit} className="clue-form">
            <Label>Your turn · clue {round} of {s.settings.clueRounds}</Label>
            <div className="clue-row">
              <input autoFocus value={text} maxLength={24} placeholder="One word…" onChange={(e) => setText(e.target.value)} />
              <button className="btn primary" disabled={!text || !!err}>Submit</button>
            </div>
            {err && <p className="err">{err}</p>}
          </form>
        ) : (
          <div>
            <Label>Clue {round} of {s.settings.clueRounds}</Label>
            <p className="lead"><b>{spP?.name}</b> is choosing a clue<span className="ellipsis" /></p>
          </div>
        )}
      </div>
      <ClueTable s={s} />
    </section>
  )
}

function ClueTable({ s, highlight = true }) {
  const cur = speaker(s)
  const rounds = Array.from({ length: s.settings.clueRounds }, (_, i) => i)
  return (
    <table className="clue-table">
      <thead><tr><th><Label>Player</Label></th>{rounds.map((r) => <th key={r}><Label>Clue {r + 1}</Label></th>)}</tr></thead>
      <tbody>
        {s.turnOrder.map((id) => {
          const p = s.players.find((x) => x.id === id)
          if (!p) return null
          return (
            <tr key={id} className={highlight && s.phase === 'clues' && id === cur ? 'cur' : ''}>
              <td className="who"><Avatar seed={p.seed} size={28} /> {p.name}</td>
              {rounds.map((r) => {
                const c = s.clues.find((x) => x.id === id && x.r === r)
                return <td key={r} className="clue">{c ? (c.text ? <span className="typed">{c.text}</span> : <span className="pass">passed</span>) : ''}</td>
              })}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Vote(ctx) {
  const { s, me, dispatch, playing } = ctx
  const mine = s.votes[me.id]
  const ps = roundPlayers(s)
  const voters = ps.filter((p) => !p.away)
  return (
    <section>
      <RoleChip {...ctx} />
      <div className="section-head">
        <h2 className="h">Who’s the imposter?</h2>
        <p className="muted">{playing ? (mine ? 'You can change your vote until the timer runs out.' : 'Tap a suspect to accuse them.') : 'The table is voting.'} <span className="mono">{Object.keys(s.votes).length}/{voters.length} votes in</span></p>
      </div>
      <div className="suspects vote">
        {ps.map((p, i) => (
          <Suspect key={p.id} as="button" p={p} i={i} s={s} me={me}
            className={mine === p.id ? 'accused' : ''}
            disabled={!playing || p.id === me.id}
            onClick={() => dispatch({ type: 'vote', target: p.id })}>
            <div className="said">{s.clues.filter((c) => c.id === p.id).map((c, k) => <span key={k} className={c.text ? 'typed' : 'pass'}>{c.text || 'passed'}</span>)}</div>
            {s.votes[p.id] && <span className="voted">voted ✓</span>}
            {mine === p.id && <div className="stamp-pos"><Stamp>Suspect!</Stamp></div>}
          </Suspect>
        ))}
      </div>
    </section>
  )
}

function Guess({ s, me, P, dispatch }) {
  const imp = P(s.imposterId)
  const [text, setText] = useState('')
  if (me.id === s.imposterId) {
    return (
      <section className="reveal">
        <div className="dossier imp deal">
          <Stamp big>Caught</Stamp>
          <p className="lead">They found you. One shot to steal the round — what’s the word?</p>
          <Label>Category · {s.category}</Label>
          <form className="clue-row" onSubmit={(e) => { e.preventDefault(); text.trim() && dispatch({ type: 'guess', text }) }}>
            <input autoFocus value={text} maxLength={30} placeholder="Your guess" onChange={(e) => setText(e.target.value)} />
            <button className="btn primary" disabled={!text.trim()}>Guess</button>
          </form>
        </div>
        <ClueTable s={s} />
      </section>
    )
  }
  return (
    <section className="reveal">
      <div className="dossier deal">
        <div className="caught-card"><Avatar seed={imp?.seed} size={96} /><div className="stamp-pos"><Stamp big>Caught</Stamp></div></div>
        <p className="lead"><b>{imp?.name}</b> was the imposter.</p>
        <p className="muted">But it isn’t over — they get one guess at the word<span className="ellipsis" /></p>
      </div>
    </section>
  )
}

function Result({ s, P, isHost, dispatch }) {
  const r = s.result
  const imp = P(s.imposterId)
  const impWins = !r.caught || r.guessedRight
  const counts = r.counts || {}
  const max = Math.max(1, ...Object.values(counts))
  const last = s.round >= s.settings.rounds
  return (
    <section className="result">
      <div className="verdict deal">
        <Label>Round {s.round} results</Label>
        <h2 className="h big">{impWins ? (r.guessedRight ? 'Stolen at the last second!' : 'The imposter got away!') : 'Imposter caught!'}</h2>
        <div className="culprit">
          <Avatar seed={imp?.seed} size={88} />
          <div><Label>The imposter was</Label><div className="culprit-name">{imp?.name || 'someone who left'}</div></div>
          <div className="stamp-slot"><Stamp big>{impWins ? (r.guessedRight ? 'Stole it' : 'Escaped') : 'Caught'}</Stamp></div>
        </div>
        <p className="lead">The word was <span className="hl">{s.word}</span>.</p>
        <p className="muted">
          {r.caught
            ? `${imp?.name} guessed “${r.guess || 'nothing'}” — ${r.guessedRight ? 'correct.' : 'wrong.'}`
            : r.accused ? `The table accused ${P(r.accused)?.name}, who was innocent.` : 'The vote was split, so nobody was accused.'}
        </p>
      </div>

      <div className="tally">
        <Label>The vote</Label>
        {roundPlayers(s).map((p) => (
          <div key={p.id} className={`bar ${p.id === s.imposterId ? 'imp' : ''}`}>
            <span className="nm">{p.name}</span>
            <span className="track"><i style={{ width: `${((counts[p.id] || 0) / max) * 100}%` }} /></span>
            <span className="n">{counts[p.id] || 0}</span>
          </div>
        ))}
      </div>

      <div className="cta-row">
        {isHost
          ? <button className="btn primary big" onClick={() => dispatch({ type: 'next' })}>{last ? 'See final scores' : 'Next round'}</button>
          : <p className="waiting"><span className="dot" /> {last ? 'Final scores' : 'Next round'} in a moment</p>}
      </div>
    </section>
  )
}

function End({ s, me, isHost, dispatch }) {
  const sorted = [...s.players].sort((a, b) => b.score - a.score)
  const top = sorted[0]
  const tied = sorted.filter((p) => p.score === top?.score)
  return (
    <section className="result">
      <div className="verdict deal center">
        <Label>Final scores · {s.settings.rounds} rounds</Label>
        <Avatar seed={top?.seed} size={120} className="winner-mug" />
        <h2 className="h big">{tied.length > 1 ? `${tied.map((p) => p.name).join(' & ')} share the win!` : `${top?.name} wins!`}</h2>
        <Stamp big>Game over</Stamp>
      </div>
      <ol className="podium">
        {sorted.map((p, i) => (
          <li key={p.id} className={p.id === me.id ? 'me' : ''}>
            <span className="rank">{String(i + 1).padStart(2, '0')}</span>
            <Avatar seed={p.seed} size={40} /><span className="nm">{p.name}</span><span className="pts">{p.score}</span>
          </li>
        ))}
      </ol>
      <div className="cta-row">
        {isHost ? (
          <>
            <button className="btn primary big" onClick={() => dispatch({ type: 'start' })}>Play again</button>
            <button className="btn" onClick={() => dispatch({ type: 'lobby' })}>Back to lobby</button>
          </>
        ) : <p className="waiting"><span className="dot" /> Waiting for the host</p>}
      </div>
    </section>
  )
}
