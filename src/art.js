// All drawings, as SVG text. Flat shapes, one light from the left.

/* seven-segment digits, drawn like the display over a clinic counter */
const SEG = ['M6 2L10 -2H40L44 2L40 6H10Z', 'M46 4L50 8V36L46 40L42 36V8Z', 'M46 44L50 48V76L46 80L42 76V48Z', 'M6 82L10 78H40L44 82L40 86H10Z', 'M4 44L8 48V76L4 80L0 76V48Z', 'M4 4L8 8V36L4 40L0 36V8Z', 'M6 42L10 38H40L44 42L40 46H10Z']
const DIGIT = { 0: '012345', 1: '12', 2: '01346', 3: '01236', 4: '1256', 5: '02356', 6: '023456', 7: '012', 8: '0123456', 9: '012356', '-': '6' }
const two = (n) => (n ? String(n).padStart(2, '0') : '--')
const digits = (t) => [...t].map((c, i) => `<g transform="translate(${i * 64} 0)">${SEG.map((d, k) => `<path d="${d}" class="${DIGIT[c].includes(k) ? 'on' : 'off'}"/>`).join('')}</g>`).join('')
export function led(n, title) {
  const t = two(n)
  return `<div class="led"><p>${title}</p><svg viewBox="-2 -4 ${t.length * 64 - 8} 92" role="img" aria-label="${n || '–'}">${digits(t)}</svg></div>`
}

