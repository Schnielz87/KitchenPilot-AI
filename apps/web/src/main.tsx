import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { initStore } from './lib/store';
import { platform } from './lib/platform';
import './styles.css';

void initStore();
if ('serviceWorker' in navigator && platform() === 'web' && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch(() => { /* optional */ });
}
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
