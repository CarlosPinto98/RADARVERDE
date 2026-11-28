/* RadarVerde · ajuste de rutas a las calles reales (servicio público de OSRM, sin clave) */
(function () {
  'use strict';
  const RV = window.RV;
  const snap = (RV.snap = {});

  const URL_BASE = 'https://router.project-osrm.org/route/v1/driving/';
  const CACHE_KEY = 'radarverde.snap.cache';
  const MAX_CACHE = 15;
  const GAP = 1100; // el servidor de demostración pide no pasar de 1 petición por segundo
  const mem = new Map();
  let lastAt = 0;
  let chain = Promise.resolve();
  let warned = false;

  try {
    const saved = JSON.parse(window.localStorage.getItem(CACHE_KEY));
    if (saved && typeof saved === 'object') Object.keys(saved).forEach((k) => mem.set(k, saved[k]));
  } catch (e) {}
  const saveCache = () => {
    try {
      const o = {};
      Array.from(mem.keys()).slice(-MAX_CACHE).forEach((k) => (o[k] = mem.get(k)));
      window.localStorage.setItem(CACHE_KEY, JSON.stringify(o));
    } catch (e) {}
  };

  snap.key = (points, closed) => points.map((p) => p[0].toFixed(5) + ',' + p[1].toFixed(5)).join('|') + (closed ? '#c' : '');

  const credit = () => {
    const mv = RV.mapview;
    if (snap.credited || !mv || !mv.map) return;
    snap.credited = true;
    mv.map.attributionControl.addAttribution('Rutas © <a href="https://project-osrm.org">OSRM</a> · datos © OpenStreetMap');
  };

  const warn = () => {
    if (warned) return;
    warned = true;
    if (RV.ui && RV.ui.toast) {
      RV.ui.toast({ type: 'warning', title: 'Ruta sin ajustar a las calles', msg: 'No se pudo conectar con el servicio de rutas. El trazado queda en línea recta; vuelve a intentarlo con conexión.', duration: 8000 });
    }
  };

  /* una petición a la vez, separadas al menos GAP milisegundos */
  const request = (pts, closed) => {
    const run = async () => {
      const wait = lastAt + GAP - Date.now();
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      lastAt = Date.now();
      const coords = (closed ? pts.concat([pts[0]]) : pts).map((p) => p[1].toFixed(6) + ',' + p[0].toFixed(6)).join(';');
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => ctl && ctl.abort(), 12000);
      try {
        const res = await fetch(URL_BASE + coords + '?overview=full&geometries=geojson&steps=false', ctl ? { signal: ctl.signal } : undefined);
        if (!res.ok) return null;
        const data = await res.json();
        const g = data && data.code === 'Ok' && data.routes && data.routes[0] && data.routes[0].geometry && data.routes[0].geometry.coordinates;
        if (!g || g.length < 2) return null;
        const line = g.map((c) => [+c[1].toFixed(6), +c[0].toFixed(6)]);
        if (closed) line[line.length - 1] = line[0].slice();
        return line;
      } catch (e) {
        return null;
      } finally {
        clearTimeout(timer);
      }
    };
    const p = chain.then(run, run);
    chain = p;
    return p;
  };

  /* Devuelve la ruta pegada a las calles como [[lat, lng], ...], o null si no se pudo */
  snap.route = async function (points, closed) {
    const pts = points.map((p) => [p[0], p[1]]);
    if (pts.length < 2) return null;
    const isClosed = !!closed && pts.length > 2;
    const k = snap.key(pts, isClosed);
    let line = mem.get(k) || null;
    if (!line) {
      line = await request(pts, isClosed);
      if (line) {
        mem.set(k, line);
        saveCache();
      } else {
        warn();
      }
    }
    if (line) credit();
    return line ? line.map((p) => p.slice()) : null;
  };
})();