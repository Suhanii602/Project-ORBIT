import { askGemini, geminiEnabled, type SatFacts, type Turn } from './gemini';

// Desktop: a box that is visible whenever a satellite is selected.
// Mobile:  a bottom panel that is opened with open() and closed with the X button.
export function createAskPanel(opts: { mobile?: boolean } = {}) {
  const mobile = !!opts.mobile;
  let sat: SatFacts | null = null;
  let history: Turn[] = [];
  let busy = false;
  let wanted = !mobile; // on mobile the panel stays closed until open() is called

  const root = document.createElement('div');
  root.style.cssText = mobile
    ? 'position:fixed;left:0;right:0;bottom:0;z-index:60;display:none;box-sizing:border-box;' +
      'max-height:60vh;overflow:auto;padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 12px);' +
      'background:rgba(5,13,26,.97);color:#e8f1ff;font:14px system-ui,sans-serif;' +
      'border-radius:16px 16px 0 0;border-top:1px solid #1d4660;box-shadow:0 -10px 40px rgba(0,0,0,.6);'
    : 'position:absolute;left:50%;transform:translateX(-50%);bottom:12px;z-index:6;display:none;' +
      'width:min(420px,92vw);padding:10px 14px;background:rgba(5,13,26,.92);color:#e8f1ff;' +
      'font:14px system-ui,sans-serif;border-radius:12px;border:1px solid #14384f;';

  const titleRow = document.createElement('div');
  titleRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;';
  const title = document.createElement('div');
  title.style.cssText = 'font-weight:600;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
  titleRow.appendChild(title);
  if (mobile) {
    const x = document.createElement('button');
    x.type = 'button';
    x.textContent = '✕';
    x.setAttribute('aria-label', 'Close');
    x.style.cssText = 'border:0;background:transparent;color:#cfe4ff;font-size:18px;padding:4px 8px;cursor:pointer;';
    x.onclick = () => close();
    titleRow.appendChild(x);
  }

  const log = document.createElement('div');
  log.style.cssText = 'max-height:30vh;overflow:auto;display:flex;flex-direction:column;gap:6px;';
  const chips = document.createElement('div');
  chips.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;margin:6px 0;';
  const form = document.createElement('form');
  form.style.cssText = 'display:flex;gap:6px;';
  const input = document.createElement('input');
  input.placeholder = 'Ask about this satellite…';
  // font-size 16px stops Android/iOS from zooming the page when the input is focused
  input.style.cssText =
    'flex:1;min-width:0;padding:8px;border-radius:8px;border:1px solid #1d4660;background:#0a1626;color:inherit;font-size:16px;';
  const send = document.createElement('button');
  send.textContent = 'Ask';
  send.style.cssText =
    'padding:8px 12px;border-radius:8px;border:0;background:#19c3f0;color:#02060f;cursor:pointer;';
  form.append(input, send);
  const notice = document.createElement('div');
  notice.style.cssText = 'display:none;font-size:13px;color:#ffcf6b;line-height:1.4;';
  notice.textContent =
    'Gemini is not available: no API key was found in this build. Add VITE_GEMINI_KEY in your hosting ' +
    'environment variables, then redeploy.';
  root.append(titleRow, notice, log, chips, form);
  document.body.appendChild(root);

  function render() {
    // With no key we still show a short note (on desktop) so a missing key is easy to spot.
    root.style.display = sat && wanted ? 'block' : 'none';
    const on = geminiEnabled;
    notice.style.display = on ? 'none' : 'block';
    log.style.display = on ? 'flex' : 'none';
    chips.style.display = on ? 'flex' : 'none';
    form.style.display = on ? 'flex' : 'none';
  }

  function bubble(text: string, mine: boolean) {
    const b = document.createElement('div');
    b.textContent = text;
    b.style.cssText =
      'padding:6px 10px;border-radius:10px;white-space:pre-wrap;' +
      (mine ? 'background:#0f3550;align-self:flex-end;' : 'background:#111d2e;');
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }

  async function ask(q: string) {
    if (!sat || busy || !q.trim()) return;
    busy = true;
    bubble(q, true);
    const wait = bubble('Thinking…', false);
    try {
      const a = await askGemini(sat, history, q);
      wait.textContent = a;
      history.push({ role: 'user', text: q }, { role: 'model', text: a });
    } catch (e) {
      wait.textContent = 'Could not reach Gemini. ' + (e as Error).message;
    }
    busy = false;
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = input.value;
    input.value = '';
    ask(q);
  });

  for (const q of ['Who built it?', 'What does it do?', 'Fun fact?', 'Quiz me!']) {
    const c = document.createElement('button');
    c.type = 'button';
    c.textContent = q;
    c.style.cssText =
      'padding:4px 8px;border-radius:999px;border:1px solid #1d4660;background:transparent;color:inherit;cursor:pointer;font-size:12px;';
    c.onclick = () =>
      ask(q === 'Quiz me!' ? 'Ask me one multiple-choice trivia question about this satellite.' : q);
    chips.appendChild(c);
  }

  function open() {
    wanted = true;
    render();
  }
  function close() {
    if (mobile) wanted = false;
    render();
  }

  // Called every second with fresh numbers; only resets the chat when the satellite changes.
  function setSatellite(next: SatFacts | null) {
    if (!next) {
      sat = null;
      if (mobile) wanted = false;
      render();
      return;
    }
    if (!sat || sat.norad !== next.norad) {
      history = [];
      log.innerHTML = '';
      if (mobile) wanted = false; // a different satellite closes the panel
    }
    sat = next;
    title.textContent = `✦ Ask Gemini about ${next.name}`;
    render();
  }

  return { setSatellite, open, close, enabled: geminiEnabled };
}