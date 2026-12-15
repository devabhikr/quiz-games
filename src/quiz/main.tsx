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
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* offline mode is optional */
    });
  });
}
