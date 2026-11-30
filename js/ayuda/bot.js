/* SILA Ayuda — asistente de primera ayuda para residentes.
 * Habla como una persona de soporte. Lo que dice sale de fichas redactadas desde los manuales
 * (cada paso validado contra una cita literal: kb/tools/check_cards.py). Al residente NO se le
 * muestran citas; la fuente queda registrada en el caso para la central.
 * Resuelto sólo si el residente lo confirma; si no, pendiente + ofrecer la central.
 * Nunca afirma un registro o envío que no ocurrió.
 */
(function () {
  const KB = window.SILA_KB, CASOS = window.SILA_CASOS;
  if (!KB || !CASOS) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ISO = '<svg viewBox="0 0 3 3" aria-hidden="true"><path d="M1 0H2V1H3V2L2 3H1V2H0V1Z" fill="#fff"/></svg>';
  const demo = CASOS.isDemo();
  const ROOT = KB.ROOT;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  /* ── Sesión de Silicon Access ──
     Sin sesión el chat SOLO ayuda a ingresar (app y web): fichas de Acceso y contraseña + Invitación y registración.
     Con sesión ayuda con todo (menos Guardia, apagada en kb.js).
     Cómo se entera de la sesión (lo conecta Silicon; ver docs/sesion_silicon.md):
       · link con ?sesion=1          · window.SILA_SESION = true antes de cargar el chat
       · aviso de la página que lo contiene: postMessage({ type: 'sila-sesion', logueado: true })
       · interruptor de PRUEBA en el encabezado (SILA_CONFIG.ayuda.simularSesion; false = oculto) */
  const AYC = (window.SILA_CONFIG && window.SILA_CONFIG.ayuda) || {};
  const INGRESO = ['Acceso y contraseña', 'Invitación y registración'];
  let sesion = /[?&]sesion=1\b/.test(location.search) || window.SILA_SESION === true;
  const permitido = (module) => sesion || INGRESO.indexOf(module) >= 0;
  const soloPermitidas = (cards) => cards.filter((c) => permitido(c.module));

  /* ── DOM ── */
  const root = document.createElement('div');
  root.className = 'ay-root';
  root.innerHTML = `
    <button type="button" class="ay-launch" aria-haspopup="dialog" aria-controls="ayPanel" aria-label="Ayuda para residentes: ¿en qué puedo ayudarte dentro de la app?">
      <span class="ay-globo" aria-hidden="true"><small>RESIDENTES</small><b>¿En qué puedo ayudarte dentro de la app?</b></span>
      <span class="ay-sila" data-sila-mascota="boton" data-src="assets/sila-mascota.glb" aria-hidden="true"><span class="ic">${ISO}<i class="dot"></i></span></span>
    </button>
    <section class="ay-panel" id="ayPanel" role="dialog" aria-modal="false" aria-label="Ayuda para residentes de Silicon Access">
      <header class="ay-hd">
        <span class="iso">${ISO}</span>
        <span class="t"><b>Ayuda Silicon Access</b><small><i>●</i> en línea · asistente virtual</small></span>
        ${AYC.simularSesion === false ? '' : '<button type="button" class="ay-ses" aria-pressed="false" title="Sólo para pruebas: simula si la persona ya inició sesión en Silicon Access"><span>PRUEBA</span><b>Sin sesión</b></button>'}
        <button type="button" class="ay-x" aria-label="Cerrar ayuda"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6"/></svg></button>
      </header>
      ${demo ? '<div class="ay-demo"><b>DEMO</b> · No se envía nada: los casos quedan sólo en este navegador.</div>' : ''}
      <div class="ay-log" id="ayLog" aria-live="polite"></div>
      <form class="ay-in" id="ayForm" autocomplete="off">
        <label for="ayText" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Escribí tu consulta</label>
        <textarea id="ayText" rows="1" maxlength="600" placeholder="Escribí tu consulta…"></textarea>
        <button class="ay-send" type="submit" aria-label="Enviar"><svg viewBox="0 0 18 18"><path d="M2 9h12M9 3l6 6-6 6" fill="none" stroke="#fff" stroke-width="2"/></svg></button>
      </form>
    </section>`;
  document.body.appendChild(root);
  document.body.classList.add('has-ayuda');
  // SILA 3D en el botón (js/mascota.js, carga diferida). Mientras carga o si falla, queda el ícono.
  (function cargarMascota() {
    const cfg = window.SILA_CONFIG || {};
    const off = cfg.mascota === false || /[?&]mascota=0/.test(location.search) || (navigator.connection && navigator.connection.saveData);
    if (off) return;
    if (window.SilaMascota) { window.SilaMascota.mount(); return; }
    if (document.querySelector('script[data-sila-mascota-js]')) return;
    const go = () => { const s = document.createElement('script'); s.src = 'js/mascota.js?v=20261117b'; s.async = true; s.dataset.silaMascotaJs = '1'; document.head.appendChild(s); };
    (window.requestIdleCallback || ((f) => setTimeout(f, 600)))(go, { timeout: 2000 });
  })();
  const $ = (s) => root.querySelector(s);
  const log = $('#ayLog'), txt = $('#ayText'), form = $('#ayForm');
  const GLOBO = { no: '¿Problemas para entrar a tu cuenta?', si: '¿En qué puedo ayudarte dentro de la app?' };
  function pintarSesion() {
    const b = $('.ay-ses');
    if (b) { b.setAttribute('aria-pressed', String(sesion)); b.classList.toggle('on', sesion); b.querySelector('b').textContent = sesion ? 'Con sesión' : 'Sin sesión'; }
    const g = root.querySelector('.ay-globo b'); if (g) g.textContent = sesion ? GLOBO.si : GLOBO.no;
    root.querySelector('.ay-launch').setAttribute('aria-label', 'Ayuda para residentes: ' + (sesion ? GLOBO.si : GLOBO.no));
  }
  // la conversación arranca de nuevo al cambiar de modo (lo de antes ya quedó registrado)
  async function setSesion(v, origen) {
    v = !!v;
    if (v === sesion) return;
    sesion = v;
    pintarSesion();
    cortarSilencio();
    st = { phase: 'idle', caso: null, query: '', ctx: {}, card: null };
    log.querySelectorAll('.ay-opts:not(.used)').forEach((b) => b.classList.add('used'));
    if (started) {
      note(origen === 'prueba' ? `Prueba: ahora simulás que ${sesion ? 'YA iniciaste' : 'NO iniciaste'} sesión.` : (sesion ? 'Sesión iniciada.' : 'Sesión cerrada.'), 'warn');
      await say(sesion ? '<p>Listo, ya estás dentro. Contame qué te está pasando con la app y lo vemos juntos.</p>'
        : '<p>Te ayudo a ingresar a tu cuenta de Silicon Access, en la app o en la web. Contame qué te pasa.</p>', 30);
      await mostrarTemas();
    }
  }
  pintarSesion();
  const sesBtn = $('.ay-ses');
  if (sesBtn) sesBtn.addEventListener('click', () => setSesion(!sesion, 'prueba'));
  window.addEventListener('message', (e) => { const m = e.data; if (m && m.type === 'sila-sesion') setSesion(!!m.logueado, 'silicon'); });

  /* ── Los 5 temas principales: botones apenas hay sesión (no reemplazan escribir libre).
     Cada tema muestra sus fichas; las que no existan en la base se saltean solas. ── */
  const TEMAS = [
    { k: 'faceid', label: 'Face ID', pregunta: '¿Qué te pasa con el Face ID?', ids: ['selfie-id-autoempadronamiento-sacar-selfie', 'selfie-id-no-encuentro', 'face-id-no-me-abre', 'selfie-id-rechazada', 'selfie-id-autoempadronamiento-aprobacion-y-rechazo', 'reiniciar-empadronamiento', 'face-id-familiares', 'selfie-consejos-foto'] },
    { k: 'aut', label: 'Autorizaciones', pregunta: '¿Qué necesitás autorizar?', ids: ['app-movil-autorizar-visita', 'autorizaciones-invitacion-sin-datos', 'autorizaciones-permanente', 'autorizaciones-empresa-delivery', 'autorizaciones-ver-mis-autorizaciones', 'autorizaciones-visita-no-figura', 'app-movil-autorizacion-opciones-avanzadas', 'autorizaciones-cancelar-renovar'] },
    { k: 'cores', label: 'Co-residentes', pregunta: '¿Qué necesitás con tus co-residentes?', ids: ['autogestion-agregar-corresidente', 'corresidente-hijo-autogestion-deshabilitada', 'autogestion-agregar-inquilino', 'corresidente-no-recibe-invitacion', 'autogestion-modificar-corresidente', 'autogestion-mail-corresidente', 'autogestion-que-es'] },
    { k: 'datos', label: 'Carga de datos', pregunta: '¿Qué datos querés cargar o cambiar?', ids: ['perfil-cambiar-mis-datos', 'perfil-foto', 'autogestion-vehiculos-mascotas', 'vehiculo-eliminar', 'autogestion-de-documentacion-seguro-art', 'autogestion-de-documentacion-antecedentes-penales', 'autogestion-de-documentacion-estado', 'lote-no-aparece-vincular', 'mis-lotes-varios-barrios'] },
    { k: 'acc', label: 'Problemas de acceso', pregunta: '¿Qué problema de acceso tenés?', ids: ['acceso-olvide-contrasena', 'acceso-cual-es-mi-usuario', 'acceso-celular-nuevo', 'acceso-app-pide-huella', 'face-id-no-me-abre', 'autorizaciones-visita-no-figura', 'llave-inactiva', 'estoy-llegando-no-llega'] },
  ];
  // Sin sesión: las consultas más comunes sobre la cuenta (todas son fichas de ingreso)
  const TEMAS_INGRESO = [
    { k: 'clave', label: 'Olvidé mi contraseña', ids: ['acceso-olvide-contrasena'] },
    { k: 'usuario', label: 'No sé cuál es mi usuario', ids: ['acceso-cual-es-mi-usuario'] },
    { k: 'nollega', label: 'No me llegó la invitación o el código', pregunta: '¿Qué es lo que no te llegó?', ids: ['invitacion-y-registracion-no-llega-mail-invitacion', 'acceso-no-llega-codigo', 'invitacion-y-registracion-crear-contrasena-desde-mail', 'invitacion-y-registracion-me-cargo-un-familiar'] },
    { k: 'primera', label: 'Es mi primera vez: crear mi cuenta', pregunta: '¿Cómo te invitaron a la app?', ids: ['invitacion-y-registracion-crear-contrasena-desde-mail', 'invitacion-y-registracion-registrarme-con-qr', 'acceso-activar-con-codigo', 'invitacion-y-registracion-me-cargo-un-familiar', 'invitacion-y-registracion-bajar-la-app'] },
  ];
  async function mostrarTemas() {
    try { await KB.load(); } catch (_) { return; }
    const lista = sesion ? TEMAS : TEMAS_INGRESO;
    await say(sesion ? '<p>Estas son las consultas más comunes, tocá una o escribime con tus palabras:</p>'
      : '<p>Estas son las consultas más comunes sobre la cuenta. Tocá una o escribime con tus palabras:</p>', 20);
    opts(lista.map((t) => ({ label: t.label, run: () => { me(t.label); elegirTema(t); } })), 'ay-temas');
  }
  async function elegirTema(t) {
    cortarSilencio();
    st = { phase: 'busy', caso: newCaso(t.label), query: t.label, ctx: {}, card: null };
    await guardar(`Consulta registrada · eligió el tema «${t.label}»`, 'registrado');
    const cs = t.ids.map((id) => KB.K.cards.find((c) => c.id === id)).filter(Boolean);
    if (cs.length === 1) { appendClar(cs[0].title); return answerCard(cs[0]); }
    st.phase = 'choose';
    await say(`<p>${esc(t.pregunta)} Elegí una, o si no está, contámelo con tus palabras.</p>`, 20);
    opts([...cs.map((c) => ({ label: c.title, run: () => { me(c.title); appendClar(c.title); answerCard(c); } })),
      { label: 'Es otra cosa', run: () => { me('Es otra cosa'); otraCosa(); } }]);
  }

  /* ── estado ── */
  let st = { phase: 'idle', caso: null, query: '', ctx: {}, card: null };
  let started = false;

  const scroll = () => requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
  function add(html, cls = 'ay-bot') {
    const d = document.createElement('div');
    d.className = 'ay-m ' + cls;
    d.innerHTML = html;
    log.appendChild(d);
    scroll();
    return d;
  }
  const me = (t) => { const d = add('', 'ay-me'); d.textContent = t; };
  const note = (html, kind = '') => add(html, 'ay-sys ' + kind);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // "escribiendo…" con un tiempo proporcional a lo que se va a decir
  async function typing(chars = 60) {
    const d = add('<span class="ay-typing"><i></i><i></i><i></i></span>', 'ay-bot');
    d.style.padding = '0';
    await wait(Math.min(1700, 450 + chars * 9));
    d.remove();
  }
  async function say(html, chars) { await typing(chars ?? html.replace(/<[^>]+>/g, '').length); return add(html); }
  function opts(list, cls) {
    const box = document.createElement('div');
    box.className = 'ay-opts' + (cls ? ' ' + cls : '');
    list.forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ay-opt' + (o.pri ? ' pri' : '');
      b.textContent = o.label;
      b.addEventListener('click', () => {
        if (box.classList.contains('used')) return;
        box.classList.add('used');
        b.classList.add('sel');
        o.run();
      });
      box.appendChild(b);
    });
    log.appendChild(box);
    scroll();
    return box;
  }
  const lockInput = (on) => { txt.disabled = on; form.querySelector('button').disabled = on; };

  /* ── registro honesto (nota chica, sin interrumpir la charla) ── */
  async function guardar(evento, etiqueta) {
    const res = await CASOS.enviar('upsert', st.caso, evento);
    if (!etiqueta) return res;
    if (res.ok && res.simulated) note(`Caso ${st.caso.caso_id} · ${etiqueta} · demo: guardado en este navegador`, 'warn');
    else if (res.ok) note(`Caso ${st.caso.caso_id} · ${etiqueta}`, 'ok');
    else note(`No pude guardar tu caso en el sistema (${esc(res.error)}).`, 'bad');
    return res;
  }

  /* ── abrir / cerrar ── */
  async function open() {
    root.classList.add('open');
    setTimeout(() => txt.focus(), 250);
    if (started) return;
    started = true;
    const h = new Date().getHours();
    const saludo = h < 12 ? '¡Buen día!' : h < 20 ? '¡Buenas tardes!' : '¡Buenas noches!';
    await say(sesion ? `<p>${saludo} Soy SILA, de Silicon Access. Contame qué te está pasando con la app y lo vemos juntos.</p>`
      : `<p>${saludo} Soy SILA, de Silicon Access. Te ayudo a <b>ingresar a tu cuenta</b>, en la app o en la web. Contame qué te pasa.</p>`, 40);
    try { await KB.load(); } catch (e) { note('No pude cargar la información de ayuda en este momento.', 'bad'); return; }
    if (st.phase === 'idle') await mostrarTemas();
  }

  /* ── frases típicas de los vecinos (informe de la ticketera de Soporte) ──
     NO es un menú: sirven para ENTENDER consultas escritas así y llevarlas a las fichas justas.
     Las que los manuales no cubren no están acá: siguen el camino normal (no se inventa). */
  const FRASES = [
    ['no me llega el código | no me llega el mail de activación', ['acceso-no-llega-codigo', 'invitacion-y-registracion-no-llega-mail-invitacion', 'invitacion-y-registracion-crear-contrasena-desde-mail']],
    ['no puedo ingresar a la app | no me deja iniciar sesión | no puedo entrar a la app', ['acceso-olvide-contrasena', 'invitacion-y-registracion-entrar-a-la-app', 'invitacion-y-registracion-despues-de-enviar-solicitud', 'invitacion-y-registracion-ya-tengo-usuario-otro-barrio']],
    ['no puedo registrar mi face id | no me deja cargar la foto del face id', ['selfie-id-autoempadronamiento-sacar-selfie', 'selfie-id-autoempadronamiento-pide-documento']],
    ['mi face id no me reconoce en la entrada', ['selfie-id-autoempadronamiento-aprobacion-y-rechazo']],
    ['quiero autorizar a un proveedor | autorizar a la empleada | autorizar personal de obra', ['app-movil-autorizar-visita', 'obras-invitar-responsable']],
    ['cómo veo el detalle de mis expensas', ['expensas-ver-saldo', 'expensas-historial-resumenes', 'expensas-cupones']],
    ['dónde subo el comprobante', ['informar-pagos-registrar', 'expensas-informar-pago']],
    ['la app no la puedo descargar | no puedo bajar la app', ['invitacion-y-registracion-bajar-la-app']],
    ['me da error al cargar documentos | error al cargar el seguro', ['autogestion-de-documentacion-seguro-art', 'autogestion-de-documentacion-antecedentes-penales', 'autogestion-de-documentacion-estado']]];
  // más frases de la auditoría de los 5 temas (26/11)
  FRASES.push(
    ['el face id no me reconoce | la cara no me reconoce en la entrada | no me abre con la cara | el facial no me abre', ['face-id-no-me-abre']],
    ['quiero volver a hacer el face id | cambiar la foto del face id | rehacer la selfie', ['reiniciar-empadronamiento']],
    ['qué es el face id del barrio | cómo funciona el face id de la entrada | cómo hago para entrar con la cara | quiero entrar al barrio con la cara', ['acceso-face-id-entrada', 'selfie-id-autoempadronamiento-sacar-selfie']],
    ['me sonó un llamado de guardia | llamado de guardia qué hago', ['timbre-autorizar-rechazar']],
    ['cuántos invitados puedo poner | cuántas personas puedo invitar', ['autorizaciones-invitacion-sin-datos', 'amenities-invitar']],
    ['ya mandé los papeles y no me dicen nada | mandé la documentación y no me contestan', ['autogestion-de-documentacion-estado']]);
  // "no puedo ingresar/entrar" a secas (una sola palabra útil): las causas más comunes de ingreso
  const INGRESAR_SOLO = /^\s*(hola[\s,.!]*)?no (puedo|logro|me deja) (ingresar|entrar|loguearme|iniciar sesi[oó]n)[\s.!?]*$/i;
  const GENERIC_F = /^(quiero|puedo|tengo|deja|hace|hacer|como|donde|cómo|dónde|para|desde|necesito|esta|está)$/;
  const fw = (x) => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter((w) => (w.length > 3 || w === 'id' || w === 'app') && !GENERIC_F.test(w)).map((w) => w.slice(0, 5));
  function porFrase(q) {
    if (INGRESAR_SOLO.test(q)) return ['acceso-olvide-contrasena', 'acceso-iniciar-sesion', 'invitacion-y-registracion-entrar-a-la-app', 'acceso-celular-nuevo'].map((id) => KB.K.cards.find((c) => c.id === id)).filter(Boolean);
    const qw = new Set(fw(q));
    if (qw.size < 2) return null;
    let best = null;
    for (const [frs, ids] of FRASES) for (const f of frs.split(' | ')) {
      const pw = fw(f);
      const hit = pw.filter((w) => qw.has(w)).length;
      const cov = hit / pw.length, used = hit / qw.size;
      if (hit >= 2 && cov >= 0.6 && used >= 0.6 && (!best || cov + used > best.s)) best = { s: cov + used, ids };
    }
    return best ? best.ids.map((id) => KB.K.cards.find((c) => c.id === id)).filter(Boolean) : null;
  }
  function close() { root.classList.remove('open'); $('.ay-launch').focus(); }
  $('.ay-launch').addEventListener('click', open);
  $('.ay-x').addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open') && !document.querySelector('.ay-view')) close(); });

  /* ── entrada ── */
  txt.addEventListener('input', () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, 120) + 'px'; });
  txt.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const t = txt.value.trim();
    if (!t || txt.disabled) return;
    txt.value = ''; txt.style.height = 'auto';
    me(t);
    log.querySelectorAll('.ay-opts:not(.used)').forEach((b) => b.classList.add('used'));
    await onText(t);
  });

  const SALUDO = /^(hola+|holis|buen[oa]?s?( d[ií]as?| tardes| noches)?|qu[eé] tal|hey|ey|hello|hi)[\s!.,¡¿?]*(c[oó]mo (est[aá]s|va|andas)[\s!.,?]*)?$/i;
  const GRACIAS = /^(muchas )?(gracias|grax|genial gracias|ok gracias|listo gracias|mil gracias)[\s!.,]*$/i;
  // Sólo cuentan como sí/no las respuestas cortas. "no puedo ingresar" NO es un "no": es información nueva.
  const SI = /^(s[ií]|s|dale|ok|okey|listo|joya|genial|perfecto|buen[ií]simo|resuelto|se resolvi[oó]|funcion[oó]|ya (est[aá]|anda|funciona)|pude|ahora s[ií]( anda| funciona)?)([\s!.,]+(gracias|muchas gracias|ya (est[aá]|anda)|listo|dale|por favor|porfa))*[\s!.,]*$/i;
  const NO = /^(no|nop|nope|negativo|tampoco|todav[ií]a no|no pude|no funciona|no funcion[oó]|no anda|no sirvi[oó]|no me sirvi[oó]|sigue igual|sigue sin (andar|funcionar)|sigue (sin|igual)|no,? sigue igual|no,? por ahora|ahora no|mejor no)([\s!.,]+(gracias|muchas gracias))?[\s!.,]*$/i;
  // "no entiendo" después de una explicación: no es otra consulta, se le explica de a un paso
  const NO_ENTIENDO = /\b(no (te |le )?entiendo|no entend[ií]|no se entiende|no (me )?queda claro|me perd[ií]|no s[eé] (c[oó]mo|qu[eé] hacer)|(muy|re|medio) (complicado|dif[ií]cil|confuso))\b/i;

  const MOLESTIA = /\b(no me gusta|no sirve|no sirv[eé]s|in[uú]til|horrible|mal[ií]simo|p[eé]simo|basura|cualquiera|no entend[eé]s|me cans[eé]|qu[eé] bronca|una porquer[ií]a|un desastre)\b/i;
  async function onText(t) {
    cortarSilencio();
    if (st.caso && st.phase !== 'idle' && (MOLESTIA.test(t) || NO_ENTIENDO.test(t))) CASOS.enviar('upsert', st.caso, `Señal de molestia del vecino: «${t.slice(0, 120)}»`);
    try { await KB.load(); } catch (_) { note('No pude cargar la información de ayuda.', 'bad'); return; }
    if (st.phase !== 'confirm' && st.phase !== 'escalate' && SALUDO.test(t)) {
      return say(`<p>${pick(['¡Hola!', '¡Hola! ¿Cómo estás?'])} Contame qué te pasa con la app y lo vemos juntos.</p>`, 30);
    }
    if (st.phase === 'done' && SI.test(t)) return say(`<p>${pick(['¡Genial!', '¡Buenísimo!'])} Si necesitás algo más, escribime.</p>`, 20);
    // un "no" / "no, gracias" suelto sin nada abierto: se despide, no se abre un caso
    if ((st.phase === 'idle' || st.phase === 'done') && NO.test(t)) {
      if (st.phase === 'idle') {
        st = { phase: 'done', caso: newCaso(t), query: t, ctx: {}, card: null };
        st.caso.resultado = 'Sin consulta: el vecino no planteó ningún problema';
        await guardar('Chat sin consulta: el vecino respondió «' + t + '» sin plantear un problema');
      }
      return say(`<p>${pick(['¡Dale!', 'Perfecto.'])} Si necesitás algo más, escribime.</p>`, 20);
    }
    if (GRACIAS.test(t)) return say(`<p>${pick(['¡De nada!', '¡Un gusto!', '¡Para eso estoy!'])} Si necesitás algo más, escribime.</p>`, 20);
    if ((st.phase === 'confirm' || st.phase === 'clar') && st.card && NO_ENTIENDO.test(t)) {
      const d = KB.decide(t, {});
      if (d.type !== 'card' && d.type !== 'choose' && !(porFrase(t) || []).length) { cortarSilencio(); appendClar(t); return pasoAPaso(st.card, 0); }
    }
    if (st.phase === 'confirm') {
      if (SI.test(t)) return resolved();
      if (NO.test(t)) return notResolved();
      appendClar(t);
      return seguir(t);
    }
    if (st.phase === 'escalate') {
      if (SI.test(t)) return showForm();
      if (NO.test(t)) return keepPending();
    }
    if ((st.phase === 'clar' || st.phase === 'paso') && st.intentos && NO.test(t)) return notResolved();
    if (st.phase === 'paso' && NO.test(t)) return notResolved();
    if (st.phase === 'fuera' && NO.test(t)) return cierreFuera();
    if (st.phase === 'clar' || st.phase === 'choose' || st.phase === 'paso' || st.phase === 'fuera') {
      appendClar(t);
      return seguir(t);
    }
    st = { phase: 'busy', caso: newCaso(t), query: t, ctx: {}, card: null };
    await guardar(sesion ? 'Consulta registrada' : 'Consulta registrada · sin sesión (sólo ayuda para ingresar)', 'registrado');
    return handle(t, {});
  }
  function newCaso(t) {
    const now = new Date().toISOString();
    return { caso_id: CASOS.nuevoId(), creado: now, estado: 'abierto', consulta: t, aclaraciones: '', modulo: '', fuentes_citadas: '', pasos_intentados: '',
      resultado: '', derivado_central: '', correo_enviado: '', monday_ticket: '', barrio: '', residente: '', lote: '', celular: '', correo: '',
      origen: location.pathname.split('/').pop() || 'index.html' };
  }
  function appendClar(t) { st.caso.aclaraciones = (st.caso.aclaraciones ? st.caso.aclaraciones + ' | ' : '') + t; }
  /* Lo que escribe después de la 1ª consulta: primero se entiende SOLO (puede ser otro tema);
     sólo si solo no alcanza, se suma a lo anterior. Así no queda atado al primer tema. */
  // aclaración corta ("en iphone", "la de la app"): se entiende junto a lo anterior; una frase completa es otra consulta
  const corto = (t) => t.split(/[^a-záéíóúñü0-9]+/i).filter((w) => w.length > 3).length <= 2;
  async function seguir(t) {
    const mod = st.ctx.module, previo = st.query;
    if (mod) {
      const d = KB.decide(t, { clarified: true, module: mod });
      if (d.type === 'card' || d.type === 'choose') { st.query = previo + ' ' + t; return handle(t, { clarified: true, module: mod }); }
    }
    st.query = t;
    return handle(t, { previo: previo + ' ' + t, module: mod });
  }

  /* ── conversación ── */
  /* Jev entiende la consulta (tipeo, palabras propias) y ELIGE la ficha; nunca redacta.
     Candado: sólo se le pregunta si la consulta toca la app o los manuales. Si falla o tarda, sigue el buscador local. */
  async function conJev(q, d) {
    const J = window.SILA_JEV;
    if (!J || !J.activo() || (st.ctx.module && !st.ctx.previo) || d.type === 'vague' || !J.relevante(q)) return false;
    const dots = add('<span class="ay-typing"><i></i><i></i><i></i></span>', 'ay-bot');
    dots.style.padding = '0';
    const r = await J.elegir(q);
    dots.remove();
    if (!r.ok) { CASOS.enviar('upsert', st.caso, `Jev no disponible (${r.error}); se usó el buscador local`); return false; }
    const byId = (id) => KB.K.cards.find((c) => c.id === id);
    const log = `Jev eligió "${r.choice}" (confianza ${r.confidence})`;
    if (r.choice === 'ninguna' && r.confidence >= 0.5) { if ((st.ctx.previo && corto(q)) || d.type === 'card') return false; await CASOS.enviar('upsert', st.caso, log); await notFound(); return true; }
    const best = byId(r.choice);
    // si Jev vuelve a elegir algo que ya probó y no le sirvió, decide el buscador local
    if (best && (st.probadas || []).indexOf(best.id) >= 0 && d.type === 'card' && d.card.id !== best.id) return false;
    if (best && r.confidence >= 0.55) { await CASOS.enviar('upsert', st.caso, log); await answerCard(best); return true; }
    const top = (r.top || []).filter(([id, p]) => id !== 'ninguna' && p >= 0.15);
    const todas = top.map(([id]) => byId(id)).filter(Boolean);
    const dudas = soloPermitidas(todas);
    if (todas.length && !dudas.length && top[0][1] >= 0.3) { await CASOS.enviar('upsert', st.caso, log); await fueraDeAlcance(todas[0].module); return true; }
    if (dudas.length === 1 && top[0][1] >= 0.3) {
      // un solo candidato razonable: se lo pregunta en vez de adivinar otro tema
      await CASOS.enviar('upsert', st.caso, log + ' · se le preguntó si era eso');
      st.phase = 'choose';
      st.ctx = {};
      await say(`<p>${pick(['Para entenderte bien:', 'A ver si te entendí:'])} ¿es esto lo que te pasa?</p>`);
      opts([{ label: dudas[0].title, pri: true, run: () => { me(dudas[0].title); answerCard(dudas[0]); } },
        { label: 'No, es otra cosa', run: () => { me('No, es otra cosa'); otraCosa(); } }]);
      return true;
    }
    if (dudas.length >= 2) {
      await CASOS.enviar('upsert', st.caso, log + ' · se pidió elegir');
      st.phase = 'choose';
      await say(`<p>${pick(['Para no mandarte para otro lado:', 'Quiero estar seguro de entenderte:'])} ¿cuál de estas es tu consulta?</p>`);
      opts([...dudas.map((c) => ({ label: c.title, run: () => { me(c.title); answerCard(c); } })),
        { label: 'Ninguna de estas', run: () => { me('Ninguna de estas'); notFound(); } }]);
      return true;
    }
    return false;
  }

  const NO_DOC = /\b(barrera|port[oó]n|molinete|tag|control remoto|tarjeta)\b|\bqr\b.*\b(visita|invitad\w*|amig\w*)\b|\b(visita|invitad\w*)\b.*\bqr\b/i;
  const ES_CARA = /cara|face|facial|selfie|reconoc|llave/i;
  async function handle(q, ctx) {
    st.ctx = ctx;
    st.phase = 'busy';
    if (NO_DOC.test(q) && !ES_CARA.test(q)) {
      st.caso.resultado = 'Sin solución documentada';
      await CASOS.enviar('upsert', st.caso, 'Tema sin documentar en los manuales (barrera / tag / QR de visita): se ofrece la central');
      return notFound();
    }
    const d = KB.decide(q, ctx.previo ? {} : ctx);
    const fr0 = !ctx.module || ctx.previo ? porFrase(q) : null;
    const fr = fr0 && soloPermitidas(fr0);
    if (fr0 && fr0.length && !fr.length) return fueraDeAlcance(fr0[0].module);
    if (fr && fr.length) {
      await CASOS.enviar('upsert', st.caso, 'Reconocida como consulta frecuente');
      if (fr.length === 1) return answerCard(fr[0]);
      st.phase = 'choose';
      await say(`<p>${pick(['Para no mandarte para otro lado:', 'Quiero estar seguro de entenderte:'])} ¿cuál de estas es tu consulta?</p>`);
      opts([...fr.map((c) => ({ label: c.title, run: () => { me(c.title); answerCard(c); } })),
        { label: 'Ninguna de estas', run: () => { me('Ninguna de estas'); otraCosa(); } }]);
      return;
    }
    if (await conJev(q, d)) return;
    // lo nuevo, solo, no alcanza: se entiende junto con lo que contó antes
    if (ctx.previo && (d.type === 'vague' || (d.type === 'none' && corto(q)))) {
      st.query = ctx.previo;
      return handle(ctx.previo, { clarified: true, module: ctx.module });
    }
    if (d.type === 'vague') {
      if (ctx.clarified) return notFound();
      st.phase = 'clar';
      await say(`<p>${pick(['Te ayudo.', 'Dale, lo vemos.', 'Contá conmigo.'])} ¿Con qué parte de la app es? Elegí una o contame un poco más qué te pasa.</p>`);
      opts(KB.cardModules().filter(permitido).map((m) => ({ label: m, run: () => { me(m); offerCards(m); } })));
      return;
    }
    if (d.type === 'narrow') return offerCards(d.module, true);
    if (d.type === 'choose') {
      const ok = soloPermitidas(d.cards);
      if (!ok.length) return fueraDeAlcance(d.cards[0].module);
      if (ok.length === 1) return answerCard(ok[0]);
      d.cards = ok;
      st.phase = 'choose';
      await say(`<p>${pick(['Para no mandarte para otro lado:', 'Quiero estar seguro de entenderte:'])} ¿cuál de estas es tu consulta?</p>`);
      opts([...d.cards.map((c) => ({ label: c.title, run: () => { me(c.title); answerCard(c); } })),
        { label: 'Ninguna de estas', run: () => { me('Ninguna de estas'); notFound(); } }]);
      return;
    }
    if (d.type === 'card') return answerCard(d.card);
    if (d.type === 'page') return answerPage(d.hit);
    return notFound();
  }
  /* Sin sesión preguntó por otro tema: primero tiene que entrar; se le ofrece ayuda para ingresar o la central. */
  async function fueraDeAlcance(module) {
    st.caso.modulo = module || st.caso.modulo;
    st.caso.resultado = `Fuera de alcance sin sesión: consultó por ${module || 'otro tema'}`;
    st.phase = 'fuera';
    st.ctx = {};
    await guardar(`Sin sesión: consultó por ${module || 'otro tema'}; se le pidió ingresar primero y se le ofreció la central`, 'sin sesión');
    await say(`<p>Eso te lo explico cuando ya hayas entrado a tu cuenta de Silicon Access. Por ahora te puedo ayudar con todo lo que sea <b>ingresar</b>, en la app o en la web.</p>`, 60);
    await say('<p>¿Tenés problemas para entrar, o preferís que la central te contacte por esa consulta?</p>', 30);
    opts([{ label: 'Tengo problemas para entrar', pri: true, run: () => { me('Tengo problemas para entrar'); ayudaIngreso(); } },
      { label: 'Que me contacte la central', run: async () => {
        me('Que me contacte la central');
        st.caso.estado = 'pendiente';
        await guardar('Sin sesión: pidió que lo contacte la central', 'pendiente');
        showForm();
      } },
      { label: 'No, gracias', run: () => { me('No, gracias'); cierreFuera(); } }]);
  }
  async function cierreFuera() {
    st.phase = 'done';
    await say(`<p>${pick(['¡Dale!', 'Perfecto.'])} Cuando entres a tu cuenta, abrime de nuevo y lo vemos.</p>`, 20);
    return pedirTrato();
  }
  async function ayudaIngreso() {
    st.phase = 'clar';
    st.ctx = {};
    await say('<p>Dale. ¿Qué te pasa al querer entrar? Elegí una o contámelo con tus palabras.</p>', 20);
    const ids = ['acceso-olvide-contrasena', 'acceso-cual-es-mi-usuario', 'invitacion-y-registracion-no-llega-mail-invitacion',
      'invitacion-y-registracion-registrarme-con-qr', 'invitacion-y-registracion-bajar-la-app', 'acceso-desde-computadora'];
    const cs = ids.map((id) => KB.K.cards.find((c) => c.id === id)).filter(Boolean);
    const lista = cs.length >= 3 ? cs : INGRESO.flatMap((m) => KB.cardsOf(m)).slice(0, 6);
    opts(lista.map((c) => ({ label: c.title, run: () => { me(c.title); appendClar(c.title); answerCard(c); } })));
  }
  async function otraCosa() {
    st.phase = 'clar';
    st.ctx = {};
    await say(`<p>${pick(['Dale.', 'Perfecto.'])} Contame un poco más: ¿qué estás intentando hacer y en qué parte de la app te pasa?</p>`);
  }
  async function offerCards(module, fromQuery) {
    if (!permitido(module)) return fueraDeAlcance(module);
    st.phase = 'clar';
    st.ctx = { module };
    const cs = KB.cardsOf(module).slice(0, 6);
    await say(`<p>${fromQuery ? `Bien, ${esc(module)}.` : 'Perfecto.'} ¿Qué necesitás? Si no está en la lista, contámelo con tus palabras.</p>`);
    opts(cs.map((c) => ({ label: c.title, run: () => { me(c.title); answerCard(c); } })));
  }

  /* ── respuesta en tono humano + capturas con círculo rojo ── */
  const srcOf = (s) => (s.chunkObj ? s.chunkObj.doc.title + (s.chunkObj.page ? ` (pág. ${s.chunkObj.page})` : '') : '');
  function shotHTML(s, n) {
    const ell = (s.marks || []).map((m) => {
      const rx = m.w / 2 * 1.3 + 0.035, ry = m.h / 2 * 1.9 + 0.02;
      return `<ellipse cx="${m.x + m.w / 2}" cy="${m.y + m.h / 2}" rx="${rx}" ry="${ry}"/>`;
    }).join('');
    return `<figure class="ay-shot" style="--r:${s.ratio || 0.6}" data-zoom tabindex="0" role="button" aria-label="Agrandar imagen del paso ${n}">
      <div class="crop"><img src="${ROOT + s.shot}" alt="Pantalla de la app${(s.marks || []).length ? ': ' + esc(s.marks.map((m) => m.label).join(', ')) : ''}" loading="lazy">
      <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">${ell}</svg></div>
      <figcaption>Paso ${n}</figcaption></figure>`;
  }
  async function answerCard(card) {
    if (!permitido(card.module)) return fueraDeAlcance(card.module);
    if ((st.probadas || []).indexOf(card.id) >= 0) {
      // lo que dicen los manuales para esto ya se probó: no se repite, se dice y se ofrece la central
      await guardar(`Ya había probado: ${card.title}; no hay otra solución documentada`);
      await say('<p>Lo que tengo en los manuales para eso es lo que ya probamos, y no alcanzó. No te quiero dar vueltas.</p>', 30);
      return pending();
    }
    st.card = card;
    st.caso.modulo = card.module;
    const all = card.steps.concat(card.tips);
    st.caso.fuentes_citadas = [...new Set(all.map(srcOf).filter(Boolean))].join(' · ');
    st.caso.pasos_intentados = `${card.title}:\n` + card.steps.map((s, i) => `${i + 1}. ${s.say}`).join('\n') +
      (card.tips.length ? '\n' + card.tips.map((t) => `· ${t.say}`).join('\n') : '');
    await say(`<p>${esc(card.intro)}</p>`);
    const steps = card.steps.length > 1
      ? `<ol class="ay-steps">${card.steps.map((s) => `<li>${esc(s.say)}</li>`).join('')}</ol>`
      : `<p>${esc(card.steps[0].say)}</p>`;
    await say(steps, card.steps.reduce((a, s) => a + s.say.length, 0) * 0.5);
    const shots = card.steps.map((s, i) => (s.shot ? shotHTML(s, i + 1) : '')).filter(Boolean);
    if (shots.length) {
      await say(`<p>${shots.length > 1 ? 'Te marqué en rojo dónde tocar en cada paso:' : 'Te marqué en rojo dónde tenés que tocar:'}</p><div class="ay-shots">${shots.join('')}</div>`, 30);
    }
    if (card.video) {
      await say(`<p>${pick(['Si te resulta más fácil, acá tenés un video cortito:', 'También lo podés ver en este video:'])}</p>
        <figure class="ay-video"><video controls preload="none" playsinline poster="${ROOT + card.video.poster}" src="${ROOT + card.video.file}"></video>
        ${card.video.title ? `<figcaption>${esc(card.video.title)}</figcaption>` : ''}</figure>`, 30);
    }
    if (card.tips.length) await say(card.tips.length > 1 ? `<p>Un par de cosas a tener en cuenta:</p><ul class="ay-steps">${card.tips.map((t) => `<li>${esc(t.say)}</li>`).join('')}</ul>` : `<p>${esc(card.tips[0].say)}</p>`);
    await guardar(`Se le explicó: ${card.title} [${st.caso.fuentes_citadas}]`);
    return askResolved();
  }
  /* De a un paso: la misma ficha (mismo texto de los manuales), un paso por mensaje con su captura. */
  async function pasoAPaso(card, i) {
    st.phase = 'paso';
    if (i === 0) {
      await guardar(`No entendió la explicación: se le muestra de a un paso (${card.title})`);
      await say(`<p>${pick(['Perdón, fui muy rápido.', 'Tenés razón, te lo tiré todo junto.'])} Vamos de a un paso, sin apuro.</p>`, 30);
    }
    const s = card.steps[i];
    await say(`<p><b>Paso ${i + 1} de ${card.steps.length}:</b> ${esc(s.say)}</p>${s.shot ? `<div class="ay-shots">${shotHTML(s, i + 1)}</div>` : ''}`);
    const ultimo = i === card.steps.length - 1;
    opts([{ label: ultimo ? 'Listo, lo hice' : 'Listo, ¿y ahora?', pri: true, run: () => { me(ultimo ? 'Listo, lo hice' : 'Listo, ¿y ahora?'); return ultimo ? askResolved() : pasoAPaso(card, i + 1); } },
      { label: 'Me trabé en este paso', run: async () => {
        me('Me trabé en este paso'); appendClar(`Se trabó en el paso ${i + 1}: ${s.say}`);
        await guardar(`Se trabó en el paso ${i + 1} de ${card.title}`);
        st.caso.resultado = `Se trabó en el paso ${i + 1}`;
        await say('<p>Gracias por decírmelo. Ese paso lo tiene que ver alguien de la central con vos.</p>', 20);
        return pending();
      } }]);
  }
  async function answerPage(h) {
    const c = h.chunk;
    if (!permitido(c.doc.module)) return fueraDeAlcance(c.doc.module);
    st.caso.modulo = c.doc.module;
    st.caso.fuentes_citadas = `${c.doc.title} (pág. ${c.page})`;
    st.caso.pasos_intentados = `Se le mostró la pantalla de ayuda de ${c.doc.module}.`;
    await say(`<p>Mirá, esto te lo explica mejor una imagen. Tocala para verla grande:</p>
      <figure class="ay-shot page" data-zoom-page="${c.id}" tabindex="0" role="button" aria-label="Agrandar"><div class="crop"><img src="${ROOT + c.image}" alt="Pantalla de ayuda de ${esc(c.doc.module)}" loading="lazy"></div></figure>`, 30);
    await guardar(`Se le mostró la página: ${st.caso.fuentes_citadas}`);
    return askResolved();
  }
  async function askResolved() {
    st.phase = 'confirm';
    await wait(500);
    await say(`<p>${pick(['Probalo y contame: ¿pudiste resolverlo?', '¿Te funcionó? Contame.', 'Fijate y avisame, ¿se resolvió?'])}</p>`, 20);
    opts([{ label: '¡Sí, listo!', pri: true, run: () => { me('¡Sí, listo!'); resolved(); } },
      { label: 'No, sigue igual', run: () => { me('No, sigue igual'); notResolved(); } }]);
    armarSilencio();
  }
  /* Si después de la respuesta nadie contesta en 5 minutos, se da por resuelto por el bot
     (queda marcado distinto de "confirmado por el residente"). */
  const SILENCIO_MS = 5 * 60 * 1000;
  let silencio = null;
  const cortarSilencio = () => { clearTimeout(silencio); silencio = null; };
  function armarSilencio() {
    cortarSilencio();
    const caso = st.caso;
    silencio = setTimeout(async () => {
      if (st.caso !== caso || st.phase !== 'confirm') return;
      st.caso.estado = 'resuelto';
      st.caso.resultado = 'Resuelto por el bot: el residente no respondió en 5 minutos';
      st.phase = 'done';
      log.querySelectorAll('.ay-opts:not(.used)').forEach((b) => b.classList.add('used'));
      await guardar('Sin respuesta del residente en 5 minutos: se da por resuelto', 'resuelto');
    }, SILENCIO_MS);
  }

  /* ── cierre del caso ── */
  async function resolved() {
    cortarSilencio();
    st.caso.estado = 'resuelto';
    st.caso.resultado = 'Resuelto: confirmado por el residente';
    st.phase = 'done';
    await say(`<p>${pick(['¡Genial! Me alegra mucho.', '¡Buenísimo!', '¡Qué bueno!'])} Cualquier otra cosa, acá estoy.</p>`);
    await guardar('El residente confirmó que se resolvió', 'resuelto');
    pedirTrato();
  }
  /* No le sirvió: antes de derivar, se sigue buscando con él (otra ficha cercana o que cuente qué ve).
     Recién al segundo intento sin solución queda pendiente y se ofrece la central. */
  async function notResolved() {
    cortarSilencio();
    st.caso.resultado = 'No se resolvió con las indicaciones';
    st.probadas = (st.probadas || []).concat(st.card ? [st.card.id] : []);
    st.intentos = (st.intentos || 0) + 1;
    if (st.intentos >= 2) {
      await say('<p>Uh, qué macana. Gracias por la paciencia.</p>', 20);
      return pending();
    }
    await guardar('No le sirvió; se sigue buscando con el residente');
    const otras = st.card ? KB.cardsOf(st.card.module).filter((c) => st.probadas.indexOf(c.id) === -1).slice(0, 3) : [];
    st.phase = 'clar';
    st.ctx = {};
    await say(`<p>Uh, qué macana. No te suelto todavía: contame qué te pasa exactamente cuando lo probás (qué ves en la pantalla, en qué paso te trabás o si te sale algún mensaje).</p>${otras.length ? '<p>O si es alguna de estas, tocala:</p>' : ''}`, 60);
    opts([...otras.map((c) => ({ label: c.title, run: () => { me(c.title); appendClar(c.title); answerCard(c); } })),
      { label: 'Prefiero hablar con la central', run: () => { me('Prefiero hablar con la central'); pending(); } }]);
  }
  async function notFound() {
    st.caso.resultado = st.caso.resultado || 'Sin solución documentada';
    await say('<p>Te soy sincero: no encontré una solución en la documentación disponible.</p>');
    return pending();
  }
  async function pending() {
    st.caso.estado = 'pendiente';
    st.phase = 'escalate';
    await guardar('Caso pendiente: ' + st.caso.resultado, 'pendiente');
    await say('<p>Tu caso queda pendiente. ¿Querés contactar a un operador de la central para continuar con la asistencia?</p>');
    opts([{ label: 'Sí, por favor', pri: true, run: () => { me('Sí, por favor'); showForm(); } },
      { label: 'No, por ahora', run: () => { me('No, por ahora'); keepPending(); } }]);
  }
  async function keepPending() {
    st.phase = 'done';
    await say(`<p>Dale. Lo dejo pendiente con el número <b>${st.caso.caso_id}</b>, así si volvés no tenés que contar todo de nuevo.</p>`);
    return pedirTrato();
  }
  /* ¿Cómo lo atendió el bot? (aparte de si se resolvió): queda en el recorrido y la central lo muestra en indicadores */
  const TRATO = [['bien', '😊 Bien'], ['regular', '😐 Más o menos'], ['mal', '😞 Mal']];
  async function pedirTrato() {
    const caso = st.caso;
    if (!caso || caso.trato_pedido) return;
    caso.trato_pedido = true;
    await wait(400);
    await say('<p>Una última cosa, así mejoro: ¿cómo te sentiste atendido por mí?</p>', 20);
    opts(TRATO.map(([k, l]) => ({ label: l, run: async () => {
      me(l);
      await CASOS.enviar('upsert', caso, `Calificación del trato: ${k}`);
      await say(`<p>${k === 'bien' ? '¡Gracias! Me alegra.' : 'Gracias por decírmelo, lo tomo para mejorar.'}</p>`, 20);
    } })));
  }

  /* ── derivación a la central ── */
  const FIELDS = [['barrio', 'BARRIO', 'text', 'Ej.: Los Álamos'], ['residente', 'NOMBRE Y APELLIDO', 'text', ''], ['lote', 'LOTE', 'text', 'Ej.: 214'],
    ['celular', 'CELULAR', 'tel', 'Ej.: 11 5555 0000'], ['correo', 'CORREO', 'email', 'nombre@correo.com']];
  async function showForm() {
    st.phase = 'form';
    lockInput(true);
    await say('<p>Dale. Pasame estos datos así la central te puede ubicar. Les mando también lo que ya probamos, para que no tengas que repetirlo.</p>');
    const f = document.createElement('form');
    f.className = 'ay-form';
    f.noValidate = true;
    f.innerHTML = `<div class="grid">${FIELDS.map(([k, l, t, ph], i) => `<label class="${i === 1 || i === 4 ? 'full' : ''}">${l}<input name="${k}" type="${t}" placeholder="${ph}" autocomplete="${{ residente: 'name', celular: 'tel', correo: 'email' }[k] || 'off'}" maxlength="120" value="${esc(st.caso[k] || '')}"></label>`).join('')}</div>
      <p class="err" role="alert"></p>
      <div class="row"><button type="button" class="ay-opt" data-c>Mejor no</button><button type="submit" class="ay-opt pri">Enviar a la central</button></div>`;
    log.appendChild(f);
    scroll();
    setTimeout(() => f.querySelector('input').focus(), 200);
    f.querySelector('[data-c]').addEventListener('click', () => { f.classList.add('done'); lockInput(false); me('Mejor no'); keepPending(); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(FIELDS.map(([k]) => [k, f.elements[k].value.trim()]));
      const bad = [];
      FIELDS.forEach(([k]) => f.elements[k].setAttribute('aria-invalid', 'false'));
      FIELDS.forEach(([k]) => { if (!v[k]) bad.push(k); });
      if (v.celular && v.celular.replace(/\D/g, '').length < 8) bad.push('celular');
      if (v.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.correo)) bad.push('correo');
      if (bad.length) {
        bad.forEach((k) => f.elements[k].setAttribute('aria-invalid', 'true'));
        f.querySelector('.err').textContent = 'Me falta o no me cierra: ' + [...new Set(bad)].join(', ') + '.';
        f.elements[bad[0]].focus();
        return;
      }
      f.querySelector('.err').textContent = '';
      Object.assign(st.caso, v, { derivado_central: 'sí' });
      const btn = f.querySelector('[type=submit]');
      btn.textContent = 'Enviando…';
      btn.disabled = true;
      const res = await CASOS.enviar('derivar', st.caso, 'Derivado a la central con datos de contacto');
      if (!res.ok) {
        st.caso.derivado_central = '';
        btn.textContent = 'Reintentar';
        btn.disabled = false;
        f.querySelector('.err').textContent = `No se pudo enviar a la central (${res.error}). Tu caso sigue pendiente.`;
        return;
      }
      f.classList.add('done');
      lockInput(false);
      st.phase = 'done';
      const nombre = esc(v.residente.split(/\s+/)[0]);
      if (res.simulated) {
        note(`Derivación SIMULADA · ${st.caso.caso_id} · no se envió ningún correo`, 'warn');
        await say(`<p>Gracias, ${nombre}. <b>Esto es una demo, así que no se envió nada:</b> en el sistema real la central recibiría un correo con tus datos y todo lo que probamos.</p>
          <p>Tu caso <b>${st.caso.caso_id}</b> sigue pendiente hasta que se resuelva.</p>`);
        const gest = (window.SILA_CONFIG && window.SILA_CONFIG.ayuda || {}).gestionUrl;
        opts([{ label: 'Ver qué recibiría la central', run: () => showSim() },
          ...(gest ? [{ label: 'Abrir la app de la central ↗', run: () => window.open(new URL(gest, ROOT).href, '_blank') }] : [])]);
      } else if (res.mail) {
        await say(`<p>Listo, ${nombre}: le mandé a la central un correo con tus datos y lo que ya probamos. Tu caso <b>${st.caso.caso_id}</b> sigue pendiente hasta que se resuelva.</p>`);
      } else if (res.central) {
        await say(`<p>Listo, ${nombre}: tu caso <b>${st.caso.caso_id}</b> ya le llegó a la central, con tus datos y todo lo que probamos, así no tenés que repetirlo. Sigue pendiente hasta que se resuelva.</p>`);
      } else {
        await say(`<p>${nombre}, tu caso quedó registrado, pero <b>no pude confirmar que haya llegado a la central</b>. Sigue pendiente.</p>`);
      }
      pedirTrato();
    });
  }

  /* ── visores ── */
  function viewer(title, tag, body) {
    const v = document.createElement('div');
    v.className = 'ay-view ay-root';
    v.innerHTML = `<div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header>${tag ? `<span class="tag">${tag}</span>` : ''}<b>${esc(title)}</b><button type="button" class="ay-x" aria-label="Cerrar"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="1.6"/></svg></button></header><div class="body">${body}</div></div>`;
    const shut = () => v.remove();
    v.addEventListener('click', (e) => { if (e.target === v || e.target.closest('.ay-x')) shut(); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { shut(); document.removeEventListener('keydown', k); } });
    document.body.appendChild(v);
    v.querySelector('.ay-x').focus();
  }
  function zoom(fig) {
    const clone = fig.cloneNode(true);
    clone.removeAttribute('data-zoom'); clone.removeAttribute('data-zoom-page'); clone.removeAttribute('tabindex'); clone.classList.add('big');
    const cap = clone.querySelector('figcaption');
    viewer(cap ? cap.textContent : 'Pantalla de la app', '', clone.outerHTML);
  }
  log.addEventListener('click', (e) => { const f = e.target.closest('[data-zoom],[data-zoom-page]'); if (f) zoom(f); });
  log.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const f = e.target.closest('[data-zoom],[data-zoom-page]'); if (f) zoom(f); } });
  function showSim() {
    const c = st.caso;
    const mail = `Para: (correo de la central)\nAsunto: SILA Ayuda · ${c.caso_id} · ${c.barrio} · Lote ${c.lote}\n\n` +
      `CONTACTO DEL RESIDENTE\nBarrio: ${c.barrio}\nResidente: ${c.residente}\nLote: ${c.lote}\nCelular: ${c.celular}\nCorreo: ${c.correo}\n\n` +
      `CONSULTA\n${c.consulta}\n${c.aclaraciones ? `\nAclaraciones: ${c.aclaraciones}\n` : ''}${c.modulo ? `Módulo: ${c.modulo}\n` : ''}` +
      `\nLO QUE YA SE INTENTÓ\n${c.pasos_intentados || '— No había una solución documentada para esta consulta.'}\n` +
      `${c.fuentes_citadas ? `\nRespaldo en manuales (uso interno): ${c.fuentes_citadas}\n` : ''}\nResultado informado por el residente: ${c.resultado || '—'}`;
    const cols = ['caso_id', 'estado', 'barrio', 'residente', 'lote', 'celular', 'correo', 'consulta', 'modulo', 'pasos_intentados', 'resultado', 'derivado_central'];
    viewer('Lo que recibiría la central', 'SIMULADO',
      `<h5>CORREO (NO ENVIADO)</h5><pre>${esc(mail)}</pre><h5>FILA EN LA PLANILLA “SILA Ayuda · Casos de residentes” (NO ESCRITA)</h5>
       <div class="sheet"><table><tr>${cols.map((k) => `<th>${k}</th>`).join('')}</tr><tr>${cols.map((k) => `<td>${esc(c[k] || '')}</td>`).join('')}</tr></table></div>`);
  }

  window.SILA_AYUDA = { open, close, get state() { return st; } };
  if (/[?&]ayuda=1\b/.test(location.search)) open();
})();
