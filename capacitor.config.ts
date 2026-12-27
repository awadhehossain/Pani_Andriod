/// <reference types="@capacitor-firebase/authentication" />
/// <reference types="@capacitor/local-notifications" />
/// <reference types="@capacitor/splash-screen" />
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.awadhehossain.pani',
  appName: 'Pani',
  webDir: 'dist',
  // Behind the page, so there is no white flash at start-up
  backgroundColor: '#0a3346',
  android: { webContentsDebuggingEnabled: false },
  plugins: {
    // The page runs under the status and navigation bars and pads itself with --safe-area-inset-*
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DEFAULT' },
    SplashScreen: { launchShowDuration: 900, launchAutoHide: false, showSpinner: false },
    // Android's own Google account picker. The Firebase JS SDK then holds the session, as on the website.
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] },
    LocalNotifications: { smallIcon: 'ic_stat_pani', iconColor: '#0A6BA3' },
  },
}

export default config
