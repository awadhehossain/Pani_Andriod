import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/baloo-da-2/600.css'
import '@fontsource/baloo-da-2/700.css'
import '@fontsource/hind-siliguri/400.css'
import '@fontsource/hind-siliguri/500.css'
import '@fontsource/hind-siliguri/600.css'
import './styles.css'
import App from './App'
import { initBackButton } from './lib/backButton'
import { startEffects } from './lib/fx'
import { isNative } from './lib/platform'

startEffects()
if (isNative) {
  document.documentElement.classList.add('is-native')
  initBackButton()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
