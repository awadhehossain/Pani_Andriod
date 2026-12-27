/**
 * Reminders in the Android app. Android's own alarm clock delivers them, so they need no server,
 * no internet and no open app. Each has a button that logs a glass.
 */
import { isNative } from './platform'

const CHANNEL = 'water'
const ACTIONS = 'WATER'
const DRANK = 'drank'
const FIRST_ID = 1000

export type Permission = 'granted' | 'denied' | 'ask'
export interface ReminderText {
  title: string
  body: string
  /** The button, such as "Drank 250 ml". */
  button: string
  channel: string
}

let plugin: Promise<typeof import('@capacitor/local-notifications')> | null = null
/** Gives the module, not the plugin: a plugin answers to any name, `then` included, so a promise can't hold one. */
const load = () => (plugin ??= import('@capacitor/local-notifications'))

const read = (display: string): Permission => (display === 'granted' || display === 'denied' ? display : 'ask')

export async function getPermission(): Promise<Permission> {
  if (!isNative) return 'ask'
  return read((await (await load()).LocalNotifications.checkPermissions()).display)
}
export async function requestPermission(): Promise<Permission> {
  if (!isNative) return 'ask'
  return read((await (await load()).LocalNotifications.requestPermissions()).display)
}

let queue: Promise<unknown> = Promise.resolve()

/** Replace every booked reminder with these times (none = switch them off). Calls run one after another. */
export function bookReminders(times: number[], text: ReminderText, ml: number): Promise<unknown> {
  if (!isNative) return Promise.resolve()
  queue = queue
    .then(async () => {
      const { LocalNotifications: ln } = await load()
      const { notifications: old } = await ln.getPending()
      if (old.length) await ln.cancel({ notifications: old.map(({ id }) => ({ id })) })
      // Opening the app answers whatever is still showing
      await ln.removeAllDeliveredNotifications()
      if (!times.length) return
      await ln.createChannel({ id: CHANNEL, name: text.channel, importance: 4, visibility: 1, vibration: true })
      await ln.registerActionTypes({ types: [{ id: ACTIONS, actions: [{ id: DRANK, title: text.button }] }] })
      await ln.schedule({
        notifications: times.map((at, i) => ({
          id: FIRST_ID + i,
          title: text.title,
          body: text.body,
          channelId: CHANNEL,
          actionTypeId: ACTIONS,
          smallIcon: 'ic_stat_pani',
          iconColor: '#0A6BA3',
          autoCancel: true,
          // A few minutes either way is fine for a glass of water, so no special alarm permission is asked for
          isExactNotification: false,
          schedule: { at: new Date(at), allowWhileIdle: true },
          extra: { ml },
        })),
      })
    })
    .catch((err) => console.error('Could not book reminders', err))
  return queue
}

/** `ml` is set when the "Drank" button was pressed, and null when the notification itself was tapped. */
export async function onReminderTap(listener: (ml: number | null) => void): Promise<() => void> {
  if (!isNative) return () => {}
  const handle = await (await load()).LocalNotifications.addListener('localNotificationActionPerformed', ({ actionId, notification }) => {
    const ml = Number((notification?.extra as { ml?: unknown } | undefined)?.ml)
    listener(actionId === DRANK && ml > 0 ? ml : null)
  })
  return () => void handle.remove()
}
