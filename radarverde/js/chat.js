/* RadarVerde · chat ciudadano ⇄ reciclador con solicitudes de recolección
   y respuestas automáticas simuladas */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;

  const chat = (RV.chat = { typing: {} });

  const QTY = ['Unas pocas bolsas', '1 a 3 cajas o bolsas', 'Más de 3 cajas o bolsas', 'Objeto grande (electrodoméstico, mueble)'];
  const SLOTS = ['Hoy en la tarde', 'Mañana en la mañana', 'Mañana en la tarde', 'Este fin de semana'];
  chat.QTY = QTY;
  chat.SLOTS = SLOTS;

  chat.findOrCreate = function (recyclerId) {
    const c = S().citizen;
    let conv = S().conversations.find((x) => x.citizenId === c.id && x.recyclerId === recyclerId);
    if (conv) return conv;
    RV.store.update('chat', (s) => {
      conv = {
        id: U.uid('cv'),
        citizenId: c.id,
        citizenName: c.name,
        citizenAddr: c.home ? c.home.label : '',
        citizenLL: c.home ? c.home.ll : null,
        recyclerId,
        messages: [],
        unreadCitizen: 0,
        unreadRecycler: 0,
        updatedAt: Date.now()
      };
      s.conversations.push(conv);
    });
    return RV.store.conversation(conv.id);
  };

  chat.send = function (convId, from, payload) {
    const text = (payload.text || '').trim();
    if (!text && payload.kind !== 'request') return null;
    const msg = { id: U.uid('m'), from, kind: payload.kind || 'text', text: text || 'Solicitud de recolección', ts: Date.now() };
    if (payload.request) msg.request = Object.assign({ status: 'pendiente' }, payload.request);
    RV.store.update('chat', (s) => {
      const conv = s.conversations.find((c) => c.id === convId);
      if (!conv) return;
      conv.messages.push(msg);
      conv.updatedAt = msg.ts;
      if (from === 'citizen') {
        conv.unreadRecycler = (conv.unreadRecycler || 0) + 1;
        // refresca la dirección del ciudadano demo
        if (conv.citizenId === s.citizen.id && s.citizen.home) {
          conv.citizenAddr = s.citizen.home.label;
          conv.citizenLL = s.citizen.home.ll;
        }
      } else conv.unreadCitizen = (conv.unreadCitizen || 0) + 1;
    });
    const conv = RV.store.conversation(convId);
    const rec = conv && RV.store.recycler(conv.recyclerId);
    if (from === 'citizen' && rec && rec.autoReply) scheduleAutoReply(convId, msg);
    return msg;
  };

  chat.markRead = function (convId, side) {
    const conv = RV.store.conversation(convId);
    const k = side === 'citizen' ? 'unreadCitizen' : 'unreadRecycler';
    if (!conv || !conv[k]) return;
    RV.store.update('chat', (s) => {
      const c = s.conversations.find((x) => x.id === convId);
      if (c) c[k] = 0;
    });
  };

  chat.setRequestStatus = function (convId, msgId, status, withReply = true) {
    let req = null;
    RV.store.update('chat', (s) => {
      const c = s.conversations.find((x) => x.id === convId);
      const m = c && c.messages.find((x) => x.id === msgId);
      if (m && m.request) {
        m.request.status = status;
        req = m.request;
      }
    });
    if (!req || !withReply) return;
    const txt =
      status === 'aceptada'
        ? 'Acepté tu solicitud. Paso ' + req.slot.toLowerCase() + '. Te escribo cuando vaya en camino.'
        : 'Recolección completada. ¡Gracias por separar en la fuente!';
    chat.send(convId, 'recycler', { text: txt });
  };

  /* ---------- Respuestas automáticas ---------- */
  const compose = (rec, msg) => {
    const n = U.norm(msg.text);
    const first = rec.name.split(' ')[0];
    if (msg.kind === 'request') {
      const mats = msg.request.materials.map(RV.matLabel).join(', ').toLowerCase();
      return 'Listo, recibí tu solicitud de ' + (mats || 'material reciclable') + '. Paso ' + msg.request.slot.toLowerCase() + '. Déjalo separado y seco, por favor.';
    }
    const accepts = (id) => rec.materials.includes(id);
    if (/electr|computador|celular|nevera|lavadora|televisor/.test(n))
      return accepts('electronicos') || accepts('chatarra')
        ? 'Sí, recibo aparatos y electrodomésticos dañados. ¿Me dices la dirección y una hora en que haya alguien?'
        : 'Electrónicos no recojo, pero Wilmer Pacheco sí los recibe en Bastidas. Lo encuentras en el directorio.';
    if (/vidrio|botella/.test(n)) return accepts('vidrio') ? 'El vidrio sí, sin romper y sin tapas. Las botellas enjuagadas me ayudan mucho.' : 'Vidrio no estoy recogiendo esta semana; el resto sí.';
    if (/carton|caja|papel/.test(n)) return 'El cartón y el papel los recibo doblados y secos. Si se mojaron con lluvia ya no sirven.';
    if (/plastic|pet|tarro/.test(n)) return 'El PET lo recibo limpio y aplastado. Las bolsas plásticas sueltas no, por favor.';
    if (/hora|cuando|dia|pasa|manana|hoy|tarde/.test(n)) return 'Mi horario es ' + rec.schedule + '. Puedo pasar mañana en la mañana por tu cuadra, ¿te sirve?';
    if (/gracias|listo|perfecto|ok|vale/.test(n)) return '¡Con gusto! Cualquier cosa me escribes por aquí.';
    if (/hola|buen/.test(n)) return '¡Hola! Soy ' + first + '. Cuéntame qué material tienes y en qué dirección, y cuadramos la recogida.';
    return 'Recibido. Estoy por ' + rec.zone + '; te confirmo la hora de recogida en un momento.';
  };

  function scheduleAutoReply(convId, msg) {
    const conv = RV.store.conversation(convId);
    const rec = conv && RV.store.recycler(conv.recyclerId);
    if (!rec) return;
    setTimeout(() => {
      chat.typing[convId] = true;
      RV.store.emit('typing', convId);
    }, 500);
    setTimeout(() => {
      chat.typing[convId] = false;
      const c = RV.store.conversation(convId);
      if (!c) return;
      if (msg.kind === 'request') {
        RV.store.update('chat', (s) => {
          const cc = s.conversations.find((x) => x.id === convId);
          const m = cc && cc.messages.find((x) => x.id === msg.id);
          if (m && m.request && m.request.status === 'pendiente') m.request.status = 'aceptada';
        });
      }
      chat.send(convId, 'recycler', { text: compose(rec, msg) });
      chat.markRead(convId, 'recycler');
    }, 1700 + Math.random() * 1100);
  }

  /* ---------- Render del hilo (compartido por modal y bandeja) ---------- */
  const reqStatus = { pendiente: ['Pendiente', 'warn'], aceptada: ['Aceptada', 'info'], completada: ['Completada', 'ok'] };
  chat.renderMessages = function (el, conv, viewer) {
    if (!el || !conv) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    let lastDay = '';
    const parts = [];
    if (!conv.messages.length) parts.push('<p class="thread-empty">Aún no hay mensajes. Escribe un saludo o envía una solicitud de recolección.</p>');
    conv.messages.forEach((m) => {
      const day = new Date(m.ts).toDateString();
      if (day !== lastDay) {
        lastDay = day;
        const isToday = day === new Date().toDateString();
        parts.push('<div class="day-sep"><span>' + (isToday ? 'Hoy' : U.DAYS_LONG[(new Date(m.ts).getDay() + 6) % 7]) + '</span></div>');
      }
      const mine = m.from === viewer;
      if (m.kind === 'request') {
        const r = m.request;
        const [lbl, tone] = reqStatus[r.status] || ['—', 'muted'];
        let actions = '';
        if (viewer === 'recycler' && r.status === 'pendiente') actions = '<div class="req-actions"><button class="btn btn-sm btn-primary" data-req="aceptada" data-msg="' + m.id + '">' + ui.icon('check') + 'Aceptar</button></div>';
        if (viewer === 'recycler' && r.status === 'aceptada') actions = '<div class="req-actions"><button class="btn btn-sm btn-ghost" data-req="completada" data-msg="' + m.id + '">' + ui.icon('check') + 'Marcar completada</button></div>';
        parts.push(
          '<div class="msg ' + (mine ? 'mine' : 'theirs') + '"><div class="req-card"><div class="req-h">' + ui.icon('recycle') + '<strong>Solicitud de recolección</strong>' + ui.pill(lbl, tone) + '</div>' +
            '<div class="chips">' + r.materials.map((x) => '<span class="chip">' + RV.matLabel(x) + '</span>').join('') + '</div>' +
            '<dl class="req-dl"><dt>Cantidad</dt><dd>' + U.esc(r.qty) + '</dd><dt>Franja</dt><dd>' + U.esc(r.slot) + '</dd>' + (r.note ? '<dt>Nota</dt><dd>' + U.esc(r.note) + '</dd>' : '') + '</dl>' +
            actions + '</div><time>' + U.fmtTime(m.ts) + '</time></div>'
        );
      } else {
        parts.push('<div class="msg ' + (mine ? 'mine' : 'theirs') + '"><div class="bubble">' + U.esc(m.text) + '</div><time>' + U.fmtTime(m.ts) + '</time></div>');
      }
    });
    if (chat.typing[conv.id] && viewer === 'citizen') parts.push('<div class="msg theirs typing"><div class="bubble"><i></i><i></i><i></i></div></div>');
    el.innerHTML = parts.join('');
    if (atBottom || el.dataset.init !== conv.id) {
      el.scrollTop = el.scrollHeight;
      el.dataset.init = conv.id;
    }
  };

  /* ---------- Modal de chat para el ciudadano ---------- */
  chat.openForCitizen = function (recyclerId) {
    const rec = RV.store.recycler(recyclerId);
    if (!rec) return;
    const conv = chat.findOrCreate(recyclerId);
    const mats = rec.materials;
    const body = U.html(
      '<div class="chat">' +
        '<div class="chat-prof">' + ui.avatar(rec, 46) +
        '<div class="cp-main"><div class="cp-name"><strong>' + U.esc(rec.name) + '</strong>' + ui.pill(rec.status === 'en_ruta' ? 'En ruta' : 'Disponible', rec.status === 'en_ruta' ? 'info' : 'ok') + '</div>' +
        '<div class="cp-meta"><span>' + ui.icon('pin') + U.esc(rec.zone) + '</span><span>' + ui.icon('clock') + U.esc(rec.schedule) + '</span><span>' + ui.icon('phone') + '<span class="mono">' + U.esc(rec.phone) + '</span></span></div>' +
        '<div class="chips">' + mats.map((x) => '<span class="chip">' + RV.matLabel(x) + '</span>').join('') + '</div></div></div>' +
        '<div class="thread-msgs" id="chatMsgs" aria-live="polite"></div>' +
        '<details class="req-composer" id="reqComposer"><summary>' + ui.icon('recycle') + 'Solicitar recolección</summary>' +
        '<form id="reqForm" class="req-form"><fieldset><legend>¿Qué materiales tienes?</legend><div class="chip-checks">' +
        mats.map((x, i) => '<label class="chip-check"><input type="checkbox" name="mat" value="' + x + '"' + (i === 0 ? ' checked' : '') + '><span>' + RV.matLabel(x) + '</span></label>').join('') +
        '</div></fieldset><div class="field-row"><div class="field"><label for="reqQty">Cantidad aproximada</label><select id="reqQty">' + QTY.map((q, i) => '<option' + (i === 1 ? ' selected' : '') + '>' + q + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="reqSlot">¿Cuándo te sirve?</label><select id="reqSlot">' + SLOTS.map((q, i) => '<option' + (i === 1 ? ' selected' : '') + '>' + q + '</option>').join('') + '</select></div></div>' +
        '<div class="field"><label for="reqNote">Indicaciones (opcional)</label><input id="reqNote" maxlength="140" placeholder="Ej. Dejo las cajas en la portería"></div>' +
        '<p class="hint">Se usará tu domicilio registrado: <strong>' + U.esc(S().citizen.home ? S().citizen.home.label : 'sin domicilio') + '</strong></p>' +
        '<button class="btn btn-primary" type="submit">' + ui.icon('send') + 'Enviar solicitud</button></form></details>' +
        '<div class="quick" id="chatQuick">' + ['¿Qué día pasas por mi barrio?', 'Tengo cartón y botellas PET', '¿Recibes electrónicos?'].map((q) => '<button type="button" class="chip-btn">' + q + '</button>').join('') + '</div>' +
        '<form class="composer" id="chatForm"><label for="chatInput" class="sr-only">Mensaje</label><input id="chatInput" autocomplete="off" placeholder="Escribe un mensaje…" data-autofocus maxlength="400">' +
        '<button class="btn btn-primary btn-icon" type="submit" aria-label="Enviar mensaje">' + ui.icon('send') + '</button></form>' +
        (rec.autoReply ? '' : '<p class="hint center">Este perfil responde desde la <strong>Vista Reciclador</strong>. Cambia de rol arriba para contestar.</p>') +
        '</div>'
    );
    const msgs = body.querySelector('#chatMsgs');
    const render = () => {
      const c = RV.store.conversation(conv.id);
      chat.renderMessages(msgs, c, 'citizen');
      chat.markRead(conv.id, 'citizen');
    };
    const off = RV.store.on(['chat', 'typing'], render);
    const m = ui.modal({ title: 'Chat con ' + rec.name.split(' ')[0], sub: 'Reciclador' + (rec.id === S().myRecyclerId ? ' · tu propio perfil' : ' verificado de la zona'), body, wide: true, className: 'chat-modal', onClose: off });
    render();
    const input = body.querySelector('#chatInput');
    body.querySelector('#chatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!input.value.trim()) return;
      chat.send(conv.id, 'citizen', { text: input.value });
      input.value = '';
      input.focus();
    });
    body.querySelector('#chatQuick').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      chat.send(conv.id, 'citizen', { text: b.textContent });
    });
    body.querySelector('#reqForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      const materials = U.$$('input[name=mat]:checked', f).map((i) => i.value);
      if (!materials.length) {
        ui.toast({ type: 'warning', title: 'Elige al menos un material', msg: 'Marca qué vas a entregar para que el reciclador sepa qué llevar.' });
        return;
      }
      chat.send(conv.id, 'citizen', {
        kind: 'request',
        request: { materials, qty: f.querySelector('#reqQty').value, slot: f.querySelector('#reqSlot').value, note: f.querySelector('#reqNote').value.trim() }
      });
      body.querySelector('#reqComposer').open = false;
      f.querySelector('#reqNote').value = '';
      ui.toast({ title: 'Solicitud enviada', msg: rec.name + ' la verá en su bandeja.' });
    });
    return m;
  };
})();
