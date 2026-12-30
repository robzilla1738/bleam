// The part of Circulate a browser insists on: it carries out the app's commands and reports what happens.
// Everything else, layout and styling included, is Blood. See web/web.blood for the other side.
const TAP = 1, TYPE = 2, SUBMIT = 3, SLIDE = 4, SCROLL = 5, KEY = 6, REPLY = 7, TICK = 8, RESIZE = 9,
  WENT = 10, MOVED = 11, AT = 12, STATE = 13, FULL = 14, PULLED = 15, SEEN = 16
const $ = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e }
const root = document.getElementById('stage'), rule = $('div')
// Films play on the screen. Music has two decks, so that one can hold the next track while the other plays.
const screen = $('video'), decks = [$('audio'), $('audio')]
let video = screen, cued = null
const tuned = () => video !== screen && video.hasAttribute('src')
const tv = new URLSearchParams(location.search).has('tv')
// Brings the focused thing on a TV to the middle of each list it's in. Near the top of a page it
// shows the top instead, so a title keeps its picture.
const follow = e => {
  for (let s = e.parentElement; s && s !== root; s = s.parentElement) {
    const sx = s.classList.contains('sx'), sy = s.classList.contains('sy')
    if (!sx && !sy) continue
    const a = e.getBoundingClientRect(), b = s.getBoundingClientRect(), k = b.width / s.offsetWidth || 1
    const left = (a.left - b.left) / k + s.scrollLeft, top = (a.top - b.top) / k + s.scrollTop
    const middle = (at, size, room) => at + size < room * 0.85 ? 0 : at + size / 2 - room / 2
    s.scrollTo({ left: sx ? middle(left, a.width / k, s.clientWidth) : 0, top: sy ? middle(top, a.height / k, s.clientHeight) : 0, behavior: calm.matches ? 'instant' : 'smooth' })
  }
}

// A browser may refuse to start sound before a click: show that it's waiting for one.
const roll = () => video.play().catch(e => { if (e.name === 'NotAllowedError') tell(STATE, 0, 0, 0, 'paused') })
const calm = matchMedia('(prefers-reduced-motion: reduce)')
const els = new Map(), sizes = new Map()
let wasm, app = 0n, inside = false, drawing = false, zoom = 1
rule.id = 'rule'
screen.playsInline = true
document.body.append(rule)

// Calls into the app ------------------------------------------------------------------------------
const enc = new TextEncoder(), dec = new TextDecoder()
const read = (p, n) => dec.decode(new Uint8Array(wasm.memory.buffer, p >>> 0, n >>> 0))
function lend(text, use) {
  const bytes = enc.encode(text), p = bytes.length ? wasm.blood_alloc(bytes.length, 16) >>> 0 : 0
  if (p) new Uint8Array(wasm.memory.buffer, p, bytes.length).set(bytes)
  try { return use(p, bytes.length) } finally { if (p) wasm.blood_free(p, bytes.length) }
}
const later = []
function tell(kind, id = 0, x = 0, y = 0, text = '') {
  if (!app) return
  // Commands can set off events of their own; those wait until the app has finished speaking.
  if (inside) { later.push([kind, id, x, y, text]); return }
  inside = true
  const again = lend(text, (p, n) => wasm.circulate_event(app, kind, id, x, y, p, n))
  inside = false
  if (again) draw()
  if (later.length) tell(...later.shift())
}
function draw() {
  if (drawing) return
  drawing = true
  requestAnimationFrame(() => {
    drawing = false
    inside = true
    wasm.circulate_draw(app)
    inside = false
    if (tv && !els.has(+document.activeElement?.dataset?.id)) tell(KEY, 0, 0, 0, 'Focus')
    if (later.length) tell(...later.shift())
  })
}

// Says what an element is to a keyboard and a screen reader. One that was a button may have become a plain box.
function serve(e, on) {
  const tap = e.matches('.tap'), slide = e.matches('.slide')
  if (!e.matches('.b')) return
  if (tap || slide) { e.tabIndex = tap ? 0 : -1; e.setAttribute('role', tap ? 'button' : 'slider') } else { e.removeAttribute('tabindex'); e.removeAttribute('role') }
  if (tap && on === '1') e.setAttribute('aria-pressed', 'true'); else e.removeAttribute('aria-pressed')
}

