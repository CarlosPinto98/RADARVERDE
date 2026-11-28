/* RadarVerde · arranque, cambio de rol y navegación */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;

  const ROLES = [
    { id: 'ciudadano', label: 'Ciudadano', icon: 'home' },
    { id: 'operador', label: 'Operador', icon: 'truck' },
    { id: 'administrador', label: 'Administrador', icon: 'grid' }
  ];
  const app = (RV.app = { role: null, section: null, params: {} });

  /* Suscripciones con alcance de sección: se limpian al cambiar de vista */
  let scope = [];
  const ctx = {
    params: {},
    on: (topics, fn) => scope.push(RV.store.on(topics, fn)),
    onTick: (fn) => scope.push(RV.sim.onTick(fn)),
    onLeave: (fn) => scope.push(fn),
    go: (section, params) => app.go(app.role, section, params)
  };
  const clearScope = () => {
    const s = scope;
    scope = [];
    s.forEach((f) => {
      try {
        f();
      } catch (e) {
        console.error(e);
      }
    });
  };

  const $app = () => U.$('#app');

  app.go = function (role, section, params) {
    /* cada cuenta solo puede usar la vista de su propio rol */
    const mine = RV.auth.role();
    if (mine && role && role !== mine) {
      if (location.hash.slice(1) !== mine) {
        try {
          location.hash = mine;
        } catch (e) {}
      }
      ui.toast({ type: 'info', title: 'Vista no disponible', msg: 'Tu cuenta es de ' + ROLES.find((r) => r.id === mine).label.toLowerCase() + '. Para usar otra vista, cierra sesión e ingresa con otra cuenta.' });
      return;
    }
    if (mine) role = mine;
    if (!RV.views[role]) role = 'ciudadano';
    const view = RV.views[role];
    if (!view.nav.some((n) => n.id === section)) section = view.nav[0].id;
    const roleChanged = role !== app.role;
    app.role = role;
    app.section = section;
    app.params = params || {};
    $app().dataset.role = role;
    if (location.hash.slice(1) !== role) {
      try {
        location.hash = role;
      } catch (e) {}
    }
    renderRoleSwitch();
    renderNav();
    renderPanel();
    if (roleChanged) RV.mapview.applyRole(role);
    renderNotices();
    $app().classList.remove('nav-open');
  };

  function renderPanel() {
    if (RV.mapview.mode) RV.mapview.cancelMode();
    clearScope();
    const panel = U.$('#panel');
    const inner = document.createElement('div');
    inner.className = 'panel-inner';
    panel.replaceChildren(inner);
    panel.scrollTop = 0;
    ctx.params = app.params;
    RV.views[app.role].render(app.section, inner, ctx);
  }

  /* ya no hay selector de roles: solo se muestra el rol de la sesión */
  function renderRoleSwitch() {
    const r = ROLES.find((x) => x.id === app.role);
    const u = RV.auth.user();
    U.$('#roleSwitch').innerHTML = r
      ? '<button type="button" data-role="' + r.id + '" aria-pressed="true" tabindex="-1" style="pointer-events:none" title="' + U.esc(u ? u.name : r.label) + '">' + ui.icon(r.icon) + '<span>' + r.label + '</span></button>'
      : '';
  }

  function renderNav() {
    const view = RV.views[app.role];
    if (!view) return;
    U.$('#sidenav').innerHTML =
      '<p class="nav-role">' + ui.icon(ROLES.find((r) => r.id === app.role).icon) + '<span>' + view.label + '</span></p><ul>' +
      view.nav.map((n) => {
        const badge = n.badge ? n.badge() : 0;
        return '<li><button class="nav-item" data-section="' + n.id + '" aria-current="' + (n.id === app.section ? 'page' : 'false') + '">' + ui.icon(n.icon) + '<span>' + n.label + '</span>' + (badge ? '<b class="badge" aria-label="' + badge + ' sin leer">' + badge + '</b>' : '') + '</button></li>';
      }).join('') + '</ul>';
  }
  app.refreshNav = renderNav;
  app.refreshRole = renderRoleSwitch;

  function renderNotices() {
    RV.views.ciudadano.renderNotices();
  }

  function renderSimPill() {
    const st = S();
    const b = U.$('#simPill');
    b.classList.toggle('paused', st.sim.paused);
    b.innerHTML = '<span class="dot"></span><span>' + (st.sim.paused ? 'Simulación en pausa' : 'Simulación en vivo') + '</span><b class="mono">x' + st.sim.speed + '</b>';
    b.title = st.sim.paused ? 'Reanudar los camiones' : 'Pausar los camiones';
  }

  function init() {
    RV.auth.load();
    RV.store.load();
    RV.sim.init();
    RV.mapview.init();

    U.$('#roleSwitch').innerHTML = ROLES.map((r) => '<button type="button" data-role="' + r.id + '" aria-pressed="false" title="Vista ' + r.label + '">' + ui.icon(r.icon) + '<span>' + r.label + '</span></button>').join('');
    U.$('#roleSwitch').addEventListener('click', (e) => {
      const b = e.target.closest('[data-role]');
      if (b && b.dataset.role !== app.role) app.go(b.dataset.role);
    });
    U.$('#sidenav').addEventListener('click', (e) => {
      const b = e.target.closest('[data-section]');
      if (b) app.go(app.role, b.dataset.section);
    });
    /* Menú de las tres líneas: en escritorio se abre al pasar el mouse
       (o con el teclado) y se cierra al salir; en móvil se abre tocando. */
    const navToggle = U.$('#navToggle');
    const sidenav = U.$('#sidenav');
    const hoverNav = window.matchMedia('(hover: hover) and (min-width: 861px)');
    let navCloseTimer = 0;
    const setNav = (open) => {
      clearTimeout(navCloseTimer);
      $app().classList.toggle('nav-open', open);
    };
    const closeNavSoon = () => {
      clearTimeout(navCloseTimer);
      navCloseTimer = setTimeout(() => {
        if (!sidenav.contains(document.activeElement) || !hoverNav.matches) setNav(false);
      }, 280);
    };
    [navToggle, sidenav].forEach((el) => {
      el.addEventListener('mouseenter', () => { if (hoverNav.matches) setNav(true); });
      el.addEventListener('mouseleave', () => { if (hoverNav.matches) closeNavSoon(); });
    });
    sidenav.addEventListener('focusin', () => { if (hoverNav.matches) setNav(true); });
    sidenav.addEventListener('focusout', (e) => {
      if (hoverNav.matches && !sidenav.contains(e.relatedTarget) && e.relatedTarget !== navToggle) setNav(false);
    });
    navToggle.addEventListener('click', () => {
      if (hoverNav.matches) setNav(true);
      else setNav(!$app().classList.contains('nav-open'));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && $app().classList.contains('nav-open')) { setNav(false); navToggle.focus(); }
    });
    new MutationObserver(() => {
      navToggle.setAttribute('aria-expanded', String($app().classList.contains('nav-open')));
    }).observe($app(), { attributes: true, attributeFilter: ['class'] });
    navToggle.setAttribute('aria-expanded', 'false');
    navToggle.setAttribute('aria-controls', 'sidenav');
    U.$('#scrim').addEventListener('click', () => $app().classList.remove('nav-open'));
    U.$('#simPill').addEventListener('click', () => RV.sim.togglePause());
    U.$('#resetDemo').addEventListener('click', async () => {
      const ok = await ui.confirm({
        title: 'Reiniciar la demo',
        msg: 'Se borrarán las rutas, camiones, contenedores, avisos y mensajes que hayas creado, y volverán los datos de prueba iniciales.',
        ok: 'Reiniciar demo',
        danger: true
      });
      if (!ok) return;
      RV.store.reset();
      RV.sim.resetPositions();
      RV.mapview.fitAll(true);
      app.role = null;
      app.go(location.hash.slice(1) || 'ciudadano');
      ui.toast({ title: 'Demo reiniciada', msg: 'Se restauraron los datos de prueba de Santa Marta.' });
    });

    RV.store.on(['chat', 'recyclers', 'suggestions', '*'], renderNav);
    RV.store.on(['notices', 'citizen', 'routes', '*'], renderNotices);
    RV.store.on(['sim', '*'], renderSimPill);
    setInterval(renderNotices, 60000);
    window.addEventListener('hashchange', () => {
      const h = location.hash.slice(1);
      if (RV.views[h] && h !== app.role) app.go(h);
    });

    renderSimPill();
    U.$('#logoutBtn').addEventListener('click', () => {
      RV.auth.logout();
      location.reload();
    });
    const start = () => {
      RV.store.emit('citizen');
      const h = RV.auth.role() || location.hash.slice(1);
      app.go(RV.views[h] ? h : 'ciudadano');
    };
    window.addEventListener('rv-accounts-changed', () => {
      if (RV.auth.role() === 'ciudadano') RV.store.emit('citizen');
    });
    if (RV.auth.user()) start();
    else RV.login.show(start);

    if (!RV.store.persisted) ui.toast({ type: 'info', title: 'Modo sin guardado', msg: 'Este navegador no permite guardar datos locales: los cambios se perderán al recargar.', duration: 7000 });
  }

  init();
})();