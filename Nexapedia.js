/* ══════════════════════════════════════════════════════════════
   Core, Config, Helpers, Activation, Bulk
   ══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  /* ── CONFIG ── */
  const CONFIG_URL = '/api/tunnel';
  let apiBase = null;

  async function loadApiBase(){
  apiBase = ''; 
  console.log('[NexaPedia] apiBase =', apiBase || '(Same Domain)');
}

function requireBase(){
  if(apiBase === null) throw new Error('Server belum siap');
  return apiBase;
}

  const API = {
    send:      () => requireBase() + '/api/send',
    verif:     () => requireBase() + '/api/verif',
    bulk:      () => requireBase() + '/api/bulk',
    stats:     () => requireBase() + '/api/stats',
    banCheck:  () => requireBase() + '/api/ban-check',
    admin:     (action, extra) => {
      let url = requireBase() + '/api/admin?action=' + encodeURIComponent(action);
      if(extra) url += '&' + extra;
      return url;
    }
  };

  /* ── STATE ── */
  const state = {
    currentTab: 'send',
    bulkAccounts: [],
    lastSendEmail: '',
    mathAnswer: null,
    docLang: 'curl',
    adminToken: localStorage.getItem('NexaPedia_admin_tok') || null
  };

  /* ── HELPERS ── */
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
  function escA(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/'/g,'&#39;').replace(/"/g,'&quot;'); }

  let toastTimer=null;
  function showToast(msg, type){
    let t=$('dsToast');
    if(!t){ t=document.createElement('div'); t.id='dsToast'; t.className='ds-toast'; document.body.appendChild(t); }
    t.className='ds-toast'+(type==='ok'?' ds-toast-ok':type==='warn'?' ds-toast-warn':'');
    t.textContent=msg;
    requestAnimationFrame(()=>t.classList.add('ds-toast-show'));
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>t.classList.remove('ds-toast-show'),2800);
  }

  async function api(path, body, method){
    const opt = {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      mode: 'cors',
      credentials: 'omit'
    };
    if(body) opt.body = JSON.stringify(body);
    let res;
    try{ res = await fetch(path, opt); }
    catch(e){ throw new Error('Tidak bisa konek server (CORS / tunnel mati)'); }
    let data;
    try{ data = await res.json(); }
    catch(_){ throw new Error('Response tidak valid (HTTP '+res.status+')'); }
    if(data && data.banned){ showBanScreen(data); throw new Error('__banned__'); }
    return data;
  }

  function showBanScreen(d){
    if(document.querySelector('.ban-screen')) return;
    const el=document.createElement('div');
    el.className='ban-screen';
    el.innerHTML='<div class="ban-card"><div class="ban-top"><span class="ban-badge">HTTP 403</span><span class="ban-host">AMPREM-SWART.VERCEL.APP</span></div>'
      +'<div class="ban-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg></div>'
      +'<h1 class="ban-title">Akses<br><span>Diblokir</span></h1>'
      +'<p class="ban-lead">IP kamu telah diblokir dari layanan ini.</p>'
      +'<div class="ban-row"><span class="ban-k">Alasan</span><span class="ban-v">'+esc(d.reason||'pelanggaran aturan layanan')+'</span></div>'
      +'<div class="ban-row"><span class="ban-k">IP</span><span class="ban-v">'+esc(d.ip||'unknown')+'</span></div>'
      +'<p class="ban-help">Merasa salah ban?</p>'
      +'<a class="ban-btn" href="https://wa.me/+62882007860297" target="_blank" rel="noopener">Hubungi owner</a></div>';
    document.documentElement.appendChild(el);
    if(document.body) document.body.style.display='none';
  }

  function logTerminal(tag, text, target){
    const id = target || 'terminalBody';
    const el = $(id);
    if(!el) return;
    const cls = { SYSTEM:'t-system', READY:'t-ready', SEND:'t-send', OK:'t-ok', ERROR:'t-error', INFO:'t-info' }[tag] || 't-info';
    const line = document.createElement('div');
    line.className='terminal-line';
    line.innerHTML='<span class="t-tag '+cls+'">['+tag+']</span><span class="t-text">'+esc(text)+'</span>';
    el.appendChild(line);
    el.scrollTop = el.scrollHeight;
  }

  function renderResultCard(type, title, rows){
    const ok = type==='ok';
    const icon = ok
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>';
    let html = '<div class="result-card '+(ok?'result-success':'result-error')+'">';
    html += '<div class="result-header '+(ok?'ok':'fail')+'">'+icon+'<h3>'+esc(title)+'</h3></div>';
    html += '<div class="result-body-rows">';
    rows.forEach(r=>{
      html += '<div class="result-row"><span class="key">'+esc(r[0])+'</span><span class="sep">:</span><span class="value">'+esc(r[1])+'</span></div>';
    });
    html += '</div></div>';
    return html;
  }

  /* ── TAB ── */
  window.switchTab = function(tab, scroll){
    state.currentTab = tab;
    const isSend = tab==='send';
    const ps=$('panelSend'), pv=$('panelVerif');
    if(ps) ps.style.display = isSend ? '' : 'none';
    if(pv) pv.style.display = isSend ? 'none' : '';
    document.querySelectorAll('.tab-btn').forEach(b=>{
      b.classList.toggle('active', b.dataset.tab===tab);
    });
    if(scroll && $('verifInput')) $('verifInput').focus();
  };

  /* ══════════════════════════════════════════════════════════════
     HANDLE SEND
     ══════════════════════════════════════════════════════════════ */
  window.handleSend = async function(){
    const email = ($('sendEmail').value||'').trim();
    if(!email){ showToast('Masukkan Gmail dulu','warn'); $('sendEmail').focus(); return; }
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ showToast('Format email tidak valid','warn'); return; }

    const btn=$('btnSend'), loading=$('loadingSend'), placeholder=$('placeholderSend');
    const resultBox=$('resultBoxSend'), stageHead=$('stageHeadSend');

    btn.disabled=true;
    loading.style.display='flex';
    placeholder.style.display='none';
    resultBox.style.display='none';
    resultBox.innerHTML='';
    stageHead.textContent='MENGIRIM...';

    logTerminal('SEND','Mengirim magic link ke '+email);
    logTerminal('INFO','POST '+API.send());

    try{
      const data = await api(API.send(), { gmail: email });
      loading.style.display='none';
      stageHead.textContent='SELESAI';

      if(!data || data.success === false || data.status === false){
        throw new Error((data && (data.error || data.message)) || 'Gagal mengirim magic link');
      }

      state.lastSendEmail = email;
      logTerminal('OK','Magic link terkirim ke '+email);
      logTerminal('READY','Buka inbox, salin magic link, lalu tab Verifikasi');

      resultBox.innerHTML = renderResultCard('ok','Magic Link Terkirim',[
        ['Email', email],
        ['Status', data.message || 'Cek inbox email kamu'],
        ['Langkah', 'Salin magic link → tab Verifikasi → tempel']
      ]);
      resultBox.style.display='block';

      setTimeout(()=>switchTab('verif', true), 1200);
    }catch(e){
      loading.style.display='none';
      stageHead.textContent='GAGAL';
      if(e.message==='__banned__') return;
      logTerminal('ERROR', e.message);
      resultBox.innerHTML = renderResultCard('fail','Gagal Kirim',[['Error', e.message]]);
      resultBox.style.display='block';
    }finally{
      btn.disabled=false;
    }
  };

  /* ══════════════════════════════════════════════════════════════
     HANDLE VERIF
     ══════════════════════════════════════════════════════════════ */
  window.handleVerif = async function(){
    const link = ($('verifInput').value||'').trim();
    if(!link){ showToast('Tempel magic link dulu','warn'); $('verifInput').focus(); return; }
    if(!/^https?:\/\//i.test(link) && !/oobCode=/i.test(link)){
      showToast('Sepertinya bukan magic link','warn'); return;
    }
    if(!state.lastSendEmail){
      showToast('Kirim magic link dulu di tab Kirim Link','warn');
      switchTab('send', true);
      return;
    }

    const btn=$('btnVerif'), loading=$('loadingVerif'), placeholder=$('placeholderVerif');
    const resultBox=$('resultBoxVerif'), stageHead=$('stageHeadVerif');

    btn.disabled=true;
    loading.style.display='flex';
    placeholder.style.display='none';
    resultBox.style.display='none';
    resultBox.innerHTML='';
    stageHead.textContent='MEMVERIFIKASI...';

    logTerminal('SEND','Memverifikasi magic link...');
    logTerminal('INFO','POST '+API.verif());

    try{
      const data = await api(API.verif(), { gmail: state.lastSendEmail, link });
      loading.style.display='none';
      stageHead.textContent='SELESAI';

      if(!data || data.success === false || data.status === false){
        throw new Error((data && (data.error || data.message)) || 'Verifikasi gagal');
      }

      logTerminal('OK','Premium aktif: '+state.lastSendEmail);

      const expiry = data.expiry || data.duration || (data.data && data.data.premium && data.data.premium.data && data.data.premium.data.result && data.data.premium.data.result.expiryTimeMillis
        ? new Date(Number(data.data.premium.data.result.expiryTimeMillis)).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})
        : '1 Tahun');
      const orderId = data.orderId || (data.data && data.data.premium && data.data.premium.order) || '-';

      resultBox.innerHTML = renderResultCard('ok','Premium Aktif',[
        ['Email', state.lastSendEmail],
        ['Durasi', expiry],
        ['Order ID', orderId],
        ['Status', 'Alight Motion Premium aktif']
      ]);
      resultBox.style.display='block';
      $('btnReset').style.display='';
    }catch(e){
      loading.style.display='none';
      stageHead.textContent='GAGAL';
      if(e.message==='__banned__') return;
      logTerminal('ERROR', e.message);
      resultBox.innerHTML = renderResultCard('fail','Verifikasi Gagal',[['Error', e.message]]);
      resultBox.style.display='block';
    }finally{
      btn.disabled=false;
    }
  };

  window.resetAll = function(){
    state.lastSendEmail='';
    if($('verifInput')) $('verifInput').value='';
    if($('resultBoxVerif')){ $('resultBoxVerif').innerHTML=''; $('resultBoxVerif').style.display='none'; }
    if($('placeholderVerif')) $('placeholderVerif').style.display='';
    if($('stageHeadVerif')) $('stageHeadVerif').textContent='Standby';
    if($('btnReset')) $('btnReset').style.display='none';
    if($('sendEmail')) $('sendEmail').value='';
    if($('resultBoxSend')){ $('resultBoxSend').innerHTML=''; $('resultBoxSend').style.display='none'; }
    if($('placeholderSend')) $('placeholderSend').style.display='';
    if($('stageHeadSend')) $('stageHeadSend').textContent='Standby';
    switchTab('send');
    logTerminal('READY','Form direset. Silakan aktivasi akun lain.');
  };

  /* ══════════════════════════════════════════════════════════════
     BULK
     ══════════════════════════════════════════════════════════════ */
  window.bulkCountChange = function(delta){
    const input = $('bulkCount');
    let v = parseInt(input.value,10) || 1;
    v += delta;
    if(v<1) v=1;
    if(v>5) v=5;
    input.value=v;
  };

  function initMathCaptcha(){
    const a = Math.floor(Math.random()*9)+2;
    const b = Math.floor(Math.random()*9)+2;
    const ops = ['+','−','×'];
    const op = ops[Math.floor(Math.random()*ops.length)];
    state.mathAnswer = op==='+' ? a+b : op==='−' ? a-b : a*b;
    if($('captchaQuestion')) $('captchaQuestion').textContent = a+' '+op+' '+b+' = ?';
    if($('captchaAnswer')) $('captchaAnswer').value='';
  }

  window.handleBulk = async function(){
    const total = parseInt($('bulkCount').value,10) || 1;
    if(total<1 || total>5){ showToast('Jumlah akun 1–5','warn'); return; }

    const answer = parseInt($('captchaAnswer').value,10);
    if(isNaN(answer) || answer !== state.mathAnswer){
      showToast('Jawaban captcha salah','warn'); initMathCaptcha(); return;
    }

    const btn=$('btnBulkGenerate'), loading=$('loadingBulk'), placeholder=$('placeholderBulk');
    const resultBox=$('resultBoxBulk'), stageHead=$('stageHeadBulk');
    const bulkActions=$('bulkActions');

    btn.disabled=true;
    loading.style.display='flex';
    placeholder.style.display='none';
    resultBox.style.display='none';
    resultBox.innerHTML='';
    bulkActions.style.display='none';
    stageHead.textContent='MEMPROSES '+total+' AKUN...';

    logTerminal('SEND','Generate '+total+' akun premium...', 'terminalBodyBulk');
    logTerminal('INFO','POST '+API.bulk(), 'terminalBodyBulk');

    try{
      const data = await api(API.bulk(), { total });
      loading.style.display='none';
      stageHead.textContent='SELESAI';

      let accounts = [];
      if(Array.isArray(data.accounts)) accounts = data.accounts;
      else if(Array.isArray(data.results)) accounts = data.results;
      else if(data.email) accounts = [data];

      accounts = accounts.filter(a => a && a.success !== false && a.premium !== false);

      const ok = (data.success !== false) && (data.status !== false);
      if(!ok && accounts.length === 0){
        throw new Error((data && (data.error || data.message)) || 'Generate gagal');
      }

      const normalized = accounts.map(a => ({
        email:  a.email || a.gmail || '-',
        expiry: a.expiry || a.expired || '-',
        inbox:  a.inbox || a.loginUrl || a.link || a.inboxUrl || ''
      }));

      state.bulkAccounts = normalized;
      const totalReq = data.total != null ? data.total : total;
      const succ = normalized.length;

      logTerminal('OK', succ+' / '+totalReq+' akun premium berhasil', 'terminalBodyBulk');

      if(!normalized.length){
        stageHead.textContent='GAGAL';
        resultBox.innerHTML = renderResultCard('fail','Tidak Ada Akun Premium',[
          ['Info','Semua akun gagal diverifikasi'],
          ['Coba','Ulangi beberapa saat lagi']
        ]);
        resultBox.style.display='block';
        initMathCaptcha();
        return;
      }

      let html = '<div class="bulk-summary">'+succ+' / '+totalReq+' akun premium berhasil:</div>';
      normalized.forEach((acc,i)=>{
        html += '<div class="bulk-account-item">';
        html += '<div class="bulk-item-header"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg> Akun '+(i+1)+' — PREMIUM</div>';
        html += '<div class="bulk-item-email">'+esc(acc.email)+'</div>';
        html += '<div class="bulk-item-inbox" style="margin-top:4px;font-size:11px;opacity:.85"><b>Expiry:</b> '+esc(acc.expiry)+'</div>';
        if(acc.inbox){
          html += '<div class="bulk-item-inbox" style="margin-top:6px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg><a href="'+escA(acc.inbox)+'" target="_blank" rel="noopener" style="word-break:break-all;font-size:10.5px">Buka Inbox</a></div>';
        }
        html += '</div>';
      });
      resultBox.innerHTML = html;
      resultBox.style.display='block';
      bulkActions.style.display='flex';
      initMathCaptcha();
    }catch(e){
      loading.style.display='none';
      stageHead.textContent='GAGAL';
      if(e.message==='__banned__') return;
      logTerminal('ERROR', e.message, 'terminalBodyBulk');
      resultBox.innerHTML = renderResultCard('fail','Generate Gagal',[['Error', e.message]]);
      resultBox.style.display='block';
      initMathCaptcha();
    }finally{
      btn.disabled=false;
    }
  };

  window.bulkCopyAll = function(){
    if(!state.bulkAccounts.length){ showToast('Belum ada akun','warn'); return; }
    const text = state.bulkAccounts.map((a,i)=>
      '#'+(i+1)+'\nEmail: '+a.email+'\nExpiry: '+a.expiry+'\nInbox: '+(a.inbox||'-')+'\n'
    ).join('\n──────────────────\n\n');
    navigator.clipboard.writeText(text).then(()=>showToast('Semua akun disalin','ok')).catch(()=>showToast('Gagal salin','warn'));
  };

  window.bulkDownload = function(){
    if(!state.bulkAccounts.length){ showToast('Belum ada akun','warn'); return; }
    const ts = new Date().toISOString().replace(/[:.]/g,'-').slice(0,19);
    let txt = 'NexaPedia BULK — '+new Date().toLocaleString('id-ID')+'\nTotal: '+state.bulkAccounts.length+' akun\n══════════════════════\n\n';
    state.bulkAccounts.forEach((a,i)=>{
      txt += '#'+(i+1)+'\nEmail: '+a.email+'\nExpiry: '+a.expiry+'\nInbox: '+(a.inbox||'-')+'\n\n';
    });
    const blob = new Blob([txt], {type:'text/plain'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href=url; a.download='NexaPedia-bulk-'+ts+'.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    showToast('File diunduh','ok');
  };

  /* ── COPY TERMINAL ── */
  window.copyTerminal = function(){
    const el=$('terminalBody'); if(!el) return;
    const text = Array.from(el.querySelectorAll('.terminal-line')).map(l=>l.textContent.replace(/\s+/g,' ').trim()).join('\n');
    navigator.clipboard.writeText(text).then(()=>showToast('Log disalin','ok')).catch(()=>showToast('Gagal salin','warn'));
  };
  window.copyBulkTerminal = function(){
    const el=$('terminalBodyBulk'); if(!el) return;
    const text = Array.from(el.querySelectorAll('.terminal-line')).map(l=>l.textContent.replace(/\s+/g,' ').trim()).join('\n');
    navigator.clipboard.writeText(text).then(()=>showToast('Log disalin','ok')).catch(()=>showToast('Gagal salin','warn'));
  };

  window.__NexaPedia = {
    state, API, $, esc, escA, showToast, api, logTerminal, renderResultCard,
    initMathCaptcha, loadApiBase, requireBase
  };

})();

