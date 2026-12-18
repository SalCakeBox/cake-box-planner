/* Connects the planner page to the desktop app: save dialogs, AI, update prompt, version label. */
(function () {
  const D = window.cbDesktop;
  if (!D) return;

  // The planner was written for a browser page that talks to "claude"; here the same two helpers are provided by the app.
  window.claude = {
    use: async (name) => {
      if (name === 'downloads') {
        return {
          save: async (o) => {
            const r = await D.save(o.filename, o.data);
            if (r && r.canceled) { const e = new Error('cancelled'); e.code = 'declined'; throw e; }
            return r;
          }
        };
      }
      if (name === 'sample') {
        return async (prompt, o) => {
          if (!(await D.hasKey())) { openKey(); const e = new Error('no key'); e.code = 'not_granted'; throw e; }
          const r = await D.ai({ prompt });
          if (r.error) {
            if (r.error === 'no_key' || r.status === 401) { openKey(); const e = new Error('key'); e.code = 'not_granted'; throw e; }
            toastMsg(r.error); throw new Error(r.error);
          }
          if (o && o.onText) o.onText({ text: r.text, delta: r.text });
          return { text: r.text, truncated: !!r.truncated };
        };
      }
      return null;   // dictation etc. are not part of the desktop app
    }
  };

  const css = document.createElement('style');
  css.textContent = '#updb{position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:400;background:#532B57;color:#FDF7E5;border:2px solid #F8DBE1;border-radius:14px;padding:10px 14px;display:none;gap:12px;align-items:center;font:700 14px Nunito,system-ui,sans-serif;box-shadow:0 8px 26px #0006;max-width:94vw}#updb.on{display:flex}#updb button{border:0;border-radius:999px;padding:7px 14px;font:800 13px Nunito,system-ui,sans-serif;cursor:pointer;background:#F8DBE1;color:#532B57}#updb button.l{background:transparent;color:#D7C2DE;text-decoration:underline}.cbv{font-size:11px;color:var(--mut);margin:10px 0 0}';
  document.head.appendChild(css);

  function toastMsg(t) { const e = document.querySelector('#toast'); if (e) { e.textContent = t; e.style.display = 'block'; setTimeout(() => (e.style.display = 'none'), 3500); } }

  let bar, timer;
  function show(text, buttons, autoHide) {
    if (!bar) { bar = document.createElement('div'); bar.id = 'updb'; document.body.appendChild(bar); }
    clearTimeout(timer);
    bar.innerHTML = '<span></span>';
    bar.firstChild.textContent = text;
    (buttons || []).forEach(([label, fn, link]) => { const b = document.createElement('button'); b.textContent = label; if (link) b.className = 'l'; b.onclick = fn; bar.appendChild(b); });
    bar.classList.add('on');
    if (autoHide) timer = setTimeout(hide, autoHide);
  }
  const hide = () => bar && bar.classList.remove('on');

  D.onUpdate((u) => {
    if (u.state === 'available') show('Version ' + u.version + ' is available.', [['Update now', () => D.updDownload()], ['Later', hide, true]]);
    else if (u.state === 'progress') show('Downloading the update… ' + u.percent + '%');
    else if (u.state === 'ready') show('Update ready – restart to finish. Your notes and files stay safe.', [['Restart & install', () => D.updInstall()], ['Later', hide, true]]);
    else if (u.state === 'fallback') show('The download page has opened – install the new version over this one. Your notes and files stay safe.', [['OK', hide]]);
    else if (u.state === 'none') show('You have the latest version (' + u.version + ').', [], 4000);
    else if (u.state === 'error') show('Could not check for updates right now. Please try again later.', [['OK', hide]]);
  });

  function openKey() {
    if (document.querySelector('#keyOv')) return;
    const o = document.createElement('div');
    o.className = 'ov show'; o.id = 'keyOv'; o.style.zIndex = 250;
    o.innerHTML = '<div class="modal"><h2>AI connection</h2><p style="margin:0 0 6px">Translate, “Create a better version” and email/letter help use Claude. Paste your Anthropic API key once – it is stored encrypted on this computer only.</p><label for="ky">API key</label><input id="ky" type="password" placeholder="sk-ant-…" autocomplete="off"><div class="row"><button class="pri" id="kys">Save</button><button class="gh" id="kyc">Cancel</button></div></div>';
    document.body.appendChild(o);
    const close = () => o.remove();
    o.querySelector('#kyc').onclick = close;
    o.querySelector('#kys').onclick = async () => { await D.setKey(o.querySelector('#ky').value); close(); toastMsg(o.querySelector('#ky').value ? 'AI connection saved' : 'AI key removed'); };
    o.querySelector('#ky').focus();
  }
  D.onOpenKey(openKey);

  document.addEventListener('DOMContentLoaded', () => {
    const side = document.querySelector('.side');
    if (side) { const p = document.createElement('p'); p.className = 'cbv'; p.textContent = 'Cake Box Planner · Version ' + D.version; side.appendChild(p); }
  });
})();
