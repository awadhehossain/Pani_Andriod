/**
 * Fills .env.local from android/app/google-services.json, so nobody has to copy keys by hand.
 * Both files stay on this computer: git ignores them.
 */
import { copyFileSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const PACKAGE = 'com.awadhehossain.pani'
/** The web app's public id in Firebase. It is in the website's code too. */
const WEB_APP_ID = '1:535001934303:web:2a33c37e9fb4b7984cbc6a'

const ours = (file) => {
  try {
    const json = JSON.parse(readFileSync(file, 'utf8'))
    const client = json.client?.find((c) => c.client_info?.android_client_info?.package_name === PACKAGE)
    return client ? { json, client } : null
  } catch {
    return null
  }
}

/** Uses the file in android/app, or brings the newest one over from Downloads. */
export function findServices(root, downloads = [join(homedir(), 'Downloads'), join(homedir(), 'OneDrive', 'Downloads'), join(homedir(), 'Desktop')]) {
  const target = join(root, 'android', 'app', 'google-services.json')
  const found = downloads
    .filter(existsSync)
    .flatMap((dir) => readdirSync(dir).filter((f) => /^google-services.*\.json$/i.test(f)).map((f) => join(dir, f)))
    .filter(ours)
    .map((file) => ({ file, at: statSync(file).mtimeMs }))
    .sort((a, b) => b.at - a.at)[0]
  const have = existsSync(target) && ours(target)
  if (found && (!have || found.at > statSync(target).mtimeMs)) {
    copyFileSync(found.file, target)
    console.log(`Took ${found.file}`)
  }
  return ours(target)
}

export function writeKeys(root, { json, client }) {
  const { project_id: id, project_number: number, storage_bucket: bucket } = json.project_info
  const lines = {
    API_KEY: client.api_key?.[0]?.current_key,
    AUTH_DOMAIN: `${id}.firebaseapp.com`,
    PROJECT_ID: id,
    STORAGE_BUCKET: bucket,
    MESSAGING_SENDER_ID: number,
    APP_ID: WEB_APP_ID,
  }
  if (!lines.API_KEY) throw new Error('google-services.json has no API key in it')
  writeFileSync(join(root, '.env.local'), Object.entries(lines).map(([k, v]) => `VITE_FIREBASE_${k}=${v}\n`).join(''))
  // Without this client, Android's account picker can't give the app a sign-in token
  const web = client.oauth_client?.some((c) => c.client_type === 3)
  const signed = client.oauth_client?.some((c) => c.client_type === 1)
  return { web: Boolean(web), signed: Boolean(signed) }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const services = findServices(root)
  if (!services) {
    console.error(`google-services.json for ${PACKAGE} was not found in Downloads or android/app. See the README, step 3.`)
    process.exit(1)
  }
  console.log('Keys written to .env.local', writeKeys(root, services))
}
