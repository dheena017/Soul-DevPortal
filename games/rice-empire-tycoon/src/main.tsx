import { createRoot } from 'react-dom/client';
import '@fontsource/lilita-one';
import '@fontsource-variable/fredoka';
import './index.css';
import { App } from './App';
import { boot } from './boot';
import { game } from './store';

// Test hook for local development; removed from the published build.
if (import.meta.env.DEV) Object.assign(window, { __game: game });

void boot(() => createRoot(document.getElementById('root')!).render(<App />));
