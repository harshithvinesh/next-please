import { LANGS, TEXT } from './i18n.js'

// Uses the voices the TV or computer already has. A language without one is skipped: another language's voice would only mangle it.
const synth = globalThis.speechSynthesis
export const ORDER = ['te', 'hi', 'en']
export const voiceFor = (lang, voices) => voices.find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang && /in$/i.test(v.lang)) || voices.find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang)

export const canSpeak = Boolean(synth)
export async function voices() { // Chrome fills the list a moment after the page opens
  if (synth.getVoices().length) return synth.getVoices()
  await new Promise((r) => { synth.addEventListener('voiceschanged', r, { once: true }); setTimeout(r, 1500) })
  return synth.getVoices()
}
export const missing = (list) => ORDER.filter((l) => !voiceFor(l, list)).map((l) => LANGS[l])
export function announce(number) {
  synth.cancel() // the newest token matters most
  for (const l of ORDER) {
    const voice = voiceFor(l, synth.getVoices()); if (!voice) continue
    const u = new SpeechSynthesisUtterance(TEXT[l].call(number)); u.voice = voice; u.lang = voice.lang; u.rate = 0.9
    synth.speak(u)
  }
}
