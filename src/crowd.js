// Background of the start page: lines of people stepping forward together, the way a queue does.
// The yellow dot is you. Scrolling walks it to the phone; on your turn, green spreads from there.
const LINES = 6, GAP = 1 / 14, YOU = 4
const ease = (x) => 1 - (1 - x) ** 3
export function crowd(canvas, still, words) { // words: the elements to keep clear of, so text stays readable
  const c = canvas.getContext('2d')
  let w = 0, h = 0, progress = 0, walked = 0, green = 0, turn = false, frame = 0, last = 0, seen = false
  const point = (i, u) => { const y = h * (0.24 + i * 0.15), lift = h * 0.34; return [-60 + (w + 120) * u, y - 2 * u * (1 - u) * lift] }
  function draw(now) {
    const dt = Math.min(50, now - last); last = now
    const k = still ? 1 : 1 - Math.exp(-dt / 160)
    walked += (progress - walked) * k; green += ((turn ? 1 : 0) - green) * (still ? 1 : 1 - Math.exp(-dt / 260))
    const beat = still ? 0 : now / 2600, step = (Math.floor(beat) + ease(Math.min(1, (beat % 1) * 2.2)) + walked * 6) * GAP
    const top = canvas.getBoundingClientRect().top, boxes = words().map((el) => el.getBoundingClientRect())
    const clear = (x, y) => Math.min(1, ...boxes.map((b) => Math.max(0, Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - top - y, 0, y - b.bottom + top)) - 10) / 60))
    c.clearRect(0, 0, w, h)
    if (green > 0.004) { c.fillStyle = '#2fd27a'; c.beginPath(); c.arc(w / 2, h / 2, green * Math.hypot(w, h) * 0.52, 0, 7); c.fill() }
    for (let i = 0; i < LINES; i++) {
      c.fillStyle = '#0b0b0d'
      for (let u = 0; u < 1; u += 10 / (w + 120)) { const [x, y] = point(i, u); c.globalAlpha = 0.16 * clear(x, y); c.fillRect(x, y, 2, 2) }
      c.strokeStyle = '#0b0b0d'; c.lineWidth = 2.5; c.fillStyle = green > 0.5 ? '#2fd27a' : '#f6f6f7'
      for (let n = 0; n < 14; n++) {
        const [x, y] = point(i, (n * GAP + step + i * 0.031) % 1), a = clear(x, y)
        if (!a) continue
        c.beginPath(); c.arc(x, y, 6, 0, 7); c.globalAlpha = a; c.fill(); c.globalAlpha = 0.22 * a; c.stroke()
      }
      c.globalAlpha = 1
    }
    const [x, y] = point(YOU, 0.06 + walked * 0.44)
    c.beginPath(); c.arc(x, y, 15, 0, 7); c.fillStyle = '#0b0b0d'; c.fill(); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = '#ffc933'; c.fill()
    frame = seen && !still ? requestAnimationFrame(draw) : 0
  }
  const poke = () => { if (!frame) frame = requestAnimationFrame(draw) }
  new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio); w = canvas.clientWidth; h = canvas.clientHeight; canvas.width = w * d; canvas.height = h * d; c.setTransform(d, 0, 0, d, 0, 0); poke() }).observe(canvas)
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) poke() }).observe(canvas) // rests when off screen
  return (p, isTurn) => { progress = p; turn = isTurn; poke() }
}
