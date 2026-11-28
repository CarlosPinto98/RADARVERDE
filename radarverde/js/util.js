/* RadarVerde · utilidades compartidas (DOM, formato, geometría) */
(function () {
  'use strict';
  const RV = (window.RV = window.RV || {});
  const U = (RV.util = {});

  /* ---------- DOM ---------- */
  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  U.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.html = (str) => {
    const t = document.createElement('template');
    t.innerHTML = str.trim();
    return t.content.firstElementChild;
  };
  U.uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 7) + Date.now().toString(36).slice(-4);
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  U.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };
  U.norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .trim();
  U.initials = (name) =>
    String(name || '?')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join('');

  /* ---------- Almacenamiento seguro ---------- */
  U.lsGet = (k) => {
    try {
      return window.localStorage.getItem(k);
    } catch (e) {
      return null;
    }
  };
  U.lsSet = (k, v) => {
    try {
      window.localStorage.setItem(k, v);
      return true;
    } catch (e) {
      return false;
    }
  };
  U.lsDel = (k) => {
    try {
      window.localStorage.removeItem(k);
    } catch (e) {}
  };

  /* ---------- Fechas y formato ---------- */
  U.DAYS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  U.DAYS_1 = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
  U.DAYS_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
  U.todayIdx = () => (new Date().getDay() + 6) % 7; // 0 = lunes

  U.fmtDays = (days) => {
    const d = [...(days || [])].sort((a, b) => a - b);
    if (!d.length) return 'Sin días asignados';
    if (d.length === 7) return 'Todos los días';
    const consecutive = d.every((v, i) => i === 0 || v === d[i - 1] + 1);
    if (consecutive && d.length >= 3) return U.DAYS[d[0]] + '–' + U.DAYS[d[d.length - 1]];
    return d.map((i) => U.DAYS[i]).join(', ');
  };
  U.fmtDist = (m) => {
    if (m == null || !isFinite(m)) return '—';
    if (m < 1000) return Math.round(m / 5) * 5 + ' m';
    return (m / 1000).toFixed(1).replace('.', ',') + ' km';
  };
  U.fmtTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false });
  };
  U.fmtRel = (ts) => {
    const s = Math.round((Date.now() - ts) / 1000);
    if (s < 45) return 'ahora';
    const m = Math.round(s / 60);
    if (m < 60) return 'hace ' + m + ' min';
    const h = Math.round(m / 60);
    if (h < 24) return 'hace ' + h + ' h';
    const d = Math.round(h / 24);
    return d === 1 ? 'ayer' : 'hace ' + d + ' días';
  };
  U.fmtStamp = (ts) => {
    const d = new Date(ts);
    const today = new Date();
    const same = d.toDateString() === today.toDateString();
    return same ? U.fmtTime(ts) : U.DAYS[(d.getDay() + 6) % 7] + ' ' + U.fmtTime(ts);
  };
  /* Próximo paso de una ruta (día y hora) */
  U.nextPass = (route) => {
    if (!route || !route.days || !route.days.length) return null;
    const now = new Date();
    const today = U.todayIdx();
    const [sh, sm] = (route.start || '06:00').split(':').map(Number);
    const [eh, em] = (route.end || '10:00').split(':').map(Number);
    const nowMin = now.getHours() * 60 + now.getMinutes();
    for (let add = 0; add < 8; add++) {
      const day = (today + add) % 7;
      if (!route.days.includes(day)) continue;
      if (add === 0) {
        if (nowMin < sh * 60 + sm) return { label: 'Hoy, desde las ' + route.start, today: true, live: false };
        if (nowMin <= eh * 60 + em) return { label: 'Hoy, en curso hasta las ' + route.end, today: true, live: true };
        continue;
      }
      const lbl = add === 1 ? 'Mañana' : U.DAYS_LONG[day][0].toUpperCase() + U.DAYS_LONG[day].slice(1);
      return { label: lbl + ', ' + route.start + '–' + route.end, today: false, live: false };
    }
    return null;
  };

  /* ---------- Geometría ---------- */
  const R = 6371008.8;
  const toRad = (d) => (d * Math.PI) / 180;
  U.dist = (a, b) => {
    const dLat = toRad(b[0] - a[0]);
    const dLng = toRad(b[1] - a[1]);
    const s =
      Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(s));
  };
  U.bearing = (a, b) => {
    const y = (b[1] - a[1]) * Math.cos(toRad((a[0] + b[0]) / 2));
    const x = b[0] - a[0];
    return (Math.atan2(y, x) * 180) / Math.PI; // 0 = norte, sentido horario
  };
  U.prepPath = (path) => {
    const cum = [0];
    for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + U.dist(path[i - 1], path[i]));
    const total = cum[cum.length - 1] || 0;
    const closed = path.length > 2 && U.dist(path[0], path[path.length - 1]) < 30;
    return { path, cum, total, closed };
  };
  U.pointAt = (prep, d) => {
    const { path, cum, total } = prep;
    if (path.length === 1) return { ll: path[0], bearing: 0 };
    d = U.clamp(d, 0, total);
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const segLen = cum[i] - cum[i - 1] || 1;
    const t = (d - cum[i - 1]) / segLen;
    const a = path[i - 1],
      b = path[i];
    return { ll: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], bearing: U.bearing(a, b) };
  };
  /* distancia punto-segmento en metros (aprox. equirectangular local) */
  U.distToSeg = (p, a, b) => {
    const kx = 111320 * Math.cos(toRad(p[0])),
      ky = 110574;
    const ax = (a[1] - p[1]) * kx,
      ay = (a[0] - p[0]) * ky;
    const bx = (b[1] - p[1]) * kx,
      by = (b[0] - p[0]) * ky;
    const dx = bx - ax,
      dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? -(ax * dx + ay * dy) / L2 : 0;
    t = U.clamp(t, 0, 1);
    const x = ax + dx * t,
      y = ay + dy * t;
    return Math.sqrt(x * x + y * y);
  };
  U.distToPath = (p, path) => {
    if (!path || !path.length) return Infinity;
    if (path.length === 1) return U.dist(p, path[0]);
    let m = Infinity;
    for (let i = 1; i < path.length; i++) m = Math.min(m, U.distToSeg(p, path[i - 1], path[i]));
    return m;
  };
  /* primera distancia recorrida en la que la ruta entra al radio del punto */
  U.firstEntry = (prep, p, radius, step = 12) => {
    for (let d = 0; d <= prep.total; d += step) {
      if (U.dist(U.pointAt(prep, d).ll, p) <= radius) return d;
    }
    return -1;
  };
  U.boundsOf = (pts) => {
    let s = 90,
      w = 180,
      n = -90,
      e = -180;
    pts.forEach((p) => {
      s = Math.min(s, p[0]);
      n = Math.max(n, p[0]);
      w = Math.min(w, p[1]);
      e = Math.max(e, p[1]);
    });
    return [
      [s, w],
      [n, e]
    ];
  };
})();
