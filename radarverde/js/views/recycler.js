/* RadarVerde · Vista Reciclador */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;
  const V = (RV.views = RV.views || {});

  let actingId = null;
  let selConv = null;

  const acting = () => {
    if (actingId && RV.store.recycler(actingId)) return actingId;
    const mine = RV.store.recycler(S().myRecyclerId);
    actingId = mine && mine.active ? mine.id : (S().recyclers[0] || {}).id || null;
    return actingId;
  };
  const setActing = (id) => {
    actingId = id;
    selConv = null;
    RV.mapview.actingRecycler = id;
    RV.mapview.renderPeople();
  };

  const QUICK = ['Voy en camino', 'Paso mañana en la mañana', 'Déjalo en la portería, por favor', 'Ese material no lo recibo, lo siento'];

  /* ================= Bandeja ================= */
  function bandeja(el, ctx) {
    if (ctx.params.acting && RV.store.recycler(ctx.params.acting)) setActing(ctx.params.acting);
    if (ctx.params.conv) {
      const c = RV.store.conversation(ctx.params.conv);
      if (c) {
        if (c.recyclerId !== acting()) setActing(c.recyclerId);
        selConv = c.id;
      }
    }
    RV.mapview.actingRecycler = acting();

    el.innerHTML =
      V.head('Vista reciclador', 'Bandeja de solicitudes', 'Responde a los ciudadanos. Tus respuestas aparecen al instante en su chat.') +
      '<div class="stack"><section class="card acting" id="actingCard" aria-label="Perfil activo"></section>' +
      '<div class="kpis" id="kpis"></div>' +
      '<div class="inbox"><aside class="conv-list" id="convList" aria-label="Conversaciones"></aside><section class="thread" id="thread" aria-label="Conversación"></section></div></div>';
    const $ = (s) => el.querySelector(s);

    const renderActing = () => {
      const st = S();
      const rec = RV.store.recycler(acting());
      if (!rec) {
        $('#actingCard').innerHTML = '<p class="muted">No hay recicladores registrados.</p>';
        return;
      }
      const opts = st.recyclers.filter((r) => r.active || r.id === st.myRecyclerId);
      $('#actingCard').innerHTML =
        '<div class="acting-top">' + ui.avatar(rec, 44) + '<div class="field grow"><label for="actAs">Actuando como</label><select id="actAs">' +
        opts.map((r) => '<option value="' + r.id + '"' + (r.id === rec.id ? ' selected' : '') + '>' + U.esc(r.name) + (r.id === st.myRecyclerId ? ' (tu perfil)' : '') + (r.active ? '' : ' · inactivo') + '</option>').join('') + '</select></div></div>' +
        '<div class="acting-ctrls"><div class="seg" role="group" aria-label="Disponibilidad"><button type="button" data-st="disponible" aria-pressed="' + (rec.status === 'disponible') + '">Disponible</button><button type="button" data-st="en_ruta" aria-pressed="' + (rec.status === 'en_ruta') + '">En ruta</button></div>' +
        ui.switchHtml('visSw', rec.visible, 'Visible para usuarios (En servicio)') + ui.switchHtml('autoSw', rec.autoReply, 'Respuesta automática (demo)') + '</div>' +
        (rec.active ? '' : '<p class="hint warn">' + ui.icon('alert') + 'Este perfil está desactivado. Actívalo desde Ciudadano › Mi perfil.</p>');
      $('#actAs').addEventListener('change', (e) => {
        setActing(e.target.value);
        renderAll();
        RV.app.refreshNav();
      });
      $('#actingCard').querySelectorAll('[data-st]').forEach((b) =>
        b.addEventListener('click', () => {
          RV.store.update('recyclers', (s) => {
            s.recyclers.find((r) => r.id === rec.id).status = b.dataset.st;
          });
          ui.toast({ title: 'Disponibilidad actualizada', msg: b.dataset.st === 'en_ruta' ? 'Los ciudadanos te verán «En ruta».' : 'Los ciudadanos te verán «Disponible».' });
        })
      );
      $('#visSw').addEventListener('change', (e) => {
        RV.store.update('recyclers', (s) => {
          s.recyclers.find((r) => r.id === rec.id).visible = e.target.checked;
        });
        ui.toast({ type: e.target.checked ? 'success' : 'info', title: e.target.checked ? 'Visible en el directorio' : 'Oculto del directorio', msg: e.target.checked ? 'En servicio.' : 'Fuera de servicio: no apareces para los ciudadanos.' });
      });
      $('#autoSw').addEventListener('change', (e) =>
        RV.store.update('recyclers', (s) => {
          s.recyclers.find((r) => r.id === rec.id).autoReply = e.target.checked;
        })
      );
    };

    const myConvs = () => S().conversations.filter((c) => c.recyclerId === acting()).sort((a, b) => b.updatedAt - a.updatedAt);
    const lastReq = (c) => [...c.messages].reverse().find((m) => m.kind === 'request');

    const renderKpis = () => {
      const convs = myConvs();
      let pend = 0, acc = 0;
      convs.forEach((c) => c.messages.forEach((m) => {
        if (m.kind === 'request' && m.request.status === 'pendiente') pend++;
        if (m.kind === 'request' && m.request.status === 'aceptada') acc++;
      }));
      const unread = convs.reduce((a, c) => a + (c.unreadRecycler || 0), 0);
      $('#kpis').innerHTML =
        '<div class="' + (pend ? 'warn' : '') + '"><b>' + pend + '</b><span>Solicitudes pendientes</span></div><div><b>' + unread + '</b><span>Mensajes sin leer</span></div><div><b>' + acc + '</b><span>Aceptadas por recoger</span></div>';
    };

    const renderList = () => {
      const convs = myConvs();
      if (!selConv || !convs.find((c) => c.id === selConv)) {
        const u = convs.find((c) => c.unreadRecycler);
        selConv = (u || convs[0] || {}).id || null;
      }
      $('#convList').innerHTML = convs.length
        ? '<ul>' + convs.map((c) => {
            const last = c.messages[c.messages.length - 1];
            const req = lastReq(c);
            const st = req ? { pendiente: ['Pendiente', 'warn'], aceptada: ['Aceptada', 'info'], completada: ['Completada', 'ok'] }[req.request.status] : null;
            return '<li><button class="conv-item' + (c.id === selConv ? ' sel' : '') + (c.unreadRecycler ? ' unread' : '') + '" data-conv="' + c.id + '" aria-current="' + (c.id === selConv) + '">' +
              '<span class="avatar" style="--av:#475569;--s:34px">' + U.esc(U.initials(c.citizenName)) + '</span><span class="ci-main"><strong>' + U.esc(c.citizenName) + '</strong><span>' +
              (last ? (last.from === 'recycler' ? 'Tú: ' : '') + U.esc(last.kind === 'request' ? 'Solicitud de recolección' : last.text) : 'Sin mensajes') + '</span>' + (st ? ui.pill(st[0], st[1]) : '') + '</span>' +
              '<span class="ci-side"><time>' + (last ? U.fmtStamp(last.ts) : '') + '</time>' + (c.unreadRecycler ? '<b class="badge">' + c.unreadRecycler + '</b>' : '') + '</span></button></li>';
          }).join('') + '</ul>'
        : '<div class="empty small">' + ui.icon('inbox') + '<p>Sin conversaciones todavía.</p></div>';
    };

    let threadFor = null;
    const renderThread = () => {
      const conv = RV.store.conversation(selConv);
      const th = $('#thread');
      if (!conv) {
        threadFor = null;
        th.innerHTML = '<div class="empty">' + ui.icon('chat') + '<p>Cuando un ciudadano te escriba desde el directorio, la conversación aparecerá aquí.</p><p class="small muted">Prueba: cambia a la vista Ciudadano, abre «Recicladores» y pulsa «Contactar».</p></div>';
        return;
      }
      if (threadFor !== conv.id) {
        threadFor = conv.id;
        th.innerHTML =
          '<header class="th-head"><div><strong>' + U.esc(conv.citizenName) + '</strong><span>' + ui.icon('pin') + U.esc(conv.citizenAddr || 'Sin dirección') + '</span></div>' +
          (conv.citizenLL ? '<button class="btn btn-sm btn-ghost" id="thLocate">' + ui.icon('pin') + 'Ver en el mapa</button>' : '') + '</header>' +
          '<div class="thread-msgs" id="thMsgs" aria-live="polite"></div>' +
          '<div class="quick" id="thQuick">' + QUICK.map((q) => '<button type="button" class="chip-btn">' + q + '</button>').join('') + '</div>' +
          '<form class="composer" id="thForm"><label for="thInput" class="sr-only">Respuesta</label><input id="thInput" autocomplete="off" maxlength="400" placeholder="Responder a ' + U.esc(conv.citizenName.split(' ')[0]) + '…">' +
          '<button class="btn btn-primary btn-icon" type="submit" aria-label="Enviar respuesta">' + ui.icon('send') + '</button></form>';
        const loc = th.querySelector('#thLocate');
        if (loc) loc.addEventListener('click', () => RV.mapview.focusLL(conv.citizenLL, 16.5));
        th.querySelector('#thForm').addEventListener('submit', (e) => {
          e.preventDefault();
          const i = th.querySelector('#thInput');
          if (!i.value.trim()) return;
          RV.chat.send(conv.id, 'recycler', { text: i.value });
          i.value = '';
          i.focus();
        });
        th.querySelector('#thQuick').addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (b) RV.chat.send(conv.id, 'recycler', { text: b.textContent });
        });
        th.querySelector('#thMsgs').addEventListener('click', (e) => {
          const b = e.target.closest('[data-req]');
          if (!b) return;
          RV.chat.setRequestStatus(conv.id, b.dataset.msg, b.dataset.req);
          ui.toast({ title: b.dataset.req === 'aceptada' ? 'Solicitud aceptada' : 'Recolección completada', msg: 'Se notificó a ' + conv.citizenName + '.' });
        });
      }
      RV.chat.renderMessages(th.querySelector('#thMsgs'), conv, 'recycler');
      if (conv.unreadRecycler) setTimeout(() => RV.chat.markRead(conv.id, 'recycler'), 400);
    };

    $('#convList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-conv]');
      if (!b) return;
      selConv = b.dataset.conv;
      renderList();
      renderThread();
      const c = RV.store.conversation(selConv);
      if (c && c.citizenLL) RV.mapview.focusLL(c.citizenLL, 15.5);
    });

    const renderAll = () => {
      renderActing();
      renderKpis();
      renderList();
      renderThread();
    };
    renderAll();
    ctx.on(['recyclers', '*'], renderActing);
    ctx.on(['chat', '*'], () => {
      renderKpis();
      renderList();
      renderThread();
    });
  }

  /* ================= Perfil público ================= */
  function perfil(el, ctx) {
    const render = () => {
      const rec = RV.store.recycler(acting());
      if (!rec) {
        el.innerHTML = V.head('Vista reciclador', 'Perfil público', '') + '<p class="muted">No hay perfil activo.</p>';
        return;
      }
      el.innerHTML =
        V.head('Vista reciclador', 'Perfil público', 'Así te ven los ciudadanos en el directorio. Edita tus materiales, zona y horario.') +
        '<div class="stack"><article class="rec-card preview"><div class="rec-top">' + ui.avatar(rec, 48) + '<div class="rec-id"><h3>' + U.esc(rec.name) + '</h3><p>' + ui.icon('pin') + U.esc(rec.zone) + '</p></div>' +
        ui.pill(rec.status === 'en_ruta' ? 'En ruta' : 'Disponible', rec.status === 'en_ruta' ? 'info' : 'ok') + '</div>' +
        '<div class="chips">' + rec.materials.map((m) => '<span class="chip">' + RV.matLabel(m) + '</span>').join('') + '</div>' +
        '<div class="rec-meta"><span>' + ui.icon('clock') + U.esc(rec.schedule) + '</span><span>' + ui.icon('phone') + '<span class="mono">' + U.esc(rec.phone) + '</span></span><span>' + ui.icon('eye') + (rec.visible && rec.active ? 'Visible en el directorio' : 'Oculto del directorio') + '</span></div></article>' +
        '<form class="card rec-form" id="rpForm" novalidate><div class="card-h"><h3>' + ui.icon('edit') + 'Editar perfil</h3></div>' + V.recFormHtml(rec, 'rp') +
        '<div class="row end gap"><button class="btn btn-primary" type="submit">' + ui.icon('check') + 'Guardar perfil</button></div></form></div>';
      el.querySelector('#rpForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = V.readRecForm(e.target, 'rp');
        if (v.error) return ui.toast({ type: 'warning', title: 'Revisa el formulario', msg: v.error });
        RV.store.update('recyclers', (s) => Object.assign(s.recyclers.find((r) => r.id === rec.id), v));
        ui.toast({ title: 'Perfil guardado', msg: 'El directorio de ciudadanos ya muestra los cambios.' });
      });
    };
    render();
    ctx.on(['recyclers', '*'], render);
  }

  V.reciclador = {
    label: 'Reciclador',
    acting,
    nav: [
      { id: 'bandeja', label: 'Bandeja', icon: 'inbox', badge: () => RV.store.recyclerUnread(acting()) },
      { id: 'perfil', label: 'Perfil público', icon: 'user' }
    ],
    render(section, el, ctx) {
      RV.mapview.actingRecycler = acting();
      ({ bandeja, perfil })[section](el, ctx);
    }
  };
})();
