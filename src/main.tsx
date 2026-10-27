import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import './app/global.css';

// ?demo shows sample data (with a banner), without touching Bluesky or the Worker.
const demo = new URLSearchParams(location.search).has('demo');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App demo={demo} />
  </StrictMode>,
);