/* ══════════════════════════════════════════════════════════════
   Docs, Admin Panel, Stats, Info Bar, Router, Init
   ══════════════════════════════════════════════════════════════ */
(function(){
  'use strict';

  if(!window.__NexaPedia){
    console.error('[NexaPedia] PART 1 belum di-load!');
    return;
  }

  const {
    state, API, $, esc, escA, showToast, api, logTerminal,
    initMathCaptcha, loadApiBase, requireBase, renderResultCard
  } = window.__NexaPedia;

  /* ══════════════════════════════════════════════════════════════
     DOCS
     ══════════════════════════════════════════════════════════════ */
  const CODE_TEMPLATES = {
    step1: {
      curl: 'curl -X POST {BASE}/api/send \\\n  -H "Content-Type: application/json" \\\n  -d \'{"gmail":"user@gmail.com"}\'',
      python: 'import requests\nr = requests.post("{BASE}/api/send", json={"gmail":"user@gmail.com"})\nprint(r.json())',
      js: 'fetch("{BASE}/api/send",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({gmail:"user@gmail.com"})}).then(r=>r.json()).then(console.log);'
    },
    step2: {
      curl: 'curl -X POST {BASE}/api/verif \\\n  -H "Content-Type: application/json" \\\n  -d \'{"gmail":"user@gmail.com","link":"https://..."}\'',
      python: 'import requests\nr = requests.post("{BASE}/api/verif", json={"gmail":"user@gmail.com","link":"https://..."})\nprint(r.json())',
      js: 'fetch("{BASE}/api/verif",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({gmail:"user@gmail.com",link:"https://..."})}).then(r=>r.json()).then(console.log);'
    },
    bulk: {
      curl: 'curl -X POST {BASE}/api/bulk \\\n  -H "Content-Type: application/json" \\\n  -d \'{"total":2}\'',
      python: 'import requests\nr = requests.post("{BASE}/api/bulk", json={"total":2})\nprint(r.json())',
      js: 'fetch("{BASE}/api/bulk",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({total:2})}).then(r=>r.json()).then(console.log);'
    }
  };
  const LABEL = { curl:'cURL', python:'Python', js:'JavaScript' };

  function renderCode(step, lang){
    const pre = $('code-'+step);
    if(pre){
      const base = (()=>{ try{ return window.location.origin; }catch(_){ return 'https://your-server.com'; } })();
      pre.textContent = CODE_TEMPLATES[step][lang].replace(/\{BASE\}/g, base);
    }
    const label = $('label-'+step);
    if(label) label.textContent = LABEL[lang];
  }
  function renderAllCodes(lang){
    renderCode('step1', lang);
    renderCode('step2', lang);
    renderCode('bulk', lang);
  }

  window.switchLang = function(lang, btn){
    state.docLang = lang;
    document.querySelectorAll('.docs-lang-bar .lang-btn').forEach(b=>b.classList.toggle('active', b===btn));
    renderAllCodes(lang);
  };

  window.copyCode = function(id){
    const el = $(id); if(!el) return;
    navigator.clipboard.writeText(el.textContent).then(()=>showToast('Kode disalin','ok')).catch(()=>showToast('Gagal salin','warn'));
  };

  const RESP_SAMPLES = {
    'resp-step1-success': '{\n  "success": true,\n  "message": "Magic link terkirim ke user@gmail.com"\n}',
    'resp-step1-error': '{\n  "success": false,\n  "error": "Email tidak valid"\n}',
    'resp-step2-success': '{\n  "success": true,\n  "message": "Premium aktif",\n  "email": "user@gmail.com",\n  "expiry": "1 Tahun",\n  "orderId": "NexaPedia-..."\n}',
    'resp-step2-error': '{\n  "success": false,\n  "error": "Verifikasi gagal"\n}',
    'resp-bulk-success': '{\n  "success": true,\n  "total": 2,\n  "accounts": [\n    { "email": "abc@x.com", "expiry": "1 Tahun", "inbox": "https://..." },\n    { "email": "def@x.com", "expiry": "1 Tahun", "inbox": "https://..." }\n  ]\n}',
    'resp-bulk-error': '{\n  "success": false,\n  "error": "Generate gagal"\n}'
  };

  function initRespSamples(){
    Object.keys(RESP_SAMPLES).forEach(id=>{
      const el = $(id);
      if(el) el.textContent = RESP_SAMPLES[id];
    });
  }

  window.switchResp = function(btn, targetId){
    const wrap = btn.closest('.resp-terminal-wrap');
    if(!wrap) return;
    wrap.querySelectorAll('.resp-tab').forEach(b=>b.classList.toggle('active', b===btn));
    wrap.querySelectorAll('.resp-panel').forEach(p=>{ p.style.display='none'; });
    const target = $(targetId);
    if(target) target.style.display='block';
  };

  window.copyResp = function(prefix){
    let target = null;
    const success = $(prefix+'-success');
    const error = $(prefix+'-error');
    if(success && success.style.display !== 'none') target = success;
    else if(error && error.style.display !== 'none') target = error;
    if(!target) target = success;
    if(!target) return showToast('Tidak ada response','warn');
    navigator.clipboard.writeText(target.textContent).then(()=>showToast('Response disalin','ok')).catch(()=>showToast('Gagal salin','warn'));
  };

  window.tryEndpoint = async function(step){
    const resultEl = $('try-'+step+'-result');
    if(!resultEl) return;
    resultEl.style.display='block';
    resultEl.className='docs-try-result docs-try-loading';
    resultEl.textContent='Mengirim request...';

    let body, path;
    if(step==='step1'){
      const gmail = ($('try-step1-gmail').value||'').trim();
      if(!gmail){ resultEl.className='docs-try-result docs-try-err'; resultEl.textContent='Isi email dulu'; return; }
      body = { gmail }; path = API.send();
    } else if(step==='step2'){
      const gmail = ($('try-step2-gmail').value||'').trim();
      const link = ($('try-step2-link').value||'').trim();
      if(!gmail || !link){ resultEl.className='docs-try-result docs-try-err'; resultEl.textContent='Isi email dan link dulu'; return; }
      body = { gmail, link }; path = API.verif();
    } else {
      const total = parseInt($('try-bulk-total').value,10) || 1;
      body = { total }; path = API.bulk();
    }

    try{
      const data = await api(path, body);
      resultEl.className='docs-try-result docs-try-ok';
      resultEl.textContent = JSON.stringify(data, null, 2);
    }catch(e){
      if(e.message==='__banned__') return;
      resultEl.className='docs-try-result docs-try-err';
      resultEl.textContent = 'Error: '+e.message;
    }
  };

  /* ══════════════════════════════════════════════════════════════
     MODAL
     ══════════════════════════════════════════════════════════════ */
  window.closeDisclaimer = function(){ const m=$('disclaimerModal'); if(m) m.classList.add('hidden'); };
  window.closeQris = function(){ const m=$('qrisModal'); if(m) m.classList.add('hidden'); };

  /* ══════════════════════════════════════════════════════════════
     ADMIN PANEL
     ══════════════════════════════════════════════════════════════ */
  function setAdminToken(t){
    state.adminToken = t;
    if(t) localStorage.setItem('NexaPedia_admin_tok', t);
    else localStorage.removeItem('NexaPedia_admin_tok');
  }

  async function adminApi(path, body, method){
  const opt = {
    method: method || (body ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    mode: 'cors'
  };
  if(state.adminToken) opt.headers['X-Admin-Token'] = state.adminToken;
  if(body) opt.body = JSON.stringify(body);
  
  try {
    const res = await fetch(path, opt);
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      console.error('Server balas HTML, bukan JSON:', text.substring(0, 100));
      return { success: false, error: 'Server Error: Response is not valid JSON.' };
    }
  } catch (e) {
    return { success: false, error: 'Koneksi ke server gagal.' };
  }
}

  window.adminLogin = async function(){
    const pass = ($('adm-pass') || {}).value || '';
    const errEl = $('adm-login-err');
    const btn = $('adm-login-btn');
    if(!pass){ if(errEl){ errEl.style.display='block'; errEl.textContent='Masukkan password!'; } return; }

    btn.disabled = true;
    $('adm-login-text').textContent = '...';

    try{
      const r = await adminApi(API.admin('login'), { password: pass });
      if(r.success && r.token){
        setAdminToken(r.token);
        showAdminDash();
      }else{
        if(errEl){ errEl.style.display='block'; errEl.textContent = r.error || 'Password salah'; }
      }
    }catch(e){
      if(errEl){ errEl.style.display='block'; errEl.textContent = 'Gagal konek server'; }
    }

    btn.disabled = false;
    $('adm-login-text').textContent = 'MASUK';
  };

  window.adminLogout = function(){
    setAdminToken(null);
    const loginEl = $('adm-login'), dashEl = $('adm-dash');
    if(loginEl) loginEl.style.display='';
    if(dashEl) dashEl.style.display='none';
  };

  function showAdminDash(){
    const loginEl = $('adm-login'), dashEl = $('adm-dash');
    if(loginEl) loginEl.style.display='none';
    if(dashEl) dashEl.style.display='';
    loadBanned();
    loadNotices();
  }

  window.switchAdmTab = function(tab){
    ['ban','notice'].forEach(t=>{
      const el = $('adm-tab-'+t);
      if(el) el.style.display = (t===tab) ? 'block' : 'none';
      const btn = $('tab-btn-'+t);
      if(btn) btn.classList.toggle('adm-tab-active', t===tab);
    });
  };

  window.banIp = async function(){
    const ip = ($('ban-ip-input') || {}).value || '';
    const reason = ($('ban-reason-input') || {}).value || '';
    const alertEl = $('ban-alert');
    if(!ip){ if(alertEl){ alertEl.style.display='block'; alertEl.textContent='Masukkan IP!'; } return; }
    try{
      const r = await adminApi(API.admin('ban'), { ip, reason });
      if(alertEl){
        alertEl.style.display='block';
        alertEl.textContent = r.success ? r.message : (r.error || 'Gagal');
      }
      if(r.success){
        $('ban-ip-input').value='';
        $('ban-reason-input').value='';
        loadBanned();
      }
    }catch(e){
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent='Gagal konek'; }
    }
  };

  window.unbanIp = async function(ip){
    try{
      const r = await adminApi(API.admin('ban', 'ip='+encodeURIComponent(ip)), null, 'DELETE');
      const alertEl = $('ban-alert');
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent = r.success ? r.message : (r.error||'Gagal'); }
      if(r.success) loadBanned();
    }catch(_){}
  };

  async function loadBanned(){
    const listEl = $('banned-list'); if(!listEl) return;
    listEl.innerHTML = '<div style="padding:10px;color:#888">Memuat...</div>';
    try{
      const r = await adminApi(API.admin('banned'));
      if(!r.success || !Array.isArray(r.banned)){
        listEl.innerHTML = '<div style="padding:10px;color:#f55">'+(r.error||'Gagal memuat')+'</div>';
        return;
      }
      if(!r.banned.length){
        listEl.innerHTML = '<div style="padding:10px;color:#888">Tidak ada IP diblokir</div>';
        return;
      }
      listEl.innerHTML = r.banned.map(b=>`
        <div class="adm-list-item">
          <div class="adm-item-info">
            <div class="adm-item-ip">${esc(b.ip)}</div>
            <div class="adm-item-meta">${esc(b.reason||'-')} · ${b.bannedAt ? new Date(b.bannedAt).toLocaleString('id-ID') : '-'}</div>
          </div>
          <button class="adm-btn-unban" onclick="unbanIp('${escA(b.ip)}')">UNBAN</button>
        </div>
      `).join('');
    }catch(e){
      listEl.innerHTML = '<div style="padding:10px;color:#f55">Gagal konek</div>';
    }
  }

