import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QuizApp } from './QuizApp';
import './quiz.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QuizApp />
  </StrictMode>,
);

// Works offline after the first visit (production builds only).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  // A page that was already open when a new version came out: offer a reload.
  // (The first visit also gets a controller, but there was none before it.)
  let hadController = !!sw.controller;
  sw.addEventListener('controllerchange', () => {
    if (hadController) showUpdateBar();
    hadController = true;
  });
  window.addEventListener('load', () => {
    sw.register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        // Look for a new version whenever the app comes back to the front.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
        });
      })
      .catch(() => {
        /* offline mode is optional */
      });
  });
}

function showUpdateBar() {
  if (document.querySelector('.qz-update')) return;
  const bar = document.createElement('div');
  bar.className = 'qz-update';
  bar.setAttribute('role', 'status');
  bar.textContent = 'A new version of Quiz Games is ready. ';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn primary';
  btn.textContent = 'Reload';
  btn.onclick = () => location.reload();
  bar.appendChild(btn);
  document.body.appendChild(bar);
}
