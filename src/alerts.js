import { pushKey, saveAlert } from './api.js'

const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const works = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
// ask: can be turned on · iphone: only after adding the page to the home screen · blocked: said no before · none: this browser can't
export function alertStatus() {
  if (works) return Notification.permission === 'denied' ? 'blocked' : 'ask'
  return iPhone && !navigator.standalone ? 'iphone' : 'none'
}
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function turnOnAlerts(id, secret, lang) {
  if ((await Notification.requestPermission()) !== 'granted') return false
  await navigator.serviceWorker.register('/sw.js')
  const reg = await navigator.serviceWorker.ready
  const options = { userVisibleOnly: true, applicationServerKey: bytes(await pushKey()) }
  const sub = await reg.pushManager.subscribe(options).catch(async (e) => { // signed up earlier with another key
    const old = await reg.pushManager.getSubscription(); if (!old) throw e
    await old.unsubscribe(); return reg.pushManager.subscribe(options)
  })
  await saveAlert(id, secret, sub.toJSON(), lang)
  return true
}
