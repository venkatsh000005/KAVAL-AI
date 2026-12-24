/// <reference types="vite/client" />
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

/* Self-hosted fonts: bundled at build time so the application never blocks on a
   third-party font CDN, which matters for an offline-capable deployment. */
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/500.css';
import '@fontsource/noto-sans-tamil/600.css';

import './index.css';
import './InstallKaval';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);


if (
    import.meta.env.PROD &&
    window.isSecureContext &&
    'serviceWorker' in navigator
) {
    navigator.serviceWorker
        .register('/kaval-sw.js')
        .then(() => console.log('KAVAL PWA registered'))
        .catch(() => console.warn('Offline fallback unavailable'));
}