async function loadNotices(){
  const el = $('notice-status'); if(!el) return;
  el.innerHTML = '<div style="padding:10px;color:#888">Memuat...</div>';
  try{
    const r = await adminApi(API.admin('notice'));
    if(!r.success || !r.notices){
      el.innerHTML = '<div style="padding:10px;color:#f55">'+(r.error||'Gagal memuat')+'</div>';
      return;
    }
    
    const n = r.notices;
    const rows = [];
    ['announcement','maintenance'].forEach(type=>{
      const item = n[type];
      if(!item) return;
      
      // TAMPILAN CARD NOTICE + TOMBOL HAPUS
      rows.push(`
        <div class="notice-preview" style="margin-bottom:8px">
          <div class="notice-preview-head">
            <span>${type.toUpperCase()}</span>
            <span>${item.active ? 'AKTIF' : 'NONAKTIF'}</span>
          </div>
          <div class="notice-preview-body">
            <div class="notice-preview-msg">${esc(item.message || '(kosong)')}</div>
            <div class="notice-preview-meta">${item.updatedAt ? new Date(item.updatedAt).toLocaleString('id-ID') : '-'}</div>
          </div>
          <div class="notice-preview-actions">
            <button type="button" class="adm-btn-red" onclick="deleteNotice('${type}')">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>
              HAPUS
            </button>
          </div>
        </div>
      `);
    });
    el.innerHTML = rows.length ? rows.join('') : '<div style="padding:10px;color:#888">Belum ada notice</div>';
  }catch(e){
    el.innerHTML = '<div style="padding:10px;color:#f55">Gagal konek</div>';
  }
}

  window.saveNotice = async function(){
    const type = document.querySelector('#notice-type-chips .adm-chip-on')?.dataset.t || 'announcement';
    const message = ($('notice-msg-input') || {}).value || '';
    const active = ($('notice-active-chk') || {}).checked || false;
    const alertEl = $('notice-save-alert');
    if(type === 'announcement' && !message.trim()){
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent='Isi pengumuman tidak boleh kosong'; }
      return;
    }
    try{
      const r = await adminApi(API.admin('notice'), { type, message, active });
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent = r.success ? 'Notice disimpan' : (r.error||'Gagal'); }
      if(r.success) loadNotices();
    }catch(e){
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent = 'Gagal konek'; }
    }
  };
  
  window.deleteNotice = async function(type){
  const alertEl = $('notice-save-alert');
  const label = type === 'maintenance' ? 'Maintenance' : 'Announcement';
  
  // Konfirmasi dulu
  if(!confirm('Yakin ingin menghapus notice ' + label + '?')) return;
  
  try {
    const r = await adminApi(API.admin('notice', 'type=' + type), null, 'DELETE');
    if(r.success){
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent = 'Notice ' + label + ' berhasil dihapus.'; }
      loadNotices();
    } else {
      if(alertEl){ alertEl.style.display='block'; alertEl.textContent = r.error || 'Gagal menghapus notice.'; }
    }
  } catch(e) {
    if(alertEl){ alertEl.style.display='block'; alertEl.textContent = 'Gagal konek server.'; }
  }
};

  window.toggleNoticeActive = function(){
    const chk = $('notice-active-chk'), pill = $('toggle-pill-notice');
    if(!chk || !pill) return;
    chk.checked = !chk.checked;
    pill.classList.toggle('on', chk.checked);
  };

  document.querySelectorAll('#notice-type-chips .adm-chip').forEach(b=>{
    b.addEventListener('click', ()=>{
      document.querySelectorAll('#notice-type-chips .adm-chip').forEach(x=>x.classList.remove('adm-chip-on'));
      b.classList.add('adm-chip-on');
    });
  });

  /* ══════════════════════════════════════════════════════════════
     STATS
     ══════════════════════════════════════════════════════════════ */
  async function loadStats(){
    try{
      const d = await api(API.stats());
      if(!d || typeof d !== 'object') return;
      const set = (id,v)=>{ const el=$(id); if(el) el.textContent=(v==null?'—':v); };
      set('statTotal', d.total);
      set('statToday', d.today);
      set('statTotalBulk', d.total);
      set('statTodayBulk', d.today);
    }catch(_){}
  }

