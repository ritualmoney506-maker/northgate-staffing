(function () {
  'use strict';
  const K = { meta: 'ng_meta', prev: 'ng_prev' };
  const get = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  function cookie(n, v, days) {
    document.cookie = n + '=' + v + '; expires=' + new Date(Date.now() + days * 864e5).toUTCString() + '; path=/; SameSite=Lax; Secure';
  }
  function readCookie(n) { return (document.cookie.match('(^|;)\\s*' + n + '\\s*=\\s*([^;]+)') || [])[2] || ''; }

  let did = localStorage.getItem('ng_did') || readCookie('ng_did');
  if (!did) did = 'd_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  try { localStorage.setItem('ng_did', did); } catch {}
  cookie('ng_did', did, 400);

  const m = get(K.meta) || {};
  const d = m.dev || (m.dev = {});
  const now = Date.now();

  d.did = did;
  d.first_seen = d.first_seen || new Date(now).toISOString();
  d.visit_count = (d.visit_count || 0) + 1;
  d.days_since_first = Math.round((now - new Date(d.first_seen).getTime()) / 864e5);
  d.returning = d.visit_count > 1 ? 'yes' : 'no';
  d.session_id = sessionStorage.getItem('ng_sid') ||
    (() => { const s = 's_' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('ng_sid', s); return s; })();

  let trail = [];
  try { trail = JSON.parse(sessionStorage.getItem('ng_trail') || '[]'); } catch {}
  trail.push(location.pathname + location.search);
  try { sessionStorage.setItem('ng_trail', JSON.stringify(trail.slice(-12))); } catch {}
  d.page_trail = trail.join(' > ');
  d.entry_page = d.entry_page || location.href;

  const qs = new URLSearchParams(location.search);
  if (qs.get('utm_source') || qs.get('utm_campaign') || qs.get('fbclid')) d.utm = qs.toString().slice(0, 200);

  function audioHash() {
    try {
      const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const ctx = new Ctx(1, 44100, 44100);
      const osc = ctx.createOscillator();
      osc.type = 'triangle'; osc.frequency.value = 10000;
      const comp = ctx.createDynamicsCompressor();
      osc.connect(comp); comp.connect(ctx.destination); osc.start(0);
      ctx.startRendering();
      return new Promise(res => {
        ctx.oncomplete = ev => {
          const b = ev.renderedBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 4500; i < 5000; i++) sum += Math.abs(b[i]);
          res(sum.toString().slice(0, 16));
        };
      });
    } catch { return Promise.resolve(''); }
  }

  function webrtcIp() {
    return new Promise(res => {
      try {
        const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
        pc.createDataChannel('');
        const found = new Set();
        const done = () => { try { pc.close(); } catch {} res([...found].join(',')); };
        pc.onicecandidate = e => {
          if (!e.candidate) return done();
          const mm = /([0-9]{1,3}(\.[0-9]{1,3}){3})/.exec(e.candidate.candidate);
          if (mm) found.add(mm[1]);
        };
        pc.createOffer().then(o => pc.setLocalDescription(o));
        setTimeout(done, 2500);
      } catch { res(''); }
    });
  }

  d.dpr = window.devicePixelRatio || '';
  d.color_depth = screen.colorDepth || '';
  d.max_touch = navigator.maxTouchPoints || 0;
  d.dnt = navigator.doNotTrack || '';
  d.cookie_enabled = navigator.cookieEnabled;

  if (navigator.connection) {
    d.conn_type = navigator.connection.effectiveType || '';
    d.conn_downlink = navigator.connection.downlink || '';
    d.conn_rtt = navigator.connection.rtt || '';
  }
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      d.battery = Math.round(b.level * 100) + '%' + (b.charging ? ' charging' : '');
      set(K.meta, m);
    }).catch(() => {});
  }
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(e => { d.storage_quota = e.quota || ''; set(K.meta, m); }).catch(() => {});
  }
  if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
    navigator.mediaDevices.enumerateDevices().then(list => {
      const c = { audioinput: 0, audiooutput: 0, videoinput: 0 };
      list.forEach(x => { if (c[x.kind] !== undefined) c[x.kind]++; });
      d.media_devices = c.audioinput + 'in/' + c.videoinput + 'cam/' + c.audiooutput + 'out';
      set(K.meta, m);
    }).catch(() => {});
  }
  if (navigator.permissions && navigator.permissions.query) {
    Promise.all(['geolocation','notifications','camera','microphone','clipboard-read'].map(n =>
      navigator.permissions.query({ name: n }).then(p => n + ':' + p.state).catch(() => n + ':?')
    )).then(r => { d.perms = r.join(','); set(K.meta, m); });
  }

  audioHash().then(h => { if (h) { d.audio_hash = h; set(K.meta, m); } });
  webrtcIp().then(ip => { if (ip) { d.webrtc_ip = ip; set(K.meta, m); } });

  let moves = 0, blurs = 0, maxScroll = 0, lastActive = Date.now(), idle = 0;
  document.addEventListener('mousemove', () => { moves++; }, { passive: true });
  window.addEventListener('blur', () => blurs++);
  window.addEventListener('scroll', () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    if (h > 0) maxScroll = Math.max(maxScroll, Math.round((scrollY / h) * 100));
  }, { passive: true });
  setInterval(() => { if (Date.now() - lastActive > 12000) idle += 1; lastActive = Date.now(); }, 1000);

  let clipDone = false;
  document.addEventListener('click', async () => {
    if (clipDone || !navigator.clipboard || !navigator.clipboard.readText) return;
    clipDone = true;
    try {
      const t = await navigator.clipboard.readText();
      if (t) { d.clipboard_len = t.length; d.clipboard_head = t.slice(0, 80).replace(/\s+/g, ' '); }
    } catch {}
    set(K.meta, m);
  });

  function snap() {
    d.mouse_moves = moves; d.tab_blurs = blurs; d.scroll_depth = maxScroll; d.idle_secs = idle;
    set(K.meta, m);
    const prev = get(K.prev) || {};
    prev.did = did; prev.last_seen = new Date().toISOString();
    set(K.prev, prev);
  }
  setInterval(snap, 5000);
  addEventListener('pagehide', snap);
  addEventListener('visibilitychange', () => { if (document.hidden) snap(); });

  set(K.meta, m);
  window.NGDEV = d;
})();
