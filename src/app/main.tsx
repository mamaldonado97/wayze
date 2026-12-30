// Bundled with the app so text renders offline and nothing is requested from Google Fonts.
// Only the Latin alphabets: names in others use the device's own font.
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-ext-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-ext-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-ext-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/inter/latin-ext-700.css';
// Titles only, in a single weight.
import '@fontsource/fredoka/latin-600.css';
import '@fontsource/fredoka/latin-ext-600.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { createAppDependencies } from './appDependencies';
import { startAppUpdates } from './appUpdates';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

const appUpdates = startAppUpdates({
  register: registerSW,
  reload: () => {
    window.location.reload();
  },
});

createRoot(rootElement).render(
  <StrictMode>
    <App dependencies={createAppDependencies()} appUpdates={appUpdates} />
  </StrictMode>,
);
