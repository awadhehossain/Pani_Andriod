/**
 * Cloud storage in Firestore. See firestore.rules for the layout.
 * This module (and the Firestore SDK) is only downloaded once someone signs in.
 */
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore'
import { app } from './firebase'
import { sanitizeProfile, type Profile } from './goal'
import type { DayPatch, DeviceData, SnapshotMeta, WaterStore } from './store'
import { sanitizeDays, type DaysMap } from './water'
import type { ReminderWindow } from '../../shared/reminders.js'

let db: Firestore | null = null

function getDb(): Firestore {
  if (db) return db
  if (!app) throw new Error('Firebase is not configured')
  try {
    // Offline cache shared across tabs: drinks logged offline are queued and synced later.
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  } catch {
    db = getFirestore(app)
  }
  return db
}

export interface PushSub {
  endpoint: string
  p256dh: string
  auth: string
}

export class CloudStore implements WaterStore {
  readonly kind = 'cloud' as const
  private readonly db = getDb()
  private readonly uid: string

  constructor(uid: string) {
    this.uid = uid
  }

  private yearRef = (year: number) => doc(this.db, 'users', this.uid, 'years', String(year))
  private userRef = () => doc(this.db, 'users', this.uid)
  private remindRef = () => doc(this.db, 'reminders', this.uid)

  subscribeYear(year: number, onData: (days: DaysMap, meta: SnapshotMeta) => void, onError: (err: unknown) => void) {
    return onSnapshot(
      this.yearRef(year),
      { includeMetadataChanges: true },
      (snap) => onData(sanitizeDays(snap.data()?.days), { pending: snap.metadata.hasPendingWrites }),
      onError,
    )
  }

  async patchDay(year: number, key: string, { g, h, e }: DayPatch) {
    const day: Record<string, unknown> = {}
    if (g !== undefined) day.g = g
    if (h !== undefined) day.h = h ? 1 : deleteField()
    if (e) day.e = Object.fromEntries(Object.entries(e).map(([id, v]) => [id, v === null ? deleteField() : v]))
    await setDoc(this.yearRef(year), { days: { [key]: day }, updatedAt: serverTimestamp() }, { merge: true })
  }

  subscribeProfile(onData: (p: Profile) => void, onError: (err: unknown) => void) {
    return onSnapshot(this.userRef(), (snap) => onData(sanitizeProfile(snap.data())), onError)
  }

  async saveProfile(p: Profile) {
    await setDoc(this.userRef(), { ...p, updatedAt: serverTimestamp() })
  }

  /** Add device-only data to this account. Entries have unique ids, so importing twice can't double-count. */
  async importDevice({ years, profile }: DeviceData) {
    for (const { year, days } of years)
      await setDoc(this.yearRef(year), { days, updatedAt: serverTimestamp() }, { merge: true })
    if (profile.ready && !(await getDoc(this.userRef())).exists()) await this.saveProfile(profile)
  }

  async exportAll(): Promise<{ profile: Profile; years: Record<string, DaysMap> }> {
    const [user, years] = await Promise.all([
      getDoc(this.userRef()),
      getDocs(collection(this.db, 'users', this.uid, 'years')),
    ])
    return {
      profile: sanitizeProfile(user.data()),
      years: Object.fromEntries(years.docs.map((d) => [d.id, sanitizeDays(d.data().days)])),
    }
  }

  async deleteAll() {
    const years = await getDocs(collection(this.db, 'users', this.uid, 'years'))
    await Promise.all(years.docs.map((d) => deleteDoc(d.ref)))
    await deleteDoc(this.remindRef())
    await deleteDoc(this.userRef())
  }

  /** Tell the server when the next reminder is due. */
  async saveReminder(win: ReminderWindow, nextAt: number, lang: string) {
    await setDoc(this.remindRef(), { ...win, lang, nextAt, seenAt: Date.now() }, { merge: true })
  }

  async addPushSub(id: string, sub: PushSub) {
    await setDoc(this.remindRef(), { subs: { [id]: sub } }, { merge: true })
  }

  async stopReminders() {
    await deleteDoc(this.remindRef())
  }
}
