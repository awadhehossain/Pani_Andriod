# পানি · Pani for Android

The Android version of [Pani](https://pani-water-tracker.vercel.app), a daily water tracker in Bangla and English. Choose how much is in the glass, press **Drink**, and the man at the table drinks it while your goals fill.

It uses the same Firebase project as the website, so signing in with the same Google account keeps the phone and the website in step.

![Today, Goals, Calendar and Settings in the app](./docs/app.jpg)

Website code: [awadhehossain/Drinking_Water_Tracker](https://github.com/awadhehossain/Drinking_Water_Tracker)

## What the app adds

- **Reminders with the app closed.** Android's own alarms deliver them, with no server and no internet. They count from your last drink and stop for the day once the goal is met.
- **Log a glass from the reminder.** Each one has a button such as **I drank 250 ml**. It opens the app, and he drinks it.
- **Android's Google account picker** instead of a browser window.
- **Reports to share.** A PDF or CSV is kept in `Documents/Pani` where the phone allows it, and opens in Android's share sheet.
- **Behaves like an app.** The back button closes what is open, then returns to Today, then leaves. There is a small vibration with each drink, a splash screen, and a themed icon on Android 13 and newer.

Everything else is the same as on the website: daily, weekly, monthly and yearly goals, the streak, the calendar, Ramadan mode, light and dark, and use without an account. It works offline.

Needs Android 8 or newer.

## Build the APK on Windows

### 1. Install once

- [Node.js](https://nodejs.org) 24 or newer
- [Android Studio](https://developer.android.com/studio). Open it once so it can install the Android SDK.

### 2. Get the code

```powershell
git clone https://github.com/awadhehossain/Pani_Andriod.git
```

Or press **Code**, **Download ZIP** on this page and extract it.

### 3. Download `google-services.json`

In the [Firebase console](https://console.firebase.google.com/project/pani-water-tracker/settings/general/android:com.awadhehossain.pani), open **Project settings**, then **Pani Android**, and press **google-services.json**. Leave it in Downloads. The build finds it there, and git ignores it.

Building on a different computer? Add that computer's debug SHA-1 on the same page first, or Google sign-in will fail:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android
```

### 4. Double-click `build-apk.bat`

It installs what it needs, builds, and leaves **`Pani.apk`** in this folder. The first time takes a few minutes. If something goes wrong, the reason is in `build.log`.

### 5. Put it on the phone

Send `Pani.apk` to the phone, open it, and allow installing from that app when Android asks. Later versions install over it and keep your data.

## Work on the code

```powershell
npm install
npm run dev            # the screens in a browser
npm test
npm run android        # build and copy into the Android project
npm run android:open   # open it in Android Studio
```

| Folder | What is in it |
|---|---|
| `src/scene` | The man, the glass, the furniture and the drinking motion (Three.js) |
| `src/components` | The screens |
| `src/lib/nativeNotify.ts`, `schedule.ts` | Booking reminders with Android, and working out their times |
| `src/lib/saveFile.ts` | Saving and sharing files |
| `src/hooks/useAuth.ts` | Google sign-in on Android and in a browser |
| `android` | The native project |
| `scripts` | The one-click build |

**Built with** React 19, TypeScript, Vite, Three.js, Firebase and Capacitor 9.

## If something doesn't work

| Problem | What to do |
|---|---|
| Google sign-in fails | The SHA-1 of the computer that built the APK isn't in Firebase. Add it, download `google-services.json` again, and build again. |
| Reminders don't arrive | Check **Settings, Apps, Pani, Notifications**. Xiaomi, Vivo, Oppo and Realme phones also stop apps to save battery: set **Battery** to **Unrestricted**. |
| Reminders are a few minutes late | That is normal. Android groups alarms to save battery. |
| Reminders stopped after a week | They are booked seven days ahead. Open the app and the next week is booked. |

## For Google Play

Raise `versionCode` in `android/app/build.gradle`, then use **Build, Generate Signed App Bundle** in Android Studio with your own key. Keep a backup of that key and never commit it. Add the Play signing SHA-1 to Firebase, or sign-in will fail for people who install from Play.
