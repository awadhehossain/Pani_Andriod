/** Builds Pani.apk from start to finish. On Windows, double-click build-apk.bat. Details go to build.log. */
import { spawnSync } from 'node:child_process'
import { appendFileSync, copyFileSync, existsSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PACKAGE, findServices, writeKeys } from './keys.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const win = process.platform === 'win32'
const log = join(root, 'build.log')
writeFileSync(log, `Pani build, ${new Date().toISOString()}, Node ${process.version}, ${process.platform}\n`)
const note = (s) => {
  console.log(s)
  appendFileSync(log, `${s}\n`)
}
const stop = (why) => {
  note(`\nSTOPPED: ${why}\nDetails are in build.log`)
  process.exit(1)
}
const first = (paths) => paths.find((p) => p && existsSync(p))

if (Number(process.versions.node.split('.')[0]) < 24) stop(`Node.js 24 or newer is needed, this is ${process.version}. Get it from https://nodejs.org`)

const { env } = process
const java = first(
  [env.PANI_JBR, 'D:\\Android Studio\\jbr', env.ProgramFiles && join(env.ProgramFiles, 'Android', 'Android Studio', 'jbr'), 'C:\\Android Studio\\jbr', env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Programs', 'Android Studio', 'jbr'), env.JAVA_HOME],
)
if (!java) stop('Android Studio was not found. Install it, or set PANI_JBR to its jbr folder.')
const sdk = first([env.ANDROID_HOME, env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Android', 'Sdk'), join(homedir(), 'Android', 'Sdk')])
if (!sdk) stop('The Android SDK was not found. Open Android Studio once so it can install it.')
note(`Java: ${java}\nAndroid SDK: ${sdk}`)

const run = (step, command, cwd = root) => {
  note(`\n${step} ...`)
  const started = Date.now()
  const r = spawnSync(command, { cwd, shell: true, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...env, JAVA_HOME: java, ANDROID_HOME: sdk } })
  appendFileSync(log, `$ ${command}\n${r.stdout ?? ''}\n${r.stderr ?? ''}\n`)
  if (r.status !== 0) {
    console.log(`${r.stdout ?? ''}\n${r.stderr ?? ''}`.trim().split('\n').slice(-25).join('\n'))
    stop(`"${step}" did not finish.`)
  }
  note(`   done in ${Math.round((Date.now() - started) / 1000)} s`)
}

const services = findServices(root)
if (!services) stop(`google-services.json for ${PACKAGE} is not in your Downloads folder. Download it from Firebase first (README, step 3).`)
const { web, signed } = writeKeys(root, services)
if (!web || !signed) note('NOTE: google-services.json has no sign-in client for this computer. Google sign-in will fail until the SHA-1 is in Firebase and the file is downloaded again.')

run('1 of 4  Getting the parts it needs', 'npm install --no-audit --no-fund')
run('2 of 4  Building the app', 'npm run build')
run('3 of 4  Copying it into the Android project', 'npx cap sync android')
run('4 of 4  Making the APK (the first time takes a few minutes)', `${win ? '.\\gradlew.bat' : './gradlew'} assembleDebug --console=plain`, join(root, 'android'))

const apk = join(root, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
if (!existsSync(apk)) stop('The build finished but the APK is missing.')
copyFileSync(apk, join(root, 'Pani.apk'))
note(`\nREADY: ${join(root, 'Pani.apk')} (${(statSync(apk).size / 1048576).toFixed(1)} MB)`)
