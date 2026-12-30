import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import './index.css';

// Activate non-blocking Google Fonts stylesheet without inline script handlers (CSP-safe)
document.querySelectorAll<HTMLLinkElement>('link[data-async-font="true"]').forEach((link) => {
  link.media = 'all';
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
