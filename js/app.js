/* SILA — motor del flujo */
(function () {
  'use strict';
  const CFG = window.SILA_CONFIG || {};
  const FLOW = window.SILA_FLOW;
  const NODES = FLOW.nodes;
  const { icon } = window.SILA_ICONS;

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const params = new URLSearchParams(location.search);
  const EMBED = params.get('embed') === '1';
  const FROM_SITE = params.get('from') === 'site';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // mascota 3D (js/mascota.js, carga diferida): si todavía no llegó, los eventos esperan en cola
  const mascota = (ev, d) => (window.SilaMascota ? window.SilaMascota.emit(ev, d) : (window.__silaMascotaQ = window.__silaMascotaQ || []).push([ev, d]));

  const state = {
    answers: {},   // nodo -> id | [ids] | texto
    other: {},     // nodo -> texto de "Otra"
    history: [],   // nodos respondidos, en orden
    current: FLOW.start,
    startedAt: Date.now(),
    leadId: null,
    sent: false,
  };

  const el = {
    app: $('#app'), q: $('#q'), route: $('#route'), passSlot: $('#passSlot'), passCount: $('#passCount'),
    passWrap: $('#passWrap'), passToggle: $('#passToggle'), passDot: $('#passDot'), scrim: $('#scrim'),
    mcur: $('#mcur'), mbar: $('#mbar'), mn: $('#mn'), close: $('#close'), logo: $('#logo'), brand: $('#brand'),
  };

  const OTRA_MAX = 500; // "Otra — contanos cuál": alcanza para describir una funcionalidad

  /* ───────── utilidades de flujo ───────── */
  const opts = (node, ans = state.answers) => (typeof node.options === 'function' ? node.options(ans) : node.options || []);
  const qText = (node, ans = state.answers) => (typeof node.q === 'function' ? node.q(ans) : node.q);
  const nextOf = (id, ans = state.answers) => {
    const n = NODES[id];
    return typeof n.next === 'function' ? n.next(ans) : n.next;
  };

  // camino estimado hasta el final (para la ruta y el % de avance)
  function futurePath(fromId) {
    const sim = { ...state.answers };
    const path = [];
    let id = fromId;
    let guard = 0;
    while (id && NODES[id] && guard++ < 40) {
      path.push(id);
      if (NODES[id].kind === 'end') break;
      if (sim[id] == null) {
        const n = NODES[id];
        sim[id] = n.kind === 'single' ? (opts(n, sim)[0] || {}).id : n.kind === 'multi' ? [] : 'x';
      }
      id = nextOf(id, sim);
    }
    return path;
  }

  function labelOf(id, val) {
    const n = NODES[id];
    if (n.kind === 'single') return (opts(n).find((o) => o.id === val) || {}).label || '';
    if (n.kind === 'multi') {
      return (val || []).map((v) => (v === 'otra' ? state.other[id] || 'Otra' : (opts(n).find((o) => o.id === v) || {}).label)).filter(Boolean);
    }
    if (n.kind === 'contact') return contactText(val);
    return String(val || '');
  }

  // contacto: {email, tel}; los pases viejos lo traen como texto suelto
  function contactOf(val) {
    if (val && typeof val === 'object') return { email: String(val.email || '').trim(), tel: String(val.tel || '').trim() };
    const s = String(val || '').trim();
    return /@/.test(s) ? { email: s, tel: '' } : { email: '', tel: s };
  }
  function contactText(val) {
    const c = contactOf(val);
    return [c.email, c.tel].filter(Boolean).join(' · ');
  }
  const cut = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1).trimEnd() + '…' : String(s));

  function shortLabel(s) {
    return String(s).replace(/^(Sí|No),\s*/i, (m) => m).replace(/\s+/g, ' ');
  }

  /* ───────── validaciones ───────── */
  const V = {
    email(v) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? { ok: true } : { ok: false, msg: 'Revisá el email: falta algo (ej.: nombre@empresa.com).' };
    },
    phone(v) {
      const s = v.trim(), d = s.replace(/[^\d]/g, '');
      return /^[\d\s()+\-.]+$/.test(s) && d.length >= 8 && d.length <= 15 ? { ok: true } : { ok: false, msg: 'Revisá el teléfono: con código de área, sólo números (ej.: 11 5555 5555).' };
    },
    emailOrPhone(v) {
      const s = v.trim();
      if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) return { ok: true, type: 'email' };
      const d = s.replace(/[^\d]/g, '');
      if (/^[\d\s()+\-.]+$/.test(s) && d.length >= 8 && d.length <= 15) return { ok: true, type: 'phone' };
      return { ok: false, msg: 'Ingresá un email válido o un teléfono con código de área.' };
    },
  };

  /* ───────── render de una pregunta ───────── */
  const MOVIL = matchMedia('(max-width: 860px)');
  function render(id, opt = {}) {
    state.current = id;
    const n = NODES[id];
    if (n.kind === 'end') return renderEnd();

    const prevId = state.history[state.history.length - 1];
    const logHTML = opt.log || (prevId ? logFor(prevId) : `<span class="t">${clock()}</span><span>SILA en línea · ${esc(CFG.siteUrl ? 'silicon-access.com' : '')}</span>`);
    const idx = state.history.length + 1;
    const words = qText(n).split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ');

    let body = '';
    if (n.kind === 'single' || n.kind === 'multi') {
      const list = opts(n);
      const dense = list.length > 5;
      const cls = ['opts', n.kind, n.big ? 'big' : '', dense ? 'dense' : ''].join(' ');
      const cur = state.answers[id];
      body = `<div class="${cls}" role="${n.kind === 'multi' ? 'group' : 'radiogroup'}" aria-label="${esc(qText(n))}">` +
        list.map((o, i) => {
          const on = n.kind === 'multi' ? (cur || []).includes(o.id) : cur === o.id;
          return `<button type="button" class="opt${on ? ' on' : ''}" data-id="${o.id}" style="--i:${i}" ${n.kind === 'multi' ? `aria-pressed="${on}"` : `role="radio" aria-checked="${on}"`}>
            <span class="idx">${String(i + 1).padStart(2, '0')}</span>
            ${n.kind === 'multi' ? '<span class="chk"><svg viewBox="0 0 12 12" fill="none" stroke="#006bf2" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6.2L5 8.5L9.5 3.5"/></svg></span>' : ''}
            <span class="art">${icon(o.icon)}</span>
            <span class="lbl">${esc(o.label)}${o.hint ? `<span class="hint">${esc(o.hint)}</span>` : ''}</span>
          </button>`;
        }).join('') + `</div>`;
      if (n.kind === 'multi') {
        const hasOther = (cur || []).includes('otra');
        const ot = state.other[id] || '';
        body += `<div class="other field${hasOther ? ' show' : ''}" id="otherBox"><div class="box"><span class="pfx">›</span><textarea id="otherIn" rows="1" maxlength="${OTRA_MAX}" placeholder="Contanos cuál y qué necesitás que haga" aria-label="Otra solución" aria-describedby="otherCnt" enterkeyhint="next">${esc(ot)}</textarea></div><div class="foot"><div class="err" id="otherErr"></div><div class="cnt" id="otherCnt" aria-live="polite">${ot.length}/${OTRA_MAX}</div></div></div>`;
      }
    } else if (n.kind === 'contact') {
      const c = contactOf(state.answers[id]);
      body = `<div class="contact-f">
        <div class="field"><label class="lbl-f" for="cmail">Email</label><div class="box"><span class="pfx">›</span>
          <input id="cmail" type="email" maxlength="140" autocomplete="email" inputmode="email" placeholder="nombre@empresa.com" value="${esc(c.email)}" enterkeyhint="next">
          </div><div class="err" id="emErr"></div></div>
        <div class="field"><label class="lbl-f" for="ctel">Teléfono <span>· con código de área</span></label><div class="box"><span class="pfx">›</span>
          <input id="ctel" type="tel" maxlength="40" autocomplete="tel" inputmode="tel" placeholder="11 5555 5555" value="${esc(c.tel)}" enterkeyhint="next">
          </div><div class="err" id="telErr"></div></div>
        <div class="err both" id="cErr" role="alert"></div>
        <input class="hp" id="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div>`;
    } else if (n.kind === 'text') {
      const val = state.answers[id] || '';
      body = `<div class="field"><div class="box"><span class="pfx">›</span>
        <input id="tin" type="${n.validate === 'emailOrPhone' ? 'text' : 'text'}" maxlength="140" autocomplete="${n.autocomplete || 'off'}" ${n.inputmode ? `inputmode="${n.inputmode}"` : ''} placeholder="${esc(n.placeholder || '')}" value="${esc(val)}" aria-label="${esc(qText(n))}" enterkeyhint="next">
        </div><div class="err" id="terr"></div>
      </div>`;
    }

    const canBack = state.history.length > 0;
    const needsContinue = n.kind !== 'single';
    const actions = `<div class="actions${needsContinue ? '' : ' solo'}">
      ${canBack ? `<button type="button" class="btn ghost back" id="back">← Volver</button>` : ''}
      ${n.skip ? `<button type="button" class="link" id="skip">${esc(n.skip)}</button>` : ''}
      ${needsContinue ? `<button type="button" class="btn" id="go">Continuar <span class="k">↵</span></button>` : ''}
    </div>`;

    const html = `<div class="q-inner enter">
      <div class="log">${logHTML}</div>
      <div class="kicker">Checkpoint ${String(idx).padStart(2, '0')} · ${esc(n.cp)}</div>
      <h1 class="qt">${words}</h1>
      <p class="sub">${esc(n.sub || '')}</p>
      ${body}
      ${actions}
    </div>`;

    swap(html, () => { bind(id); mascota('pregunta', { el: $('h1.qt', el.q), text: qText(n), first: !state.history.length }); });
    updateRoute();
    updatePass();
  }

  function swap(html, after) {
    const old = el.q.firstElementChild;
    const put = () => {
      el.q.innerHTML = html;
      el.q.scrollTop = 0;
      if (MOVIL.matches) window.scrollTo(0, 0); // en el celular se mueve la página entera
      after && after();
    };
    if (old && !reduced) {
      old.classList.remove('enter');
      old.classList.add('leave');
      setTimeout(put, 240);
    } else put();
  }

  function bind(id) {
    const n = NODES[id];
    const go = $('#go'), back = $('#back'), skip = $('#skip');
    back && back.addEventListener('click', goBack);
    skip && skip.addEventListener('click', () => commit(id, n.skip));

    if (n.kind === 'single') {
      el.q.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => pickSingle(id, b)));
    }
    if (n.kind === 'multi') {
      const sel = new Set(state.answers[id] || []);
      const refresh = () => {
        go.disabled = sel.size === 0;
        $('#otherBox').classList.toggle('show', sel.has('otra'));
      };
      el.q.querySelectorAll('.opt').forEach((b) =>
        b.addEventListener('click', () => {
          const v = b.dataset.id;
          sel.has(v) ? sel.delete(v) : sel.add(v);
          b.classList.toggle('on', sel.has(v));
          b.setAttribute('aria-pressed', sel.has(v));
          b.classList.remove('pick'); void b.offsetWidth; b.classList.add('pick');
          refresh();
          if (v === 'otra' && sel.has('otra')) setTimeout(() => { oin.focus(); grow(); }, 60);
        })
      );
      const oin = $('#otherIn'), ocnt = $('#otherCnt');
      const grow = () => { oin.style.height = 'auto'; oin.style.height = oin.scrollHeight + 'px'; };
      oin.addEventListener('input', () => {
        $('#otherErr').textContent = '';
        ocnt.textContent = `${oin.value.length}/${OTRA_MAX}`;
        ocnt.classList.toggle('near', oin.value.length >= OTRA_MAX * 0.9);
        grow();
      });
      // Enter = continuar; Shift+Enter = renglón nuevo
      oin.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go.click(); } });
      requestAnimationFrame(grow);
      go.addEventListener('click', () => {
        const otherTxt = $('#otherIn').value.trim().slice(0, OTRA_MAX);
        if (sel.has('otra') && otherTxt.length < 2) {
          $('#otherErr').textContent = 'Contanos qué otra solución te interesa.';
          $('#otherIn').focus();
          return;
        }
        state.other[id] = sel.has('otra') ? otherTxt : '';
        const order = opts(n).map((o) => o.id).filter((x) => sel.has(x));
        commit(id, order);
      });
      refresh();
    }
    if (n.kind === 'contact') {
      const em = $('#cmail'), tel = $('#ctel');
      const emErr = $('#emErr'), telErr = $('#telErr'), cErr = $('#cErr');
      const submit = () => {
        const e = em.value.trim(), t = tel.value.trim();
        emErr.textContent = telErr.textContent = cErr.textContent = '';
        if (!e && !t) { cErr.textContent = 'Dejanos al menos uno: email o teléfono.'; em.focus(); return; }
        const re = e ? V.email(e) : { ok: true }, rt = t ? V.phone(t) : { ok: true };
        if (!re.ok) emErr.textContent = re.msg;
        if (!rt.ok) telErr.textContent = rt.msg;
        if (!re.ok) return em.focus();
        if (!rt.ok) return tel.focus();
        state.hp = ($('#hp') || {}).value || '';
        commit(id, { email: e, tel: t });
      };
      [em, tel].forEach((x) => {
        x.addEventListener('input', () => { (x === em ? emErr : telErr).textContent = ''; cErr.textContent = ''; });
        x.addEventListener('keydown', (ev) => {
          if (ev.key !== 'Enter') return;
          ev.preventDefault();
          if (x === em && !tel.value.trim()) tel.focus(); else submit();
        });
      });
      go.addEventListener('click', submit);
      if (!MOVIL.matches) setTimeout(() => em.focus({ preventScroll: true }), reduced ? 0 : 420);
    }
    if (n.kind === 'text') {
      const inp = $('#tin');
      const err = $('#terr');
      const submit = () => {
        const v = inp.value.trim();
        if (v.length < 2) { err.textContent = 'Completá este dato para seguir.'; inp.focus(); return; }
        if (n.validate) {
          const r = V[n.validate](v);
          if (!r.ok) { err.textContent = r.msg; inp.focus(); return; }
          state.contactType = r.type;
        }
        commit(id, v);
      };
      inp.addEventListener('input', () => { err.textContent = ''; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
      go.addEventListener('click', submit);
      if (!matchMedia('(max-width: 860px)').matches || state.history.length > 0) setTimeout(() => inp.focus({ preventScroll: true }), reduced ? 0 : 420);
    }
  }

  function pickSingle(id, btn) {
    if (el.q.dataset.busy) return;
    el.q.dataset.busy = '1';
    el.q.querySelectorAll('.opt').forEach((b) => { b.classList.toggle('on', b === btn); b.setAttribute('aria-checked', b === btn); });
    btn.classList.add('pick');
    mascota('elige');
    setTimeout(() => { delete el.q.dataset.busy; commit(id, btn.dataset.id); }, reduced ? 0 : 520);
  }

  function commit(id, val) {
    const prev = state.answers[id];
    state.answers[id] = val;
    // si cambió una respuesta que define el camino, descartamos lo que quedó colgando
    const hi = state.history.indexOf(id);
    if (hi >= 0) state.history = state.history.slice(0, hi);
    state.history.push(id);
    if (JSON.stringify(prev) !== JSON.stringify(val)) pruneOrphans();
    track('sila_step', { step: id });
    if (NODES[id].kind === 'contact') sendPartial();
    else if (state.partialSent) saveProgress();
    render(nextOf(id));
  }

  function pruneOrphans() {
    const keep = new Set(futurePath(FLOW.start));
    state.history.forEach((h) => keep.add(h));
    Object.keys(state.answers).forEach((k) => { if (!keep.has(k)) delete state.answers[k]; });
  }

  function goBack() {
    const prev = state.history.pop();
    if (!prev) return;
    mascota('volver');
    render(prev, { log: `<span class="t">${clock()}</span><span>↺ Volviste al checkpoint</span>` });
  }

  function logFor(id) {
    const n = NODES[id];
    const v = labelOf(id, state.answers[id]);
    const txt = Array.isArray(v) ? `${v.length} seleccionada${v.length === 1 ? '' : 's'}` : v;
    return `<span class="t">${clock()}</span><span class="ok">✓ REGISTRADO</span><span>${esc(n.pass || n.cp)}</span><span class="val">· ${esc(shortLabel(txt))}</span>`;
  }

  function clock() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
  }

  /* ───────── ruta / avance ───────── */
  const BAR_SVG = '<svg viewBox="0 0 22 16" aria-hidden="true"><rect class="post" x="2" y="3" width="4" height="13" rx="1"/><path class="barm" d="M4 5H21"/></svg>';
  const LOCK_SVG = '<svg class="lock" viewBox="0 0 9 10" aria-hidden="true"><path d="M2 4.5V3a2.5 2.5 0 015 0v1.5" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="1" y="4.5" width="7" height="5" rx="1" fill="currentColor"/></svg>';

  function updateRoute() {
    const fut = futurePath(state.current);
    const all = [...state.history, ...fut];
    const curIdx = state.history.length;
    el.route.innerHTML = all.map((id, i) => {
      const n = NODES[id];
      const cls = i < curIdx ? 'done' : i === curIdx ? 'now' : 'next';
      const label = state.history.length === 0 && i > 0 ? '•••••' : n.cp;
      return `<div class="cp ${cls}" title="${cls === 'next' ? 'Próximo checkpoint' : esc(n.cp)}">${BAR_SVG}${LOCK_SVG}<span>${esc(label)}</span></div>`;
    }).join('');
    const now = el.route.querySelector('.now');
    if (now) {
      const target = now.offsetLeft - el.route.clientWidth / 2 + now.clientWidth / 2;
      el.route.scrollTo({ left: Math.max(0, target), behavior: reduced ? 'auto' : 'smooth' });
    }
    const total = all.length;
    const pct = Math.round((curIdx / Math.max(1, total - 1)) * 100);
    el.mbar.style.width = pct + '%';
    el.mn.textContent = `${String(Math.min(curIdx + 1, total)).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
    el.mcur.textContent = NODES[state.current].cp;
  }

  /* ───────── tu pase ───────── */
  const VERT = { urb: 'Barrios cerrados / Consorcios', parque: 'Parques industriales', planta: 'Industrias', conce: 'Concesionarios de autos', edif: 'Edificios corporativos' };
  const MARK = '<svg class="pm" viewBox="0 0 3 3" aria-hidden="true"><path d="M1 0H2V1H3V2L2 3H1V2H0V1Z" fill="#fff"/></svg>';

  function accountName() {
    return state.history.filter((h) => NODES[h].account).map((h) => state.answers[h]).join(' · ');
  }

  function passHTML(issued) {
    const a = state.answers;
    const name = accountName();
    const rows = state.history
      .filter((h) => h !== 'N1' && !NODES[h].account && !NODES[h].field)
      .map((h) => {
        const v = labelOf(h, a[h]);
        const dd = Array.isArray(v)
          ? `<span class="tags">${v.map((x) => `<span class="tag" title="${esc(x)}">${esc(cut(x, 60))}</span>`).join('')}</span>`
          : esc(v);
        return `<div class="row"><dt>${esc(NODES[h].pass)}</dt><dd>${dd}</dd></div>`;
      });
    const contact = ['N0', 'N8', 'N6', 'N7'].filter((k) => a[k]).map((k) => `<div class="row"><dt>${esc(NODES[k].pass)}</dt><dd>${esc(labelOf(k, a[k]))}</dd></div>`);
    const all = rows.concat(contact);
    const code = state.leadId || 'SA-' + '······';
    return `<div class="pass${issued ? ' issued' : ''}">
      <div class="beam"></div>
      <div class="pass-top">${MARK}<div class="pt">PASE DE INGRESO<br>SILICON ACCESS</div></div>
      <div class="chip"></div>
      <div class="pass-name${name ? '' : ' empty'}">${name ? esc(name) : 'Tu predio'}</div>
      <div class="pass-vert">${a.N1 ? esc(VERT[a.N1]) : 'Vertical · pendiente'}</div>
      <dl class="rows">${all.length ? all.join('') : '<div class="ghost-row"></div><div class="ghost-row"></div><div class="ghost-row"></div>'}</dl>
      <div class="pass-bottom"><div class="code">${esc(code)}</div><div class="bars">${barsFor(code)}</div>${issued ? qrBtn() : ''}</div>
      ${issued ? '<div class="stamp">ACCESO CONCEDIDO</div>' : ''}
    </div>`;
  }

  function hash(s) { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function barsFor(code) {
    let h = hash(code + state.history.length), out = '';
    for (let i = 0; i < 26; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; out += `<i style="opacity:${0.35 + (h % 65) / 100}"></i>`; }
    return out;
  }
  // pase portable: el QR lleva al pase y descarga el PDF; tocarlo descarga directo
  const passState = () => ({ leadId: state.leadId, fecha: state.fecha, answers: state.answers, other: state.other, history: state.history });
  function qrBtn() {
    if (!window.SILA_PASE) return '';
    let svg = '';
    try { svg = window.SILA_PASE.qrSVG(window.SILA_PASE.url(passState()), 'qr'); } catch (e) { console.warn('[SILA] QR', e); return ''; }
    return `<button type="button" class="qr-btn" data-pdf aria-label="Descargar mi pase en PDF">${svg}<span class="qr-hint">PRESIONAME</span></button>`;
  }
  async function downloadPass(btn) {
    if (btn.dataset.busy) return;
    btn.dataset.busy = '1';
    const hints = document.querySelectorAll('.qr-hint');
    const set = (t) => hints.forEach((h) => (h.textContent = t));
    set('GENERANDO…');
    try {
      await window.SILA_PASE.download(passState());
      set('DESCARGADO ✓');
      window.SILA_STORE && window.SILA_STORE.log(state.leadId, 'El cliente descargó su pase en PDF');
      track('sila_pase_pdf', { id: state.leadId });
    } catch (e) {
      console.warn('[SILA] PDF', e);
      set('REINTENTAR');
    } finally {
      delete btn.dataset.busy;
      setTimeout(() => set('PRESIONAME'), 4000);
    }
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-pdf]'); if (b) downloadPass(b); });
  // QR nítido: cada módulo ocupa un número entero de píxeles (3 en PC para escanearlo desde el monitor)
  function sizeQR(root) {
    (root || document).querySelectorAll('.qr-btn svg').forEach((svg) => {
      const n = svg.viewBox.baseVal.width;
      const k = matchMedia('(max-width: 860px)').matches ? 2 : 3;
      svg.style.width = svg.style.height = n * k + 'px';
      const ring = svg.parentElement;
      ring.style.setProperty('--qs', n * k + 'px');
    });
  }

  function updatePass(issued) {
    el.passSlot.innerHTML = passHTML(issued);
    const n = state.history.length;
    el.passCount.textContent = `${n} dato${n === 1 ? '' : 's'}`;
    if (el.passDot.textContent !== String(n)) {
      el.passDot.textContent = n;
      el.passToggle.classList.remove('bump'); void el.passToggle.offsetWidth; el.passToggle.classList.add('bump');
    }
  }

  function togglePass(open) {
    const o = open ?? !el.passWrap.classList.contains('open');
    el.passWrap.classList.toggle('open', o);
    el.scrim.classList.toggle('show', o);
    el.passToggle.setAttribute('aria-expanded', o);
  }

  /* ───────── cierre ───────── */
  function renderEnd() {
    ensureLead();
    const a = state.answers;
    const first = String(a.N0 || '').trim().split(/\s+/)[0];
    const quien = esc(accountName() || 'tu predio');
    const trato = {
      pronto: `Como querés avanzar pronto, priorizamos tu consulta: un asesor de Silicon Access te contacta en las próximas <strong>24 hs hábiles</strong> con una propuesta para ${quien}.`,
      cambiar: `Un asesor de Silicon Access te contacta en las próximas <strong>24 hs hábiles</strong> para ver cómo pasar de tu sistema actual a Silicon en ${quien}.`,
      comparando: `Un asesor de Silicon Access te contacta en las próximas <strong>24 hs hábiles</strong> con la información para que compares tranquilo las opciones para ${quien}.`,
    }[a.N1E] || `Un asesor de Silicon Access te contacta en las próximas <strong>24 hs hábiles</strong> con una propuesta para ${quien}.`;
    const html = `<div class="q-inner enter end">
      <div class="log"><span class="t">${clock()}</span><span class="ok">✓ CONSULTA REGISTRADA</span><span class="val">· ${esc(state.leadId)}</span></div>
      <h1 class="qt">${`¡Muchas gracias por contactarnos${first ? ', ' + first : ''}!`.split(' ').map((w, i) => `<span class="w" style="--i:${i}">${esc(w)}</span>`).join(' ')}</h1>
      <p class="lead">${trato}</p>
      <div class="pass-inline" id="passInline"></div>
      <div class="sendstate" id="sendstate">Enviando…</div>
      <div class="actions">
        <button type="button" class="btn" id="done">${EMBED || FROM_SITE ? 'Volver al sitio' : 'Ir a silicon-access.com'}</button>
      </div>
    </div>`;
    document.body.classList.add('ended');
    swap(html, () => {
      $('#passInline').innerHTML = passHTML(true);
      mascota('fin', { el: $('#passInline') });
      sizeQR();
      $('#done').addEventListener('click', () => (EMBED ? closeEmbed() : backToSite()));
      submitLead();
    });
    updateRoute();
    updatePass(true);
    sizeQR();
    el.passCount.textContent = 'Emitido';
  }

  function restart() {
    Object.assign(state, { answers: {}, other: {}, history: [], current: FLOW.start, startedAt: Date.now(), leadId: null, fecha: null, sent: false, partialSent: false, dirty: false });
    document.body.classList.remove('ended');
    render(FLOW.start);
  }

  /* ───────── lead ───────── */
  function ensureLead() {
    if (!state.leadId) state.leadId = 'SA-' + (Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 4)).toUpperCase();
    if (!state.fecha) state.fecha = new Date().toISOString();
  }
  function score() {
    const a = state.answers; let s = 0;
    s += { pronto: 3, cambiar: 2, comparando: 1 }[a.N1E] || 0;
    const big = ['gt600', '300_600', 'gt60', '30_60', 'gt1000', '500_1000', 'gt200'];
    const mid = ['100_300', '10_30', '100_500', '50_200'];
    const sz = a.N2A || a.N2B || a.N2D || a.N2C || a.N2F;
    s += big.includes(sz) ? 2 : mid.includes(sz) ? 1 : 0;
    const menus = a['N2A-4'] || a['N2B-6'] || a['N2D-6'] || a['N2C-8'] || a['N2F-5'] || [];
    if (menus.length >= 3) s += 1;
    const pains = [a['N2D-5'] === 'frena', a['N2D-5'] === 'entra', a['N2C-3'] === 'nada', a['N2A-2'] === 'nada', a['N2B-3'] === 'sin', a['N2F-3'] === 'nada'];
    if (pains.some(Boolean)) s += 1;
    return { score: s, temperatura: s >= 5 ? 'caliente' : s >= 3 ? 'tibio' : 'frío' };
  }

  const MENU_DE = { urb: 'N2A-4', parque: 'N2B-6', planta: 'N2D-6', conce: 'N2C-8', edif: 'N2F-5' };
  function payload() {
    const a = state.answers;
    const c = contactOf(a.N8);
    const ended = NODES[state.current].kind === 'end';
    const [nombre, ...ap] = String(a.N0 || '').trim().split(/\s+/);
    const respuestas = state.history.map((h) => {
      const v = labelOf(h, a[h]);
      return { nodo: h, pregunta: qText(NODES[h]), respuesta: Array.isArray(v) ? v.join(' | ') : v };
    });
    const sc = score();
    return {
      id: state.leadId,
      fecha: state.fecha || new Date().toISOString(),
      // incompleto = dejó el contacto pero todavía no llegó al final (o abandonó): Comercial lo puede llamar igual
      avance: ended ? 'completo' : 'incompleto',
      ultimo_paso: ended ? 'Pase emitido' : NODES[state.current].cp,
      vertical: VERT[a.N1] || '',
      cuenta: accountName(),
      nombre: nombre || '', apellido: ap.join(' '),
      localidad: a.N6 || '', rol: a.N7 || '',
      email: c.email, telefono: c.tel,
      necesidad: [].concat(labelOf(MENU_DE[a.N1], a[MENU_DE[a.N1]]) || []).join(', '), etapa: labelOf('N1E', a.N1E) || '',
      temperatura: sc.temperatura, score: sc.score,
      resumen: respuestas.map((r) => `${r.pregunta} → ${r.respuesta}`).join('\n'),
      respuestas,
      origen: {
        pagina: document.referrer || location.href,
        utm_source: params.get('utm_source') || '', utm_medium: params.get('utm_medium') || '', utm_campaign: params.get('utm_campaign') || '',
        embed: EMBED, segundos: Math.round((Date.now() - state.startedAt) / 1000),
      },
    };
  }

  function waText() {
    const p = payload();
    return `Hola, soy ${p.nombre} ${p.apellido} (${p.rol}). Completé SILA para ${p.cuenta} — ${p.vertical}. Pase ${p.id}.`;
  }

  async function submitLead() {
    if (state.sent) return;
    state.sent = true;
    const st = $('#sendstate');
    const p = payload();
    if (CFG.demo) return simulateSend(p, st);
    if (isBot()) { st.textContent = '✓ Consulta registrada'; st.className = 'sendstate ok'; return; }

    const jobs = [];
    if (CFG.hubspot && CFG.hubspot.portalId && CFG.hubspot.formGuid) jobs.push(sendHubspot(p));
    if (CFG.appsScriptUrl) jobs.push(sendAppsScript(p));
    track('sila_lead', { vertical: p.vertical, temperatura: p.temperatura });
    if (EMBED && parent !== window) parent.postMessage({ type: 'sila:lead', id: p.id, vertical: p.vertical, temperatura: p.temperatura }, '*');

    if (!jobs.length) {
      queue(p);
      st.textContent = `✓ Consulta registrada · ${p.id} (modo demo: guardada en este navegador)`;
      st.className = 'sendstate ok';
      console.info('[SILA] lead (modo demo)', p);
      return;
    }
    const res = await Promise.allSettled(jobs);
    if (res.some((r) => r.status === 'fulfilled')) {
      st.textContent = `✓ Consulta registrada · ${p.id}`; st.className = 'sendstate ok';
    } else {
      queue(p);
      st.textContent = 'Guardamos tu consulta; reintentamos el envío automáticamente.'; st.className = 'sendstate warn';
    }
  }

  const isBot = () => state.hp || (Date.now() - state.startedAt) / 1000 < (CFG.minSeconds || 0);

  // Al dejar el contacto (mitad del flujo) el lead ya entra como INCOMPLETO.
  function sendPartial() {
    ensureLead();
    const p = payload();
    if (CFG.demo) {
      window.SILA_STORE && window.SILA_STORE.upsert(p, `Dejó sus datos de contacto en SILA (checkpoint ${state.history.length}); sigue respondiendo`);
      state.partialSent = true;
      return;
    }
    if (isBot()) return;
    state.partialSent = true;
    track('sila_lead_parcial', { vertical: p.vertical });
    const jobs = [];
    if (CFG.hubspot && CFG.hubspot.portalId && CFG.hubspot.formGuid) jobs.push(sendHubspot(p));
    if (CFG.appsScriptUrl) jobs.push(sendAppsScript(p));
    Promise.allSettled(jobs).then((r) => { if (jobs.length && !r.some((x) => x.status === 'fulfilled')) queue(p); });
  }

  // Cada respuesta después del contacto actualiza el lead (demo: al instante; real: al salir de la página).
  function saveProgress() {
    if (CFG.demo) {
      const p = payload();
      window.SILA_STORE && window.SILA_STORE.upsert(p);
      return;
    }
    state.dirty = true;
  }
  function flushProgress() {
    if (CFG.demo || !state.partialSent || !state.dirty || state.sent) return;
    state.dirty = false;
    const p = payload();
    const body = JSON.stringify(p);
    if (CFG.appsScriptUrl) {
      try { navigator.sendBeacon(CFG.appsScriptUrl, new Blob([body], { type: 'text/plain;charset=utf-8' })); } catch (_) { queue(p); }
    }
    if (CFG.hubspot && CFG.hubspot.portalId && CFG.hubspot.formGuid) sendHubspot(p, true).catch(() => queue(p));
  }
  addEventListener('pagehide', flushProgress);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushProgress(); });

  /* ───────── modo demo: simula el envío y muestra lo que recibe el comercial ───────── */
  function simulateSend(p, st) {
    track('sila_lead', { vertical: p.vertical, temperatura: p.temperatura, demo: true });
    window.SILA_STORE && window.SILA_STORE.upsert(p);
    st.className = 'sendstate ok';
    st.textContent = `✓ Consulta registrada · ${p.id}`;
  }

  /* ───────── WhatsApp simulado (demo) ───────── */
  function openWaSim() {
    const p = payload();
    const nombre = p.nombre || '';
    const hora = () => clock().slice(0, 5);
    const box = document.createElement('div');
    box.className = 'dlg-scrim';
    box.innerHTML = `<div class="wa-sim" role="dialog" aria-modal="true" aria-label="WhatsApp simulado">
      <header><button type="button" class="wa-x" data-x aria-label="Cerrar">←</button>
        <span class="wa-av"><svg viewBox="0 0 3 3" width="18" height="18"><path d="M1 0H2V1H3V2L2 3H1V2H0V1Z" fill="#fff"/></svg></span>
        <div><b>Silicon Access · Comercial</b><small id="waSt">en línea</small></div>
        <span class="wa-tag">SIMULADO</span></header>
      <div class="wa-body" id="waBody"><div class="wa-day">HOY</div></div>
      <div class="wa-quick" id="waQuick"></div>
      <footer><span>Mensaje</span><i>➤</i></footer>
    </div>`;
    document.body.appendChild(box);
    const body = box.querySelector('#waBody');
    const quick = box.querySelector('#waQuick');
    const st = box.querySelector('#waSt');
    const T = [];
    const say = (who, txt) => {
      const m = document.createElement('div');
      m.className = 'wa-m ' + who;
      m.innerHTML = `${esc(txt).replace(/\n/g, '<br>')}<small>${hora()}${who === 'me' ? ' ✓✓' : ''}</small>`;
      body.appendChild(m);
      body.scrollTop = body.scrollHeight;
    };
    const typing = (ms, fn) => { st.textContent = 'escribiendo…'; T.push(setTimeout(() => { st.textContent = 'en línea'; fn(); }, ms)); };
    const close = () => { T.forEach(clearTimeout); box.remove(); removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('keydown', onKey, true);
    box.addEventListener('click', (e) => { if (e.target === box || e.target.closest('[data-x]')) close(); });
    const chips = (opts) => {
      quick.innerHTML = opts.map((o) => `<button type="button">${esc(o)}</button>`).join('');
      quick.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        quick.innerHTML = '';
        say('me', b.textContent);
        window.SILA_STORE && window.SILA_STORE.log(p.id, `WhatsApp: el cliente eligió "${b.textContent}" (simulado)`);
        typing(1400, () => say('them', b.textContent === 'Prefiero por mail'
          ? `Perfecto${nombre ? ', ' + nombre : ''}. Te mando la propuesta por mail en el día. ¡Gracias por usar SILA!`
          : `¡Genial! Te llamamos ${b.textContent.toLowerCase()} al número que dejaste. Mientras tanto, cualquier duda escribime por acá.`));
      }));
    };
    T.push(setTimeout(() => {
      say('me', waText());
      window.SILA_STORE && window.SILA_STORE.log(p.id, 'WhatsApp iniciado desde SILA (simulado)');
      typing(1800, () => {
        say('them', `¡Hola${nombre ? ' ' + nombre : ''}! Soy del equipo comercial de Silicon Access 👋\nYa tengo tu pase ${p.id} con todo lo que cargaste para ${p.cuenta}.`);
        typing(1500, () => { say('them', '¿Cuándo te queda cómodo que te llamemos?'); chips(['Hoy', 'Mañana', 'Prefiero por mail']); });
      });
    }, 500));
    box.querySelector('[data-x]').focus();
  }

  function openLeadViewer(p) {
    const t = { caliente: 'CALIENTE', tibio: 'TIBIO', 'frío': 'FRÍO' }[p.temperatura] || p.temperatura;
    const crm = [
      ['Nombre', p.nombre], ['Apellido', p.apellido], ['Email', p.email], ['Teléfono', p.telefono],
      ['Localidad', p.localidad], ['Cargo', p.rol], ['Empresa / cuenta', p.cuenta],
      ['Vertical', p.vertical], ['Necesidad', p.necesidad], ['Etapa', p.etapa],
      ['Temperatura', `${t} (score ${p.score})`], ['ID SILA', p.id], ['Tiempo en completar', `${p.origen.segundos} s`],
    ];
    const mailBody =
      `Nuevo lead SILA ${p.id} · ${t}\n\n${p.cuenta} — ${p.vertical}\n${p.nombre} ${p.apellido} (${p.rol}) · ${p.localidad}\n` +
      `${p.email || ''}${p.telefono || ''}\n\nNecesidad: ${p.necesidad}\nEtapa: ${p.etapa}\n\n— Respuestas —\n${p.resumen}`;
    const tabs = {
      mail: `<div class="mail">
          <div class="mh"><b>De:</b> SILA &lt;no-reply@silicon-access.com&gt;</div>
          <div class="mh"><b>Para:</b> comercial@silicon-access.com <i>(ejemplo)</i></div>
          <div class="mh"><b>Asunto:</b> SILA · ${esc(t)} · ${esc(p.cuenta)} (${esc(p.vertical)})</div>
          <pre>${esc(mailBody)}</pre></div>`,
      crm: `<div class="crm"><div class="crm-top"><span class="temp t-${esc(p.temperatura.replace('í', 'i'))}">${esc(t)}</span><b>${esc(p.nombre + ' ' + p.apellido)}</b><span>${esc(p.cuenta)}</span></div>
          <dl>${crm.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
          <div class="crm-n"><b>Nota adjunta</b><pre>${esc(p.resumen)}</pre></div></div>`,
      json: `<pre class="json">${esc(JSON.stringify(p, null, 2))}</pre>`,
    };
    const box = document.createElement('div');
    box.className = 'dlg-scrim';
    box.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="Lead simulado">
      <header><div><span class="dk">LEAD SIMULADO</span><b>${esc(p.id)}</b></div><button type="button" class="close" data-x aria-label="Cerrar">✕</button></header>
      <nav><button type="button" data-t="mail" class="on">Mail al comercial</button><button type="button" data-t="crm">Ficha en CRM</button><button type="button" data-t="json">Datos (JSON)</button></nav>
      <div class="dlg-b">${tabs.mail}</div></div>`;
    document.body.appendChild(box);
    const close = () => { box.remove(); removeEventListener('keydown', onKey, true); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    addEventListener('keydown', onKey, true);
    box.addEventListener('click', (e) => {
      if (e.target === box || e.target.closest('[data-x]')) return close();
      const b = e.target.closest('[data-t]');
      if (!b) return;
      box.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
      box.querySelector('.dlg-b').innerHTML = tabs[b.dataset.t];
    });
    box.querySelector('[data-x]').focus();
  }

  function sendHubspot(p, keepalive) {
    const { portalId, formGuid } = CFG.hubspot;
    const hutk = (document.cookie.match(/hubspotutk=([^;]+)/) || [])[1];
    const fields = [
      ['firstname', p.nombre], ['lastname', p.apellido], ['email', p.email], ['phone', p.telefono],
      ['city', p.localidad], ['jobtitle', p.rol], ['company', p.cuenta],
      ['sila_vertical', p.vertical], ['sila_temperatura', p.temperatura], ['sila_resumen', p.resumen], ['sila_id', p.id], ['sila_avance', p.avance],
    ].filter(([, v]) => v).map(([name, value]) => ({ name, value: String(value) }));
    return fetch(`https://api.hsforms.com/submissions/v3/integration/submit/${portalId}/${formGuid}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: !!keepalive,
      body: JSON.stringify({ fields, context: { pageUri: p.origen.pagina, pageName: 'SILA', ...(hutk ? { hutk } : {}) } }),
    }).then((r) => { if (!r.ok) throw new Error('HubSpot ' + r.status); });
  }

  function sendAppsScript(p) {
    // text/plain evita el preflight CORS; Apps Script lo parsea igual
    return fetch(CFG.appsScriptUrl, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p) });
  }

  function queue(p) {
    try {
      const q = JSON.parse(localStorage.getItem('sila_queue') || '[]');
      q.push(p);
      localStorage.setItem('sila_queue', JSON.stringify(q.slice(-20)));
    } catch (_) { /* almacenamiento bloqueado */ }
  }

  async function flushQueue() {
    if (!CFG.appsScriptUrl && !(CFG.hubspot && CFG.hubspot.portalId)) return;
    let q = [];
    try { q = JSON.parse(localStorage.getItem('sila_queue') || '[]'); } catch (_) { return; }
    if (!q.length) return;
    const rest = [];
    for (const p of q) {
      try {
        if (CFG.hubspot && CFG.hubspot.portalId) await sendHubspot(p);
        else await sendAppsScript(p);
      } catch (_) { rest.push(p); }
    }
    try { localStorage.setItem('sila_queue', JSON.stringify(rest)); } catch (_) { /* nada */ }
  }

  function track(event, data) {
    try { (window.dataLayer = window.dataLayer || []).push({ event, ...data }); } catch (_) { /* nada */ }
    if (EMBED && parent !== window) parent.postMessage({ type: 'sila:' + event, ...data }, '*');
  }

  function backToSite() {
    const ref = document.referrer && new URL(document.referrer, location.href);
    if (FROM_SITE && ref && ref.origin === location.origin && history.length > 1) history.back();
    else location.href = CFG.siteUrl || '/';
  }

  function closeEmbed() {
    if (parent !== window) parent.postMessage({ type: 'sila:close' }, '*');
  }

  /* ───────── intro ───────── */
  function intro(done) {
    const box = $('#intro');
    let seen = false;
    try { seen = sessionStorage.getItem('sila_intro') === '1'; } catch (_) { /* nada */ }
    const force = params.get('intro') === '1';
    if (params.get('intro') === '0' || (seen && !force) || reduced) { box.classList.add('gone'); return done(); }

    const txt = $('#itxt');
    const T = [];
    let finished = false;
    const at = (ms, fn) => T.push(setTimeout(fn, ms));
    const finish = () => {
      if (finished) return;
      finished = true;
      T.forEach(clearTimeout);
      try { sessionStorage.setItem('sila_intro', '1'); } catch (_) { /* nada */ }
      box.classList.add('s5');
      done();
      setTimeout(() => box.classList.add('gone'), 460);
    };
    at(60, () => box.classList.add('s1'));
    at(650, () => box.classList.add('s2'));
    at(1700, () => { box.classList.add('s3'); });
    at(2150, () => { txt.innerHTML = '<b>✓</b> Acceso verificado · SILA'; });
    at(2900, () => box.classList.add('s4'));
    at(3700, finish);
    box.addEventListener('click', finish);
    addEventListener('keydown', function k() { removeEventListener('keydown', k); finish(); }, { once: true });
  }

  /* ───────── teclado ───────── */
  addEventListener('keydown', (e) => {
    if (!$('#intro').classList.contains('gone')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') return;
    const n = NODES[state.current];
    if (/^[1-9]$/.test(e.key) && (n.kind === 'single' || n.kind === 'multi')) {
      const b = el.q.querySelectorAll('.opt')[+e.key - 1];
      if (b) { b.click(); b.focus({ preventScroll: true }); }
    } else if (e.key === 'Enter' && n.kind === 'multi') {
      const go = $('#go'); if (go && !go.disabled && !(e.target.classList || { contains: () => 0 }).contains('opt')) go.click();
    } else if (e.key === 'Escape') {
      if (el.passWrap.classList.contains('open')) togglePass(false);
      else if (EMBED) closeEmbed();
      else if (FROM_SITE) backToSite();
    }
  });

  /* ───────── mascota ───────── */
  // Se carga después de mostrar la primera pregunta: nunca demora el flujo. Off con ?mascota=0,
  // config mascota:false o ahorro de datos; si WebGL falla, js/mascota.js se retira sola.
  function loadMascota() {
    const host = document.getElementById('mascota');
    const off = CFG.mascota === false || params.get('mascota') === '0' || (navigator.connection && navigator.connection.saveData);
    if (!host || off) { host && host.remove(); return; }
    const go = () => { const s = document.createElement('script'); s.src = 'js/mascota.js?v=20261117b'; s.async = true; document.head.appendChild(s); };
    (window.requestIdleCallback || ((f) => setTimeout(f, 400)))(go, { timeout: 1500 });
  }

  /* ───────── arranque ───────── */
  function boot() {
    el.logo.src = CFG.logoUrl || '';
    el.logo.onerror = () => { el.logo.replaceWith(Object.assign(document.createElement('span'), { innerHTML: MARK.replace('class="pm"', 'width="24" height="24"') + ' <b>Silicon Access</b>', style: 'display:flex;gap:8px;align-items:center' })); };
    el.brand.href = CFG.siteUrl || el.brand.href;
    if (FROM_SITE && !EMBED) {
      el.close.hidden = false;
      el.close.setAttribute('aria-label', 'Volver al sitio');
      el.close.addEventListener('click', backToSite);
      el.brand.removeAttribute('target');
    }
    if (EMBED) { el.close.hidden = false; el.close.addEventListener('click', closeEmbed); el.brand.addEventListener('click', (e) => { e.preventDefault(); closeEmbed(); }); }
    if (CFG.demo) {
      const b = document.createElement('span');
      b.className = 'demo-badge';
      b.title = 'Modo demostración: no se envía ningún dato';
      b.textContent = 'DEMO';
      el.passToggle.before(b);
    }
    el.passToggle.addEventListener('click', () => togglePass());
    el.scrim.addEventListener('click', () => togglePass(false));
    document.getElementById('passClose').addEventListener('click', () => togglePass(false));
    flushQueue();
    // escribir en un campo: SILA escucha y mira el campo (como mucho un aviso cada 3 s)
    let lastType = 0;
    el.q.addEventListener('input', (e) => { if (Date.now() - lastType > 3000) { lastType = Date.now(); mascota('escribe', { el: e.target }); } });
    intro(() => {
      el.app.classList.remove('pre');
      render(FLOW.start);
      mascota('inicio');
      loadMascota();
    });
  }

  boot();
  window.SILA = { state, render, payload, NODES };
})();
