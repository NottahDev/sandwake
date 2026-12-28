// For hands without a keyboard: something to touch to pause, and what happens when the phone goes in a pocket.
import './pocket.css';
/** key: main.js's own key handler, so this pauses exactly the way Esc does. playing: is there anything to pause? online: other people are in it, so it may not stop */
export function pocket({ key, audio, playing, online }) {
  const $ = i => document.getElementById(i), b = document.createElement('button'); b.id = 'tPause'; b.setAttribute('aria-label', 'Pause'); b.append(document.createElement('i'), document.createElement('i')); $('touch').append(b);
  b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); key('Escape'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { audio.c?.resume?.(); return; } audio.c?.suspend?.(); if (playing() && !online() && $('pause').hidden) key('Escape'); });
}
