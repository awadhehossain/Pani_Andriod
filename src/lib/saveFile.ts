import { isNative } from './platform'

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * A browser downloads the file. An Android app can't, so it keeps a copy in the phone's Documents/Pani folder
 * where the phone allows that, then opens Android's share sheet. Returns whether the copy was kept.
 */
export async function saveFile(content: string | Blob, filename: string, type: string): Promise<boolean> {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  if (!isNative) {
    download(blob, filename)
    return false
  }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')])
  const data = await toBase64(blob)
  const kept = await Filesystem.writeFile({ path: `Pani/${filename}`, data, directory: Directory.Documents, recursive: true }).then(
    () => true,
    (err) => {
      console.warn('Not kept in Documents', err)
      return false
    },
  )
  const { uri } = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache })
  try {
    await Share.share({ title: filename, files: [uri] })
  } catch (err) {
    // Closing the share sheet is reported as an error
    if (!/cancel/i.test(String((err as Error)?.message))) throw err
  }
  return kept
}
