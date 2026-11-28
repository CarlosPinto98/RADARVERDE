/* RadarVerde · pantalla de acceso (lámpara) */
(function () {
  'use strict';
  const RV = window.RV;
  const login = (RV.login = {});
  const GUIDE = `<dialog class="rv-guide" aria-labelledby="guideTitle">
    <header><p>RadarVerde · Santa Marta</p>
    <h1 id="guideTitle">¿En qué bolsa va?</h1>
    <p>Separa tus residuos en casa antes de entregarlos a la ruta de recolección.</p></header>
    <dl>
      <div><dt>Bolsa blanca · Aprovechables</dt><dd>Guarda limpios y secos el papel, el cartón, las latas y los envases de plástico o vidrio. Una caja de pizza puede dividirse: la tapa limpia va aquí.</dd></div>
      <div><dt>Bolsa verde · Orgánicos aprovechables</dt><dd>Separa las cáscaras de frutas y verduras, los restos de alimentos y las hojas. Retira los empaques antes de depositarlos.</dd></div>
      <div><dt>Bolsa negra · No aprovechables</dt><dd>Deposita aquí el papel higiénico, las servilletas usadas y el cartón impregnado de grasa, como la base sucia de la caja de pizza.</dd></div>
    </dl>
    <a href="https://www.minambiente.gov.co/wp-content/uploads/2020/12/CODIGO_COLORES_VFF.pdf" target="_blank" rel="noopener">Consultar la guía de MinAmbiente (PDF)</a>
    <h2>Cómo usar RadarVerde</h2>
    <p>Este prototipo te permite practicar cómo seguir el camión y coordinar la entrega de reciclables. Los recorridos y las solicitudes son de demostración.</p>
    <ol>
      <li><strong>Entra como ciudadano.</strong> Continúa al inicio de sesión, crea una cuenta de ciudadano o elige la demo «Ciudadano» y pulsa «Iniciar sesión».</li>
      <li><strong>Prueba la alerta.</strong> En «Mi zona», ubica tu casa, ajusta el radio y pulsa «Simular recorrido del camión». Verás el aviso cuando el camión entre en ese radio.</li>
      <li><strong>Coordina una entrega.</strong> En «Recicladores», busca quién recibe tu material y pulsa «Contactar / Solicitar recolección».</li>
    </ol>
    <button type="button" class="lg-btn" id="guideContinue">Continuar al inicio de sesión</button>
  </dialog>`;

  const ICON = {
    user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c.8-3.6 3.8-5.6 7.5-5.6s6.7 2 7.5 5.6"/></svg>',
    mail: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 5.6 7.5-5.6"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>'
  };
  const field = (id, icon, type, ph, extra, cls) =>
    '<div class="lg-field ' + (cls || '') + '"' + (cls ? ' hidden' : '') + '>' + ICON[icon] +
    '<input id="' + id + '" type="' + type + '" placeholder="' + ph + '" aria-label="' + ph + '" ' + (extra || '') + '></div>';

  const LAMP =
    '<svg viewBox="0 0 200 520" aria-hidden="true"><defs>' +
    '<linearGradient id="lgShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a352b"/><stop offset="1" stop-color="#15130e"/></linearGradient></defs>' +
    '<rect x="98" y="70" width="4" height="420" rx="2" fill="#2b2822"/>' +
    '<ellipse cx="100" cy="492" rx="46" ry="8" fill="#1d1b16"/>' +
    '<path d="M38 124 Q100 14 162 124 Z" fill="url(#lgShade)"/>' +
    '<ellipse class="lg-bulb" cx="100" cy="124" rx="62" ry="7"/></svg>';

  const DEMO = [
    { label: 'Ciudadano', u: 'ciudadano', p: 'ciudadano123' },
    { label: 'Operador', u: 'operador', p: 'operador123' },
    { label: 'Admin', u: 'admin', p: 'admin123' }
  ];

  login.show = function (onSuccess) {
    if (document.getElementById('lgRoot')) return;
    const root = document.createElement('div');
    const startOn = true;
    root.className = 'lg-root';
    root.id = 'lgRoot';
    const demos = DEMO.filter((d) => RV.auth.demoAvailable(d.u, d.p));
    root.innerHTML =
      '<div class="lg-lamp"><div class="lg-light"><div class="lg-glow"></div><div class="lg-cone"></div></div>' + LAMP +
      '<button type="button" class="lg-cord" id="lgCord" aria-pressed="' + startOn + '" aria-label="Jalar la cuerda para encender o apagar la luz"></button></div>' +
      '<section class="lg-card" role="dialog" aria-modal="true" aria-labelledby="lgTitle">' +
      '<h1 id="lgTitle">Bienvenido de nuevo</h1><p class="lg-sub" id="lgSub">Ingresa tus datos para acceder a tu cuenta</p>' +
      '<div class="lg-tabs" role="tablist"><button type="button" class="lg-tab" role="tab" data-mode="login" aria-selected="true">Iniciar sesión</button>' +
      '<button type="button" class="lg-tab" role="tab" data-mode="register" aria-selected="false">Crear cuenta</button></div>' +
      '<form id="lgForm" novalidate>' +
      '<div class="lg-field lg-reg lg-role" hidden><label for="lgRole">Tipo de cuenta</label><select id="lgRole"><option value="ciudadano">Ciudadano</option><option value="operador">Operador</option></select></div>' +
      field('lgName', 'user', 'text', 'Nombre completo', 'autocomplete="name"', 'lg-reg') +
      field('lgUser', 'user', 'text', 'Usuario o correo', 'autocomplete="username"') +
      field('lgMail', 'mail', 'email', 'Correo electrónico', 'autocomplete="email"', 'lg-reg') +
      field('lgPass', 'lock', 'password', 'Contraseña', 'autocomplete="current-password"') +
      '<p class="lg-error" id="lgError" role="alert"></p>' +
      '<button class="lg-btn" type="submit" id="lgSubmit">Iniciar sesión</button></form>' +
      '<div class="lg-or">O PRUEBA UNA CUENTA DE DEMO</div>' +
      '<div class="lg-demo">' + demos.map((d, i) => '<button type="button" class="lg-chip" data-i="' + i + '">' + d.label + '</button>').join('') + '</div>' +
      '<button type="button" class="lg-chip guide-open">Consultar la guía de residuos</button></section>' +
      '<p class="lg-hint">Jala la cuerda para encender la luz</p>' + GUIDE;
    document.body.appendChild(root);

    /* luciérnagas */
    const flies = document.createElement('div');
    flies.className = 'lg-flies';
    flies.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 16; i++) {
      const f = document.createElement('i');
      f.className = 'lg-fly';
      f.style.cssText = 'left:' + (Math.random() * 100).toFixed(1) + '%;top:' + (30 + Math.random() * 65).toFixed(1) + '%;--dx:' + Math.round(Math.random() * 80 - 40) + 'px;--dy:' + Math.round(-20 - Math.random() * 60) + 'px;--d:' + (7 + Math.random() * 7).toFixed(1) + 's;--delay:' + (Math.random() * 6).toFixed(1) + 's';
      flies.appendChild(f);
    }
    root.insertBefore(flies, root.firstChild);

    const $ = (s) => root.querySelector(s);
    const err = $('#lgError');
    const cord = $('#lgCord');
    let mode = 'login';

    const setLight = (on) => {
      root.classList.toggle('lg-off', !on);
      cord.setAttribute('aria-pressed', String(on));
      if (on) setTimeout(() => $('#lgUser').focus(), 500);
    };
    cord.addEventListener('click', () => {
      cord.classList.remove('lg-pull');
      void cord.offsetWidth;
      cord.classList.add('lg-pull');
      setLight(root.classList.contains('lg-off'));
    });

    const setMode = (m) => {
      mode = m;
      root.querySelectorAll('.lg-tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.mode === m)));
      root.querySelectorAll('.lg-reg').forEach((el) => (el.hidden = m !== 'register'));
      $('#lgTitle').textContent = m === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta';
      $('#lgSub').textContent = m === 'login' ? 'Ingresa tus datos para acceder a tu cuenta' : 'Elige tu rol. Usarás tu correo para iniciar sesión.';
      $('#lgUser').parentElement.hidden = m === 'register';
      $('#lgUser').disabled = m === 'register';
      $('#lgPass').autocomplete = m === 'login' ? 'current-password' : 'new-password';
      $('#lgSubmit').textContent = m === 'login' ? 'Iniciar sesión' : 'Crear cuenta';
      err.textContent = '';
    };
    const fail = (msg) => {
      err.textContent = msg;
      err.classList.remove('lg-shake');
      void err.offsetWidth;
      err.classList.add('lg-shake');
    };

    root.querySelector('.lg-tabs').addEventListener('click', (e) => {
      const t = e.target.closest('[data-mode]');
      if (t) setMode(t.dataset.mode);
    });
    root.querySelector('.lg-demo').addEventListener('click', (e) => {
      const b = e.target.closest('[data-i]');
      if (!b) return;
      const d = demos[+b.dataset.i];
      setMode('login');
      $('#lgUser').value = d.u;
      $('#lgPass').value = d.p;
      $('#lgPass').focus();
    });
    $('#lgForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const res =
        mode === 'login'
          ? RV.auth.login($('#lgUser').value, $('#lgPass').value)
          : RV.auth.register({ role: $('#lgRole').value, name: $('#lgName').value, email: $('#lgMail').value, password: $('#lgPass').value });
      if (res.error) return fail(res.error);
      root.classList.add('lg-out');
      setTimeout(() => root.remove(), 380);
      if (onSuccess) onSuccess(res.user);
    });
    const guide = $('.rv-guide');
    $('.guide-open').addEventListener('click', () => guide.showModal());
    $('#guideContinue').addEventListener('click', () => guide.close());
    guide.addEventListener('close', () => $('#lgUser').focus());
    guide.showModal();
  };
})();