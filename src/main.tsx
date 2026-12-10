import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import App from './app/App'
import './styles/global.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Hash-based addresses (…/#/vault) so pages work offline and on GitHub Pages. */}
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
)
