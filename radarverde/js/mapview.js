/* RadarVerde · capas del mapa (rutas, contenedores, camiones, domicilio, recicladores)
   y modos de interacción (fijar casa, añadir contenedor, trazar ruta). */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;

  const DEPOT = [11.2279, -74.2032]; // base operativa (esquemática)
  const VISIBILITY_KEY = 'radarverde.map.visibility';

  const mv = (RV.mapview = {
    map: null,
    role: 'ciudadano',
    filters: { routes: true, organico: true, reciclable: true, ordinario: true, trucks: true, recyclers: true },
    hiddenRoutes: {},
    routeLines: {},
    containerMarkers: {},
    truckMarkers: {},
    recyclerMarkers: {},
    homeMarker: null,
    homeCircle: null,
    mode: null,
    openPopup: null,
    actingRecycler: null
  });

  /* Preferencias locales independientes de los datos y la versión de la demo. */
  mv.loadVisibility = function () {
    try {
      const saved = JSON.parse(U.lsGet(VISIBILITY_KEY));
      if (!saved || typeof saved !== 'object') return;
      Object.keys(mv.filters).forEach((key) => {
        if (saved.filters && typeof saved.filters[key] === 'boolean') {
          mv.filters[key] = saved.filters[key];
        }
      });
      mv.hiddenRoutes = {};
      if (saved.hiddenRoutes && typeof saved.hiddenRoutes === 'object' && !Array.isArray(saved.hiddenRoutes)) {
        Object.keys(saved.hiddenRoutes).forEach((id) => {
          if (saved.hiddenRoutes[id] === true) {
            Object.defineProperty(mv.hiddenRoutes, id, { value: true, enumerable: true, configurable: true, writable: true });
          }
        });
      }
    } catch (e) {
      // Un valor inválido no impide abrir el mapa con sus capas por defecto.
    }
  };

  mv.saveVisibility = function () {
    return U.lsSet(VISIBILITY_KEY, JSON.stringify({ filters: mv.filters, hiddenRoutes: mv.hiddenRoutes }));
  };

  /* ---------------- Iconos de marcadores ---------------- */
  const binIcon = (c, extraCls = '') => {
    const t = RV.CONTAINER_TYPES[c.type] || RV.CONTAINER_TYPES.ordinario;
    const badge = c.status === 'lleno' ? '<b class="mk-badge">!</b>' : c.status === 'mantenimiento' ? '<b class="mk-badge wrench">×</b>' : '';
    return L.divIcon({
      className: 'mk-wrap ' + extraCls,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      popupAnchor: [0, -16],
      html: '<div class="mk-bin s-' + c.status + '" style="--c:' + t.color + '">' + ui.icon('bin') + badge + '</div>'
    });
  };
  const truckIcon = (t, color, moving) =>
    L.divIcon({
      className: 'mk-wrap',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
      popupAnchor: [0, -18],
      html:
        '<div class="mk-truck' + (moving ? ' moving' : '') + '" style="--c:' + color + '"><span class="halo"></span><span class="body">' +
        ui.icon('truck') + '</span><span class="plate">' + U.esc(t.plate) + '</span></div>'
    });
  const homeIcon = () =>
    L.divIcon({
      className: 'mk-wrap',
      iconSize: [38, 46],
      iconAnchor: [19, 44],
      popupAnchor: [0, -40],
      html: '<div class="mk-home"><svg viewBox="0 0 38 46" aria-hidden="true"><path d="M19 45s15-14.2 15-26A15 15 0 0 0 4 19c0 11.8 15 26 15 26z"/></svg>' + ui.icon('home') + '</div>'
    });
  const personIcon = (p, cls = '') =>
    L.divIcon({
      className: 'mk-wrap',
      iconSize: [36, 36],
      iconAnchor: [18, 18],
      popupAnchor: [0, -16],
      html: '<div class="mk-person ' + cls + ' st-' + (p.status || '') + '" style="--av:' + (p.color || '#0B8F6A') + '">' + U.esc(U.initials(p.name)) + '<i>' + ui.icon('recycle') + '</i></div>'
    });
  const requestIcon = (conv, status) =>
    L.divIcon({
      className: 'mk-wrap',
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
      html: '<div class="mk-req rq-' + (status || 'none') + '">' + U.esc(U.initials(conv.citizenName)) + '</div>'
    });

  /* ---------------- Inicialización ---------------- */
  mv.init = function () {
    mv.loadVisibility();
    const map = (mv.map = L.map('map', {
      zoomControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
      minZoom: 12.5,
      maxZoom: 18.5,
      maxBounds: L.latLngBounds(RV.geo.bounds).pad(0.25),
      maxBoundsViscosity: 0.7
    }));
    L.control.zoom({ position: 'bottomright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomright', maxWidth: 110 }).addTo(map);
    RV.basemap.init(map);

    map.createPane('fencePane').style.zIndex = 390;
    const ap = map.createPane('arrowPane');
    ap.style.zIndex = 420;
    ap.style.pointerEvents = 'none';
    map.createPane('truckPane').style.zIndex = 640;

    mv.g = {
      routes: L.layerGroup().addTo(map),
      arrows: L.layerGroup().addTo(map),
      containers: L.layerGroup().addTo(map),
      people: L.layerGroup().addTo(map),
      home: L.layerGroup().addTo(map),
      trucks: L.layerGroup().addTo(map),
      draw: L.layerGroup().addTo(map)
    };
    mv.fitAll(false);

    map.on('click', (e) => {
      if (mv.mode && mv.mode.onClick) mv.mode.onClick([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]);
    });
    map.on('popupopen', (e) => {
      mv.openPopup = e.popup._rvKey || null;
    });
    map.on('popupclose', (e) => {
      if (mv.openPopup === e.popup._rvKey) mv.openPopup = null;
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && mv.mode) mv.cancelMode();
    });

    /* Acciones dentro de popups */
    map.getContainer().addEventListener('click', (e) => {
      const b = e.target.closest('[data-pop]');
      if (!b) return;
      e.preventDefault();
      mv.popAction(b.dataset.pop, b.dataset.id, b.dataset.v);
    });

    RV.store.on(['routes', '*'], () => {
      mv.renderRoutes();
      mv.syncTrucks();
    });
    RV.store.on(['trucks', 'sim'], () => mv.syncTrucks());
    RV.store.on(['containers', '*'], () => mv.renderContainers());
    RV.store.on(['citizen', '*'], () => mv.renderHome());
    RV.store.on(['recyclers', 'chat', '*'], () => mv.renderPeople());
    if (window.innerWidth < 860) U.$('#mapLegend').classList.add('collapsed');
    mv.renderAll();
    mv.renderLegend();
    mv.renderTools();
    RV.basemap.onTilesReady = () => mv.renderTools();
  };

  mv.renderAll = function () {
    mv.renderRoutes();
    mv.renderContainers();
    mv.renderHome();
    mv.renderPeople();
    mv.syncTrucks();
  };

  mv.applyRole = function (role) {
    if (mv.mode) mv.cancelMode();
    mv.role = role;
    mv.map.closePopup();
    mv.renderAll();
    mv.renderLegend();
    mv.renderTools();
    setTimeout(() => mv.map.invalidateSize(), 60);
  };

  /* ---------------- Rutas ---------------- */
  const routePopup = (r) => {
    const trucks = RV.store.trucksOfRoute(r.id);
    const len = U.prepPath(r.path).total;
    const next = U.nextPass(r);
    return (
      '<div class="pop"><div class="pop-head"><span class="swatch" style="--c:' + r.color + '"></span><strong>' + U.esc(r.name) + '</strong></div>' +
      '<dl class="pop-dl"><dt>Días</dt><dd>' + U.fmtDays(r.days) + '</dd><dt>Horario</dt><dd>' + r.start + '–' + r.end + '</dd>' +
      '<dt>Próximo paso</dt><dd>' + (next ? U.esc(next.label) : 'Sin programación') + '</dd>' +
      '<dt>Camión</dt><dd>' + (trucks.length ? trucks.map((t) => '<span class="mono">' + U.esc(t.plate) + '</span>').join(', ') : 'Sin asignar') + '</dd>' +
      '<dt>Recorrido</dt><dd>' + U.fmtDist(len) + '</dd></dl>' +
      (mv.role === 'administrador' ? '<button class="btn btn-sm btn-ghost" data-pop="edit-route" data-id="' + r.id + '">' + ui.icon('edit') + 'Editar ruta</button>' : '') +
      '</div>'
    );
  };

  mv.renderRoutes = function () {
    const g = mv.g.routes, ga = mv.g.arrows;
    g.clearLayers();
    ga.clearLayers();
    mv.routeLines = {};
    if (!mv.filters.routes) return;
    const dim = mv.role === 'reciclador';
    S().routes.forEach((r) => {
      if (!r.path || r.path.length < 2) return;
      if (mv.editingRouteId === r.id) return;
      if (mv.hiddenRoutes[r.id]) return;
      L.polyline(r.path, { color: '#ffffff', weight: 10, opacity: dim ? 0.6 : 0.95, lineJoin: 'round', lineCap: 'round', interactive: false, className: 'rt-case' }).addTo(g);
      const line = L.polyline(r.path, { color: r.color, weight: 5.5, opacity: dim ? 0.5 : 1, lineJoin: 'round', lineCap: 'round', className: 'rt-line' }).addTo(g);
      line.bindPopup(() => routePopup(r), { className: 'rv-popup', maxWidth: 290 });
      line.getPopup()._rvKey = 'route:' + r.id;
      line.on('mouseover', () => line.setStyle({ weight: 8 }));
      line.on('mouseout', () => line.setStyle({ weight: 5.5 }));
      mv.routeLines[r.id] = line;
      const prep = U.prepPath(r.path);
      for (let d = 160; d < prep.total - 60; d += 360) {
        const pt = U.pointAt(prep, d);
        L.marker(pt.ll, {
          pane: 'arrowPane',
          interactive: false,
          keyboard: false,
          icon: L.divIcon({
            className: 'rt-arrow',
            iconSize: [12, 12],
            iconAnchor: [6, 6],
            html: '<svg viewBox="0 0 12 12" style="transform:rotate(' + pt.bearing.toFixed(0) + 'deg)"><path d="M3 8 6 4l3 4"/></svg>'
          })
        }).addTo(ga);
      }
    });
  };

  mv.openRoute = function (id) {
    const r = RV.store.route(id);
    const line = mv.routeLines[id];
    if (!r) return;
    mv.map.flyToBounds(L.latLngBounds(r.path), { padding: [60, 60], duration: 0.8, maxZoom: 16 });
    if (line) {
      const prep = U.prepPath(r.path);
      setTimeout(() => line.openPopup(U.pointAt(prep, prep.total * 0.25).ll), 850);
    }
  };

  /* ---------------- Contenedores ---------------- */
  const containerPopup = (c) => {
    const t = RV.CONTAINER_TYPES[c.type];
    const st = RV.CONTAINER_STATUS[c.status];
    let html =
      '<div class="pop"><div class="pop-head"><span class="swatch sq" style="--c:' + t.color + '"></span><strong>Contenedor de ' + t.label.toLowerCase() + '</strong></div>' +
      '<p class="pop-ref">' + ui.icon('pin') + U.esc(c.ref) + '</p>' +
      '<dl class="pop-dl"><dt>Estado</dt><dd>' + ui.pill(st.label, st.tone) + '</dd><dt>Capacidad</dt><dd>' + c.capacity.toLocaleString('es-CO') + ' L</dd>' +
      '<dt>Último vaciado</dt><dd>' + U.fmtRel(c.emptiedAt) + '</dd></dl>';
    if (mv.role === 'administrador') {
      html += '<div class="pop-actions">' + Object.keys(RV.CONTAINER_STATUS).map((k) =>
        '<button class="chip-btn' + (k === c.status ? ' on' : '') + '" data-pop="ct-status" data-id="' + c.id + '" data-v="' + k + '">' + RV.CONTAINER_STATUS[k].label + '</button>').join('') +
        '</div><button class="btn btn-sm btn-danger-ghost" data-pop="ct-delete" data-id="' + c.id + '">' + ui.icon('trash') + 'Eliminar contenedor</button>';
    }
    return html + '</div>';
  };

  mv.renderContainers = function () {
    const g = mv.g.containers;
    g.clearLayers();
    mv.containerMarkers = {};
    const admin = mv.role === 'administrador';
    S().containers.forEach((c) => {
      if (!mv.filters[c.type]) return;
      const m = L.marker(c.ll, { icon: binIcon(c), draggable: admin, riseOnHover: true, title: RV.CONTAINER_TYPES[c.type].short + ' · ' + c.ref }).addTo(g);
      m.bindPopup(() => containerPopup(c), { className: 'rv-popup', maxWidth: 300 });
      m.getPopup()._rvKey = 'ct:' + c.id;
      if (admin) {
        m.on('dragend', () => {
          const ll = m.getLatLng();
          RV.store.update('containers', (s) => {
            const cc = s.containers.find((x) => x.id === c.id);
            if (cc) cc.ll = [+ll.lat.toFixed(6), +ll.lng.toFixed(6)];
          });
          ui.toast({ title: 'Contenedor reubicado', msg: c.ref });
        });
      }
      mv.containerMarkers[c.id] = m;
    });
    if (mv.openPopup && mv.openPopup.startsWith('ct:')) {
      const m = mv.containerMarkers[mv.openPopup.slice(3)];
      if (m) setTimeout(() => m.openPopup(), 0);
    }
  };

  mv.openContainer = function (id) {
    const m = mv.containerMarkers[id];
    const c = S().containers.find((x) => x.id === id);
    if (!c) return;
    mv.map.flyTo(c.ll, Math.max(mv.map.getZoom(), 16), { duration: 0.7 });
    if (m) setTimeout(() => m.openPopup(), 750);
  };

  /* ---------------- Domicilio y geocerca ---------------- */
  mv.renderHome = function () {
    const g = mv.g.home;
    g.clearLayers();
    mv.homeMarker = mv.homeCircle = null;
    if (mv.role !== 'ciudadano') return;
    const c = S().citizen;
    if (!c.home) return;
    mv.homeCircle = L.circle(c.home.ll, { radius: c.radius, pane: 'fencePane', className: 'geofence', color: '#0B8F6A', weight: 2, fillColor: '#10B981', fillOpacity: 0.1, dashArray: '6 6', interactive: false }).addTo(g);
    const m = (mv.homeMarker = L.marker(c.home.ll, { icon: homeIcon(), draggable: true, zIndexOffset: 400, title: 'Mi casa (arrastra para moverla)' }).addTo(g));
    m.bindPopup(
      () => '<div class="pop"><div class="pop-head">' + ui.icon('home') + '<strong>Mi casa</strong></div><p class="pop-ref">' + U.esc(c.home.label) + '</p><dl class="pop-dl"><dt>Radio de alerta</dt><dd>' + U.fmtDist(S().citizen.radius) + '</dd></dl><p class="pop-hint">Arrastra el pin para ajustar la ubicación.</p></div>',
      { className: 'rv-popup', maxWidth: 260 }
    );
    m.on('drag', () => mv.homeCircle && mv.homeCircle.setLatLng(m.getLatLng()));
    m.on('dragend', () => {
      const ll = m.getLatLng();
      mv.setHome([+ll.lat.toFixed(6), +ll.lng.toFixed(6)]);
    });
    mv.setFenceHot(RV.sim && RV.sim.anyInside ? RV.sim.anyInside() : false);
  };

  mv.setHome = function (ll, label) {
    const lbl = label || RV.geo.describe(ll);
    RV.store.update('citizen', (s) => {
      s.citizen.home = { ll, label: lbl };
    });
    RV.sim && RV.sim.resetInside();
    ui.toast({ title: 'Domicilio registrado', msg: lbl });
  };

  mv.setRadius = function (r) {
    if (mv.homeCircle) mv.homeCircle.setRadius(r);
  };

  mv.setFenceHot = function (hot) {
    if (!mv.homeCircle) return;
    mv.homeCircle.setStyle(hot ? { color: '#D97706', fillColor: '#F59E0B', fillOpacity: 0.18, dashArray: null } : { color: '#0B8F6A', fillColor: '#10B981', fillOpacity: 0.1, dashArray: '6 6' });
    const el = mv.homeCircle.getElement && mv.homeCircle.getElement();
    if (el) el.classList.toggle('hot', !!hot);
  };

  mv.focusHome = function () {
    const c = S().citizen;
    if (c.home) mv.map.flyTo(c.home.ll, 16, { duration: 0.8 });
  };

  /* ---------------- Recicladores y solicitudes ---------------- */
  mv.renderPeople = function () {
    const g = mv.g.people;
    g.clearLayers();
    mv.recyclerMarkers = {};
    if (!mv.filters.recyclers) return;
    if (mv.role === 'ciudadano' || mv.role === 'administrador') {
      RV.store.publicRecyclers().forEach((r) => {
        const m = L.marker(r.ll, { icon: personIcon(r), title: r.name }).addTo(g);
        m.bindPopup(
          () =>
            '<div class="pop"><div class="pop-head">' + ui.avatar(r, 30) + '<div><strong>' + U.esc(r.name) + '</strong><small>' + U.esc(r.zone) + '</small></div></div>' +
            '<div class="chips">' + r.materials.map((x) => '<span class="chip">' + RV.matLabel(x) + '</span>').join('') + '</div>' +
            '<dl class="pop-dl"><dt>Estado</dt><dd>' + ui.pill(r.status === 'en_ruta' ? 'En ruta' : 'Disponible', r.status === 'en_ruta' ? 'info' : 'ok') + '</dd><dt>Horario</dt><dd>' + U.esc(r.schedule) + '</dd></dl>' +
            (mv.role === 'ciudadano' && r.id !== S().myRecyclerId ? '<button class="btn btn-sm btn-primary" data-pop="contact" data-id="' + r.id + '">' + ui.icon('chat') + 'Contactar</button>' : '') +
            '</div>',
          { className: 'rv-popup', maxWidth: 280 }
        );
        mv.recyclerMarkers[r.id] = m;
      });
    } else if (mv.role === 'reciclador') {
      const me = RV.store.recycler(mv.actingRecycler);
      if (!me) return;
      L.marker(me.ll, { icon: personIcon(me, 'me'), title: me.name + ' (tú)', zIndexOffset: 300 }).addTo(g);
      S().conversations.filter((c) => c.recyclerId === me.id && c.citizenLL).forEach((conv) => {
        const req = [...conv.messages].reverse().find((m) => m.kind === 'request');
        const st = req ? req.request.status : null;
        const m = L.marker(conv.citizenLL, { icon: requestIcon(conv, st), title: conv.citizenName }).addTo(g);
        m.bindPopup(
          () =>
            '<div class="pop"><div class="pop-head">' + ui.icon('user') + '<strong>' + U.esc(conv.citizenName) + '</strong></div><p class="pop-ref">' + U.esc(conv.citizenAddr || '') + '</p>' +
            (req ? '<dl class="pop-dl"><dt>Solicitud</dt><dd>' + reqLabel(st) + '</dd><dt>Materiales</dt><dd>' + req.request.materials.map(RV.matLabel).join(', ') + '</dd></dl>' : '') +
            '<button class="btn btn-sm btn-primary" data-pop="open-conv" data-id="' + conv.id + '">' + ui.icon('chat') + 'Abrir conversación</button></div>',
          { className: 'rv-popup', maxWidth: 280 }
        );
      });
    }
  };
  const reqLabel = (st) => ({ pendiente: 'Pendiente', aceptada: 'Aceptada', completada: 'Completada' }[st] || '—');
  mv.focusLL = (ll, z = 16) => mv.map.flyTo(ll, z, { duration: 0.7 });
  mv.openRecycler = function (id) {
    const r = RV.store.recycler(id);
    if (!r) return;
    mv.map.flyTo(r.ll, 16, { duration: 0.7 });
    const m = mv.recyclerMarkers[id];
    if (m) setTimeout(() => m.openPopup(), 750);
  };

  /* ---------------- Camiones ---------------- */
  const truckPopup = (t) => {
    const r = RV.store.route(t.routeId);
    const st = RV.TRUCK_STATUS[t.status];
    const prog = RV.sim ? RV.sim.progress(t.id) : null;
    return (
      '<div class="pop"><div class="pop-head">' + ui.icon('truck') + '<strong class="mono">' + U.esc(t.plate) + '</strong>' + ui.pill(st.label, st.tone) + '</div>' +
      '<dl class="pop-dl"><dt>Ruta</dt><dd>' + (r ? '<span class="swatch" style="--c:' + r.color + '"></span>' + U.esc(r.name) : 'Sin ruta') + '</dd>' +
      '<dt>Conductor</dt><dd>' + U.esc(t.driver) + '</dd><dt>Vehículo</dt><dd>' + U.esc(t.model) + ' · ' + t.capacity + ' m³</dd>' +
      (prog != null ? '<dt>Avance</dt><dd>' + Math.round(prog * 100) + ' % del recorrido</dd>' : '') + '</dl>' +
      (mv.role === 'administrador' && t.status === 'en_ruta' ? '<button class="btn btn-sm btn-ghost" data-pop="truck-toggle" data-id="' + t.id + '">' + ui.icon(t.active ? 'pause' : 'play') + (t.active ? 'Pausar recorrido' : 'Reanudar recorrido') + '</button>' : '') +
      '</div>'
    );
  };

  mv.syncTrucks = function () {
    const g = mv.g.trucks;
    g.clearLayers();
    mv.truckMarkers = {};
    if (!mv.filters.trucks) return;
    const showIdle = mv.role === 'administrador';
    let idleIdx = 0;
    S().trucks.forEach((t) => {
      const r = RV.store.route(t.routeId);
      const onRoute = t.status === 'en_ruta' && r && r.path.length > 1;
      if (!onRoute && !showIdle) return;
      const color = onRoute ? r.color : '#64748B';
      let ll;
      if (onRoute) ll = RV.sim.position(t).ll;
      else {
        ll = [DEPOT[0] + (idleIdx % 2) * 0.00022, DEPOT[1] + idleIdx * 0.00028];
        idleIdx++;
      }
      const moving = onRoute && RV.sim.isMoving(t);
      const m = L.marker(ll, { icon: truckIcon(t, color, moving), pane: 'truckPane', zIndexOffset: 1000, title: t.plate, keyboard: true }).addTo(g);
      m.bindPopup(() => truckPopup(t), { className: 'rv-popup', maxWidth: 300 });
      m.getPopup()._rvKey = 'tr:' + t.id;
      m._rvMoving = moving;
      m._rvColor = color;
      mv.truckMarkers[t.id] = m;
    });
    if (mv.openPopup && mv.openPopup.startsWith('tr:')) {
      const m = mv.truckMarkers[mv.openPopup.slice(3)];
      if (m) setTimeout(() => m.openPopup(), 0);
    }
  };

  mv.moveTruck = function (id, ll) {
    const m = mv.truckMarkers[id];
    if (m) m.setLatLng(ll);
  };
  mv.focusTruck = function (id) {
    const m = mv.truckMarkers[id];
    if (!m) return;
    mv.map.flyTo(m.getLatLng(), Math.max(mv.map.getZoom(), 15.5), { duration: 0.7 });
    setTimeout(() => m.openPopup(), 750);
  };

  /* ---------------- Encuadres ---------------- */
  mv.fitAll = function (animate = true) {
    const pts = [];
    S().routes.forEach((r) => r.path.forEach((p) => pts.push(p)));
    S().containers.forEach((c) => pts.push(c.ll));
    if (!pts.length) pts.push([11.236, -74.205]);
    const b = L.latLngBounds(U.boundsOf(pts));
    // deja libre la esquina izquierda, donde viven la leyenda y los avisos
    const wide = mv.map.getSize().x > 760;
    const opts = wide ? { paddingTopLeft: [250, 30], paddingBottomRight: [70, 30] } : { padding: [24, 24] };
    if (animate) mv.map.flyToBounds(b, Object.assign({ duration: 0.8 }, opts));
    else mv.map.fitBounds(b, opts);
  };

  /* ---------------- Acciones en popups ---------------- */
  mv.popAction = function (act, id, v) {
    if (act === 'ct-status') {
      RV.store.update('containers', (s) => {
        const c = s.containers.find((x) => x.id === id);
        if (c) {
          c.status = v;
          if (v === 'disponible') c.emptiedAt = Date.now();
        }
      });
      ui.toast({ title: 'Estado actualizado', msg: RV.CONTAINER_STATUS[v].label });
    } else if (act === 'ct-delete') {
      mv.map.closePopup();
      RV.admin && RV.admin.deleteContainer(id);
    } else if (act === 'contact') {
      mv.map.closePopup();
      RV.chat.openForCitizen(id);
    } else if (act === 'open-conv') {
      mv.map.closePopup();
      RV.app.go('reciclador', 'bandeja', { conv: id });
    } else if (act === 'edit-route') {
      mv.map.closePopup();
      RV.app.go('administrador', 'rutas', { edit: id });
    } else if (act === 'truck-toggle') {
      RV.store.update('trucks', (s) => {
        const t = s.trucks.find((x) => x.id === id);
        if (t) t.active = !t.active;
      });
    }
  };

  /* ---------------- Modos de interacción ---------------- */
  mv.setMode = function (name, opts) {
    if (mv.mode) mv.cancelMode(true);
    mv.mode = Object.assign({ name }, opts);
    const c = mv.map.getContainer();
    c.classList.add('mode-active', 'mode-' + name);
    mv.map.closePopup();
    const hint = U.$('#mapHint');
    hint.innerHTML = '<span class="mh-ic">' + ui.icon(opts.icon || 'crosshair') + '</span><span class="mh-text">' + U.esc(opts.hint) + '</span><button class="btn btn-sm btn-ghost-inv" id="mapHintCancel">Cancelar <kbd>Esc</kbd></button>';
    hint.hidden = false;
    U.$('#mapHintCancel').addEventListener('click', () => mv.cancelMode());
  };
  mv.clearMode = function () {
    if (!mv.mode) return;
    const c = mv.map.getContainer();
    c.classList.remove('mode-active', 'mode-' + mv.mode.name);
    mv.mode = null;
    U.$('#mapHint').hidden = true;
  };
  mv.cancelMode = function (silent) {
    const m = mv.mode;
    mv.clearMode();
    if (m && m.onCancel && !silent) m.onCancel();
  };

    /* Trazado de rutas: clic añade punto, arrastre mueve vértice, clic derecho lo quita */
  mv.startDraw = function ({ color, initial, line, closed, onChange, onStatus, onCancel }) {
    const ctrl = { points: (initial || []).map((p) => p.slice()), color, closed: !!closed, line: null, lineKey: '', status: 'idle' };
    const map = mv.map;
    map.doubleClickZoom.disable();
    let lines = [];
    let timer = 0;
    let seq = 0;
    const isClosed = () => ctrl.closed && ctrl.points.length > 2;
    const keyNow = () => (RV.snap ? RV.snap.key(ctrl.points, isClosed()) : '');
    const straight = () => (isClosed() ? ctrl.points.concat([ctrl.points[0]]) : ctrl.points);
    const snapped = () => !!ctrl.line && ctrl.lineKey === keyNow();
    const shown = () => (snapped() ? ctrl.line : straight());
    const setStatus = (s) => {
      ctrl.status = s;
      onStatus && onStatus(s);
    };
    /* Línea del trazado: punteada mientras es recta, continua cuando ya sigue las calles */
    const drawLines = () => {
      lines.forEach((l) => mv.g.draw.removeLayer(l));
      lines = [];
      const pts = shown();
      if (pts.length > 1) {
        const solid = snapped();
        lines.push(L.polyline(pts, { color: '#ffffff', weight: 9, opacity: 0.9, interactive: false }).addTo(mv.g.draw));
        lines.push(L.polyline(pts, { color: ctrl.color, weight: 5, dashArray: solid ? null : '10 8', interactive: false }).addTo(mv.g.draw));
      }
    };
    /* Pide a OSRM la ruta pegada a las calles, esperando un momento a que termines de mover puntos */
    const scheduleSnap = () => {
      clearTimeout(timer);
      seq++;
      if (!RV.snap || ctrl.points.length < 2) {
        ctrl.line = null;
        setStatus('idle');
        drawLines();
        return;
      }
      if (!snapped()) setStatus('busy');
      const mine = seq;
      timer = setTimeout(async () => {
        const k = keyNow();
        const geo = await RV.snap.route(ctrl.points, isClosed());
        if (mine !== seq) return; // hubo un cambio mientras llegaba la respuesta
        ctrl.line = geo;
        ctrl.lineKey = geo ? k : '';
        setStatus(geo ? 'ok' : 'fail');
        drawLines();
      }, 600);
    };
    const redraw = () => {
      mv.g.draw.clearLayers();
      lines = [];
      drawLines();
      ctrl.points.forEach((p, i) => {
        const vm = L.marker(p, {
          draggable: true,
          zIndexOffset: 2000,
          icon: L.divIcon({ className: 'vtx' + (i === 0 ? ' first' : ''), iconSize: [18, 18], iconAnchor: [9, 9], html: '<span style="--c:' + ctrl.color + '">' + (i + 1) + '</span>' })
        }).addTo(mv.g.draw);
        vm.on('drag', () => {
          const ll = vm.getLatLng();
          ctrl.points[i] = [+ll.lat.toFixed(6), +ll.lng.toFixed(6)];
          lines.forEach((l) => l.setLatLngs(straight()));
          onChange && onChange(ctrl.points);
        });
        vm.on('dragend', () => {
          redraw();
          scheduleSnap();
        });
        vm.on('contextmenu', (e) => {
          L.DomEvent.preventDefault(e.originalEvent || e);
          ctrl.points.splice(i, 1);
          redraw();
          onChange && onChange(ctrl.points);
          scheduleSnap();
        });
      });
    };
    ctrl.redraw = redraw;
    ctrl.undo = () => {
      ctrl.points.pop();
      redraw();
      onChange && onChange(ctrl.points);
      scheduleSnap();
    };
    ctrl.clear = () => {
      ctrl.points = [];
      redraw();
      onChange && onChange(ctrl.points);
      scheduleSnap();
    };
    ctrl.setColor = (c) => {
      ctrl.color = c;
      redraw();
    };
    ctrl.setClosed = (v) => {
      ctrl.closed = !!v;
      redraw();
      onChange && onChange(ctrl.points);
      scheduleSnap();
    };
    /* Longitud de lo que se ve en el mapa (ya pegado a las calles, o recto mientras tanto) */
    ctrl.length = () => {
      const pts = shown();
      return pts.length > 1 ? U.prepPath(pts).total : 0;
    };
    /* Trazado final para guardar: pegado a las calles si se pudo, o recto si no */
    ctrl.finalPath = async () => {
      clearTimeout(timer);
      seq++;
      if (ctrl.points.length < 2 || !RV.snap) return straight().map((p) => p.slice());
      if (!snapped()) {
        const k = keyNow();
        const geo = await RV.snap.route(ctrl.points, isClosed());
        ctrl.line = geo;
        ctrl.lineKey = geo ? k : '';
        setStatus(geo ? 'ok' : 'fail');
        drawLines();
      }
      return (snapped() ? ctrl.line : straight()).map((p) => p.slice());
    };
    ctrl.stop = () => {
      clearTimeout(timer);
      seq++;
      mv.g.draw.clearLayers();
      mv.clearMode();
      map.doubleClickZoom.enable();
    };
    mv.setMode('draw-route', {
      icon: 'route',
      hint: 'Haz clic en el mapa para añadir puntos en orden: la ruta se ajusta sola a las calles. Arrastra un punto para moverlo; clic derecho para quitarlo.',
      onClick: (ll) => {
        ctrl.points.push(ll);
        redraw();
        onChange && onChange(ctrl.points);
        scheduleSnap();
      },
      onCancel: () => {
        clearTimeout(timer);
        seq++;
        mv.g.draw.clearLayers();
        map.doubleClickZoom.enable();
        onCancel && onCancel();
      }
    });
    if (line && line.length > 1) {
      ctrl.line = line.map((p) => p.slice());
      ctrl.lineKey = keyNow();
      ctrl.status = 'ok';
    }
    redraw();
    if (ctrl.points.length > 1 && !snapped()) scheduleSnap();
    return ctrl;
  };

  /* Marcador temporal (p. ej. contenedor nuevo) */
  mv.showDraft = function (c, onMove) {
    mv.g.draw.clearLayers();
    if (!c) return;
    const m = L.marker(c.ll, { icon: binIcon(c, 'draft'), draggable: true, zIndexOffset: 2000 }).addTo(mv.g.draw);
    m.on('dragend', () => {
      const ll = m.getLatLng();
      onMove && onMove([+ll.lat.toFixed(6), +ll.lng.toFixed(6)]);
    });
  };
  mv.clearDraft = () => mv.g.draw.clearLayers();

  /* ---------------- Leyenda y herramientas ---------------- */
  mv.renderLegend = function () {
    const el = U.$('#mapLegend');
    const f = mv.filters;
    const routes = S().routes;
    const types = Object.keys(RV.CONTAINER_TYPES);
    const collapsed = el.classList.contains('collapsed');
    const box = (attr, on, inner, cls) => '<label class="lg-row ' + (cls || '') + '"><input type="checkbox" ' + attr + (on ? ' checked' : '') + '>' + inner + '</label>';
    const routesOn = f.routes && routes.some((r) => !mv.hiddenRoutes[r.id]);
    const binsOn = types.filter((k) => f[k]).length;
    el.innerHTML =
      '<button class="lg-toggle" aria-expanded="' + !collapsed + '">' + ui.icon('layers') + '<span>Leyenda y capas</span></button><div class="lg-body">' +
      '<div class="lg-quick"><button type="button" data-all="1">Mostrar todo</button><button type="button" data-all="0">Ocultar todo</button></div>' +
      '<div class="lg-group">' +
      box('data-g="routes"', routesOn, '<span class="lg-k">Rutas</span>', 'lg-head') +
      routes.map((r) => box('data-route="' + r.id + '"', f.routes && !mv.hiddenRoutes[r.id], '<i class="lg-line" style="--c:' + r.color + '"></i><span class="lg-k">' + U.esc(r.name.split('·')[0].trim()) + '</span>', 'lg-item')).join('') +
      '</div><div class="lg-group">' +
      box('data-g="bins"', binsOn > 0, '<span class="lg-k">Contenedores</span>', 'lg-head') +
      types.map((k) => box('data-f="' + k + '"', f[k], '<span class="lg-bin" style="--c:' + RV.CONTAINER_TYPES[k].color + '">' + ui.icon('bin') + '</span><span class="lg-k">' + RV.CONTAINER_TYPES[k].label + '</span>', 'lg-item')).join('') +
      '<div class="lg-status"><span><i class="st st-warn"></i>Casi lleno</span><span><i class="st st-danger"></i>Lleno</span><span><i class="st st-muted"></i>Mantenimiento</span></div>' +
      '</div><div class="lg-group">' +
      box('data-f="trucks"', f.trucks, '<span class="lg-truck">' + ui.icon('truck') + '</span><span class="lg-k">Camiones</span>', 'lg-head') +
      
      box('data-f="recyclers"', f.recyclers, '<span class="lg-person">' + ui.icon('recycle') + '</span><span class="lg-k">' + (mv.role === 'reciclador' ? 'Recicladores' : 'Usuarios') + '</span>', 'lg-head') +
      
      '</div></div>';
    const bins = el.querySelector('[data-g="bins"]');
    if (bins) bins.indeterminate = binsOn > 0 && binsOn < types.length;
    const rg = el.querySelector('[data-g="routes"]');
    const shown = routes.filter((r) => !mv.hiddenRoutes[r.id]).length;
    if (rg) rg.indeterminate = f.routes && shown > 0 && shown < routes.length;

    const apply = () => {
      mv.saveVisibility();
      mv.renderAll();
      mv.renderLegend();
    };
    el.querySelector('.lg-toggle').onclick = () => {
      el.classList.toggle('collapsed');
      el.querySelector('.lg-toggle').setAttribute('aria-expanded', String(!el.classList.contains('collapsed')));
    };
    el.querySelectorAll('[data-all]').forEach((b) =>
      b.addEventListener('click', () => {
        const on = b.dataset.all === '1';
        Object.keys(f).forEach((k) => (f[k] = on));
        mv.hiddenRoutes = {};
        apply();
      })
    );
    el.querySelectorAll('[data-f]').forEach((i) =>
      i.addEventListener('change', () => {
        f[i.dataset.f] = i.checked;
        apply();
      })
    );
    el.querySelectorAll('[data-route]').forEach((i) =>
      i.addEventListener('change', () => {
        if (i.checked && !f.routes) {
          f.routes = true;
          routes.forEach((r) => (mv.hiddenRoutes[r.id] = true));
        }
        if (i.checked) delete mv.hiddenRoutes[i.dataset.route];
        else mv.hiddenRoutes[i.dataset.route] = true;
        apply();
      })
    );
    el.querySelector('[data-g="routes"]').addEventListener('change', (e) => {
      f.routes = e.target.checked;
      mv.hiddenRoutes = {};
      apply();
    });
    el.querySelector('[data-g="bins"]').addEventListener('change', (e) => {
      types.forEach((k) => (f[k] = e.target.checked));
      apply();
    });
  };
  RV.store && RV.store.on && RV.store.on(['routes', '*'], () => mv.map && mv.renderLegend());

  mv.renderTools = function () {
    const el = U.$('#mapTools');
    const btns = [];
    if (mv.role === 'ciudadano') btns.push('<button class="map-btn" data-tool="home" title="Centrar en mi casa">' + ui.icon('home') + '<span>Mi casa</span></button>');
    btns.push('<button class="map-btn" data-tool="all" title="Ver toda la ciudad">' + ui.icon('expand') + '<span>Ver todo</span></button>');
    if (RV.basemap.tilesOk) btns.push('<button class="map-btn" data-tool="tiles" title="Alternar mapa base">' + ui.icon('layers') + '<span>' + (RV.basemap.showTiles ? 'Ver esquema' : 'Ver calles OSM') + '</span></button>');
    el.innerHTML = btns.join('');
    el.querySelectorAll('[data-tool]').forEach((b) =>
      b.addEventListener('click', () => {
        const t = b.dataset.tool;
        if (t === 'home') mv.focusHome();
        else if (t === 'all') mv.fitAll(true);
        else if (t === 'tiles') {
          RV.basemap.toggleTiles(mv.map);
          mv.renderTools();
        }
      })
    );
  };
})();
