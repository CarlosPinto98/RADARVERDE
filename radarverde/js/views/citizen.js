/* RadarVerde · Vista Ciudadano */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;
  const mv = () => RV.mapview;
  const V = (RV.views = RV.views || {});

  const head = (eyebrow, title, sub) =>
    '<header class="ph"><span class="eyebrow">' + eyebrow + '</span><h2>' + title + '</h2>' + (sub ? '<p>' + sub + '</p>' : '') + '</header>';
  V.head = head;

  /* ---------- Formulario compartido de perfil de reciclador ---------- */
  V.recFormHtml = (r, p) =>
    '<fieldset class="field"><legend>Materiales que recolectas</legend><div class="chip-checks">' +
    RV.MATERIALS.map((m) => '<label class="chip-check"><input type="checkbox" name="' + p + 'mat" value="' + m.id + '"' + (r.materials.includes(m.id) ? ' checked' : '') + '><span>' + m.label + '</span></label>').join('') +
    '</div></fieldset>' +
    '<div class="field"><label for="' + p + 'Zone">Zona o barrio de cobertura</label><select id="' + p + 'Zone">' +
    RV.geo.zonesList.map((z) => '<option' + (z === r.zone ? ' selected' : '') + '>' + z + '</option>').join('') + '</select></div>' +
    '<div class="field-row"><div class="field"><label for="' + p + 'Phone">Teléfono de contacto</label><input id="' + p + 'Phone" inputmode="tel" autocomplete="tel" value="' + U.esc(r.phone) + '" placeholder="300 123 4567"></div>' +
    '<div class="field"><label for="' + p + 'Sched">Horario</label><input id="' + p + 'Sched" value="' + U.esc(r.schedule) + '" placeholder="Lun–Vie · 7:00–15:00"></div></div>' +
    '<div class="field"><label for="' + p + 'Bio">Presentación corta</label><textarea id="' + p + 'Bio" rows="2" maxlength="160">' + U.esc(r.bio || '') + '</textarea></div>' +
    ui.switchHtml(p + 'Visible', r.visible !== false, 'Visible para usuarios (En servicio)');

  V.readRecForm = (form, p) => {
    const materials = U.$$('input[name=' + p + 'mat]:checked', form).map((i) => i.value);
    const phone = form.querySelector('#' + p + 'Phone').value.trim();
    if (!materials.length) return { error: 'Elige al menos un material que recolectes.' };
    if (phone.replace(/\D/g, '').length < 7) return { error: 'Escribe un teléfono de contacto válido (mínimo 7 dígitos).' };
    return {
      materials,
      phone,
      zone: form.querySelector('#' + p + 'Zone').value,
      schedule: form.querySelector('#' + p + 'Sched').value.trim() || 'Horario a convenir',
      bio: form.querySelector('#' + p + 'Bio').value.trim(),
      visible: form.querySelector('#' + p + 'Visible').checked
    };
  };

  /* ---------- Avisos sobre el mapa ---------- */
  const LEVEL = { info: ['Informativo', 'megaphone'], warning: ['Precaución', 'alert'], critical: ['Urgente', 'alert'] };
  const renderNotices = () => {
    const el = U.$('#noticeStack');
    if (!el) return;
    if (!RV.app || RV.app.role !== 'ciudadano') {
      el.innerHTML = '';
      return;
    }
    const dismissed = S().citizen.dismissed || [];
    const list = S().notices.filter((n) => !dismissed.includes(n.id)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
    el.innerHTML = list
      .map((n) => {
        const r = RV.store.route(n.routeId);
        return (
          '<div class="notice lv-' + n.level + '" role="status"><span class="nt-ic">' + ui.icon(LEVEL[n.level][1]) + '</span><div class="nt-body"><strong>' + U.esc(n.title) + '</strong><p>' + U.esc(n.text) + '</p>' +
          '<span class="nt-meta">' + (r ? '<span class="swatch" style="--c:' + r.color + '"></span>' + U.esc(r.name) : 'Aviso general') + ' · ' + U.fmtRel(n.createdAt) + '</span></div>' +
          '<button class="icon-btn nt-x" data-dismiss="' + n.id + '" aria-label="Descartar aviso">' + ui.icon('x') + '</button></div>'
        );
      })
      .join('');
    el.querySelectorAll('[data-dismiss]').forEach((b) =>
      b.addEventListener('click', () =>
        RV.store.update('notices', (s) => {
          s.citizen.dismissed = (s.citizen.dismissed || []).concat(b.dataset.dismiss);
        })
      )
    );
  };

  /* ================= Sección: Mi zona ================= */
  let simRouteSel = null;
  function zona(el, ctx) {
    const c = S().citizen;
    el.innerHTML =
      head('Vista ciudadano', 'Mi zona', 'Registra tu casa, ajusta el radio de alerta y prueba el aviso de proximidad del camión.') +
      '<div class="stack">' +
      '<section class="card" aria-labelledby="h-home"><div class="card-h"><h3 id="h-home">' + ui.icon('home') + 'Mi domicilio</h3><span id="homeState"></span></div>' +
      '<div class="addr-now" id="addrNow"></div>' +
      '<div class="search"><label for="addrInput" class="sr-only">Buscar dirección o barrio</label><div class="input-ic">' + ui.icon('search') +
      '<input id="addrInput" autocomplete="off" placeholder="Ej. Calle 22 # 5-30 o Rodadero" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="addrSuggest"></div>' +
      '<ul class="suggest" id="addrSuggest" role="listbox" hidden></ul></div>' +
      '<div class="row gap wrap"><button class="btn btn-primary" id="pickHome">' + ui.icon('crosshair') + 'Fijar mi casa aquí</button><button class="btn btn-ghost" id="viewHome">' + ui.icon('pin') + 'Ver en el mapa</button></div>' +
      '<p class="hint">Busca la dirección, haz clic en el mapa con «Fijar mi casa aquí» o arrastra el pin de la casa.</p></section>' +

      '<section class="card" aria-labelledby="h-rad"><div class="card-h"><h3 id="h-rad">' + ui.icon('radar') + 'Radio de alerta</h3><output id="radOut" for="radius" class="big-num"></output></div>' +
      '<input type="range" id="radius" min="100" max="1000" step="50" value="' + c.radius + '" aria-label="Radio de alerta en metros">' +
      '<div class="range-scale" aria-hidden="true"><span>100 m</span><span>550 m</span><span>1 km</span></div>' +
      ui.switchHtml('soundSw', c.sound, 'Alerta sonora cuando el camión entre al radio') + '</section>' +

      '<section class="card card-sim" aria-labelledby="h-sim"><div class="card-h"><h3 id="h-sim">' + ui.icon('truck') + 'Simulador de proximidad</h3><span id="simBadge"></span></div>' +
      '<div class="field"><label for="simRoute">Ruta a simular</label><select id="simRoute"></select></div>' +
      '<div class="field-row"><div class="field"><label for="simSpeed">Velocidad</label><select id="simSpeed">' +
      [3, 6, 12, 20].map((v) => '<option value="' + v + '"' + (v === 6 ? ' selected' : '') + '>x' + v + '</option>').join('') + '</select></div>' +
      '<div class="field field-sw">' + ui.switchHtml('followSw', true, 'Seguir al camión') + '</div></div>' +
      '<button class="btn btn-primary btn-block btn-lg" id="simBtn"></button>' +
      '<div class="live" id="simLive" aria-live="off"></div></section>' +

      '<section class="card" aria-labelledby="h-near"><div class="card-h"><h3 id="h-near">' + ui.icon('route') + 'Rutas cerca de tu casa</h3></div><ul class="near" id="nearList"></ul></section>' +
      '<section class="card" aria-labelledby="h-al"><div class="card-h"><h3 id="h-al">' + ui.icon('bell') + 'Alertas recientes</h3></div><ul class="alert-log" id="alertLog"></ul></section>' +
      '</div>';

    const $ = (s) => el.querySelector(s);

    /* Domicilio */
    const renderHome = () => {
      const h = S().citizen.home;
      $('#homeState').innerHTML = h ? ui.pill('Registrado', 'ok') : ui.pill('Sin registrar', 'warn');
      $('#addrNow').innerHTML = h
        ? '<span class="addr-ic">' + ui.icon('home') + '</span><div><strong>' + U.esc(h.label) + '</strong><span class="mono">' + h.ll[0].toFixed(5) + ', ' + h.ll[1].toFixed(5) + '</span></div>'
        : '<p class="muted">Aún no has registrado tu domicilio.</p>';
    };

    /* Búsqueda de direcciones con sugerencias */
    const input = $('#addrInput');
    const sug = $('#addrSuggest');
    let results = [], active = -1;
    const closeSug = () => {
      sug.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      active = -1;
    };
    const choose = (r) => {
      if (!r) return;
      if (!r.ll) {
        ui.toast({ type: 'warning', title: 'Dirección fuera del área de la demo', msg: 'Prueba entre la Calle 10 y la 30 y la Carrera 1 y la 19, o escribe un barrio como «Bastidas».' });
        return;
      }
      closeSug();
      input.value = '';
      mv().setHome(r.ll, r.kind === 'address' ? r.name + ', Centro' : r.name);
      mv().focusLL(r.ll, 16);
    };
    const drawSug = () => {
      if (!results.length) {
        sug.innerHTML = '<li class="sug-empty">Sin coincidencias. Prueba «Calle 19 # 4-20», «Taganga» o «Rodadero».</li>';
      } else {
        sug.innerHTML = results
          .map((r, i) => '<li role="option" id="sug-' + i + '" aria-selected="' + (i === active) + '" data-i="' + i + '" class="' + (r.kind === 'invalid' ? 'invalid' : '') + '">' + ui.icon(r.kind === 'address' ? 'pin' : r.kind === 'invalid' ? 'alert' : 'home') + '<div><strong>' + U.esc(r.name) + '</strong><span>' + U.esc(r.sub) + '</span></div></li>')
          .join('');
      }
      sug.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (q.length < 2) return closeSug();
      results = RV.geo.search(q);
      active = results.length ? 0 : -1;
      drawSug();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!results.length) return;
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        drawSug();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (results[active]) choose(results[active]);
        else if (input.value.trim()) ui.toast({ type: 'warning', title: 'No encontramos esa dirección', msg: 'Escribe por ejemplo «Calle 22 # 5-30» o un barrio, o fija tu casa con un clic en el mapa.' });
      } else if (e.key === 'Escape') closeSug();
    });
    input.addEventListener('blur', () => setTimeout(closeSug, 150));
    sug.addEventListener('mousedown', (e) => {
      const li = e.target.closest('[data-i]');
      if (li) {
        e.preventDefault();
        choose(results[+li.dataset.i]);
      }
    });
    $('#pickHome').addEventListener('click', () => {
      mv().setMode('pick-home', {
        icon: 'home',
        hint: 'Haz clic en el mapa sobre tu casa.',
        onClick: (ll) => {
          mv().clearMode();
          mv().setHome(ll);
        }
      });
    });
    $('#viewHome').addEventListener('click', () => mv().focusHome());

    /* Radio */
    const rad = $('#radius');
    const radOut = $('#radOut');
    const showRad = () => {
      radOut.textContent = U.fmtDist(+rad.value);
      rad.style.setProperty('--fill', ((rad.value - 100) / 900) * 100 + '%');
    };
    showRad();
    rad.addEventListener('input', () => {
      showRad();
      mv().setRadius(+rad.value);
    });
    rad.addEventListener('change', () => {
      RV.store.update('citizen', (s) => {
        s.citizen.radius = +rad.value;
      });
      renderNear();
    });
    $('#soundSw').addEventListener('change', (e) => {
      RV.store.update('citizen', (s) => {
        s.citizen.sound = e.target.checked;
      });
      if (e.target.checked) {
        ui.unlockAudio();
        setTimeout(ui.chime, 60);
      }
    });

    /* Simulador */
    const routeSel = $('#simRoute');
    const renderSimControls = () => {
      const st = S();
      const home = st.citizen.home;
      const runnable = (r) => st.trucks.some((t) => t.routeId === r.id && t.status === 'en_ruta');
      if (!simRouteSel || !RV.store.route(simRouteSel)) {
        let best = null, bd = Infinity;
        st.routes.forEach((r) => {
          if (!runnable(r)) return;
          const d = home ? U.distToPath(home.ll, r.path) : 0;
          if (d < bd) { bd = d; best = r.id; }
        });
        simRouteSel = best;
      }
      routeSel.innerHTML = st.routes.length
        ? st.routes.map((r) => '<option value="' + r.id + '"' + (r.id === simRouteSel ? ' selected' : '') + (runnable(r) ? '' : ' disabled') + '>' + U.esc(r.name) + (runnable(r) ? '' : ' (sin camión en servicio)') + '</option>').join('')
        : '<option>No hay rutas registradas</option>';
      const running = !!RV.sim.demo;
      const b = $('#simBtn');
      b.className = 'btn btn-block btn-lg ' + (running ? 'btn-ghost' : 'btn-primary');
      b.innerHTML = running ? ui.icon('stop') + 'Detener simulación' : ui.icon('play') + 'Simular recorrido del camión';
      $('#simBadge').innerHTML = running ? ui.pill('En curso', 'info') : ui.pill('Listo', 'muted');
    };
    routeSel.addEventListener('change', () => (simRouteSel = routeSel.value));
    $('#simSpeed').addEventListener('change', (e) => {
      if (RV.sim.demo) RV.sim.setSpeed(+e.target.value);
    });
    $('#followSw').addEventListener('change', (e) => RV.sim.setFollow(e.target.checked));
    $('#simBtn').addEventListener('click', () => {
      ui.unlockAudio();
      if (RV.sim.demo) {
        RV.sim.stopDemo();
        renderSimControls();
        return;
      }
      const res = RV.sim.startDemo(routeSel.value, +$('#simSpeed').value, $('#followSw').checked);
      if (res.error) {
        ui.toast({ type: 'warning', title: 'No se pudo iniciar', msg: res.error });
        return;
      }
      if (res.entry < 0)
        ui.toast({ type: 'warning', title: 'Esta ruta no entra en tu radio', msg: 'El camión hará su recorrido, pero no habrá alerta. Amplía el radio o elige otra ruta.', duration: 6000 });
      else ui.toast({ type: 'info', title: 'Simulación iniciada', msg: 'El camión ' + res.truck.plate + ' se acerca a tu casa. Te avisaremos al entrar a ' + U.fmtDist(S().citizen.radius) + '.' });
      renderSimControls();
    });

    const live = $('#simLive');
    const renderLive = () => {
      const info = RV.sim.focusInfo();
      if (!S().citizen.home) {
        live.innerHTML = '<p class="muted">Registra tu domicilio para ver la distancia del camión.</p>';
        return;
      }
      if (!info) {
        live.innerHTML = '<p class="muted">No hay camiones en ruta en este momento.</p>';
        return;
      }
      const SCALE = 2000;
      const radius = S().citizen.radius;
      const fill = U.clamp(1 - info.homeDist / SCALE, 0, 1) * 100;
      const mark = U.clamp(1 - radius / SCALE, 0, 1) * 100;
      let status;
      if (info.inside) status = ui.pill('Dentro de tu radio de alerta', 'warn');
      else if (info.ahead >= 0)
        status = '<span class="eta">Entra a tu radio en <strong>~' + Math.max(1, Math.round(info.etaRealMin)) + ' min</strong>' + (info.moving && info.etaSimSec != null ? ' <span class="muted">(≈' + Math.round(info.etaSimSec) + ' s en la simulación)</span>' : '') + '</span>';
      else status = '<span class="muted">Esta ruta no entra en tu radio.</span>';
      live.innerHTML =
        '<div class="live-top"><span class="truck-chip" style="--c:' + (info.route ? info.route.color : '#64748B') + '">' + ui.icon('truck') + '<span class="mono">' + U.esc(info.truck.plate) + '</span></span><span class="live-route">' + U.esc(info.route ? info.route.name : '') + '</span>' + (RV.sim.demo ? '' : '<span class="tag">más cercano</span>') + '</div>' +
        '<div class="live-num"><b class="' + (info.inside ? 'hot' : '') + '">' + U.fmtDist(info.homeDist) + '</b><span>de tu casa</span></div>' +
        '<div class="meter ' + (info.inside ? 'hot' : '') + '" role="img" aria-label="Distancia del camión a tu casa: ' + U.fmtDist(info.homeDist) + '"><span style="width:' + fill.toFixed(1) + '%"></span><i style="left:' + mark.toFixed(1) + '%" title="Radio de alerta"></i></div>' +
        '<div class="meter-scale"><span>2 km</span><span>radio ' + U.fmtDist(radius) + '</span><span>tu casa</span></div>' +
        '<div class="live-status">' + status + '</div>';
    };

    /* Rutas cercanas */
    const renderNear = () => {
      const st = S();
      const h = st.citizen.home;
      const ul = $('#nearList');
      if (!h) {
        ul.innerHTML = '<li class="muted">Registra tu domicilio para ver qué rutas pasan cerca.</li>';
        return;
      }
      const rows = st.routes.map((r) => ({ r, d: U.distToPath(h.ll, r.path) })).sort((a, b) => a.d - b.d);
      ul.innerHTML = rows
        .map(({ r, d }) => {
          const next = U.nextPass(r);
          const inR = d <= st.citizen.radius;
          return (
            '<li><button class="near-item" data-route="' + r.id + '" style="--c:' + r.color + '"><span class="nl-line"></span><span class="nl-main"><strong>' + U.esc(r.name) + '</strong><span>' + U.fmtDays(r.days) + ' · ' + r.start + '–' + r.end + (next ? ' · ' + U.esc(next.label) : '') + '</span></span>' +
            '<span class="nl-dist' + (inR ? ' in' : '') + '">' + (inR ? 'Pasa a ' : '') + U.fmtDist(d) + '</span></button></li>'
          );
        })
        .join('') || '<li class="muted">No hay rutas registradas.</li>';
    };
    $('#nearList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-route]');
      if (b) mv().openRoute(b.dataset.route);
    });

    /* Bitácora de alertas */
    const renderAlerts = () => {
      const log = S().citizen.alertLog || [];
      $('#alertLog').innerHTML = log.length
        ? log.map((a) => '<li><span class="al-dot" style="--c:' + a.color + '"></span><div><strong>Camión <span class="mono">' + U.esc(a.plate) + '</span> a menos de ' + U.fmtDist(a.radius) + '</strong><span>' + U.esc(a.route) + ' · ' + U.fmtStamp(a.ts) + '</span></div></li>').join('')
        : '<li class="muted">Aún no hay alertas. Pulsa «Simular recorrido del camión» para probar el aviso.</li>';
    };

    renderHome();
    renderSimControls();
    renderLive();
    renderNear();
    renderAlerts();
    ctx.on(['citizen', '*'], () => {
      renderHome();
      renderNear();
      if (+rad.value !== S().citizen.radius) {
        rad.value = S().citizen.radius;
        showRad();
      }
    });
    ctx.on(['routes', 'trucks', 'sim', '*'], () => {
      renderSimControls();
      renderNear();
    });
    ctx.on(['alerts', '*'], renderAlerts);
    ctx.onTick((e) => {
      renderLive();
      if (e.type === 'demo') renderSimControls();
    });
  }

  /* ================= Sección: Rutas y horarios ================= */
  function rutas(el, ctx) {
    el.innerHTML =
      head('Vista ciudadano', 'Rutas y horarios', 'Consulta qué días pasa el camión por cada sector y en qué estado están los contenedores.') +
      '<div class="stack"><div class="stack" id="routeCards"></div>' +
      '<section class="card" aria-labelledby="h-ct"><div class="card-h"><h3 id="h-ct">' + ui.icon('bin') + 'Contenedores</h3><span class="muted small">Ordenados por cercanía</span></div><div class="ct-summary" id="ctSummary"></div><ul class="ct-list" id="ctList"></ul></section></div>';
    const $ = (s) => el.querySelector(s);
    const render = () => {
      const st = S();
      const today = U.todayIdx();
      const h = st.citizen.home;
      $('#routeCards').innerHTML = st.routes
        .map((r) => {
          const next = U.nextPass(r);
          const trucks = RV.store.trucksOfRoute(r.id);
          const d = h ? U.distToPath(h.ll, r.path) : Infinity;
          return (
            '<article class="route-card" style="--c:' + r.color + '"><header><span class="rc-swatch"></span><h3>' + U.esc(r.name) + '</h3>' +
            (next && next.live ? ui.pill('En curso', 'ok') : next && next.today ? ui.pill('Hoy', 'info') : '') + '</header>' +
            '<div class="daystrip" aria-label="Días: ' + U.fmtDays(r.days) + '">' + U.DAYS_1.map((dd, i) => '<span class="day' + (r.days.includes(i) ? ' on' : '') + (i === today ? ' today' : '') + '" title="' + U.DAYS_LONG[i] + '">' + dd + '</span>').join('') + '</div>' +
            '<dl class="rc-dl"><div><dt>Horario</dt><dd>' + r.start + '–' + r.end + '</dd></div><div><dt>Recorrido</dt><dd>' + U.fmtDist(U.prepPath(r.path).total) + '</dd></div><div><dt>Camión</dt><dd>' +
            (trucks.length ? trucks.map((t) => '<span class="mono">' + U.esc(t.plate) + '</span>').join(', ') : 'Sin asignar') + '</dd></div></dl>' +
            '<p class="rc-next">' + ui.icon('clock') + 'Próximo paso: <strong>' + (next ? U.esc(next.label) : 'sin programación') + '</strong></p>' +
            '<div class="row gap wrap"><button class="btn btn-sm btn-ghost" data-route="' + r.id + '">' + ui.icon('pin') + 'Ver en el mapa</button>' +
            (d <= st.citizen.radius ? '<span class="tag-near">' + ui.icon('home') + 'Pasa a ' + U.fmtDist(d) + ' de tu casa</span>' : '') + '</div></article>'
          );
        })
        .join('') || '<p class="muted">No hay rutas registradas.</p>';

      const cts = st.containers.slice();
      const counts = {};
      cts.forEach((c) => (counts[c.type] = (counts[c.type] || 0) + 1));
      const full = cts.filter((c) => c.status === 'lleno').length;
      const almost = cts.filter((c) => c.status === 'casi_lleno').length;
      $('#ctSummary').innerHTML =
        Object.keys(RV.CONTAINER_TYPES).map((k) => '<span class="ct-count"><span class="lg-bin" style="--c:' + RV.CONTAINER_TYPES[k].color + '">' + ui.icon('bin') + '</span><b>' + (counts[k] || 0) + '</b>' + RV.CONTAINER_TYPES[k].label + '</span>').join('') +
        '<span class="ct-count warn"><b>' + (full + almost) + '</b>llenos o casi llenos</span>';
      if (h) cts.sort((a, b) => U.dist(a.ll, h.ll) - U.dist(b.ll, h.ll));
      $('#ctList').innerHTML = cts
        .map((c) => {
          const t = RV.CONTAINER_TYPES[c.type];
          const s = RV.CONTAINER_STATUS[c.status];
          return '<li><button class="ct-item" data-ct="' + c.id + '"><span class="lg-bin" style="--c:' + t.color + '">' + ui.icon('bin') + '</span><span class="ct-main"><strong>' + U.esc(c.ref) + '</strong><span>' + t.short + (h ? ' · a ' + U.fmtDist(U.dist(c.ll, h.ll)) : '') + '</span></span>' + ui.pill(s.label, s.tone) + '</button></li>';
        })
        .join('');
    };
    el.addEventListener('click', (e) => {
      const r = e.target.closest('[data-route]');
      if (r) return mv().openRoute(r.dataset.route);
      const c = e.target.closest('[data-ct]');
      if (c) mv().openContainer(c.dataset.ct);
    });
    render();
    ctx.on(['routes', 'trucks', 'containers', 'citizen', '*'], render);
  }

  /* ================= Sección: Recicladores ================= */
  let matFilter = new Set();
  function recicladores(el, ctx) {
    el.innerHTML =
      head('Vista ciudadano', 'Recicladores de tu zona', 'Entrega tu material aprovechable a recicladores de oficio. Escríbeles o solicita una recolección.') +
      '<div id="myConvs"></div>' +
      '<div class="filter-chips" id="matFilter" role="group" aria-label="Filtrar por material"></div>' +
      '<div class="stack" id="recList"></div>';
    const $ = (s) => el.querySelector(s);
    const renderFilter = () => {
      $('#matFilter').innerHTML =
        '<button class="chip-btn' + (matFilter.size ? '' : ' on') + '" data-mat="">Todos</button>' +
        RV.MATERIALS.map((m) => '<button class="chip-btn' + (matFilter.has(m.id) ? ' on' : '') + '" data-mat="' + m.id + '" aria-pressed="' + matFilter.has(m.id) + '">' + m.label + '</button>').join('');
    };
    const render = () => {
      const st = S();
      const me = st.citizen.id;
      const convs = st.conversations.filter((c) => c.citizenId === me && c.messages.length).sort((a, b) => b.updatedAt - a.updatedAt);
      $('#myConvs').innerHTML = convs.length
        ? '<section class="card"><div class="card-h"><h3>' + ui.icon('chat') + 'Mis conversaciones</h3></div><ul class="conv-mini">' +
          convs.map((c) => {
            const r = RV.store.recycler(c.recyclerId);
            if (!r) return '';
            const last = c.messages[c.messages.length - 1];
            return '<li><button data-chat="' + r.id + '">' + ui.avatar(r, 34) + '<span class="cm-main"><strong>' + U.esc(r.name) + '</strong><span>' + (last.from === 'citizen' ? 'Tú: ' : '') + U.esc(last.kind === 'request' ? 'Solicitud de recolección' : last.text) + '</span></span><span class="cm-side"><time>' + U.fmtStamp(last.ts) + '</time>' + (c.unreadCitizen ? '<b class="badge">' + c.unreadCitizen + '</b>' : '') + '</span></button></li>';
          }).join('') + '</ul></section>'
        : '';
      const list = RV.store.publicRecyclers().filter((r) => !matFilter.size || r.materials.some((m) => matFilter.has(m)));
      $('#recList').innerHTML = list.length
        ? list.map((r) => {
            const conv = st.conversations.find((c) => c.citizenId === me && c.recyclerId === r.id);
            const unread = conv ? conv.unreadCitizen : 0;
            return (
              '<article class="rec-card"><div class="rec-top">' + ui.avatar(r, 48) + '<div class="rec-id"><h3>' + U.esc(r.name) + ((r.id === st.myRecyclerId) ? ' <span class="tag">Tu perfil</span>' : '') + '</h3><p>' + ui.icon('pin') + U.esc(r.zone) + '</p></div>' +
              ui.pill(r.status === 'en_ruta' ? 'En ruta' : 'Disponible', r.status === 'en_ruta' ? 'info' : 'ok') + '</div>' +
              (r.bio ? '<p class="rec-bio">' + U.esc(r.bio) + '</p>' : '') +
              '<div class="chips">' + r.materials.map((m) => '<span class="chip' + (matFilter.has(m) ? ' hit' : '') + '">' + RV.matLabel(m) + '</span>').join('') + '</div>' +
              '<div class="rec-meta"><span>' + ui.icon('clock') + U.esc(r.schedule) + '</span><span>' + ui.icon('phone') + '<span class="mono">' + U.esc(r.phone) + '</span></span>' +
              (r.rating ? '<span>' + ui.icon('star') + String(r.rating).replace('.', ',') + ' · ' + r.pickups + ' recolecciones</span>' : '<span>' + ui.icon('star') + 'Perfil nuevo</span>') + '</div>' +
              '<div class="row gap wrap"><button class="btn btn-primary" data-chat="' + r.id + '"' + ((r.id === st.myRecyclerId) ? ' disabled title="Es tu propio perfil"' : '') + '>' + ui.icon('chat') + 'Contactar / Solicitar recolección' + (unread ? '<b class="badge">' + unread + '</b>' : '') + '</button>' +
              '<button class="btn btn-ghost" data-locate="' + r.id + '">' + ui.icon('pin') + 'Ver en el mapa</button></div></article>'
            );
          }).join('')
        : '<div class="empty">' + ui.icon('recycle') + '<p>Ningún reciclador visible recibe ese material ahora. Quita el filtro o vuelve más tarde.</p></div>';
    };
    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-mat]');
      if (f) {
        const id = f.dataset.mat;
        if (!id) matFilter.clear();
        else matFilter.has(id) ? matFilter.delete(id) : matFilter.add(id);
        renderFilter();
        render();
        return;
      }
      const c = e.target.closest('[data-chat]');
      if (c && !c.disabled) return RV.chat.openForCitizen(c.dataset.chat);
      const l = e.target.closest('[data-locate]');
      if (l) mv().openRecycler(l.dataset.locate);
    });
    renderFilter();
    render();
    ctx.on(['recyclers', 'chat', '*'], render);
  }

  /* ================= Sección: Mi perfil ================= */
  let showForm = false;
  function perfil(el, ctx) {
    const render = () => {
      const st = S();
      const c = st.citizen;
      const mine = RV.store.recycler(st.myRecyclerId);
      const active = !!(mine && mine.active);
      if (active) showForm = true;
      const defaults = {
        materials: ['carton', 'pet'],
        zone: c.home ? RV.geo.zoneOf(c.home.ll) : 'Centro Histórico',
        phone: '',
        schedule: 'Lun–Vie · 7:00–15:00',
        bio: 'Vecina del sector. Recojo material limpio y separado.',
        visible: true
      };
      el.innerHTML =
        head('Vista ciudadano', 'Mi perfil', 'Tus datos y la opción de ofrecer tu servicio como reciclador.') +
        '<div class="stack"><section class="card profile-card">' + ui.avatar({ name: c.name, color: '#24415E' }, 56) +
        '<div><h3>' + U.esc(c.name) + '</h3><p class="muted">' + U.esc(c.email) + '</p><p class="small">' + ui.icon('home') + U.esc(c.home ? c.home.label : 'Domicilio pendiente · Regístralo en Mi zona') + '</p></div></section>' +
        '<section class="card card-promo' + (active ? ' on' : '') + '" aria-labelledby="h-promo"><div class="promo-h"><span class="promo-ic">' + ui.icon('recycle') + '</span><div><h3 id="h-promo">¿Eres reciclador o recuperador ambiental?</h3><p>Activa tu perfil público y recibe solicitudes de recolección de tus vecinos.</p></div></div>' +
        ui.switchHtml('recToggle', showForm, active ? 'Perfil público activo' : mine ? 'Perfil público desactivado' : 'Activar mi perfil público') +
        '<form id="recForm" class="rec-form"' + (showForm ? '' : ' hidden') + ' novalidate>' + V.recFormHtml(mine || defaults, 'pf') +
        '<div class="row end gap"><button type="submit" class="btn btn-primary">' + ui.icon('check') + (mine ? 'Guardar cambios' : 'Publicar mi perfil') + '</button></div></form>' +
        (active ? '<div class="promo-status">' + ui.icon('check') + '<span>Apareces en el directorio como <strong>' + (mine.visible ? (mine.status === 'en_ruta' ? 'En ruta' : 'Disponible') : 'oculto (fuera de servicio)') + '</strong>.</span><div class="row gap wrap"><button class="btn btn-sm btn-ghost" data-go="dir">Ver directorio</button><button class="btn btn-sm btn-ghost" data-go="inbox">Abrir mi bandeja</button></div></div>' : '') +
        '</section></div>';

      el.querySelector('#recToggle').addEventListener('change', (e) => {
        const on = e.target.checked;
        const m = RV.store.recycler(S().myRecyclerId);
        if (on) {
          showForm = true;
          if (m) {
            RV.store.update('recyclers', (s) => {
              s.recyclers.find((r) => r.id === m.id).active = true;
            });
            ui.toast({ title: 'Perfil reactivado', msg: 'Vuelves a aparecer en el directorio.' });
          } else render();
        } else {
          showForm = false;
          if (m && m.active) {
            RV.store.update('recyclers', (s) => {
              s.recyclers.find((r) => r.id === m.id).active = false;
            });
            ui.toast({ type: 'info', title: 'Perfil desactivado', msg: 'Ya no apareces en el directorio de recicladores.' });
          } else render();
        }
      });
      el.querySelector('#recForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const v = V.readRecForm(e.target, 'pf');
        if (v.error) return ui.toast({ type: 'warning', title: 'Revisa el formulario', msg: v.error });
        const isNew = !RV.store.recycler(S().myRecyclerId);
        RV.store.update(['recyclers', 'chat'], (s) => {
          let r = s.recyclers.find((x) => x.id === s.myRecyclerId);
          if (!r) {
            const base = s.citizen.home ? s.citizen.home.ll : [11.2412, -74.2096];
            r = { id: U.uid('rc'), name: s.citizen.name, color: '#0F766E', status: 'disponible', ll: [base[0] + 0.00035, base[1] + 0.0004], rating: null, pickups: 0, autoReply: false };
            s.recyclers.push(r);
            s.myRecyclerId = r.id;
          }
          Object.assign(r, v, { active: true });
        });
        ui.toast({
          title: isNew ? 'Tu perfil ya aparece en el directorio' : 'Perfil actualizado',
          msg: 'Los ciudadanos pueden escribirte. Responde desde la Vista Reciclador.',
          duration: 6000,
          actions: [
            { label: 'Ver directorio', onClick: () => ctx.go('recicladores') },
            { label: 'Ir a mi bandeja', primary: true, onClick: () => RV.app.go('reciclador', 'bandeja', { acting: S().myRecyclerId }) }
          ]
        });
      });
      el.querySelectorAll('[data-go]').forEach((b) =>
        b.addEventListener('click', () => (b.dataset.go === 'dir' ? ctx.go('recicladores') : RV.app.go('reciclador', 'bandeja', { acting: S().myRecyclerId })))
      );
    };
    render();
    ctx.on(['citizen', 'recyclers', '*'], render);
  }

  /* ================= Sección: Sugerencias ================= */
  const meAuthor = () => {
    const u = RV.auth.user();
    const c = S().citizen;
    return u ? { id: u.id, name: u.name, email: u.email } : { id: c.id, name: c.name, email: c.email };
  };
  const mySuggestions = () => {
    const id = meAuthor().id;
    return (S().suggestions || []).filter((x) => x.authorId === id);
  };
  /* respuestas de la administración que el ciudadano aún no ha visto */
  const unseenReplies = () => mySuggestions().filter((x) => x.reply && !x.seenByAuthor).length;
  const SUG_STATUS_CIT = { nueva: ['Enviada', 'muted'], leida: ['Vista por la administración', 'info'], respondida: ['Respondida', 'ok'] };

  function sugerencias(el, ctx) {
    const cats = RV.SUGGESTION_CATS;
    el.innerHTML =
      head('Vista ciudadano', 'Sugerencias', 'Cuéntanos qué podemos mejorar. Tu mensaje llega directo al panel del administrador.') +
      '<div class="stack"><form class="card" id="sugForm" novalidate><div class="card-h"><h3>' + ui.icon('bulb') + 'Nueva sugerencia</h3></div>' +
      '<div class="field"><label for="sugCat">Tema</label><select id="sugCat">' + Object.keys(cats).map((k) => '<option value="' + k + '">' + cats[k] + '</option>').join('') + '</select></div>' +
      '<div class="field"><label for="sugText">Tu sugerencia</label><textarea id="sugText" rows="4" maxlength="500" placeholder="Por ejemplo: «Sería útil un contenedor de reciclables en el parque de mi barrio»."></textarea><span class="sug-count muted small" id="sugCount">0/500</span></div>' +
      '<div class="row end"><button class="btn btn-primary" type="submit">' + ui.icon('send') + 'Enviar sugerencia</button></div></form>' +
      '<section class="card" aria-labelledby="h-mysug"><div class="card-h"><h3 id="h-mysug">' + ui.icon('inbox') + 'Mis sugerencias</h3><span class="muted small" id="sugN"></span></div><ul class="notice-list sug-list" id="sugList"></ul></section></div>';
    const $ = (s) => el.querySelector(s);
    $('#sugText').addEventListener('input', (e) => {
      $('#sugCount').textContent = e.target.value.length + '/500';
    });
    $('#sugForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('#sugText').value.trim();
      if (text.length < 5) return ui.toast({ type: 'warning', title: 'Escribe tu sugerencia', msg: 'Cuéntanos con un poco más de detalle qué te gustaría mejorar.' });
      const a = meAuthor();
      RV.store.update('suggestions', (s) => {
        s.suggestions.unshift({
          id: U.uid('s'), authorId: a.id, authorName: a.name, authorEmail: a.email, category: $('#sugCat').value,
          text, status: 'nueva', reply: '', createdAt: Date.now(), repliedAt: null, seenByAuthor: true
        });
      });
      e.target.reset();
      $('#sugCount').textContent = '0/500';
      ui.toast({ title: 'Sugerencia enviada', msg: 'La administración ya puede verla. Aquí verás su respuesta.' });
    });
    let fresh = new Set();
    const render = () => {
      const list = mySuggestions().slice().sort((a, b) => b.createdAt - a.createdAt);
      list.forEach((x) => {
        if (x.reply && !x.seenByAuthor) fresh.add(x.id);
      });
      $('#sugN').textContent = list.length + (list.length === 1 ? ' enviada' : ' enviadas');
      $('#sugList').innerHTML = list.length
        ? list.map((x) => {
            const st = SUG_STATUS_CIT[x.status] || SUG_STATUS_CIT.nueva;
            return '<li class="sug-item st-' + x.status + '"><div class="sug-top"><div class="grow"><span class="nt-meta">' + U.esc(cats[x.category] || 'Otro tema') + ' · ' + U.fmtRel(x.createdAt) + '</span></div>' + ui.pill(st[0], st[1]) + '</div>' +
              '<p class="sug-text">' + U.esc(x.text) + '</p>' +
              (x.reply ? '<div class="sug-reply"><span class="sug-reply-h">' + ui.icon('megaphone') + 'Respuesta de la administración' + (fresh.has(x.id) ? ' <span class="tag">Nueva</span>' : '') + (x.repliedAt ? ' · ' + U.fmtRel(x.repliedAt) : '') + '</span><p>' + U.esc(x.reply) + '</p></div>' : '') +
              '</li>';
          }).join('')
        : '<li class="empty small">' + ui.icon('bulb') + '<p>Aún no has enviado sugerencias. ¡La primera puede mejorar tu barrio!</p></li>';
      /* al verlas, las respuestas dejan de contar como nuevas en el menú */
      if (unseenReplies()) {
        RV.store.update('suggestions', (s) => {
          const id = meAuthor().id;
          s.suggestions.forEach((x) => {
            if (x.authorId === id && x.reply) x.seenByAuthor = true;
          });
        });
      }
    };
    render();
    ctx.on(['suggestions', '*'], render);
  }

  V.ciudadano = {
    label: 'Ciudadano',
    nav: [
      { id: 'zona', label: 'Mi zona', icon: 'home' },
      { id: 'rutas', label: 'Rutas y horarios', icon: 'route' },
      { id: 'recicladores', label: 'Categoría: Recicladores', icon: 'recycle', badge: () => RV.store.citizenUnread() },
      { id: 'sugerencias', label: 'Sugerencias', icon: 'bulb', badge: () => unseenReplies() },
      { id: 'perfil', label: 'Mi perfil', icon: 'user' }
    ],
    render(section, el, ctx) {
      ({ zona, rutas, recicladores, sugerencias, perfil })[section](el, ctx);
    },
    renderNotices
  };
})();
