/* RadarVerde · componentes de interfaz: iconos, toasts, modales, sonido */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = (RV.ui = {});

  /* ---------- Iconos (trazos 24×24) ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
    truck: '<path d="M2.5 6h11v10h-11z"/><path d="M13.5 9h4.2l3.3 3.6V16h-7.5"/><circle cx="6.5" cy="17.5" r="1.9"/><circle cx="17" cy="17.5" r="1.9"/>',
    bin: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    recycle: '<path d="M7.2 19.5H4.4a1.4 1.4 0 0 1-1.2-2.1l2.6-4.5"/><path d="m3.4 11.6 2.4 1.3 1.3-2.4"/><path d="M9.2 6.6 11 3.5a1.4 1.4 0 0 1 2.4 0l2.6 4.5"/><path d="m16.6 5.6-.6 2.6-2.6-.6"/><path d="M17.8 13.4l2.7 4.5a1.4 1.4 0 0 1-1.2 2.1H14"/><path d="m15.8 17.8-1.9 2.1 1.9 2"/>',
    route: '<circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="5" r="2.2"/><path d="M8.2 19H16a3.5 3.5 0 0 0 0-7H8a3.5 3.5 0 0 1 0-7h7.8"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
    chat: '<path d="M21 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.6A8 8 0 1 1 21 11.5z"/>',
    bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    megaphone: '<path d="M3 10v4a1 1 0 0 0 1 1h3l8 5V4L7 9H4a1 1 0 0 0-1 1z"/><path d="M19 9a4 4 0 0 1 0 6"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 13h9l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>',
    pause: '<path d="M8.5 5v14M15.5 5v14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/>',
    crosshair: '<circle cx="12" cy="12" r="7.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    send: '<path d="M21 3 10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.4v.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    back: '<path d="m15 18-6-6 6-6"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/>',
    volume: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    inbox: '<path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
    radar: '<circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M8 16a5.7 5.7 0 0 1 0-8"/><path d="M16 8a5.7 5.7 0 0 1 0 8"/><path d="M5.2 18.8a9.6 9.6 0 0 1 0-13.6"/><path d="M18.8 5.2a9.6 9.6 0 0 1 0 13.6"/>',
    move: '<path d="M12 3v18M3 12h18"/><path d="m9 6 3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
    bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.1V16h5v-.1c0-.8.4-1.6 1.1-2.1A6 6 0 0 0 12 3z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
  };
  ui.icon = (name, cls = '') =>
    '<svg class="ic ' + cls + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[name] || '') + '</svg>';
  ui.paths = P;

  /* ---------- Píldoras de estado ---------- */
  ui.pill = (label, tone = 'muted', dot = true) =>
    '<span class="pill tone-' + tone + '">' + (dot ? '<i></i>' : '') + U.esc(label) + '</span>';
  ui.avatar = (person, size = 40) =>
    '<span class="avatar" style="--av:' + (person.color || '#0B8F6A') + ';--s:' + size + 'px">' + U.esc(U.initials(person.name)) + '</span>';
  ui.switchHtml = (id, checked, label) =>
    '<label class="switch" for="' + id + '"><input type="checkbox" id="' + id + '"' + (checked ? ' checked' : '') + '><span class="track"><span class="thumb"></span></span><span class="switch-label">' + label + '</span></label>';

  /* ---------- Toasts ---------- */
  ui.toast = function (opts) {
    const o = typeof opts === 'string' ? { title: opts } : opts;
    const type = o.type || 'success';
    const root = U.$('#toasts');
    const iconName = { success: 'check', info: 'info', warning: 'alert', danger: 'alert', alert: 'truck' }[type] || 'info';
    const el = U.html(
      '<div class="toast t-' + type + '" role="' + (type === 'alert' || type === 'danger' ? 'alert' : 'status') + '">' +
        '<span class="toast-ic">' + ui.icon(iconName) + '</span>' +
        '<div class="toast-body"><strong>' + U.esc(o.title || '') + '</strong>' + (o.msg ? '<p>' + U.esc(o.msg) + '</p>' : '') +
        '<div class="toast-actions"></div></div>' +
        '<button class="toast-x" aria-label="Cerrar aviso">' + ui.icon('x') + '</button></div>'
    );
    const actions = el.querySelector('.toast-actions');
    (o.actions || []).forEach((a) => {
      const b = U.html('<button class="btn btn-sm ' + (a.primary ? 'btn-primary' : 'btn-ghost') + '">' + U.esc(a.label) + '</button>');
      b.addEventListener('click', () => {
        a.onClick && a.onClick();
        close();
      });
      actions.appendChild(b);
    });
    if (!actions.children.length) actions.remove();
    let timer;
    const close = () => {
      clearTimeout(timer);
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    };
    el.querySelector('.toast-x').addEventListener('click', close);
    root.prepend(el);
    while (root.children.length > 4) root.lastElementChild.remove();
    const dur = o.duration != null ? o.duration : type === 'alert' ? 9000 : 3800;
    if (dur > 0) timer = setTimeout(close, dur);
    el.addEventListener('mouseenter', () => clearTimeout(timer));
    el.addEventListener('mouseleave', () => {
      if (dur > 0) timer = setTimeout(close, 2000);
    });
    return { close };
  };

  /* ---------- Modal ---------- */
  ui.modal = function ({ title, sub, body, wide, onClose, className = '' }) {
    const root = U.$('#modalRoot');
    const el = U.html(
      '<div class="modal-backdrop"><div class="modal ' + (wide ? 'wide ' : '') + className + '" role="dialog" aria-modal="true" aria-label="' + U.esc(title || 'Diálogo') + '">' +
        (title ? '<header class="modal-head"><div><h3>' + U.esc(title) + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><button class="icon-btn modal-x" aria-label="Cerrar">' + ui.icon('x') + '</button></header>' : '') +
        '<div class="modal-body"></div></div></div>'
    );
    const bodyEl = el.querySelector('.modal-body');
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else if (body) bodyEl.appendChild(body);
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      el.classList.add('out');
      setTimeout(() => el.remove(), 180);
      onClose && onClose();
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    el.addEventListener('mousedown', (e) => {
      if (e.target === el) close();
    });
    const x = el.querySelector('.modal-x');
    if (x) x.addEventListener('click', close);
    root.appendChild(el);
    setTimeout(() => {
      const f = el.querySelector('[data-autofocus]') || el.querySelector('input, textarea, button');
      f && f.focus();
    }, 30);
    return { el, body: bodyEl, close };
  };

  ui.confirm = function ({ title, msg, ok = 'Confirmar', danger = false }) {
    return new Promise((resolve) => {
      let answered = false;
      const m = ui.modal({
        title,
        className: 'confirm',
        body:
          '<p class="confirm-msg">' + U.esc(msg) + '</p><div class="row end gap"><button class="btn btn-ghost" data-v="0">Cancelar</button><button class="btn ' +
          (danger ? 'btn-danger' : 'btn-primary') + '" data-v="1" data-autofocus>' + U.esc(ok) + '</button></div>',
        onClose: () => {
          if (!answered) resolve(false);
        }
      });
      m.body.addEventListener('click', (e) => {
        const b = e.target.closest('[data-v]');
        if (!b) return;
        answered = true;
        resolve(b.dataset.v === '1');
        m.close();
      });
    });
  };

  /* ---------- Sonido de alerta (Web Audio, sin archivos) ---------- */
  let actx = null;
  ui.unlockAudio = () => {
    try {
      if (!actx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      }
      if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
    } catch (e) {
      actx = null;
    }
  };
  document.addEventListener('pointerdown', ui.unlockAudio);
  document.addEventListener('keydown', ui.unlockAudio);
  ui.chime = () => {
    try {
      if (!actx || actx.state !== 'running') return false;
      const t0 = actx.currentTime + 0.02;
      [[880, 0], [1174.7, 0.16], [1568, 0.32]].forEach(([f, dt]) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + dt);
        g.gain.exponentialRampToValueAtTime(0.22, t0 + dt + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt + 0.45);
        o.connect(g).connect(actx.destination);
        o.start(t0 + dt);
        o.stop(t0 + dt + 0.5);
      });
      return true;
    } catch (e) {
      return false;
    }
  };
})();