async function loadNoticesFrontend(){
  try {
    const d = await api(API.stats());
    if (!d || !d.notices) return;
    document.querySelectorAll('.notice-banner').forEach(el => el.remove());
    if (d.notices.announcement && d.notices.announcement.active) {
      ['activation', 'bulk', 'docs', 'community'].forEach(page => {
        const pg = $('page-' + page);
        if (!pg) return;
        const el = document.createElement('div');
        el.className = 'notice-banner';
        el.innerHTML = `<div class="nb-label">INFO</div><div class="nb-marquee"><div class="nb-track" style="animation-duration: 20s"><span class="nb-item"><span>${esc(d.notices.announcement.message)}</span><span class="nb-dot"></span></span><span class="nb-item"><span>${esc(d.notices.announcement.message)}</span><span class="nb-dot"></span></span></div></div>`;
        pg.insertBefore(el, pg.firstChild);
      });
    }
    if (d.notices.maintenance && d.notices.maintenance.active) {
      if (document.querySelector('.maint-screen')) return;
      const el = document.createElement('div');
      el.className = 'maint-screen';
      el.innerHTML = `<div class="maint-card"><div class="maint-ico">⚠️</div><div class="maint-title">Server<br><span>Maintenance</span></div><div class="maint-msg-box"><span class="maint-msg-label">Detail</span><span class="maint-msg-val">${esc(d.notices.maintenance.message || 'Sedang pemeliharaan')}</span></div><button class="maint-btn" onclick="location.reload()">Refresh</button></div>`;
      document.documentElement.appendChild(el);
    }
  } catch (e) {}
}
  /* ══════════════════════════════════════════════════════════════
     INFO BAR
     ══════════════════════════════════════════════════════════════ */
  function pad(n){ return String(n).padStart(2,'0'); }
  function updateInfoBar(){
    const now = new Date();
    const d = new Date(now.getTime() + (7*60 + now.getTimezoneOffset())*60000);
    if($('infoDate')) $('infoDate').textContent = pad(d.getDate())+'/'+pad(d.getMonth()+1)+'/'+d.getFullYear();
    if($('infoTime')) $('infoTime').textContent = pad(d.getHours())+':'+pad(d.getMinutes())+':'+pad(d.getSeconds());
  }
  function updateBattery(){
    if(!navigator.getBattery) return;
    navigator.getBattery().then(b=>{
      const upd = ()=>{ if($('infoBattery')) $('infoBattery').textContent = Math.round(b.level*100)+'%'+(b.charging?' ⚡':''); };
      upd();
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
    }).catch(()=>{});
  }

  /* ══════════════════════════════════════════════════════════════
     ROUTER SPA & NAV
     ══════════════════════════════════════════════════════════════ */
  
  function moveBubble() {
    const ind = document.querySelector('.bn .ind');
    const activeBtn = document.querySelector('.bn button.on');
    if (!ind || !activeBtn) return;
    
    // Hitung posisi tengah tombol
    const rect = activeBtn.getBoundingClientRect();
    const parentRect = activeBtn.parentElement.getBoundingClientRect();
    const left = rect.left - parentRect.left + (rect.width / 2);
    
    // Geser bunderan
    ind.style.transform = `translateX(${left}px)`;
    
    // Efek liquid
    ind.classList.remove('mv');
    void ind.offsetWidth; 
    ind.classList.add('mv');
  }

  function showPage(id){
    // Sembunyikan halaman lama, buka halaman baru
    document.querySelectorAll('.page').forEach(p=>{
      if(p.id === 'page-'+id){
        p.classList.add('active');
        p.style.display = 'block';
      } else {
        p.classList.remove('active');
        p.style.display = 'none';
      }
    });
    
    // Update tombol nav yang aktif
    document.querySelectorAll('.bn button').forEach(b=>b.classList.toggle('on', b.dataset.page===id));
    
    // Geser bunderan
    setTimeout(moveBubble, 10);
    
    // URL & Scroll
    try{ history.replaceState(null,'','/'+id); }catch(_){}
    window.scrollTo({top:0,behavior:'smooth'});
    
    if(id==='docs') initRespSamples();
    if(id==='admin'){
      const loginEl = $('adm-login'), dashEl = $('adm-dash');
      if(state.adminToken && dashEl){
        if(loginEl) loginEl.style.display='none';
        dashEl.style.display='';
        loadBanned(); loadNotices();
      }
    }
  }

  function initNav(){
    document.querySelectorAll('.bn button[data-page]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const id = btn.dataset.page;
        if(id==='admin'){ location.href='/admin'; return; }
        showPage(id);
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     INIT
     ══════════════════════════════════════════════════════════════ */
  async function init(){
    try{
      await loadApiBase();
    }catch(e){
      const el=document.createElement('div');
      el.className='maint-screen';
      el.innerHTML='<div class="maint-card"><div class="maint-ico">⚠️</div><div class="maint-title">Server<br><span>Belum Siap</span></div><p class="maint-lead">'+esc(e.message)+'</p><button class="maint-btn" onclick="location.reload()">Coba Lagi</button></div>';
      document.documentElement.appendChild(el);
      return;
    }

    /* Route default */
    const path = location.pathname.replace(/\/$/,'');
    if(path === '/bulk') showPage('bulk');
    else if(path === '/docs'){ showPage('docs'); initRespSamples(); }
    else if(path === '/community') showPage('community');
    else if(path === '/admin'){
      showPage('admin');
      const loginEl = $('adm-login'), dashEl = $('adm-dash');
      if(state.adminToken && dashEl){
        if(loginEl) loginEl.style.display='none';
        dashEl.style.display='';
        loadBanned(); loadNotices();
      }
    }

    /* Init UI */
    window.switchTab('send');
    initMathCaptcha();
    updateInfoBar();
    setInterval(updateInfoBar, 1000);
    updateBattery();

    /* Stats */
    loadStats();
    setInterval(loadStats, 60000);
    
    loadNoticesFrontend();
setInterval(loadNoticesFrontend, 60000);

    /* Docs */
    renderAllCodes(state.docLang);

    /* Nav */
    initNav();

    /* Posisi awal bunderan */
    setTimeout(moveBubble, 100);

    /* Log awal */
    logTerminal('SYSTEM','Sistem Verifikasi Alight Motion siap digunakan.');
    logTerminal('READY','Masukkan alamat Gmail lalu klik "Kirim Link".');
    logTerminal('SYSTEM','Bulk Generator siap digunakan. Maks 5 akun per proses.', 'terminalBodyBulk');
    logTerminal('READY','Atur jumlah akun lalu tekan "Generate Akun Sekarang".', 'terminalBodyBulk');

    /* Cek ban awal */
    try{
      const r = await fetch(API.banCheck(), { cache:'no-store' });
      const d = await r.json();
      if(d && d.banned){ showBanScreen(d); }
    }catch(_){}
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', ()=>init());
  else init();

})();