// Commands ----------------------------------------------------------------------------------------
const run = {
  A([id, parent, kind, cls, css, text, hint, on, extra]) {
    const [entry, placeholder] = extra.split('\x1d')
    const e = kind === 'p' ? $('img', cls) : kind === 'f' ? $(entry === 'long' ? 'textarea' : 'input', cls) : $('div', cls)
    e.dataset.id = id
    e.style.cssText = css
    if (kind === 't') e.textContent = text
    if (kind === 'i') sketch(e, text)
    if (kind === 'v') e.append(screen)
    if (kind === 'p') {
      e.alt = hint; e.decoding = 'async'; e.draggable = false
      e.onload = () => e.classList.add('here')
      e.src = text
      if (e.complete) e.classList.add('here')
    }
    if (kind === 'f') {
      e.value = text; e.placeholder = placeholder; e.setAttribute('aria-label', hint)
      if (entry === 'secret') { e.type = 'password'; e.autocomplete = /new|8 char/i.test(hint + placeholder) ? 'new-password' : 'current-password' }
      if (entry === 'search') { e.type = 'text'; e.inputMode = 'search'; e.enterKeyHint = 'search' }
      if (entry === 'address') { e.inputMode = 'url'; e.autocapitalize = 'off'; e.spellcheck = false }
      if (entry === 'number') e.inputMode = 'numeric'
      if (entry !== 'secret') e.autocomplete = 'off'
    }
    serve(e, on)
    if (hint && kind === 'b') e.setAttribute('aria-label', hint)
    els.set(+id, e)
    ;(els.get(+parent) ?? root).append(e)
  },
  F([id, css]) { const s = els.get(+id).style; for (const d of css.split(';')) { const i = d.indexOf(':'); if (i > 0) s.setProperty(d.slice(0, i), d.slice(i + 1)) } },
  P([id, cls, css, on]) {
    const e = els.get(+id), here = e.classList.contains('here')
    e.className = here ? cls + ' here' : cls
    e.style.cssText = css
    serve(e, on)
  },
  T([id, text, hint, placeholder]) {
    const e = els.get(+id)
    if (e.matches('.i')) sketch(e, text)
    else if (e.matches('.f')) { if (e.value !== text) e.value = text; e.placeholder = placeholder; e.setAttribute('aria-label', hint) }
    else if (e.matches('img')) { if (e.getAttribute('src') !== text) { e.classList.remove('here'); e.src = text } e.alt = hint }
    else if (e.matches('.t')) e.textContent = text
    else if (hint) e.setAttribute('aria-label', hint); else e.removeAttribute('aria-label')
  },
  E([id, w, h]) {
    const e = els.get(+id)
    const end = e.querySelector(':scope > .end') ?? e.appendChild($('div', 'end'))
    end.style.cssText = `width:${w}px;height:${h}px`
  },
  O([id, ...ids]) {
    let at = els.get(+id).firstElementChild
    for (const k of ids) {
      while (at && (at.matches('.out') || at.matches('.end'))) at = at.nextElementSibling
      const e = els.get(+k)
      if (e === at) at = at.nextElementSibling; else els.get(+id).insertBefore(e, at)
    }
  },
  R([id]) {
    const e = els.get(+id)
    if (!e) return
    forget(e)
    if (/\be-/.test(e.className) && !calm.matches && !document.hidden) { e.classList.add('out'); setTimeout(() => e.remove(), 240) } else e.remove()
  },
  scroll([id, x, y, soft]) { els.get(+id)?.scrollTo({ left: +x, top: +y, behavior: soft === '1' && !calm.matches ? 'smooth' : 'instant' }) },
  nudge([id, by]) { els.get(+id)?.scrollBy({ left: +by, behavior: calm.matches ? 'instant' : 'smooth' }) },
  focus([id]) {
    const e = els.get(+id)
    e?.focus({ preventScroll: tv })
    if (tv && e) follow(e)
  },
  title([t]) { document.title = t },
  cursor([on]) { root.classList.toggle('still', on === '0') },

  fetch([id, method, url, token, body]) {
    const headers = {}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    fetch(url, { method, headers, body: body || undefined, keepalive: method === 'DELETE' || url.endsWith('/progress') })
      .then(async r => [r.status, await r.text()]).catch(() => [0, ''])
      .then(([status, text]) => tell(REPLY, +id, status, 0, text))
  },
  save([key, value]) { try { localStorage.setItem('circulate.' + key, value) } catch {} },
  path([path, push]) { if (path !== location.pathname) history[push === '1' ? 'pushState' : 'replaceState'](null, '', path + location.search) },
  copy([text]) {
    // A plain http address, common on a home network, has no clipboard; select and copy instead.
    if (navigator.clipboard && isSecureContext) { navigator.clipboard.writeText(text); return }
    const box = $('textarea')
    box.value = text; box.style.cssText = 'position:fixed;opacity:0'
    document.body.append(box); box.select(); document.execCommand('copy'); box.remove()
  },
  share([title, url]) { navigator.share ? navigator.share({ title, url }).catch(() => {}) : run.copy([url]) },
  visit([url]) { location.href = url },
  download([url]) { const a = $('a'); a.href = url; a.download = ''; a.click() },

  // The player.
  // With `wait` it stops at its first picture, and says when it could go on.
  load([url, start, volume, speed, music, wait]) {
    close()
    const here = cued?.getAttribute('src') === url
    video = music !== '1' ? screen : here ? cued : decks.includes(video) ? video : decks[0]
    cued = null
    for (const v of [screen, ...decks]) if (v !== video) still(v)
    video.volume = volume / 100
    video.defaultPlaybackRate = speed / 100
    begin = start / 1000
    if (url && !here) video.src = url
    if (url) video.currentTime = begin
    held = wait === '1'
    if (!held) roll()
  },
  // The next track, to follow as soon as this one ends. Without an address: never mind.
  cue([url]) {
    const v = decks.find(v => v !== video)
    cued = url ? v : null
    if (url) { v.preload = 'auto'; v.volume = video.volume; v.src = url } else still(v)
  },
  label([title, artist, album, art]) {
    const m = navigator.mediaSession
    if (!m) return
    m.metadata = new MediaMetadata({ title, artist, album, artwork: art ? [{ src: art }] : [] })
    const press = k => () => tell(KEY, 0, 0, 0, k), hop = by => () => { video.currentTime += by; at() }, music = tuned()
    // A lock screen has room for one pair of buttons: tracks for music, ten seconds for films.
    for (const [name, does] of [['play', roll], ['pause', () => video.pause()], ['nexttrack', press('Next')], ['previoustrack', music ? press('Previous') : null],
      ['seekbackward', music ? null : hop(-10)], ['seekforward', music ? null : hop(10)], ['seekto', d => { video.currentTime = d.seekTime; at() }]]) try { m.setActionHandler(name, does) } catch {}
  },
  play() { held = false; roll() },
  pause() { video.pause() },
  seek([ms]) { video.currentTime = ms / 1000; at() },
  volume([n]) { video.volume = n / 100 },
  // Loading a film puts the rate back to the default one.
  speed([n]) { video.playbackRate = video.defaultPlaybackRate = n / 100 },
  unload() { close(); cued = null; for (const v of [screen, ...decks]) still(v); if (navigator.mediaSession) navigator.mediaSession.metadata = null },
  full([on]) {
    if (on === '1') document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen().catch(() => {}) : screen.webkitEnterFullscreen?.()
    else if (document.fullscreenElement) document.exitFullscreen()
  },
  open([gen, mime, length, early]) {
    const Source = window.MediaSource ?? window.ManagedMediaSource
    const m = reel = { gen: +gen, source: new Source(), buffer: null, jobs: [], started: false, abort: null }
    video.disableRemotePlayback = !window.MediaSource
    video.src = URL.createObjectURL(m.source)
    m.source.addEventListener('sourceopen', () => {
      if (reel !== m || m.buffer) return
      try { m.buffer = m.source.addSourceBuffer(mime) } catch { tell(STATE, 0, 0, 0, `This browser can't play ${mime.match(/"(.*)"/)?.[1] ?? 'this format'}.`); return }
      m.source.duration = length / 1000
      m.buffer.timestampOffset = -early
      m.buffer.addEventListener('updateend', () => work(m))
      video.currentTime = begin
      at()
    }, { once: true })
    if (!held) roll()
  },
  async pull([gen, piece, url]) {
    const m = reel
    if (!m || m.gen !== +gen) return
    const stop = m.abort = new AbortController()
    try {
      const get = async u => { const r = await fetch(u, { signal: stop.signal }); if (!r.ok) throw r; return r.arrayBuffer() }
      if (!m.started) { const first = await get(url.replace(/[^/]*$/, 'init.mp4')); if (m.started || reel !== m) return; m.started = true; m.jobs.push(() => m.buffer.appendBuffer(first)) }
      const bytes = await get(url)
      if (reel !== m) return
      m.jobs.push(() => m.buffer.appendBuffer(bytes), () => tell(PULLED, m.gen, +piece, 1))
      work(m)
    } catch (e) { if (e.name !== 'AbortError' && reel === m) setTimeout(() => tell(PULLED, m.gen, +piece, 0), 700) }
  },
  drop() { reel?.abort?.abort() },
  cut([gen, to]) { const m = reel; if (m?.gen === +gen && m.buffer && to > 0) m.jobs.push(() => m.buffer.remove(0, to / 1000)), work(m) },
  end() { const m = reel; m?.jobs.push(() => { if (m.source.readyState === 'open') m.source.endOfStream() }), work(m) },
}
function sketch(e, drawing) {
  const [how, path] = [drawing[0], drawing.slice(2)]
  e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path ${how === 'f' ? 'fill="currentColor" fill-rule="evenodd"' : 'fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"'} d="${path}"/></svg>`
}
function forget(e) { els.delete(+e.dataset.id); for (const k of e.querySelectorAll('[data-id]')) els.delete(+k.dataset.id) }

// Playing -----------------------------------------------------------------------------------------
let reel = null, begin = 0, held = false
function work(m) {
  while (m && reel === m && m.jobs.length && m.buffer && !m.buffer.updating) {
    const job = m.jobs.shift()
    try { job() } catch (e) {
      // Full: let go of what has been watched, then try again.
      if (e.name === 'QuotaExceededError' && video.currentTime > 12) { m.jobs.unshift(() => m.buffer.remove(0, video.currentTime - 10), job); continue }
      tell(STATE, 0, 0, 0, 'The browser stopped accepting this video.')
    }
  }
}
function still(v) { if (v.hasAttribute('src')) { v.pause(); v.removeAttribute('src'); v.load() } }
// The next track takes over. An iPhone may only let the deck play that someone started: then the track moves there.
function change() {
  const old = video, url = cued.getAttribute('src')
  video = cued
  cued = null
  video.volume = old.volume
  still(old)
  video.play().catch(e => { if (e.name !== 'NotAllowedError') return; still(video); video = old; video.src = url; roll() })
  tell(STATE, 0, 0, 0, 'rolled')
}
function close() {
  reel?.abort?.abort()
  if (reel && video.src.startsWith('blob:')) URL.revokeObjectURL(video.src)
  reel = null
}
function at() {
  const b = (reel?.buffer && reel.source.readyState !== 'closed') ? reel.buffer.buffered : video.buffered, spans = []
  let ready = 0
  for (let i = 0; i < b.length; i++) {
    spans.push(`${Math.round(b.start(i) * 1000)}-${Math.round(b.end(i) * 1000)}`)
    if (b.start(i) <= video.currentTime + 0.3) ready = b.end(i)
  }
  if (!reel || reel.buffer) tell(AT, 0, Math.round(video.currentTime * 1000), Math.round(ready * 1000), spans.join())
}
// Only what is on now has something to say.
const hear = (name, then) => { for (const v of [screen, ...decks]) v.addEventListener(name, () => { if (v === video) then() }) }
hear('playing', () => tell(STATE, 0, 0, 0, 'playing'))
hear('pause', () => { if (!video.ended && video.hasAttribute('src')) tell(STATE, 0, 0, 0, 'paused') })
hear('waiting', () => { tell(STATE, 0, 0, 0, 'waiting'); at() })
hear('ended', () => { if (cued && !cued.error) change(); else tell(STATE, 0, 0, 0, 'ended') })
hear('canplay', () => { if (held) { held = false; tell(STATE, 0, 0, 0, 'ready') } })
hear('seeking', at)
hear('progress', at)
hear('error', () => { if (video.getAttribute('src')) tell(STATE, 0, 0, 0, video.error?.code === 2 ? 'lost' : video.error?.code === 4 ? "This browser can't play this file." : 'Playback stopped because the file could not be read.') })
hear('webkitbeginfullscreen', () => tell(FULL, 0, 1))
hear('webkitendfullscreen', () => tell(FULL, 0, 0))
document.addEventListener('fullscreenchange', () => tell(FULL, 0, document.fullscreenElement ? 1 : 0))
setInterval(() => { if (video.src && !video.paused) at() }, 120)

// The page ----------------------------------------------------------------------------------------
const idOf = e => +e.dataset.id
root.addEventListener('click', e => { 
  const t = e.target.closest('.tap')
  if (!t || t.closest('.out')) return
  // While something is on, the keyboard belongs to it again once a button was clicked.
  if (e.detail && (screen.isConnected || tuned())) t.blur()
  tell(TAP, idOf(t))
})
root.addEventListener('input', e => { if (e.target.matches('.f')) tell(TYPE, idOf(e.target), 0, 0, e.target.value) })
let pointer = 0
root.addEventListener('pointermove', () => { const now = performance.now(); if (els.size && screen.isConnected && now - pointer > 300) { pointer = now; tell(MOVED) } })
root.addEventListener('pointerdown', e => {
  const s = e.target.closest('.slide')
  if (!s) return
  e.preventDefault()
  s.setPointerCapture(e.pointerId)
  const id = idOf(s)
  const send = (v, done) => { const r = s.getBoundingClientRect(); tell(SLIDE, id, Math.min(1, Math.max(0, (v.clientX - r.left) / r.width)), done) }
  const move = v => send(v, 0)
  const up = v => { send(v, 1); s.removeEventListener('pointermove', move); s.removeEventListener('pointerup', up); s.removeEventListener('pointercancel', up) }
  s.addEventListener('pointermove', move); s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up)
  move(e)
})
// A mouse above a slider, with nothing pressed, shows what is there.
let above = null
root.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || e.buttons) return
  const s = e.target.closest('.slide')
  if (above && above !== s && above.isConnected) tell(SLIDE, idOf(above), 0, 3)
  above = s
  if (s) { const r = s.getBoundingClientRect(); tell(SLIDE, idOf(s), Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), 2) }
})
root.addEventListener('pointerleave', () => { if (above?.isConnected) tell(SLIDE, idOf(above), 0, 3); above = null })
const moved = new Set()
root.addEventListener('scroll', e => {
  if (!e.target.dataset?.id) return
  if (!moved.size) requestAnimationFrame(() => { for (const s of moved) if (els.has(idOf(s))) tell(SCROLL, idOf(s), s.scrollLeft, s.scrollTop); moved.clear() })
  moved.add(e.target)
}, { capture: true, passive: true })
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  const f = document.activeElement, id = f?.dataset?.id ? idOf(f) : 0
  if (f?.matches?.('.f')) {
    if (e.key === 'Enter' && f.tagName === 'INPUT') { e.preventDefault(); tell(SUBMIT, id) }
    if (e.key === 'Escape') f.blur()
    if (!(tv && /^Arrow(Up|Down)$/.test(e.key))) return
  }
  if ((e.key === 'Enter' || e.key === ' ') && f?.matches?.('.tap')) { e.preventDefault(); f.click(); return }
  if (/^(Arrow|Escape|Backspace|Enter$)/.test(e.key) || e.key.length === 1) {
    if (tv || e.key === '/' || (screen.isConnected && /^(Arrow| )/.test(e.key)) || (tuned() && e.key === ' ')) e.preventDefault()
    tell(KEY, id, 0, 0, e.key)
  }
})
addEventListener('pagehide', () => tell(SEEN, 0, -1))
document.addEventListener('visibilitychange', () => tell(SEEN, 0, document.hidden ? 0 : 1))
addEventListener('popstate', () => tell(WENT, 0, 0, 0, location.pathname))
function measure() {
  // The TV layout is drawn for 1920 points across and scaled to fit.
  zoom = tv ? innerWidth / 1920 : 1
  root.style.cssText = tv ? `width:1920px;height:${innerHeight / zoom}px;right:auto;bottom:auto;scale:${zoom}` : ''
  return [innerWidth / zoom, innerHeight / zoom]
}
addEventListener('resize', () => { const [w, h] = measure(); tell(RESIZE, 0, w, h) })
setInterval(() => tell(TICK, 0, Date.now()), 500)

// Starting ----------------------------------------------------------------------------------------
function caps() {
  const plays = m => (window.MediaSource ?? window.ManagedMediaSource)?.isTypeSupported(m) ?? screen.canPlayType(m) !== ''
  const songs = { 'mp3/mp3': 'audio/mpeg', 'flac/flac': 'audio/flac', 'mp4/aac': 'audio/mp4; codecs="mp4a.40.2"', 'mp4/alac': 'audio/mp4; codecs="alac"', 'aac/aac': 'audio/aac', 'ogg/opus': 'audio/ogg; codecs="opus"', 'ogg/vorbis': 'audio/ogg; codecs="vorbis"', 'webm/opus': 'audio/webm; codecs="opus"', 'wav/pcm': 'audio/wav; codecs="1"', 'aiff/pcm': 'audio/aiff' }
  const list = o => Object.keys(o).filter(k => o[k].some(plays)).join()
  return {
    containers: ['mp4', ...(screen.canPlayType('video/webm; codecs="vp9"') ? ['webm'] : [])].join(),
    video: list({ h264: ['video/mp4; codecs="avc1.640028"'], hevc: ['video/mp4; codecs="hvc1.1.6.L120.90"'], av1: ['video/mp4; codecs="av01.0.08M.08"'], vp9: ['video/mp4; codecs="vp09.00.40.08"', 'video/webm; codecs="vp9"'], vp8: ['video/webm; codecs="vp8"'] }),
    audio: list({ aac: ['audio/mp4; codecs="mp4a.40.2"'], mp3: ['audio/mp4; codecs="mp3"', 'audio/mpeg'], opus: ['audio/mp4; codecs="opus"', 'audio/webm; codecs="opus"'], vorbis: ['audio/webm; codecs="vorbis"'], flac: ['audio/mp4; codecs="flac"'], ac3: ['audio/mp4; codecs="ac-3"'], eac3: ['audio/mp4; codecs="ec-3"'] }),
    music: Object.keys(songs).filter(k => decks[0].canPlayType(songs[k])).join(),
    hls: window.MediaSource || window.ManagedMediaSource ? '' : '1',
  }
}
function name() {
  const u = navigator.userAgent
  const browser = /Edg\//.test(u) ? 'Edge' : /Firefox/.test(u) ? 'Firefox' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : 'Browser'
  const on = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : /Linux/.test(u) ? 'Linux' : ''
  return on ? `${browser} on ${on}` : browser
}
const page = {
  circulate_now: () => Date.now(),
  circulate_run(p, n) { for (const r of read(p, n).split('\x1e')) if (r) { const f = r.split('\x1f'); run[f[0]](f.slice(1)) } },
  circulate_measure(p, n, limit) {
    const text = read(p, n), key = limit + text
    let size = sizes.get(key)
    if (size === undefined) {
      const i = text.indexOf('\x1f')
      rule.style.cssText = text.slice(0, i) + (limit ? `max-width:${limit}px` : 'white-space:pre')
      rule.textContent = text.slice(i + 1) || ' '
      const r = rule.getBoundingClientRect()
      size = Math.ceil(r.width * 8) * 2 ** 26 + Math.ceil(r.height * 8)
      if (sizes.size > 20000) sizes.clear()
      sizes.set(key, size)
    }
    return size
  },
}
const [{ instance }] = await Promise.all([
  WebAssembly.instantiateStreaming(fetch('/circulate.wasm'), { env: page }),
  document.fonts.load('850 40px Archivo'), document.fonts.load('400 14px OpenMono'), document.fonts.load('700 14px OpenMono'),
])
wasm = instance.exports
wasm.__wasm_call_ctors?.()
if (tv) document.documentElement.classList.add('tv')
const [width, height] = measure(), kept = k => { try { return localStorage.getItem('circulate.' + k) ?? '' } catch { return '' } }
const inset = side => { const d = $('div'); d.style.cssText = `position:fixed;height:env(safe-area-inset-${side})`; document.body.append(d); const n = d.offsetHeight; d.remove(); return n }
const settings = {
  width, height, top: inset('top'), bottom: inset('bottom'), scale: devicePixelRatio * zoom, touch: matchMedia('(pointer: coarse)').matches ? 1 : 0, tv: tv ? 1 : 0, name: name(),
  origin: location.origin, path: location.pathname, now: Date.now(), ...caps(), token: kept('token'), quality: kept('quality') || 0, volume: kept('volume') || 100, captions: kept('captions'), accent: kept('accent'), caption_size: kept('caption_size') || 100,
}
inside = true
app = lend(Object.entries(settings).map(([k, v]) => `${k}=${String(v).replace(/\n/g, ' ')}`).join('\n'), (p, n) => wasm.circulate_start(p, n))
inside = false
root.setAttribute('role', 'application')
if (later.length) tell(...later.shift())
draw()
