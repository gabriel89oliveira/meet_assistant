import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import './g4/tokens.css'
import './g4/components.css'
import './styles.css'
import App from './App'
import { MiniView } from './components/MiniView'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {window.location.hash === '#mini' ? <MiniView /> : <App />}
  </StrictMode>
)