/* marigold garland, strung in swags with a mango leaf at each knot */
function strand(x0, x1, y, dip) {
  let out = ''
  const n = Math.round((x1 - x0) / 9)
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = x0 + (x1 - x0) * t, yy = y + 4 * dip * t * (1 - t)
    out += `<circle cx="${x.toFixed(1)}" cy="${yy.toFixed(1)}" r="${5.6 + (i % 2) * 0.7}" fill="${i % 2 ? '#f19a1f' : '#f6b73c'}"/><circle cx="${(x - 1.4).toFixed(1)}" cy="${(yy - 1.4).toFixed(1)}" r="2" fill="#fbd277"/>`
  }
  return out
}
const leaf = (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0C7 9 7 22 0 32C-7 22 -7 9 0 0Z" fill="#3f7350"/><path d="M0 2V28" stroke="#6fa06f" stroke-width="1.2"/></g>`
export function garland(swags = 4, w = 130, dip = 20) {
  let out = ''
  for (let i = 0; i < swags; i++) out += strand(i * w, (i + 1) * w, 6, dip)
  for (let i = 0; i <= swags; i++) out += leaf(i * w, 8, 0.95)
  return `<svg class="garland" viewBox="0 0 ${swags * w} 44" aria-hidden="true">${out}</svg>`
}

/* people on chairs: hair and cloth vary, the patient is always in marigold */
const CLOTH = ['#b5533c', '#3d6f8e', '#7d5a86', '#5c8a5a', '#c08a3e', '#8a4b55'], SKIN = ['#a9714b', '#8d5a3a', '#bd8560']
const chair = (x, y, c = '#e9e2d0') => `<path d="M${x - 15} ${y - 46}h30l-2 28h-26Z" fill="${c}"/><path d="M${x - 17} ${y - 20}h34v6h-34Z" fill="${c}"/><path d="M${x - 14} ${y - 14}l-3 14M${x + 14} ${y - 14}l3 14" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M${x - 5} ${y - 41}v18M${x + 5} ${y - 41}v18" stroke="rgba(23,48,43,.14)" stroke-width="3"/>`
function sitter(x, y, k, me = false) {
  const cloth = me ? '#f6b73c' : CLOTH[k % CLOTH.length], skin = SKIN[k % SKIN.length], bun = k % 3 === 1
  return `<path d="M${x - 13} ${y - 18}c-1 -22 3 -32 13 -32s14 10 13 32Z" fill="${cloth}"/><path d="M${x - 13} ${y - 20}h26c4 0 5 3 4 7l-3 11h-8l1 -9h-14l1 9h-8l-3 -11c-1 -4 0 -7 4 -7Z" fill="${cloth}" style="filter:brightness(.88)"/>
    <path d="M${x - 9} ${y - 2}v2h6M${x + 9} ${y - 2}v2h-6" stroke="#4a3a30" stroke-width="3" stroke-linecap="round" fill="none"/>
    <circle cx="${x}" cy="${y - 59}" r="9.5" fill="${skin}"/><path d="M${x - 10} ${y - 58}c-1 -9 4 -14 10 -14s11 5 10 14c-3 -5 -6 -7 -10 -7s-7 2 -10 7Z" fill="#2b211d"/>${bun ? `<circle cx="${x}" cy="${y - 74}" r="4.5" fill="#2b211d"/>` : ''}`
}
// ahead = how many are before you; me = whether you hold a token; open = it is your turn
export function waitingRow({ ahead, me, open, label }) {
  const seats = 5, show = Math.min(ahead, me ? seats - 1 : seats), rest = ahead - show, y = 128
  let out = `<rect x="2" y="30" width="58" height="98" rx="3" fill="#2c5a51"/><rect x="8" y="36" width="46" height="92" fill="${open ? '#ffe4a3' : '#24463f'}"/>`
  out += open ? '<path d="M8 36l-6 8v92l6 -8Z" fill="#8fbcb0"/><path d="M8 128h46l22 12H-6Z" fill="#ffe4a3" opacity=".7"/>' : '<rect x="8" y="36" width="46" height="92" fill="#8fbcb0"/><rect x="14" y="44" width="34" height="34" rx="2" fill="#a9cdc3"/><circle cx="48" cy="90" r="2.6" fill="#2c5a51"/>'
  for (let i = 0; i < seats; i++) {
    const x = 98 + i * 56, mine = me && i === show
    out += chair(x, y, mine && !open ? '#fffaf0' : undefined)
    if (i < show && !open) out += sitter(x, y, i + ahead) // colours travel with the person as the row moves up
    if (mine && !open) out += `${sitter(x, y, 2, true)}<text x="${x}" y="30" text-anchor="middle" class="you">${label}</text><path d="M${x - 5} 38h10l-5 6Z" fill="#17302b"/>`
  }
  if (open) out += `<g transform="translate(-69 0)">${standing(98, y)}</g>`
  if (rest > 0 && !open) out += `<text x="${me ? 294 : 348}" y="52" class="more" text-anchor="middle">+${rest}</text>` // the ones there is no chair for
  return `<svg class="chairs" viewBox="0 0 350 146" aria-hidden="true">${out}</svg>`
}
const standing = (x, y) => `<path d="M${x - 11} ${y - 22}c-1 -22 2 -34 11 -34s12 12 11 34Z" fill="#f6b73c"/><path d="M${x - 7} ${y - 22}v20M${x + 7} ${y - 22}v20" stroke="#4a3a30" stroke-width="7" stroke-linecap="round"/><circle cx="${x}" cy="${y - 66}" r="9.5" fill="#8d5a3a"/><path d="M${x - 10} ${y - 65}c-1 -9 4 -14 10 -14s11 5 10 14c-3 -5 -6 -7 -10 -7s-7 2 -10 7Z" fill="#2b211d"/>`

/* the street outside the clinic */
export function scene(n, mine) {
  const puff = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`
  const tree = `<path d="M742 742c10 -70 4 -130 -6 -190l26 -4c2 34 6 52 12 66c10 -30 26 -50 50 -70l14 16c-26 26 -42 56 -44 92c-2 34 0 62 8 90Z" fill="#7a5138"/><path d="M742 742c10 -70 4 -130 -6 -190l10 -2c8 62 12 124 8 192Z" fill="#8f6446"/>
    ${[[640, 500, 62], [710, 440, 78], [800, 410, 84], [880, 452, 72], [930, 520, 50], [770, 500, 86], [850, 520, 70], [690, 530, 56]].map(([x, y, r]) => puff(x, y, r, '#4b7a55')).join('')}
    ${[[626, 484, 44], [694, 416, 58], [784, 384, 62], [866, 428, 50], [742, 476, 54], [826, 492, 44]].map(([x, y, r]) => puff(x, y, r, '#639160')).join('')}
    ${[[612, 470, 22], [680, 394, 30], [768, 362, 32], [852, 408, 24], [728, 458, 24]].map(([x, y, r]) => puff(x, y, r, '#7fa96c')).join('')}`
  const bench = `<path d="M600 700h190v12h-190Z" fill="#a4714c"/><path d="M600 664h190v10h-190Z" fill="#b98259"/><path d="M616 664v82M774 664v82" stroke="#6b4a35" stroke-width="8"/>`
  // someone waiting: kurta, crossed ankles, phone in hand
  const person = `<g><path d="M652 744l26 -2M700 746l28 -4" stroke="#4a3129" stroke-width="10" stroke-linecap="round"/><path d="M646 700h62c16 0 22 8 20 20l-6 26h-18l2 -22h-34l-6 20h-20Z" fill="#2c5a51"/>
    <path d="M640 702c-4 -50 2 -86 30 -88c28 -2 38 30 38 88Z" fill="#f6b73c"/><path d="M640 702c-4 -50 2 -86 30 -88c-12 18 -14 50 -12 88Z" fill="#fbd277"/>
    <path d="M690 632c18 16 20 34 16 46l-22 -2" fill="none" stroke="#e09c26" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/><circle cx="704" cy="668" r="8" fill="#a9714b"/>
    <rect x="702" y="640" width="17" height="30" rx="4" fill="#17302b" transform="rotate(12 710 655)"/><rect x="704.500" y="643.500" width="12" height="23" rx="2" fill="#fffaf0" transform="rotate(12 710 655)"/>
    <path d="M664 604h16v16h-16Z" fill="#96623f"/><circle cx="674" cy="588" r="23" fill="#a9714b"/><path d="M650 592c-6 -26 8 -38 26 -38c16 0 26 10 24 24c-10 -8 -20 -8 -32 -6c-4 8 -8 12 -18 20Z" fill="#2b211d"/><path d="M686 588h5M680 600c4 2 7 2 10 0" stroke="#4a2c1c" stroke-width="2.400" stroke-linecap="round" fill="none"/></g>`
  // the token, floating up from the phone
  const ticket = `<g transform="translate(734 560) rotate(6)"><path d="M0 0h74v13a6 6 0 0 0 0 12v45H0V25a6 6 0 0 0 0 -12Z" fill="#fffaf0"/><path d="M8 19h58" stroke="#c9bfa6" stroke-width="2" stroke-dasharray="4 4"/><text x="37" y="59" text-anchor="middle" class="scene-token">${mine}</text></g>`
  const pots = (x) => `<path d="M${x} 716h34l-5 30h-24Z" fill="#b5533c"/><path d="M${x - 3} 710h40v9h-40Z" fill="#c9674e"/><path d="M${x + 17} 712c-18 -10 -22 -32 -16 -44c10 10 16 24 16 44c0 -24 6 -42 18 -52c6 18 0 40 -18 52Z" fill="#4b7a55"/>`
  const clinic = `<path d="M960 282h440v464H960Z" fill="#f9f0dc"/><path d="M1370 282h30v464h-30Z" fill="#eadfc4"/><path d="M960 560h440v186H960Z" fill="#6aa598"/><path d="M960 552h440v10H960Z" fill="#2c5a51"/><path d="M1370 562h30v184h-30Z" fill="#5a9486"/>
    <path d="M944 262h472v24H944Z" fill="#e7d8b5"/><path d="M944 286h472v8H944Z" fill="#cdbb92"/>
    <rect x="1010" y="310" width="330" height="66" rx="6" fill="#2c5a51"/><text x="1194" y="355" text-anchor="middle" class="scene-sign">Sunrise Clinic</text><path d="M1041 328h12v12h12v12h-12v12h-12v-12h-12v-12h12Z" fill="#f6b73c"/>
    <rect x="1186" y="452" width="116" height="294" fill="#2c5a51"/><rect x="1196" y="462" width="96" height="284" fill="#ffe4a3"/><path d="M1196 462l-34 20v276l34 -12Z" fill="#8fbcb0"/><path d="M1204 566v86h14v-34h36v128h14v-180Z" fill="#e2bd73" opacity=".6"/><circle cx="1170" cy="624" r="5" fill="#2c5a51"/>
    <g transform="translate(1186 446) scale(.893)">${strand(0, 65, 6, 14)}${strand(65, 130, 6, 14)}${leaf(0, 6, 0.9)}${leaf(65, 6, 0.9)}${leaf(130, 6, 0.9)}</g>
    <rect x="986" y="404" width="158" height="104" rx="9" fill="#39413f"/><rect x="993" y="411" width="144" height="90" rx="4" fill="#1c0d0a"/><g transform="translate(1023 428) scale(.720 .66)" class="scene-led">${digits(two(n))}</g>
    <rect x="1026" y="588" width="78" height="96" rx="3" fill="#fffaf0"/><g fill="#17302b">${[[1036, 598], [1076, 598], [1036, 638]].map(([x, y]) => `<path d="M${x} ${y}h18v18h-18Z"/><path d="M${x + 4} ${y + 4}h10v10h-10Z" fill="#fffaf0"/><path d="M${x + 6.5} ${y + 6.5}h5v5h-5Z"/>`).join('')}<path d="M1060 600h6v10h-6ZM1060 620h14v6h-14ZM1080 622h10v10h-10ZM1066 636h8v12h-8ZM1082 642h12v8h-12ZM1060 652h16v5h-16ZM1040 664h50v5h-50Z"/></g>
    <rect x="1324" y="452" width="40" height="70" fill="#2c5a51"/><path d="M1329 457h30v60h-30Z" fill="#bcd9d0"/><path d="M1339 457v60M1349 457v60" stroke="#2c5a51" stroke-width="3"/>
    <path d="M1150 746h190v14H1140Z" fill="#e7d8b5"/>${pots(1112)}${pots(1330)}`
  const stall = `<g transform="translate(-6 224) scale(.7)"><path d="M96 596h250v150H96Z" fill="#b5533c"/><path d="M96 596h250v14H96Z" fill="#8f3f2d"/><path d="M110 630h104v92h-104ZM228 630h104v92h-104Z" fill="#c9674e"/><path d="M104 596v-134M338 596v-134" stroke="#6b4a35" stroke-width="8"/>
    ${Array.from({ length: 8 }, (_, i) => `<path d="M${78 + i * 36} 440h36v40a18 14 0 0 1 -36 0Z" fill="${i % 2 ? '#fffaf0' : '#f19a1f'}"/>`).join('')}<path d="M78 432h288v12H78Z" fill="#c97a12"/>
    <path d="M142 596c-6 -30 2 -42 28 -42s34 12 28 42Z" fill="#9aa5a1"/><path d="M196 572c14 0 14 -14 24 -16M152 554c2 -22 36 -22 38 0" stroke="#7d8985" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M160 554h22v-6h-22Z" fill="#7d8985"/>
    ${[250, 274, 298].map((x) => `<path d="M${x} 572h16l-2 24h-12Z" fill="#fffaf0" opacity=".85"/><path d="M${x + 0.800} 579h14.500l-1.500 17h-11.500Z" fill="#b0713e"/>`).join('')}<path d="M164 534c-8 -12 8 -18 0 -32M178 532c-7 -10 7 -16 0 -28" stroke="#fffaf0" stroke-width="4" fill="none" stroke-linecap="round" opacity=".8"/></g>`
  return `<svg class="scene" viewBox="0 0 1440 800" preserveAspectRatio="xMaxYMax slice" role="img" aria-label="Someone waits on a bench under a neem tree with token ${mine} on their phone. The board over the clinic door shows ${n}.">
    <circle cx="1060" cy="190" r="62" fill="#fbe3a6"/><path d="M0 560h110v-60h96v40h120v-76h90v96h120v-44h110v-50h130v70h130v-96h110v120h424v200H0Z" fill="#ecd6ab"/><path d="M0 640c180 -30 320 -20 520 -6s340 -14 460 -4v130H0Z" fill="#cfc596"/>
    <path d="M0 742h1440v58H0Z" fill="#d7b586"/><path d="M0 742h1440v9H0Z" fill="#c29d6c"/>${stall}${clinic}<g opacity=".14"><ellipse cx="700" cy="752" rx="250" ry="12" fill="#17302b"/></g>${tree}${bench}${person}${ticket}
    <path d="M800 200c10 -10 18 -10 24 0c6 -10 14 -10 24 0M870 160c8 -8 14 -8 19 0c5 -8 11 -8 19 0" stroke="#8a7a5a" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`
}
