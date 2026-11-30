const SR = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

// Persian dictation into the input; it never sends. Returns a stop function.
export function listen({ onText, onEnd, onUnsupported }) {
  const r = new SR();
  r.lang = 'fa-IR';
  r.interimResults = true;
  r.onresult = e => onText([...e.results].map(x => x[0].transcript).join(''));
  r.onerror = e => { if (e.error === 'language-not-supported') onUnsupported(); };
  r.onend = onEnd;
  r.start();
  return () => r.stop();
}
