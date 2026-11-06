/* Bike Lane Watch TO: starts the page. No accounts, no database.
 * Start reading at src/app/App.tsx; docs/architecture.md has the map of the code.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './styles/index.css';

const demo = new URLSearchParams(location.search).has('demo');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App demo={demo} />
  </StrictMode>,
);
