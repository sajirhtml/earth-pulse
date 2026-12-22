import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AuthProvider from './shared/auth/AuthProvider.jsx'
import NoticeProvider from './shared/ui/NoticeProvider.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <NoticeProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </NoticeProvider>
  </StrictMode>,
)
