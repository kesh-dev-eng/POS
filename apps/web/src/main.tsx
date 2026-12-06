import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Sync persisted theme before first paint
try {
  const raw = localStorage.getItem('hardware-pos-auth');
  if (raw) {
    const parsed = JSON.parse(raw) as { state?: { theme?: string } };
    if (parsed.state?.theme === 'dark') {
      document.documentElement.classList.add('dark');
    }
  }
} catch {
  // ignore
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
