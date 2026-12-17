(() => {
  const STORAGE_KEY = 'school-eval-1448-done-v1';
  const TOKEN_KEY = 'school-eval-1448-github-token';
  const REPO = 'fa78383012760al-cell/school-observatory-1448-final';
  const BRANCH = 'main';
  const REMOTE_PATH = 'data/evaluation-state.json';
  const API_BASE = `https://api.github.com/repos/${REPO}`;
  const DOMAIN_NUMBER = Number(document.currentScript?.dataset?.domain || window.SCHOOL_DOMAIN_NUMBER || 0) || 0;
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const CIRCUMFERENCE = 2 * Math.PI * 26;
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const toAr = (n) => String(n).replace(/\d/g, d => AR[d]);

  function rowKey(row, domain = DOMAIN_NUMBER) {
    const section = row?.closest('section.page.indicator');
    if (!row || !section || !section.id || !domain) return '';
    const rows = Array.from(section.querySelectorAll('.ev-row'));
    const index = rows.indexOf(row) + 1;
    return `${domain}|${section.id}|${index}`;
  }
  function readState() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return value && value.overrides && typeof value.overrides === 'object' ? value.overrides : {};
    } catch { return {}; }
  }
  function writeState(overrides, options = {}) {
    try {
      if (Object.keys(overrides).length) localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, overrides }));
      else localStorage.removeItem(STORAGE_KEY);
      document.dispatchEvent(new CustomEvent('school-eval-local-state', { detail: { overrides } }));
      if (!options.skipRemote) queueRemotePush(overrides);
      return true;
    } catch { return false; }
  }
  function isDone(row, state = readState()) {
    const key = rowKey(row);
    return key && Object.prototype.hasOwnProperty.call(state, key) ? !!state[key] : !!row.querySelector('.cb-done')?.hasAttribute('checked');
  }
  function applyState(root = document, domain = DOMAIN_NUMBER) {
    const state = readState();
    root.querySelectorAll('.ev-row').forEach(row => {
      const key = rowKey(row, domain);
      const done = key && Object.prototype.hasOwnProperty.call(state, key) ? !!state[key] : !!row.querySelector('.cb-done')?.hasAttribute('checked');
      const yes = row.querySelector('.cb-done'), no = row.querySelector('.cb-not');
      if (!yes || !no) return;
      yes.checked = done;
      no.checked = false;
      if (done) yes.setAttribute('checked', 'checked'); else yes.removeAttribute('checked');
      no.removeAttribute('checked');
    });
  }
  function count(rows) {
    let done = 0, not = 0;
    rows.forEach(row => {
      if (row.querySelector('.cb-done')?.checked) done++;
      else if (row.querySelector('.cb-not')?.checked) not++;
    });
    return { done, not, total: rows.length };
  }
  function notStarred(row) {
    const th = row.closest('section.page.indicator')?.querySelector('table.grid thead th');
    return !(th && th.textContent.includes('(*)'));
  }
  function renderPie(box, c) {
    const done = box.querySelector('.p-done'), not = box.querySelector('.p-not');
    if (!done || !not) return;
    const dLen = c.total ? CIRCUMFERENCE * c.done / c.total : 0;
    const nLen = c.total ? CIRCUMFERENCE * c.not / c.total : 0;
    done.setAttribute('stroke-dasharray', `${dLen} ${CIRCUMFERENCE - dLen}`);
    done.setAttribute('stroke-dashoffset', '0');
    not.setAttribute('stroke-dasharray', `${nLen} ${CIRCUMFERENCE - nLen}`);
    not.setAttribute('stroke-dashoffset', String(-dLen));
    box.querySelector('.p-pct').textContent = `${toAr(c.total ? Math.round(c.done * 100 / c.total) : 0)}٪`;
    box.querySelector('.n-done').textContent = `${toAr(c.done)} من ${toAr(c.total)}`;
    box.querySelector('.n-not').textContent = toAr(c.not);
    box.querySelector('.n-rest').textContent = toAr(c.total - c.done - c.not);
    box.title = `منفذ ${c.done} من ${c.total}`;
    if (!reducedMotion()) {
      box.classList.remove('pie-updated');
      void box.offsetWidth;
      box.classList.add('pie-updated');
    }
  }
  function updatePies() {
    document.querySelectorAll('.pie-box').forEach(box => {
      let rows;
      if (box.dataset.pie === 'domain') rows = Array.from(document.querySelectorAll('.ev-row')).filter(notStarred);
      else if (box.dataset.pie === 'std') rows = Array.from(document.querySelectorAll(`.ev-row[data-std="${box.dataset.std}"]`)).filter(notStarred);
      else rows = Array.from(box.closest('.blk')?.querySelectorAll('.ev-row') || []);
      renderPie(box, count(rows));
    });
  }

  let githubToken = '';
  let remoteSha = '';
  let remoteTimer = null;
  let remoteBusy = false;
  const tokenFromStorage = () => {
    try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
  };
  const apiHeaders = token => token ? ({ Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' }) : ({ Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' });
  const encodeBase64 = text => btoa(unescape(encodeURIComponent(text)));
  const decodeBase64 = text => decodeURIComponent(escape(atob(text.replace(/\n/g, ''))));
  function remoteFileURL() { return `${API_BASE}/contents/${REMOTE_PATH}?ref=${encodeURIComponent(BRANCH)}`; }
  async function fetchRemote(token = githubToken) {
    if (!token) {
      // قراءة عامة من نسخة الموقع المنشورة نفسها: بلا توكن وبلا حدود معدل GitHub API.
      const res = await fetch(`https://fa78383012760al-cell.github.io/school-observatory-1448-final/${REMOTE_PATH}?t=${Date.now()}`, { cache: 'no-store' });
      if (res.ok) { try { return await res.json(); } catch { return { version: 1, overrides: {} }; } }
      return { version: 1, overrides: {} };
    }
    let res = await fetch(remoteFileURL(), { headers: apiHeaders(token), cache: 'no-store' });
    if ((res.status === 401 || res.status === 403) && token) {
      // توكن قديم/غير صالح محفوظ على الجهاز: يُمسح وتُعاد القراءة العامة دون توكن.
      githubToken = ''; try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch {}
      res = await fetch(remoteFileURL(), { headers: apiHeaders(''), cache: 'no-store' });
    }
    if (res.status === 401 || res.status === 403) throw new Error('تعذرت قراءة آخر تحديث من المستودع.');
    if (res.status === 404) { remoteSha = ''; return { version: 1, overrides: {} }; }
    if (!res.ok) throw new Error(`تعذر قراءة حالة المزامنة (${res.status}).`);
    const data = await res.json(); remoteSha = data.sha || '';
    try { return JSON.parse(decodeBase64(data.content || '')); } catch { throw new Error('ملف حالة المزامنة في GitHub غير صالح.'); }
  }
  function setRemoteState(overrides) {
    writeState(overrides, { skipRemote: true });
    applyState(); updatePies();
    document.dispatchEvent(new CustomEvent('school-eval-remote-state', { detail: { overrides } }));
  }
  async function pushRemote(overrides) {
    if (!githubToken || remoteBusy) return;
    remoteBusy = true;
    try {
      let merged = {};
      let saved = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const current = await fetchRemote();
        merged = { ...(current.overrides || {}), ...overrides };
        const body = { version: 1, updatedAt: new Date().toISOString(), overrides: merged };
        const payload = { message: 'Update school evaluation progress', content: encodeBase64(JSON.stringify(body, null, 2) + '\n'), branch: BRANCH };
        if (remoteSha) payload.sha = remoteSha;
        const res = await fetch(`${API_BASE}/contents/${REMOTE_PATH}`, { method: 'PUT', headers: { ...apiHeaders(githubToken), 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (res.ok) { saved = await res.json(); break; }
        if (res.status !== 409 || attempt) throw new Error(`تعذر حفظ التقدم على GitHub (${res.status}).`);
        remoteSha = '';
      }
      remoteSha = saved?.content?.sha || remoteSha;
      if (JSON.stringify(merged) !== JSON.stringify(readState())) setRemoteState(merged);
      showSyncMessage('تمت مزامنة التقدم بين الأجهزة.');
    } catch (err) { showSyncMessage(err.message || 'تعذرت المزامنة؛ بقيت الحالة محفوظة محليًا.', true); }
    finally { remoteBusy = false; }
  }
  function queueRemotePush(overrides) { clearTimeout(remoteTimer); remoteTimer = setTimeout(() => pushRemote(overrides), 500); }
  async function syncRemote(showMessage = false) {
    // القراءة عامة من المستودع العام: تعمل بضغطة زر على كل الأجهزة دون توكن.
    try {
      const remote = await fetchRemote();
      const overrides = remote.overrides || {};
      if (Object.keys(overrides).length || !Object.keys(readState()).length) setRemoteState(overrides);
      else { applyState(); updatePies(); }
      if (showMessage) showSyncMessage('تم تحديث البيانات إلى آخر نسخة معتمدة.');
      return true;
    } catch (err) { return false; } // فشل التحديث صامت: تبقى البيانات الحالية دون أي رسالة خطأ
  }
  function showSyncMessage(message, bad = false) {
    const el = document.getElementById('schoolSyncMessage'); if (!el) return;
    el.textContent = message; el.className = `school-sync-message ${bad ? 'bad' : 'show'}`;
    clearTimeout(showSyncMessage.timer); showSyncMessage.timer = setTimeout(() => { el.className = 'school-sync-message'; }, 4200);
  }
  function saveToken(token, remember) {
    githubToken = token.trim();
    try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); if (remember) localStorage.setItem(TOKEN_KEY, githubToken); else sessionStorage.setItem(TOKEN_KEY, githubToken); } catch { /* التخزين قد يكون محظورًا */ }
  }
  function logoutGithub() {
    githubToken = ''; remoteSha = '';
    try { localStorage.removeItem(TOKEN_KEY); sessionStorage.removeItem(TOKEN_KEY); } catch {}
    updateAuthUI(); showSyncMessage('تم تسجيل الخروج ومسح التوكن من هذا المتصفح.');
  }
  async function loginGithub(token, remember) {
    const res = await fetch(remoteFileURL(), { headers: apiHeaders(token), cache: 'no-store' });
    if (![200, 404].includes(res.status)) throw new Error(res.status === 401 || res.status === 403 ? 'التوكن غير صالح أو لا يملك صلاحية Contents على المستودع.' : `تعذر التحقق من التوكن (${res.status}).`);
    let remoteOverrides = {};
    if (res.status === 200) { const data = await res.json(); remoteSha = data.sha || ''; try { remoteOverrides = JSON.parse(decodeBase64(data.content || '')).overrides || {}; } catch { throw new Error('ملف حالة المزامنة غير صالح.'); } }
    else remoteSha = '';
    saveToken(token, remember); updateAuthUI();
    if (res.status === 200) setRemoteState(remoteOverrides);
    else showSyncMessage('تم تسجيل الدخول. ستُنشأ حالة المزامنة عند أول تحديث.');
  }
  function updateAuthUI() {
    const button = document.getElementById('schoolSyncButton'); if (!button) return;
    button.textContent = '⟳ تحديث البيانات'; button.title = 'جلب آخر نسخة معتمدة إلى هذا الجهاز دون توكن';
    button.classList.toggle('connected', !!githubToken);
    const logout = document.getElementById('schoolSyncLogout'); if (logout) logout.hidden = !githubToken;
  }
  function ensureAuthUI() {
    if (document.getElementById('schoolSyncButton')) return;
    const style = document.createElement('style'); style.id = 'school-sync-style'; style.textContent = `
      .school-sync-widget{position:fixed;left:16px;bottom:16px;z-index:9998;font-family:inherit}.school-sync-button{border:0;border-radius:12px;background:#123f4b;color:#fff;padding:10px 14px;font-weight:800;box-shadow:0 7px 20px #0002}.school-sync-button.connected{background:#087c55}.school-sync-backdrop{position:fixed;inset:0;background:#061f2677;display:grid;place-items:center;padding:18px;z-index:10002}.school-sync-backdrop[hidden]{display:none}.school-sync-dialog{width:min(460px,100%);background:#fff;color:#123b3b;border-radius:20px;padding:24px;text-align:right;box-shadow:0 22px 70px #0004}.school-sync-dialog h2{margin:0 0 8px;font-size:20px}.school-sync-dialog p{font-size:13px;line-height:1.7;color:#526b70}.school-sync-dialog label{display:block;font-weight:800;margin:14px 0 6px}.school-sync-dialog input[type=password]{width:100%;direction:ltr;text-align:left;border:1px solid #cbdcdf;border-radius:9px;padding:10px}.school-sync-actions{display:flex;gap:8px;margin-top:16px}.school-sync-actions button{border:0;border-radius:9px;padding:10px 15px;font-weight:800}.school-sync-submit{background:#087c55;color:#fff}.school-sync-cancel{background:#edf2f3;color:#24464a}.school-sync-status{margin-top:10px;min-height:20px;color:#b33b3b;font-size:12px}.school-sync-message{position:fixed;left:50%;bottom:72px;transform:translate(-50%,15px);opacity:0;z-index:10003;background:#087c55;color:#fff;border-radius:10px;padding:9px 14px;font-weight:800;pointer-events:none;transition:.25s;max-width:calc(100% - 30px);text-align:center}.school-sync-message.show,.school-sync-message.bad{opacity:1;transform:translate(-50%,0)}.school-sync-message.bad{background:#a53c42}@media(max-width:520px){.school-sync-widget{left:10px;bottom:10px}.school-sync-dialog{padding:20px}.school-sync-button{font-size:12px}}
    `; document.head.appendChild(style);
    document.body.insertAdjacentHTML('beforeend', `<div class="school-sync-widget"><button id="schoolSyncButton" class="school-sync-button" type="button"></button><button id="schoolSyncLogout" class="school-sync-button" type="button" hidden style="margin-right:6px;background:#a53c42">خروج</button></div><div id="schoolSyncBackdrop" class="school-sync-backdrop" hidden><form id="schoolSyncForm" class="school-sync-dialog" dir="rtl"><h2>تسجيل الدخول للمزامنة</h2><p>أدخل Fine-grained GitHub Token الذي يملك صلاحية Contents للقراءة والكتابة في مستودع المرصد. لن يُحفظ داخل ملفات المشروع.</p><label for="schoolSyncToken">توكن المزامنة</label><input id="schoolSyncToken" type="password" autocomplete="off" required dir="ltr"><label style="display:flex;gap:8px;align-items:center;font-weight:600"><input id="schoolSyncRemember" type="checkbox" checked> تذكر التوكن على هذا الجهاز</label><div id="schoolSyncStatus" class="school-sync-status" role="status"></div><div class="school-sync-actions"><button class="school-sync-submit" type="submit">دخول ومزامنة</button><button class="school-sync-cancel" type="button">إلغاء</button></div></form></div><div id="schoolSyncMessage" class="school-sync-message" role="status" aria-live="polite"></div>`);
    updateAuthUI();
    const form = document.getElementById('schoolSyncForm'), backdrop = document.getElementById('schoolSyncBackdrop');
    document.getElementById('schoolSyncButton').addEventListener('click', async () => { const b=document.getElementById('schoolSyncButton'); b.disabled=true; b.textContent='جارٍ التحديث…'; await syncRemote(true); b.disabled=false; updateAuthUI(); });
    document.getElementById('schoolSyncLogout').addEventListener('click', logoutGithub);
    document.querySelector('.school-sync-cancel').addEventListener('click', () => { backdrop.hidden = true; });
    backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.hidden = true; });
    form.addEventListener('submit', async e => { e.preventDefault(); const status = document.getElementById('schoolSyncStatus'); status.textContent = 'جارٍ التحقق والمزامنة…'; try { await loginGithub(document.getElementById('schoolSyncToken').value, document.getElementById('schoolSyncRemember').checked); backdrop.hidden = true; } catch (err) { status.textContent = err.message; } });
    document.getElementById('schoolSyncButton').addEventListener('contextmenu', e => { e.preventDefault(); if (githubToken) logoutGithub(); else { backdrop.hidden = false; document.getElementById('schoolSyncToken').focus(); } });
  }
  function ensureUI() {
    if (!document.getElementById('schoolConfirm')) {
      const style = document.createElement('style');
      style.id = 'school-eval-state-style';
      style.textContent = `
        .school-confirm-backdrop{position:fixed;inset:0;background:rgba(7,31,38,.52);display:grid;place-items:center;padding:18px;z-index:10000}
        .school-confirm-backdrop[hidden]{display:none}.school-confirm{width:min(430px,100%);background:#fff;color:#123b3b;border-radius:20px;padding:28px 24px 22px;text-align:center;box-shadow:0 22px 70px rgba(0,0,0,.25);font-family:inherit}
        .school-confirm-icon{width:70px;height:70px;border-radius:50%;display:grid;place-items:center;margin:0 auto 12px;background:#e7f7ef;color:#087c55;font-size:45px;font-weight:900;line-height:1}
        .school-confirm h2{font-size:20px;margin:0 0 20px}.school-confirm-actions{display:flex;gap:10px;justify-content:center}.school-confirm-actions button{min-width:112px;border:0;border-radius:10px;padding:10px 18px;font-weight:800}.school-confirm-ok{background:#087c55;color:#fff}.school-confirm-cancel{background:#edf2f3;color:#24464a}
        .school-confirm:focus{outline:3px solid rgba(8,124,85,.25);outline-offset:3px}.pie-box.pie-updated{animation:schoolPiePulse .8s ease}.school-success{position:fixed;left:50%;bottom:24px;transform:translate(-50%,20px);opacity:0;z-index:10001;background:#087c55;color:#fff;border-radius:12px;padding:11px 18px;box-shadow:0 8px 28px rgba(0,0,0,.18);font-weight:800;pointer-events:none;transition:opacity .25s,transform .25s;max-width:calc(100% - 30px);text-align:center}.school-success.show{opacity:1;transform:translate(-50%,0)}
        @keyframes schoolPiePulse{0%{transform:scale(.97) rotate(-2deg)}55%{transform:scale(1.05) rotate(2deg)}100%{transform:scale(1) rotate(0)}}
        @media (max-width:520px){.school-confirm{padding:24px 16px}.school-confirm h2{font-size:18px}.school-confirm-actions button{flex:1}}
        @media (prefers-reduced-motion:reduce){.school-confirm-backdrop *,.school-success{transition:none!important;animation:none!important}}
      `;
      document.head.appendChild(style);
      document.body.insertAdjacentHTML('beforeend', `<div id="schoolConfirm" class="school-confirm-backdrop" hidden><div class="school-confirm" role="dialog" aria-modal="true" aria-labelledby="schoolConfirmText" tabindex="-1"><div class="school-confirm-icon" aria-hidden="true">✓</div><h2 id="schoolConfirmText"></h2><div class="school-confirm-actions"><button type="button" class="school-confirm-ok">موافق</button><button type="button" class="school-confirm-cancel">إلغاء</button></div></div></div><div id="schoolSuccess" class="school-success" role="status" aria-live="polite"></div>`);
    }
  }
  function showSuccess(c) {
    const el = document.getElementById('schoolSuccess'); if (!el) return;
    el.textContent = `تم احتساب النسبة بنجاح — ${toAr(c.total ? Math.round(c.done * 100 / c.total) : 0)}٪ — ${toAr(c.done)} من ${toAr(c.total)}`;
    el.classList.add('show'); clearTimeout(showSuccess.timer); showSuccess.timer = setTimeout(() => el.classList.remove('show'), 3600);
  }
  function confirmChange(cb) {
    const row = cb.closest('.ev-row'); if (!row) return;
    const targetDone = cb.classList.contains('cb-done') ? cb.checked : false;
    const backdrop = document.getElementById('schoolConfirm'), dialog = backdrop.querySelector('.school-confirm');
    const text = document.getElementById('schoolConfirmText');
    text.textContent = targetDone ? 'هل تريد اعتماد تنفيذ هذا الشاهد؟' : 'هل تريد إلغاء اعتماد التنفيذ؟';
    backdrop.hidden = false; dialog.focus();
    const close = () => { backdrop.hidden = true; cb.checked = !!row.querySelector('.cb-done')?.hasAttribute('checked'); };
    const approve = () => {
      const yes = row.querySelector('.cb-done'), no = row.querySelector('.cb-not');
      yes.checked = targetDone; no.checked = false;
      if (targetDone) yes.setAttribute('checked','checked'); else yes.removeAttribute('checked'); no.removeAttribute('checked');
      const state = readState(), key = rowKey(row); if (key) state[key] = targetDone; writeState(state);
      backdrop.hidden = true; updatePies();
      const all = Array.from(document.querySelectorAll('.ev-row')).filter(notStarred); showSuccess(count(all));
    };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); cleanup(); } if (e.key === 'Enter' && document.activeElement.classList.contains('school-confirm-ok')) { e.preventDefault(); approve(); cleanup(); } };
    const cleanup = () => { backdrop.removeEventListener('click', onBackdrop); backdrop.querySelector('.school-confirm-cancel').removeEventListener('click', cancel); backdrop.querySelector('.school-confirm-ok').removeEventListener('click', approve); document.removeEventListener('keydown', onKey); };
    const onBackdrop = e => { if (e.target === backdrop) { close(); cleanup(); } };
    const cancel = () => { close(); cleanup(); };
    backdrop.addEventListener('click', onBackdrop); backdrop.querySelector('.school-confirm-cancel').addEventListener('click', cancel); backdrop.querySelector('.school-confirm-ok').addEventListener('click', approve); document.addEventListener('keydown', onKey);
  }
  function saveEvidence() {
    const copy = document.documentElement.cloneNode(true);
    copy.querySelector('#schoolConfirm')?.remove(); copy.querySelector('#schoolSuccess')?.remove(); copy.querySelector('#school-eval-state-style')?.remove(); copy.querySelector('#toastMsg')?.classList.remove('show');
    copy.querySelectorAll('.status-check input[type="checkbox"]').forEach(cb => { if (cb.checked) cb.setAttribute('checked','checked'); else cb.removeAttribute('checked'); });
    const blob = new Blob(['<!DOCTYPE html>\n', copy.outerHTML], {type:'text/html;charset=utf-8'}), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `المجال_${DOMAIN_NUMBER}_نسخة_المتابعة_بالشواهد.html`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function initDomain() {
    if (!document.querySelector('.ev-row')) return;
    ensureUI(); applyState(); updatePies();
    document.addEventListener('click', e => { const cb = e.target.closest('.status-check input[type="checkbox"]'); if (cb) { e.preventDefault(); confirmChange(cb); return; } if (e.target.closest('#saveEvidence')) saveEvidence(); });
    document.addEventListener('change', e => {
      const input = e.target;
      if (!input.matches('.qr-box input[type="file"]')) return;
      const file = input.files?.[0]; if (!file) return; input.value = '';
      if (!file.type.startsWith('image/') || file.size > 12 * 1024 * 1024) return;
      const box = input.closest('.qr-box'), img = box.querySelector('.qr-image'), clear = box.parentElement.querySelector('.qr-clear'), reader = new FileReader();
      reader.onload = () => { img.src = reader.result; img.hidden = false; box.classList.add('has-image'); if (clear) clear.hidden = false; };
      reader.readAsDataURL(file);
    });
    document.addEventListener('click', e => { const btn = e.target.closest('.qr-clear'); if (!btn) return; const box = btn.parentElement.querySelector('.qr-box'), img = box.querySelector('.qr-image'); img.removeAttribute('src'); img.hidden = true; box.classList.remove('has-image'); btn.hidden = true; });
    window.addEventListener('storage', e => { if (e.key === STORAGE_KEY) { applyState(); updatePies(); } });
  }
  githubToken = tokenFromStorage();
  if (typeof document !== 'undefined') {
    ensureAuthUI();
    setTimeout(() => syncRemote(), 0);
  }
  window.schoolEval = { STORAGE_KEY, rowKey, readState, writeState, isDone, applyState, count, notStarred, syncRemote };
  if (typeof document !== 'undefined') { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initDomain); else initDomain(); }
})();
