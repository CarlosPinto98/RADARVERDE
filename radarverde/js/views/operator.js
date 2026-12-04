/* RadarVerde · Vista Operador: rutas asignadas, avance del camión y perfil */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;
  const V = (RV.views = RV.views || {});

  const me = () => RV.auth.user();
  /* camiones (y por ellos, rutas) que el administrador le asignó a esta cuenta */
  const myTrucks = () => {
    const u = me();
    return u ? S().trucks.filter((t) => t.operatorId === u.id) : [];
  };
  const statusOf = (t) => {
    if (t.status !== 'en_ruta') return { label: (RV.TRUCK_STATUS[t.status] || {}).label || 'En estación', tone: 'muted' };
    if (!t.active || S().sim.paused) return { label: 'En pausa', tone: 'warn' };
    return { label: 'En ruta', tone: 'info' };
  };
  const pctText = (p) => (p == null ? '—' : Math.round(p * 100) + ' %');

  const card = (t) => {
    const r = RV.store.route(t.routeId);
    const stt = statusOf(t);
    const next = r ? U.nextPass(r) : null;
    const p = RV.sim.progress(t.id);
    const canRun = t.status === 'en_ruta' && !!r;
    return (
      '<article class="card op-route" data-truck="' + t.id + '" data-route="' + (t.routeId || '') + '" style="--c:' + (r ? r.color : '#687d8c') + '">' +
      '<div class="card-h"><h3>' + (r ? '<span class="swatch"></span>' + U.esc(r.name) : 'Camión sin ruta vinculada') + '</h3>' + ui.pill(stt.label, stt.tone) + '</div>' +
      '<dl class="op-dl"><dt>Camión</dt><dd><span class="mono">' + U.esc(t.plate) + '</span> · ' + U.esc(t.model) + ' · ' + t.capacity + ' m³</dd>' +
      (r
        ? '<dt>Días</dt><dd>' + U.fmtDays(r.days) + '</dd><dt>Horario</dt><dd>' + r.start + '–' + r.end + '</dd>' +
          '<dt>Próximo paso</dt><dd>' + (next ? U.esc(next.label) : 'Sin programación') + '</dd>' +
          '<dt>Recorrido</dt><dd>' + U.fmtDist(U.prepPath(r.path).total) + '</dd>'
        : '') +
      '</dl>' +
      (r
        ? '<div class="op-prog"><span class="op-prog-k">Avance</span><div class="op-bar"><i style="width:' + (p == null ? 0 : Math.round(p * 100)) + '%"></i></div><span class="mono" data-pct>' + pctText(p) + '</span></div>'
        : '<p class="hint">' + ui.icon('info') + 'Pídele al administrador que vincule una ruta a este camión.</p>') +
      '<div class="op-actions">' +
      (r ? '<button type="button" class="btn btn-sm btn-primary" data-act="map">' + ui.icon('route') + 'Ver ruta en el mapa</button>' : '') +
      '<button type="button" class="btn btn-sm btn-ghost" data-act="locate">' + ui.icon('pin') + 'Ubicar mi camión</button>' +
      (canRun ? '<button type="button" class="btn btn-sm btn-ghost" data-act="toggle">' + ui.icon(t.active ? 'pause' : 'play') + (t.active ? 'Pausar recorrido' : 'Reanudar recorrido') + '</button>' : '') +
      (r ? '<button type="button" class="btn btn-sm btn-ghost" data-act="report">' + ui.icon('megaphone') + 'Reportar novedad</button>' : '') +
      '</div>' +
      (r
        ? '<form class="op-report" hidden novalidate><div class="field"><label>Tipo de novedad</label><select name="level"><option value="info">Informativo</option><option value="warning">Precaución</option></select></div>' +
          '<div class="field"><label>Título</label><input name="title" maxlength="60" placeholder="Retraso en la vía"></div>' +
          '<div class="field"><label>Mensaje para los ciudadanos de esta ruta</label><textarea name="text" rows="2" maxlength="200" placeholder="Pasaremos 30 minutos más tarde por obras en la calle."></textarea></div>' +
          '<div class="row end gap"><button type="button" class="btn btn-sm btn-ghost" data-act="report-cancel">Cancelar</button><button type="submit" class="btn btn-sm btn-primary">' + ui.icon('send') + 'Publicar aviso</button></div></form>'
        : '') +
      '</article>'
    );
  };

  /* ================= Mi ruta ================= */
  function ruta(el, ctx) {
    const render = () => {
      const trucks = myTrucks();
      el.innerHTML =
        V.head('Vista operador', 'Mi ruta', 'Las rutas y camiones que el administrador te asignó.') +
        '<div class="stack">' +
        (trucks.length
          ? trucks.map(card).join('')
          : '<article class="card op-empty"><h3>' + ui.icon('truck') + 'Aún no tienes rutas asignadas</h3><p class="muted">El administrador te asignará un camión y una ruta desde la pestaña Camiones. Cuando lo haga, aparecerán aquí.</p></article>') +
        '</div>';
    };
    render();

    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const cardEl = b.closest('[data-truck]');
      const t = cardEl && RV.store.truck(cardEl.dataset.truck);
      if (!t || t.operatorId !== (me() || {}).id) return; // solo sus propios camiones
      const act = b.dataset.act;
      if (act === 'map' && t.routeId) RV.mapview.openRoute(t.routeId);
      else if (act === 'locate') RV.mapview.focusTruck(t.id);
      else if (act === 'toggle') {
        RV.store.update('trucks', (s) => {
          const tt = s.trucks.find((x) => x.id === t.id);
          tt.active = !tt.active;
        });
      } else if (act === 'report') {
        const f = cardEl.querySelector('.op-report');
        f.hidden = !f.hidden;
        if (!f.hidden) f.querySelector('[name=title]').focus();
      } else if (act === 'report-cancel') cardEl.querySelector('.op-report').hidden = true;
    });

    el.addEventListener('submit', (e) => {
      const f = e.target.closest('.op-report');
      if (!f) return;
      e.preventDefault();
      const t = RV.store.truck(f.closest('[data-truck]').dataset.truck);
      if (!t || !t.routeId || t.operatorId !== (me() || {}).id) return;
      const title = f.querySelector('[name=title]').value.trim();
      const text = f.querySelector('[name=text]').value.trim();
      const level = f.querySelector('[name=level]').value === 'warning' ? 'warning' : 'info';
      if (!title || !text) return ui.toast({ type: 'warning', title: 'Falta información', msg: 'Escribe un título y un mensaje para los ciudadanos.' });
      RV.store.update('notices', (s) => s.notices.unshift({ id: U.uid('n'), level, routeId: t.routeId, title, text, createdAt: Date.now() }));
      f.reset();
      f.hidden = true;
      ui.toast({ title: 'Novedad publicada', msg: 'Los ciudadanos de esta ruta ya la ven como aviso.' });
    });

    /* el avance se actualiza en vivo, sin volver a dibujar las tarjetas */
    let last = 0;
    ctx.onTick(() => {
      const now = Date.now();
      if (now - last < 400) return;
      last = now;
      el.querySelectorAll('[data-truck]').forEach((c) => {
        const bar = c.querySelector('.op-bar i');
        if (!bar) return;
        const p = RV.sim.progress(c.dataset.truck);
        bar.style.width = (p == null ? 0 : Math.round(p * 100)) + '%';
        c.querySelector('[data-pct]').textContent = pctText(p);
      });
    });
    /* Conserva el borrador únicamente si continúa asignado al mismo recorrido. */
    ctx.on(['trucks', 'routes', 'sim'], () => {
      const draft = el.querySelector('.op-report:not([hidden])');
      const owner = draft && draft.closest('[data-truck]');
      const values = draft && new FormData(draft);
      render();
      if (!owner) return;
      const card = Array.from(el.querySelectorAll('[data-truck]')).find(
        item => item.dataset.truck === owner.dataset.truck && item.dataset.route === owner.dataset.route
      );
      const form = card && card.querySelector('.op-report');
      if (form) {
        form.hidden = false;
        for (const [name, value] of values) form.elements[name].value = value;
      }
    });
  }

  /* ================= Mi perfil ================= */
  function perfil(el) {
    const render = () => {
      const u = me();
      if (!u) return;
      el.innerHTML =
        V.head('Vista operador', 'Mi perfil', 'Puedes cambiar tus nombres y apellidos cuando quieras.') +
        '<div class="stack"><article class="card op-me">' + ui.avatar({ name: u.name, color: '#0F766E' }, 56) +
        '<div><h3>' + U.esc(u.name) + '</h3><p class="muted">@' + U.esc(u.username) + ' · ' + U.esc(u.email) + '</p></div></article>' +
        '<form class="card" id="opForm" novalidate><div class="card-h"><h3>' + ui.icon('edit') + 'Datos personales</h3></div>' +
        '<div class="field-row"><div class="field"><label for="opFirst">Nombres</label><input id="opFirst" maxlength="40" autocomplete="given-name" value="' + U.esc(u.firstName || '') + '"></div>' +
        '<div class="field"><label for="opLast">Apellidos</label><input id="opLast" maxlength="40" autocomplete="family-name" value="' + U.esc(u.lastName || '') + '"></div></div>' +
        '<div class="field-row"><div class="field"><label for="opUser">Usuario</label><input id="opUser" value="' + U.esc(u.username) + '" disabled></div>' +
        '<div class="field"><label for="opMail">Correo</label><input id="opMail" value="' + U.esc(u.email) + '" disabled></div></div>' +
        '<p class="hint">' + ui.icon('info') + 'El usuario y el correo no se pueden cambiar. El administrador ve tu nombre en los camiones que te asigna.</p>' +
        '<div class="row end gap"><button class="btn btn-primary" type="submit">' + ui.icon('check') + 'Guardar cambios</button></div></form></div>';
    };
    render();
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      const u = me();
      if (!u) return;
      const res = RV.auth.updateProfile(u.id, { firstName: el.querySelector('#opFirst').value, lastName: el.querySelector('#opLast').value });
      if (res.error) return ui.toast({ type: 'warning', title: 'Revisa tus datos', msg: res.error });
      RV.store.update('trucks', (s) => s.trucks.forEach((t) => { if (t.operatorId === u.id) t.driver = res.user.name; }));
      RV.app.refreshRole();
      render();
      ui.toast({ title: 'Perfil actualizado', msg: 'Ahora apareces como ' + res.user.name + '.' });
    });
  }

  V.operador = {
    label: 'Operador',
    nav: [
      { id: 'ruta', label: 'Mi ruta', icon: 'route' },
      { id: 'perfil', label: 'Mi perfil', icon: 'user' }
    ],
    render(section, el, ctx) {
      ({ ruta, perfil })[section](el, ctx);
    }
  };
})();