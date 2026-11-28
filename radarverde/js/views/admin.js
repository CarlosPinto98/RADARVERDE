/* RadarVerde · Vista Administrador (CRUD de rutas, camiones, contenedores y avisos) */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;
  const mv = () => RV.mapview;
  const V = (RV.views = RV.views || {});

  const NAV = [
    { id: 'rutas', label: 'Rutas', icon: 'route', title: 'Gestión de rutas', sub: 'Traza recorridos sobre el mapa y define días y horarios.' },
    { id: 'usuarios', label: 'Usuarios', icon: 'user', title: 'Ciudadanos y operadores', sub: 'Administra las cuentas que pueden ingresar a RadarVerde.' },
    { id: 'camiones', label: 'Camiones', icon: 'truck', title: 'Flota y simulador', sub: 'Registra camiones, asígnales una ruta y controla su recorrido.' },
    { id: 'contenedores', label: 'Contenedores', icon: 'bin', title: 'Contenedores', sub: 'Ubica contenedores en el mapa y actualiza su estado.' },
    { id: 'avisos', label: 'Avisos', icon: 'megaphone', title: 'Avisos a la ciudadanía', sub: 'Publica alertas generales o por ruta. Aparecen al instante en la vista Ciudadano.' },
    { id: 'sugerencias', label: 'Sugerencias', icon: 'bulb', title: 'Sugerencias de la ciudadanía', sub: 'Lee lo que proponen los ciudadanos y respóndeles. Verán tu respuesta en su sección Sugerencias.', badge: () => newSuggestions() }
  ];
  const newSuggestions = () => ((S() && S().suggestions) || []).filter((x) => x.status === 'nueva').length;

  /* Aviso emergente cuando llega una sugerencia nueva (por ejemplo, desde otra pestaña de ciudadano) */
  let lastNew = null;
  RV.store.on(['suggestions', '*'], () => {
    const n = newSuggestions();
    if (lastNew !== null && n > lastNew && RV.app && RV.app.role === 'administrador') {
      ui.toast({
        type: 'info',
        title: 'Nueva sugerencia',
        msg: 'Un ciudadano envió una sugerencia.',
        actions: RV.app.section === 'sugerencias' ? [] : [{ label: 'Ver sugerencias', primary: true, onClick: () => RV.app.go('administrador', 'sugerencias') }]
      });
    }
    lastNew = n;
  });

  const kpisHtml = () => {
    const st = S();
    const enRuta = st.trucks.filter((t) => t.status === 'en_ruta').length;
    const full = st.containers.filter((c) => c.status === 'lleno' || c.status === 'casi_lleno').length;
    return (
      '<div><b>' + st.routes.length + '</b><span>Rutas</span></div>' +
      '<div><b>' + enRuta + '<small>/' + st.trucks.length + '</small></b><span>Camiones en ruta</span></div>' +
      '<div class="' + (full ? 'warn' : '') + '"><b>' + full + '</b><span>Contenedores llenos o casi</span></div>' +
      '<div><b>' + st.notices.length + '</b><span>Avisos vigentes</span></div>'
    );
  };

  RV.admin = {
    deleteContainer: async (id) => {
      const c = S().containers.find((x) => x.id === id);
      if (!c) return;
      const ok = await ui.confirm({ title: 'Eliminar contenedor', msg: '¿Eliminar el contenedor de «' + c.ref + '»? Se quitará del mapa de todos los usuarios.', ok: 'Eliminar', danger: true });
      if (!ok) return;
      RV.store.update('containers', (s) => {
        s.containers = s.containers.filter((x) => x.id !== id);
      });
      ui.toast({ title: 'Contenedor eliminado', msg: c.ref });
    }
  };

  /* ================= Rutas ================= */
  function rutas(el, ctx) {
    el.insertAdjacentHTML(
      'beforeend',
      '<div class="toolbar"><button class="btn btn-primary" id="newRoute">' + ui.icon('plus') + 'Trazar nueva ruta</button></div>' +
        '<div id="routeEditor"></div><div class="stack" id="routeList"></div>'
    );
    const $ = (s) => el.querySelector(s);
    let editor = null;

    const renderList = () => {
      const st = S();
      $('#routeList').innerHTML = st.routes.length
        ? st.routes.map((r) => {
            const trucks = RV.store.trucksOfRoute(r.id);
            return (
              '<article class="adm-row" style="--c:' + r.color + '"><span class="rc-swatch tall"></span><div class="grow"><h3>' + U.esc(r.name) + '</h3>' +
              '<p>' + U.fmtDays(r.days) + ' · ' + r.start + '–' + r.end + ' · ' + U.fmtDist(U.prepPath(r.path).total) + ' · ' + (r.waypoints ? r.waypoints.length : r.path.length) + ' puntos</p>' +
              '<p class="muted">' + ui.icon('truck') + (trucks.length ? trucks.map((t) => '<span class="mono">' + U.esc(t.plate) + '</span>').join(', ') : 'Sin camión asignado') + '</p></div>' +
              '<div class="row-actions"><button class="icon-btn" data-act="view" data-id="' + r.id + '" title="Ver en el mapa" aria-label="Ver ' + U.esc(r.name) + ' en el mapa">' + ui.icon('pin') + '</button>' +
              '<button class="icon-btn" data-act="edit" data-id="' + r.id + '" title="Editar" aria-label="Editar ' + U.esc(r.name) + '">' + ui.icon('edit') + '</button>' +
              '<button class="icon-btn danger" data-act="del" data-id="' + r.id + '" title="Eliminar" aria-label="Eliminar ' + U.esc(r.name) + '">' + ui.icon('trash') + '</button></div></article>'
            );
          }).join('')
        : '<div class="empty">' + ui.icon('route') + '<p>No hay rutas. Pulsa «Trazar nueva ruta» y haz clic en el mapa.</p></div>';
    };

    const closeEditor = () => {
      if (editor && editor.ctrl) editor.ctrl.stop();
      editor = null;
      mv().editingRouteId = null;
      $('#routeEditor').innerHTML = '';
      $('#newRoute').disabled = false;
      mv().renderRoutes();
    };

        const openEditor = (route) => {
      if (editor) closeEditor();
      const isEdit = !!route;
      const r = route || { name: '', color: RV.ROUTE_COLORS[S().routes.length % RV.ROUTE_COLORS.length], days: [0, 2, 4], start: '06:00', end: '10:00', path: [] };
      const closed = isEdit ? U.prepPath(r.path).closed : true;
      const initial = isEdit ? (r.waypoints && r.waypoints.length > 1 ? r.waypoints.map((p) => p.slice()) : closed ? r.path.slice(0, -1) : r.path.slice()) : [];
      $('#newRoute').disabled = true;
      const colors = RV.ROUTE_COLORS.includes(r.color) ? RV.ROUTE_COLORS : [r.color].concat(RV.ROUTE_COLORS.slice(0, 7));
      $('#routeEditor').innerHTML =
        '<form class="card editor" id="routeForm" novalidate><div class="card-h"><h3>' + ui.icon('route') + (isEdit ? 'Editar ruta' : 'Nueva ruta') + '</h3><span class="pill tone-info" id="ptCount"></span></div>' +
        '<p class="hint">' + ui.icon('crosshair') + 'Haz clic en el mapa para añadir puntos en orden: la ruta se ajusta sola a las calles. Arrastra un vértice para moverlo; clic derecho sobre él para quitarlo.</p>' +
        '<p class="hint" id="snapStatus" aria-live="polite"></p>' +
        '<div class="row gap wrap"><button type="button" class="btn btn-sm btn-ghost" id="undoPt">' + ui.icon('undo') + 'Deshacer punto</button><button type="button" class="btn btn-sm btn-ghost" id="clearPts">' + ui.icon('trash') + 'Borrar trazado</button></div>' +
        '<div class="field"><label for="rName">Nombre de la ruta</label><input id="rName" maxlength="60" value="' + U.esc(r.name) + '" placeholder="Ruta Centro · Mañana"></div>' +
        '<fieldset class="field"><legend>Color en el mapa</legend><div class="swatches">' +
        colors.map((c) => '<label class="sw"><input type="radio" name="rColor" value="' + c + '"' + (c === r.color ? ' checked' : '') + '><span style="--c:' + c + '"></span><span class="sr-only">' + c + '</span></label>').join('') + '</div></fieldset>' +
        '<fieldset class="field"><legend>Días de recolección</legend><div class="daypick">' +
        U.DAYS.map((d, i) => '<label class="day-check"><input type="checkbox" name="rDay" value="' + i + '"' + (r.days.includes(i) ? ' checked' : '') + '><span title="' + U.DAYS_LONG[i] + '">' + d + '</span></label>').join('') + '</div></fieldset>' +
        '<div class="field-row"><div class="field"><label for="rStart">Hora de inicio</label><input type="time" id="rStart" value="' + r.start + '"></div><div class="field"><label for="rEnd">Hora de fin</label><input type="time" id="rEnd" value="' + r.end + '"></div></div>' +
        ui.switchHtml('rClosed', closed, 'Circuito cerrado (vuelve al punto de inicio)') +
        '<div class="row end gap"><button type="button" class="btn btn-ghost" id="cancelRoute">Cancelar</button><button type="submit" class="btn btn-primary">' + ui.icon('check') + (isEdit ? 'Guardar cambios' : 'Guardar ruta') + '</button></div></form>';
      const form = $('#routeForm');
      const count = () => {
        const pts = editor.ctrl.points;
        const len = editor.ctrl.length();
        $('#ptCount').textContent = pts.length + ' puntos · ' + U.fmtDist(len);
      };
      const STATUS = { idle: '', busy: 'Ajustando la ruta a las calles…', ok: 'Ruta ajustada a las calles ✓', fail: 'No se pudo ajustar a las calles: se guardará en línea recta.' };
      const showStatus = (st) => {
        const el = $('#snapStatus');
        if (el) el.textContent = STATUS[st] || '';
        if (editor && editor.ctrl) count();
      };
      editor = { route, ctrl: null };
      mv().editingRouteId = isEdit ? route.id : null;
      mv().renderRoutes();
      editor.ctrl = mv().startDraw({ color: r.color, initial, closed, onChange: count, onStatus: showStatus, onCancel: () => { editor && (editor.ctrl = null); closeEditor(); } });
      count();
      if (isEdit) mv().map.flyToBounds(L.latLngBounds(r.path), { padding: [60, 60], duration: 0.7, maxZoom: 16 });
      form.addEventListener('change', (e) => {
        if (e.target.name === 'rColor') editor.ctrl.setColor(e.target.value);
        if (e.target.id === 'rClosed') editor.ctrl.setClosed(e.target.checked);
      });
      $('#undoPt').addEventListener('click', () => editor.ctrl.undo());
      $('#clearPts').addEventListener('click', () => editor.ctrl.clear());
      $('#cancelRoute').addEventListener('click', closeEditor);
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = $('#rName').value.trim();
        const days = U.$$('input[name=rDay]:checked', form).map((i) => +i.value);
        const pts = editor.ctrl.points.slice();
        const start = $('#rStart').value || '06:00';
        const end = $('#rEnd').value || '10:00';
        const err = !name ? 'Ponle un nombre a la ruta.' : pts.length < 2 ? 'Traza al menos 2 puntos en el mapa.' : !days.length ? 'Elige al menos un día de recolección.' : end <= start ? 'La hora de fin debe ser posterior a la de inicio.' : null;
        if (err) return ui.toast({ type: 'warning', title: 'Falta información', msg: err });
        const color = (U.$('input[name=rColor]:checked', form) || {}).value || r.color;
        const ctrl = editor.ctrl;
        const saveBtn = U.$('button[type=submit]', form);
        saveBtn.disabled = true;
        const path = await ctrl.finalPath(); // pegada a las calles si se pudo; recta si no
        if (!editor) return; // se canceló mientras se ajustaba
        const waypoints = pts.map((p) => p.slice());
        const straightOnly = ctrl.status === 'fail';
        let id = isEdit ? route.id : U.uid('r');
        RV.store.update(['routes', 'trucks'], (s) => {
          if (isEdit) Object.assign(s.routes.find((x) => x.id === id), { name, days, start, end, color, path, waypoints });
          else s.routes.push({ id, name, color, days, start, end, path, waypoints });
        });
        closeEditor();
        ui.toast({ title: isEdit ? 'Ruta actualizada' : 'Ruta creada', msg: name + ' · ' + U.fmtDist(U.prepPath(path).total) + (straightOnly ? ' · en línea recta (sin ajustar a las calles)' : '') + (isEdit ? '' : '. Asígnale un camión en la pestaña Camiones.'), actions: isEdit ? [] : [{ label: 'Asignar camión', onClick: () => ctx.go('camiones') }] });
        setTimeout(() => mv().openRoute(id), 50);
      });
      setTimeout(() => $('#rName') && $('#rName').focus(), 30);
    };

    $('#newRoute').addEventListener('click', () => openEditor(null));
    $('#routeList').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const r = RV.store.route(b.dataset.id);
      if (!r) return;
      if (b.dataset.act === 'view') mv().openRoute(r.id);
      else if (b.dataset.act === 'edit') {
        openEditor(r);
        el.closest('.panel').scrollTop = 0;
      } else if (b.dataset.act === 'del') {
        const ok = await ui.confirm({ title: 'Eliminar ruta', msg: '¿Eliminar «' + r.name + '»? Los camiones asignados quedarán en estación y los avisos de la ruta pasarán a ser generales.', ok: 'Eliminar ruta', danger: true });
        if (!ok) return;
        if (editor && editor.route && editor.route.id === r.id) closeEditor();
        RV.store.update(['routes', 'trucks', 'notices'], (s) => {
          s.routes = s.routes.filter((x) => x.id !== r.id);
          s.trucks.forEach((t) => {
            if (t.routeId === r.id) {
              t.routeId = null;
              t.status = 'estacion';
              t.active = false;
            }
          });
          s.notices.forEach((n) => {
            if (n.routeId === r.id) n.routeId = null;
          });
        });
        ui.toast({ title: 'Ruta eliminada', msg: r.name });
      }
    });
    renderList();
    ctx.on(['routes', 'trucks', '*'], renderList);
    ctx.onLeave(() => {
      if (editor) closeEditor();
    });
    if (ctx.params.edit && RV.store.route(ctx.params.edit)) openEditor(RV.store.route(ctx.params.edit));
  }

  /* ================= Camiones ================= */
  function operatorOptions(selected) {
    return '<option value="">Sin operador</option>' + RV.auth.users.filter((u) => u.role === 'operador')
      .map((u) => '<option value="' + U.esc(u.id) + '"' + (u.id === selected ? ' selected' : '') + '>' +
        U.esc(u.name) + ' (@' + U.esc(u.username) + ')</option>').join('');
  }

  function operatorField(id, selected, truckId) {
    return '<div class="field"><label for="' + id + '">Operador asignado</label><select data-operators id="' + id + '"' +
      (truckId ? ' data-f="operatorId" data-id="' + truckId + '"' : '') + '>' + operatorOptions(selected) + '</select></div>';
  }

  const truckFields = (t, p) => {
    const st = S();
    return (
      '<div class="field-row"><div class="field"><label for="' + p + 'Plate">Placa</label><input id="' + p + 'Plate" class="mono up" maxlength="7" placeholder="ABC 123" value="' + U.esc(t.plate || '') + '"></div>' +
      '<div class="field"><label for="' + p + 'Cap">Capacidad (m³)</label><input id="' + p + 'Cap" type="number" min="2" max="40" step="1" value="' + (t.capacity || 14) + '"></div></div>' +
      '<div class="field"><label for="' + p + 'Model">Modelo</label><input id="' + p + 'Model" maxlength="50" placeholder="Compactador Chevrolet FVR" value="' + U.esc(t.model || '') + '"></div>' +
      operatorField(p + 'Operator', t.operatorId) +
      '<div class="field"><label for="' + p + 'Driver">Conductor (si no hay operador)</label><input id="' + p + 'Driver" maxlength="50" placeholder="Nombre y apellido" value="' + U.esc(t.operatorId ? '' : t.driver || '') + '"></div>' +
    
      '<div class="field-row"><div class="field"><label for="' + p + 'Route">Ruta vinculada</label><select id="' + p + 'Route"><option value="">Sin asignar</option>' +
      st.routes.map((r) => '<option value="' + r.id + '"' + (r.id === t.routeId ? ' selected' : '') + '>' + U.esc(r.name) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="' + p + 'Status">Estado</label><select id="' + p + 'Status">' +
      Object.keys(RV.TRUCK_STATUS).map((k) => '<option value="' + k + '"' + (k === (t.status || 'estacion') ? ' selected' : '') + '>' + RV.TRUCK_STATUS[k].label + '</option>').join('') + '</select></div></div>'
    );
  };
    const readTruck = (form, p, selfId) => {
    const raw = form.querySelector('#' + p + 'Plate').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const m = raw.match(/^([A-Z]{3})(\d{3})$/);
    if (!m) return { error: 'La placa debe tener 3 letras y 3 números, por ejemplo «TKR 917».' };
    const plate = m[1] + ' ' + m[2];
    if (S().trucks.some((t) => t.plate === plate && t.id !== selfId)) return { error: 'Ya existe un camión con la placa ' + plate + '.' };
    const model = form.querySelector('#' + p + 'Model').value.trim();
    const operatorId = form.querySelector('#' + p + 'Operator').value || null;
    const op = operatorId ? RV.auth.users.find((u) => u.id === operatorId) : null;
    const driver = op ? op.name : form.querySelector('#' + p + 'Driver').value.trim();
    if (!model) return { error: 'Escribe el modelo del camión.' };
    if (!driver) return { error: 'Asigna un operador o escribe el nombre del conductor.' };
    const routeId = form.querySelector('#' + p + 'Route').value || null;
    let status = form.querySelector('#' + p + 'Status').value;
    if (status === 'en_ruta' && !routeId) return { error: 'Para ponerlo «En ruta» primero vincula una ruta.' };
    return { plate, model, driver, operatorId, routeId, status, capacity: Math.max(1, +form.querySelector('#' + p + 'Cap').value || 10) };
  };

  function camiones(el, ctx) {
    const st0 = S();
    el.insertAdjacentHTML(
      'beforeend',
      '<section class="card sim-card" aria-labelledby="h-simadm"><div class="card-h"><h3 id="h-simadm">' + ui.icon('radar') + 'Simulador de recorrido</h3><span id="simPill"></span></div>' +
        '<div class="field"><label for="admSpeed">Velocidad de la simulación <output id="admSpeedOut" class="mono"></output></label><input type="range" id="admSpeed" min="1" max="20" step="1" value="' + st0.sim.speed + '"></div>' +
        '<div class="row gap wrap"><button class="btn btn-ghost" id="admPause"></button><button class="btn btn-ghost" id="admResetPos">' + ui.icon('refresh') + 'Reiniciar posiciones</button></div></section>' +
        '<details class="card form-card" id="truckNew"><summary>' + ui.icon('plus') + 'Registrar camión</summary><form id="truckForm" class="form-body" novalidate>' + truckFields({}, 'tf') +
        '<div class="row end gap"><button type="reset" class="btn btn-ghost">Limpiar</button><button type="submit" class="btn btn-primary">' + ui.icon('check') + 'Registrar camión</button></div></form></details>' +
        '<div class="stack" id="truckList"></div>'
    );
    const $ = (s) => el.querySelector(s);

    const renderSim = () => {
      const st = S();
      $('#admSpeedOut').textContent = 'x' + st.sim.speed;
      $('#admSpeed').value = st.sim.speed;
      $('#admSpeed').style.setProperty('--fill', ((st.sim.speed - 1) / 19) * 100 + '%');
      $('#admPause').innerHTML = st.sim.paused ? ui.icon('play') + 'Reanudar todos' : ui.icon('pause') + 'Pausar todos';
      $('#simPill').innerHTML = st.sim.paused ? ui.pill('En pausa', 'muted') : ui.pill('En marcha', 'ok');
    };
    $('#admSpeed').addEventListener('input', (e) => {
      $('#admSpeedOut').textContent = 'x' + e.target.value;
      e.target.style.setProperty('--fill', ((e.target.value - 1) / 19) * 100 + '%');
    });
    $('#admSpeed').addEventListener('change', (e) => RV.sim.setSpeed(+e.target.value));
    $('#admPause').addEventListener('click', () => RV.sim.togglePause());
    $('#admResetPos').addEventListener('click', () => {
      RV.sim.resetPositions();
      ui.toast({ title: 'Posiciones reiniciadas', msg: 'Los camiones vuelven a su punto de partida.' });
    });

    const renderList = () => {
      const st = S();
      $('#truckList').innerHTML = st.trucks.length
        ? st.trucks.map((t) => {
            const s = RV.TRUCK_STATUS[t.status];
            const r = RV.store.route(t.routeId);
            const canRun = t.status === 'en_ruta' && r;
            return (
              '<article class="adm-truck" style="--c:' + (r ? r.color : '#94A3B8') + '"><header><span class="plate-tag mono">' + U.esc(t.plate) + '</span>' + ui.pill(s.label, s.tone) + '<span class="grow"></span>' +
              '<button class="icon-btn" data-act="locate" data-id="' + t.id + '" title="Ubicar en el mapa" aria-label="Ubicar ' + t.plate + '">' + ui.icon('pin') + '</button>' +
              '<button class="icon-btn" data-act="edit" data-id="' + t.id + '" title="Editar" aria-label="Editar ' + t.plate + '">' + ui.icon('edit') + '</button>' +
              '<button class="icon-btn danger" data-act="del" data-id="' + t.id + '" title="Eliminar" aria-label="Eliminar ' + t.plate + '">' + ui.icon('trash') + '</button></header>' +
              '<p class="muted">' + U.esc(t.model) + ' · ' + t.capacity + ' m³ · ' + U.esc(t.driver) + '</p>' +
              operatorField('tro-' + t.id, t.operatorId, t.id) +
              '<div class="field-row compact"><div class="field"><label for="trr-' + t.id + '">Ruta vinculada</label><select id="trr-' + t.id + '" data-f="routeId" data-id="' + t.id + '"><option value="">Sin asignar</option>' +
              st.routes.map((x) => '<option value="' + x.id + '"' + (x.id === t.routeId ? ' selected' : '') + '>' + U.esc(x.name) + '</option>').join('') + '</select></div>' +
              '<div class="field"><label for="trs-' + t.id + '">Estado</label><select id="trs-' + t.id + '" data-f="status" data-id="' + t.id + '">' +
              Object.keys(RV.TRUCK_STATUS).map((k) => '<option value="' + k + '"' + (k === t.status ? ' selected' : '') + '>' + RV.TRUCK_STATUS[k].label + '</option>').join('') + '</select></div></div>' +
              '<div class="tr-run"><button class="btn btn-sm ' + (t.active && canRun ? 'btn-ghost' : 'btn-primary') + '" data-act="toggle" data-id="' + t.id + '"' + (canRun ? '' : ' disabled title="Vincula una ruta y ponlo «En ruta»"') + '>' +
              (t.active && canRun ? ui.icon('pause') + 'Pausar recorrido' : ui.icon('play') + 'Activar recorrido') + '</button>' +
              '<div class="progress"><span id="prog-' + t.id + '"></span></div><span class="mono small" id="progTxt-' + t.id + '">' + (canRun ? '' : '—') + '</span></div></article>'
            );
          }).join('')
        : '<div class="empty">' + ui.icon('truck') + '<p>No hay camiones registrados.</p></div>';
      tick();
    };
    const tick = () => {
      S().trucks.forEach((t) => {
        const p = RV.sim.progress(t.id);
        const bar = el.querySelector('#prog-' + t.id);
        const txt = el.querySelector('#progTxt-' + t.id);
        if (bar) bar.style.width = (p == null ? 0 : p * 100).toFixed(1) + '%';
        if (txt && p != null) txt.textContent = Math.round(p * 100) + ' %';
      });
    };

    $('#truckList').addEventListener('change', (e) => {
      const s = e.target.closest('[data-f]');
      if (!s) return;
      const id = s.dataset.id;
      const f = s.dataset.f;
      const v = s.value || null;
      const t = RV.store.truck(id);
      if (f === 'status' && v === 'en_ruta' && !t.routeId) {
        s.value = t.status;
        return ui.toast({ type: 'warning', title: 'Falta la ruta', msg: 'Vincula una ruta antes de poner el camión «En ruta».' });
      }
      RV.store.update('trucks', (st) => {
        const tt = st.trucks.find((x) => x.id === id);
        tt[f] = v;
        if (f === 'operatorId') {
          const operator = RV.auth.users.find((u) => u.id === v && u.role === 'operador');
          tt.driver = operator ? operator.name : '';
        }
        if (f === 'routeId') {
          delete RV.sim.pos[id];
          if (!v) {
            tt.status = tt.status === 'en_ruta' ? 'estacion' : tt.status;
            tt.active = false;
          }
        }
        if (f === 'status') tt.active = v === 'en_ruta';
      });
      ui.toast({ title: 'Camión ' + t.plate + ' actualizado', msg: f === 'operatorId' ? (v ? 'Operador: ' + t.driver : 'Asignación retirada') : f === 'routeId' ? (v ? 'Ruta: ' + RV.store.route(v).name : 'Sin ruta asignada') : 'Estado: ' + RV.TRUCK_STATUS[v].label });
    });
    $('#truckList').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const t = RV.store.truck(b.dataset.id);
      if (!t) return;
      const act = b.dataset.act;
      if (act === 'locate') mv().focusTruck(t.id);
      else if (act === 'toggle') {
        RV.store.update('trucks', (s) => {
          const tt = s.trucks.find((x) => x.id === t.id);
          tt.active = !tt.active;
        });
      } else if (act === 'edit') {
        const m = ui.modal({
          title: 'Editar camión ' + t.plate,
          body: '<form id="teForm" class="form-body" novalidate>' + truckFields(t, 'te') + '<div class="row end gap"><button type="button" class="btn btn-ghost" data-close>Cancelar</button><button class="btn btn-primary" type="submit">' + ui.icon('check') + 'Guardar cambios</button></div></form>'
        });
        m.body.querySelector('[data-close]').addEventListener('click', m.close);
        m.body.querySelector('#teForm').addEventListener('submit', (ev) => {
          ev.preventDefault();
          const v = readTruck(ev.target, 'te', t.id);
          if (v.error) return ui.toast({ type: 'warning', title: 'Revisa los datos', msg: v.error });
          RV.store.update('trucks', (s) => {
            const tt = s.trucks.find((x) => x.id === t.id);
            if (tt.routeId !== v.routeId) delete RV.sim.pos[t.id];
            Object.assign(tt, v, { active: v.status === 'en_ruta' });
          });
          m.close();
          ui.toast({ title: 'Camión actualizado', msg: v.plate });
        });
      } else if (act === 'del') {
        const ok = await ui.confirm({ title: 'Eliminar camión', msg: '¿Eliminar el camión ' + t.plate + ' de la flota?', ok: 'Eliminar', danger: true });
        if (!ok) return;
        RV.store.update('trucks', (s) => {
          s.trucks = s.trucks.filter((x) => x.id !== t.id);
        });
        ui.toast({ title: 'Camión eliminado', msg: t.plate });
      }
    });
    $('#truckForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = readTruck(e.target, 'tf', null);
      if (v.error) return ui.toast({ type: 'warning', title: 'Revisa los datos', msg: v.error });
      RV.store.update('trucks', (s) => {
        s.trucks.push(Object.assign({ id: U.uid('t'), active: v.status === 'en_ruta' }, v));
      });
      e.target.reset();
      $('#truckNew').open = false;
      ui.toast({ title: 'Camión registrado', msg: v.plate + (v.routeId ? ' · ' + RV.store.route(v.routeId).name : ' · sin ruta') });
    });

    const refreshOperators = () => {
      document.querySelectorAll('[data-operators]').forEach((select) => {
        select.innerHTML = operatorOptions(select.value);
      });
    };
    window.addEventListener('rv-accounts-changed', refreshOperators);
    ctx.onLeave(() => window.removeEventListener('rv-accounts-changed', refreshOperators));
    renderSim();
    renderList();
    ctx.on(['sim', '*'], renderSim);
    ctx.on(['trucks', 'routes', '*'], renderList);
    ctx.onTick(tick);
  }

  /* ================= Contenedores ================= */
  let ctFilter = '';
  function contenedores(el, ctx) {
    el.insertAdjacentHTML(
      'beforeend',
      '<div class="toolbar"><button class="btn btn-primary" id="addCt">' + ui.icon('plus') + 'Añadir contenedor en el mapa</button></div>' +
        '<div id="ctDraft"></div>' +
        '<div class="filter-chips" id="ctFilter" role="group" aria-label="Filtrar por tipo"></div>' +
        '<p class="hint">' + ui.icon('move') + 'Arrastra cualquier contenedor en el mapa para reubicarlo. Haz clic en él para cambiar su estado.</p>' +
        '<ul class="adm-list" id="ctList"></ul>'
    );
    const $ = (s) => el.querySelector(s);
    let draft = null;

    const closeDraft = () => {
      draft = null;
      $('#ctDraft').innerHTML = '';
      $('#addCt').disabled = false;
      mv().clearDraft();
    };
    const openDraft = (ll) => {
      draft = { ll, type: 'reciclable', status: 'disponible', capacity: 1100, ref: RV.geo.describe(ll) };
      $('#addCt').disabled = true;
      mv().showDraft(draft, onMove);
      $('#ctDraft').innerHTML =
        '<form class="card editor" id="ctForm" novalidate><div class="card-h"><h3>' + ui.icon('bin') + 'Nuevo contenedor</h3><span class="mono small" id="ctCoords"></span></div>' +
        '<fieldset class="field"><legend>Tipo de residuo</legend><div class="type-pick">' +
        Object.keys(RV.CONTAINER_TYPES).map((k) => '<label class="tp"><input type="radio" name="ctType" value="' + k + '"' + (k === draft.type ? ' checked' : '') + '><span style="--c:' + RV.CONTAINER_TYPES[k].color + '"><i class="lg-bin" style="--c:' + RV.CONTAINER_TYPES[k].color + '">' + ui.icon('bin') + '</i>' + RV.CONTAINER_TYPES[k].short + '</span></label>').join('') + '</div></fieldset>' +
        '<div class="field-row"><div class="field"><label for="ctStatus">Estado inicial</label><select id="ctStatus">' + Object.keys(RV.CONTAINER_STATUS).map((k) => '<option value="' + k + '">' + RV.CONTAINER_STATUS[k].label + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="ctCap">Capacidad</label><select id="ctCap">' + [660, 1100, 2400, 3200].map((v) => '<option value="' + v + '"' + (v === 1100 ? ' selected' : '') + '>' + v.toLocaleString('es-CO') + ' L</option>').join('') + '</select></div></div>' +
        '<div class="field"><label for="ctRef">Dirección o referencia</label><input id="ctRef" maxlength="80" value="' + U.esc(draft.ref) + '"></div>' +
        '<p class="hint">Puedes arrastrar el contenedor nuevo para afinar la ubicación.</p>' +
        '<div class="row end gap"><button type="button" class="btn btn-ghost" id="ctCancel">Cancelar</button><button type="submit" class="btn btn-primary">' + ui.icon('check') + 'Guardar contenedor</button></div></form>';
      const coords = () => ($('#ctCoords').textContent = draft.ll[0].toFixed(5) + ', ' + draft.ll[1].toFixed(5));
      coords();
      const f = $('#ctForm');
      f.addEventListener('change', (e) => {
        if (e.target.name === 'ctType') draft.type = e.target.value;
        if (e.target.id === 'ctStatus') draft.status = e.target.value;
        mv().showDraft(draft, onMove);
      });
      $('#ctCancel').addEventListener('click', closeDraft);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const ref = $('#ctRef').value.trim() || RV.geo.describe(draft.ll);
        const c = { id: U.uid('c'), type: draft.type, status: $('#ctStatus').value, ll: draft.ll, ref, capacity: +$('#ctCap').value, emptiedAt: Date.now() };
        RV.store.update('containers', (s) => s.containers.push(c));
        closeDraft();
        ui.toast({ title: 'Contenedor añadido', msg: RV.CONTAINER_TYPES[c.type].short + ' · ' + ref });
      });
      function onMove(ll) {
        draft.ll = ll;
        coords();
        $('#ctRef').value = RV.geo.describe(ll);
      }
    };

    $('#addCt').addEventListener('click', () => {
      mv().setMode('add-container', {
        icon: 'bin',
        hint: 'Haz clic en el mapa donde quieres ubicar el contenedor.',
        onClick: (ll) => {
          mv().clearMode();
          openDraft(ll);
        }
      });
    });

    const renderFilter = () => {
      $('#ctFilter').innerHTML =
        '<button class="chip-btn' + (ctFilter ? '' : ' on') + '" data-t="">Todos</button>' +
        Object.keys(RV.CONTAINER_TYPES).map((k) => '<button class="chip-btn' + (ctFilter === k ? ' on' : '') + '" data-t="' + k + '">' + RV.CONTAINER_TYPES[k].label + '</button>').join('');
    };
    const renderList = () => {
      const list = S().containers.filter((c) => !ctFilter || c.type === ctFilter);
      $('#ctList').innerHTML = list.length
        ? list.map((c) => {
            const t = RV.CONTAINER_TYPES[c.type];
            const s = RV.CONTAINER_STATUS[c.status];
            return (
              '<li class="adm-ct"><span class="lg-bin" style="--c:' + t.color + '">' + ui.icon('bin') + '</span><div class="grow"><strong>' + U.esc(c.ref) + '</strong><span class="muted">' + t.short + ' · ' + c.capacity.toLocaleString('es-CO') + ' L · vaciado ' + U.fmtRel(c.emptiedAt) + '</span></div>' +
              '<label class="sr-only" for="cs-' + c.id + '">Estado</label><select id="cs-' + c.id + '" class="sel-sm tone-' + s.tone + '" data-id="' + c.id + '">' +
              Object.keys(RV.CONTAINER_STATUS).map((k) => '<option value="' + k + '"' + (k === c.status ? ' selected' : '') + '>' + RV.CONTAINER_STATUS[k].label + '</option>').join('') + '</select>' +
              '<button class="icon-btn" data-act="locate" data-id="' + c.id + '" title="Ver en el mapa" aria-label="Ver en el mapa">' + ui.icon('pin') + '</button>' +
              '<button class="icon-btn danger" data-act="del" data-id="' + c.id + '" title="Eliminar" aria-label="Eliminar contenedor">' + ui.icon('trash') + '</button></li>'
            );
          }).join('')
        : '<li class="empty small">' + ui.icon('bin') + '<p>No hay contenedores de este tipo.</p></li>';
    };
    $('#ctFilter').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (!b) return;
      ctFilter = b.dataset.t;
      renderFilter();
      renderList();
    });
    $('#ctList').addEventListener('change', (e) => {
      const s = e.target.closest('select[data-id]');
      if (!s) return;
      RV.store.update('containers', (st) => {
        const c = st.containers.find((x) => x.id === s.dataset.id);
        c.status = s.value;
        if (s.value === 'disponible') c.emptiedAt = Date.now();
      });
      ui.toast({ title: 'Estado actualizado', msg: RV.CONTAINER_STATUS[s.value].label });
    });
    $('#ctList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'locate') mv().openContainer(b.dataset.id);
      else RV.admin.deleteContainer(b.dataset.id);
    });
    renderFilter();
    renderList();
    ctx.on(['containers', '*'], renderList);
    ctx.onLeave(() => {
      if (draft) closeDraft();
    });
  }

  /* ================= Avisos ================= */
  const TEMPLATES = [
    { k: 'Retraso por lluvias', title: 'Retraso por lluvias', text: 'Retraso de 30 min por lluvias. Gracias por tu paciencia.', level: 'warning' },
    { k: 'Horario de festivo', title: 'Horario de festivo', text: 'El lunes festivo la recolección pasa al martes en el mismo horario.', level: 'info' },
    { k: 'Ruta suspendida', title: 'Ruta suspendida por obras', text: 'Hoy no habrá recolección por obras en la vía. Guarda tus residuos hasta el próximo paso.', level: 'critical' },
    { k: 'Jornada de reciclaje', title: 'Jornada de reciclaje', text: 'Este sábado recibimos electrónicos y aceite usado en el Parque de los Novios, de 8:00 a 12:00.', level: 'info' }
  ];
  const LEVELS = { info: 'Informativo', warning: 'Precaución', critical: 'Urgente' };

  function avisos(el, ctx) {
    const st = S();
    el.insertAdjacentHTML(
      'beforeend',
      '<form class="card" id="noticeForm" novalidate><div class="card-h"><h3>' + ui.icon('megaphone') + 'Publicar aviso</h3></div>' +
        '<div class="field"><span class="lbl">Plantillas rápidas</span><div class="quick" id="nTpl">' + TEMPLATES.map((t, i) => '<button type="button" class="chip-btn" data-i="' + i + '">' + t.k + '</button>').join('') + '</div></div>' +
        '<div class="field"><label for="nTitle">Título</label><input id="nTitle" maxlength="60" placeholder="Retraso en la Ruta Norte"></div>' +
        '<div class="field"><label for="nText">Mensaje</label><textarea id="nText" rows="3" maxlength="200" placeholder="Retraso de 30 min por lluvias."></textarea></div>' +
        '<div class="field"><label for="nScope">Alcance</label><select id="nScope"><option value="">Aviso general (toda la ciudad)</option>' + st.routes.map((r) => '<option value="' + r.id + '">' + U.esc(r.name) + '</option>').join('') + '</select></div>' +
        '<fieldset class="field"><legend>Nivel</legend><div class="seg seg-radio">' + Object.keys(LEVELS).map((k) => '<label><input type="radio" name="nLevel" value="' + k + '"' + (k === 'info' ? ' checked' : '') + '><span class="lv-' + k + '">' + LEVELS[k] + '</span></label>').join('') + '</div></fieldset>' +
        '<div class="row end"><button class="btn btn-primary" type="submit">' + ui.icon('send') + 'Publicar aviso</button></div></form>' +
        '<section class="card" aria-labelledby="h-nl"><div class="card-h"><h3 id="h-nl">' + ui.icon('bell') + 'Avisos vigentes</h3><span class="muted small" id="nCount"></span></div><ul class="notice-list" id="noticeList"></ul></section>'
    );
    const $ = (s) => el.querySelector(s);
    $('#nTpl').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const t = TEMPLATES[+b.dataset.i];
      $('#nTitle').value = t.title;
      $('#nText').value = t.text;
      el.querySelector('input[name=nLevel][value=' + t.level + ']').checked = true;
    });
    $('#noticeForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('#nText').value.trim();
      const title = $('#nTitle').value.trim() || (text.length > 40 ? text.slice(0, 40) + '…' : text);
      if (!text) return ui.toast({ type: 'warning', title: 'Escribe el mensaje del aviso', msg: 'Por ejemplo: «Retraso de 30 min por lluvias».' });
      const n = { id: U.uid('n'), level: el.querySelector('input[name=nLevel]:checked').value, routeId: $('#nScope').value || null, title, text, createdAt: Date.now() };
      RV.store.update('notices', (s) => s.notices.unshift(n));
      e.target.reset();
      ui.toast({ title: 'Aviso publicado', msg: 'Ya aparece como banner para los ciudadanos.' });
    });
    const renderList = () => {
      const list = S().notices.slice().sort((a, b) => b.createdAt - a.createdAt);
      $('#nCount').textContent = list.length + (list.length === 1 ? ' aviso' : ' avisos');
      $('#noticeList').innerHTML = list.length
        ? list.map((n) => {
            const r = RV.store.route(n.routeId);
            return '<li class="nl-item lv-' + n.level + '"><span class="nl-bar"></span><div class="grow"><strong>' + U.esc(n.title) + '</strong><p>' + U.esc(n.text) + '</p><span class="nt-meta">' + LEVELS[n.level] + ' · ' +
              (r ? '<span class="swatch" style="--c:' + r.color + '"></span>' + U.esc(r.name) : 'General') + ' · ' + U.fmtRel(n.createdAt) + '</span></div>' +
              '<button class="icon-btn danger" data-del="' + n.id + '" title="Retirar aviso" aria-label="Retirar aviso">' + ui.icon('trash') + '</button></li>';
          }).join('')
        : '<li class="empty small">' + ui.icon('megaphone') + '<p>No hay avisos vigentes.</p></li>';
    };
    $('#noticeList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-del]');
      if (!b) return;
      RV.store.update('notices', (s) => {
        s.notices = s.notices.filter((n) => n.id !== b.dataset.del);
      });
      ui.toast({ type: 'info', title: 'Aviso retirado', msg: 'Ya no se muestra a los ciudadanos.' });
    });
    renderList();
    ctx.on(['notices', 'routes', '*'], renderList);
  }

  /* ================= Sugerencias ================= */
  const SUG_STATUS = { nueva: ['Nueva', 'warn'], leida: ['Leída', 'info'], respondida: ['Respondida', 'ok'] };
  const SUG_FILTERS = [['todas', 'Todas'], ['nueva', 'Nuevas'], ['leida', 'Leídas'], ['respondida', 'Respondidas']];
  let sugFilter = 'todas';
  function sugerencias(el, ctx) {
    let replying = null;
    el.insertAdjacentHTML(
      'beforeend',
      '<div class="seg" id="sugFilter" role="group" aria-label="Filtrar sugerencias"></div>' +
        '<section class="card" aria-labelledby="h-sug"><div class="card-h"><h3 id="h-sug">' + ui.icon('bulb') + 'Buzón de sugerencias</h3><span class="muted small" id="sugN"></span></div><ul class="notice-list sug-list" id="sugList"></ul></section>'
    );
    const $ = (s) => el.querySelector(s);
    const all = () => S().suggestions || [];
    const renderFilter = () => {
      $('#sugFilter').innerHTML = SUG_FILTERS.map(([k, l]) => {
        const n = k === 'todas' ? all().length : all().filter((x) => x.status === k).length;
        return '<button type="button" data-f="' + k + '" aria-pressed="' + (k === sugFilter) + '">' + l + ' <span class="mono">' + n + '</span></button>';
      }).join('');
    };
    const renderList = () => {
      renderFilter();
      const cats = RV.SUGGESTION_CATS;
      const list = all().filter((x) => sugFilter === 'todas' || x.status === sugFilter).sort((a, b) => b.createdAt - a.createdAt);
      $('#sugN').textContent = list.length + (list.length === 1 ? ' sugerencia' : ' sugerencias');
      $('#sugList').innerHTML = list.length
        ? list.map((x) => {
            const st = SUG_STATUS[x.status] || SUG_STATUS.nueva;
            return '<li class="sug-item st-' + x.status + '"><div class="sug-top">' + ui.avatar({ name: x.authorName, color: '#24415E' }, 34) +
              '<div class="grow"><strong>' + U.esc(x.authorName) + '</strong><span class="nt-meta">' + U.esc(x.authorEmail || '') + ' · ' + U.esc(cats[x.category] || 'Otro tema') + ' · ' + U.fmtRel(x.createdAt) + '</span></div>' + ui.pill(st[0], st[1]) + '</div>' +
              '<p class="sug-text">' + U.esc(x.text) + '</p>' +
              (x.reply && replying !== x.id ? '<div class="sug-reply"><span class="sug-reply-h">' + ui.icon('megaphone') + 'Tu respuesta' + (x.repliedAt ? ' · ' + U.fmtRel(x.repliedAt) : '') + '</span><p>' + U.esc(x.reply) + '</p></div>' : '') +
              (replying === x.id
                ? '<form class="sug-reply-form" data-id="' + x.id + '" novalidate><label class="sr-only" for="rp_' + x.id + '">Respuesta para ' + U.esc(x.authorName) + '</label><textarea id="rp_' + x.id + '" rows="3" maxlength="400" placeholder="Gracias por tu sugerencia…" data-autofocus>' + U.esc(x.reply || '') + '</textarea>' +
                  '<div class="row end gap"><button type="button" class="btn btn-sm btn-ghost" data-act="cancel">Cancelar</button><button type="submit" class="btn btn-sm btn-primary">' + ui.icon('send') + 'Enviar respuesta</button></div></form>'
                : '<div class="row gap wrap sug-actions">' +
                  (x.status === 'nueva' ? '<button class="btn btn-sm btn-ghost" data-act="read" data-id="' + x.id + '">' + ui.icon('check') + 'Marcar como leída</button>' : '') +
                  '<button class="btn btn-sm btn-ghost" data-act="reply" data-id="' + x.id + '">' + ui.icon(x.reply ? 'edit' : 'chat') + (x.reply ? 'Editar respuesta' : 'Responder') + '</button>' +
                  '<button class="icon-btn danger" data-act="del" data-id="' + x.id + '" title="Eliminar sugerencia" aria-label="Eliminar sugerencia">' + ui.icon('trash') + '</button></div>') +
              '</li>';
          }).join('')
        : '<li class="empty small">' + ui.icon('bulb') + '<p>' + (sugFilter === 'todas' ? 'Aún no llegan sugerencias de la ciudadanía.' : 'No hay sugerencias en este estado.') + '</p></li>';
      const ta = replying && $('#rp_' + replying);
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    };
    $('#sugFilter').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]');
      if (!b) return;
      sugFilter = b.dataset.f;
      renderList();
    });
    $('#sugList').addEventListener('click', async (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const id = b.dataset.id;
      if (b.dataset.act === 'cancel') {
        replying = null;
        return renderList();
      }
      if (b.dataset.act === 'reply') {
        replying = id;
        return renderList();
      }
      if (b.dataset.act === 'read') {
        RV.store.update('suggestions', (s) => {
          const x = s.suggestions.find((y) => y.id === id);
          if (x && x.status === 'nueva') x.status = 'leida';
        });
        return;
      }
      if (b.dataset.act === 'del') {
        const ok = await ui.confirm({ title: 'Eliminar sugerencia', msg: '¿Eliminar esta sugerencia? El ciudadano ya no la verá en su lista.', ok: 'Eliminar', danger: true });
        if (!ok) return;
        RV.store.update('suggestions', (s) => {
          s.suggestions = s.suggestions.filter((y) => y.id !== id);
        });
        ui.toast({ type: 'info', title: 'Sugerencia eliminada' });
      }
    });
    $('#sugList').addEventListener('submit', (e) => {
      const f = e.target.closest('.sug-reply-form');
      if (!f) return;
      e.preventDefault();
      const text = f.querySelector('textarea').value.trim();
      if (!text) return ui.toast({ type: 'warning', title: 'Escribe tu respuesta', msg: 'El ciudadano la verá en su sección Sugerencias.' });
      replying = null;
      RV.store.update('suggestions', (s) => {
        const x = s.suggestions.find((y) => y.id === f.dataset.id);
        if (!x) return;
        x.reply = text;
        x.repliedAt = Date.now();
        x.status = 'respondida';
        x.seenByAuthor = false;
      });
      ui.toast({ title: 'Respuesta enviada', msg: 'El ciudadano la verá en su sección Sugerencias.' });
    });
    renderList();
    ctx.on(['suggestions', '*'], () => {
      if (!replying) renderList();
    });
  }

  function usuarios(el, ctx) {
    el.insertAdjacentHTML('beforeend', '<button class="btn btn-primary" id="createUser">Crear cuenta</button><div class="stack" id="userList"></div>');
    const list = el.querySelector('#userList');
    const render = () => {
      list.innerHTML = RV.auth.users.filter((u) => ['ciudadano', 'operador'].includes(u.role)).map((u) =>
        '<article class="card" data-account="' + U.esc(u.id) + '"><h3>' + U.esc(u.name) + '</h3><p>' +
        (u.role === 'operador' ? 'Operador' : 'Ciudadano') + ' · ' + U.esc(u.email) + '</p>' +
        '<div class="row gap"><button class="btn btn-ghost" data-action="edit">Editar</button>' +
        '<button class="btn btn-danger" data-action="delete">Eliminar</button></div></article>'
      ).join('') || '<p>Aún no hay ciudadanos ni operadores registrados.</p>';
    };
    function editor(user) {
      const modal = ui.modal({ title: user ? 'Editar cuenta' : 'Crear cuenta', body:
        '<form class="stack"><label class="field">Nombre completo<input name="name" required maxlength="80" data-autofocus></label>' +
        '<label class="field">Correo electrónico<input name="email" type="email" required></label>' +
        '<label class="field">Tipo de cuenta<select name="role"><option value="ciudadano">Ciudadano</option><option value="operador">Operador</option></select></label>' +
        '<label class="field">' + (user ? 'Nueva contraseña (opcional)' : 'Contraseña') +
        '<input name="password" type="password" minlength="6" autocomplete="new-password"' + (user ? '' : ' required') + '></label>' +
        '<p role="alert"></p><button class="btn btn-primary">Guardar cuenta</button></form>' });
      const form = modal.body.querySelector('form');
      if (user) for (const key of ['name', 'email', 'role']) form.elements[key].value = user[key];
      form.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        const result = RV.auth.manageAccount(user ? 'edit' : 'create', user && user.id, data);
        if (result.error) { form.querySelector('[role="alert"]').textContent = result.error; return; }
        modal.close();
        render();
        ui.toast({title: 'Cuenta guardada'});
      });
    }
    el.querySelector('#createUser').addEventListener('click', () => editor(null));
    list.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-action]');
      if (!button) return;
      const user = RV.auth.users.find((u) => u.id === button.closest('[data-account]').dataset.account);
      if (!user) return render();
      if (button.dataset.action === 'edit') return editor(user);
      const ok = await ui.confirm({ title: 'Eliminar cuenta', msg: '¿Eliminar la cuenta de ' + user.name + ' (' + user.email + ')?' +
        (user.role === 'operador' ? ' Sus camiones quedarán disponibles para otro operador.' : ''), ok: 'Eliminar', danger: true });
      if (!ok) return;
      const result = RV.auth.manageAccount('delete', user.id);
      ui.toast({title: result.error || 'Cuenta eliminada'});
      render();
    });
    window.addEventListener('rv-accounts-changed', render);
    ctx.onLeave(() => window.removeEventListener('rv-accounts-changed', render));
    render();
  }

  const tabsHtml = (section) =>
    NAV.map((x) => {
      const badge = x.badge ? x.badge() : 0;
      return '<button role="tab" aria-selected="' + (x.id === section) + '" data-tab="' + x.id + '">' + ui.icon(x.icon) + '<span>' + x.label + '</span>' + (badge ? '<b class="badge" aria-label="' + badge + ' nuevas">' + badge + '</b>' : '') + '</button>';
    }).join('');

  V.administrador = {
    label: 'Administrador',
    nav: NAV,
    render(section, el, ctx) {
      const n = NAV.find((x) => x.id === section);
      el.innerHTML =
        V.head('Panel de administración', n.title, n.sub) +
        '<div class="kpis kpis-4" id="admKpis">' + kpisHtml() + '</div>' +
        '<nav class="tabs" role="tablist" aria-label="Secciones de administración">' + tabsHtml(section) + '</nav>';
      el.querySelector('.tabs').addEventListener('click', (e) => {
        const b = e.target.closest('[data-tab]');
        if (b && b.dataset.tab !== section) ctx.go(b.dataset.tab);
      });
      ctx.on(['routes', 'trucks', 'containers', 'notices', 'suggestions', '*'], () => {
        const k = el.querySelector('#admKpis');
        if (k) k.innerHTML = kpisHtml();
        const t = el.querySelector('.tabs');
        if (t) t.innerHTML = tabsHtml(section);
      });
      if (lastNew === null) lastNew = newSuggestions();
      ({ rutas, usuarios, camiones, contenedores, avisos, sugerencias })[section](el, ctx);
    }
  };
})();
