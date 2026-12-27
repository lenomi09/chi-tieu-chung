import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ConfirmProvider } from '@/components/ui/confirm-dialog'
import { ErrorBoundary } from '@/components/ui/error-boundary'
import { AppStateProvider } from '@/context/AppStateContext'
import { ThemeProvider } from '@/context/ThemeContext'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* ErrorBoundary ngoài cùng: bắt cả lỗi của các Provider, không chỉ App. */}
    <ErrorBoundary>
      <ThemeProvider>
        <ConfirmProvider>
          <AppStateProvider>
            <App />
          </AppStateProvider>
        </ConfirmProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </StrictMode>
)
