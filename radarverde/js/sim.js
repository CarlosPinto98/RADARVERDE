/* RadarVerde · simulador de recorrido de camiones y geocerca de proximidad */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const ui = RV.ui;
  const S = () => RV.store.state;

  const KEY = 'radarverde.demo.sim';
  const BASE = 9; // m/s en el mapa a velocidad x1
  const REAL = 5.5; // m/s (≈20 km/h) para estimar la llegada real
  const START_FRAC = { t1: 0.04, t2: 0.32, t3: 0.55 };

  const sim = (RV.sim = { pos: {}, prep: {}, inside: {}, follow: null, demo: null, subs: new Set(), _hot: false });

  const hashFrac = (id) => {
    let h = 0;
    for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
    return (h % 1000) / 1000;
  };

  sim.prepRoutes = function () {
    sim.prep = {};
    S().routes.forEach((r) => {
      if (r.path && r.path.length > 1) sim.prep[r.id] = U.prepPath(r.path);
    });
  };

  sim.posOf = function (id, prep) {
    let p = sim.pos[id];
    if (!p) {
      const f = START_FRAC[id] != null ? START_FRAC[id] : hashFrac(id);
      p = sim.pos[id] = { d: f * prep.total, dir: 1 };
    }
    if (p.d > prep.total || p.d < 0) p.d = ((p.d % prep.total) + prep.total) % prep.total;
    return p;
  };

  sim.position = function (t) {
    const prep = sim.prep[t.routeId];
    if (!prep) return { ll: S().routes[0] ? S().routes[0].path[0] : [11.24, -74.21], bearing: 0 };
    return U.pointAt(prep, sim.posOf(t.id, prep).d);
  };
  sim.progress = function (id) {
    const t = RV.store.truck(id);
    if (!t) return null;
    const prep = sim.prep[t.routeId];
    if (!prep || t.status !== 'en_ruta') return null;
    return sim.posOf(id, prep).d / (prep.total || 1);
  };
  sim.isMoving = (t) => t.status === 'en_ruta' && t.active && !S().sim.paused && !!sim.prep[t.routeId];
  sim.anyInside = () => sim._hot;

  /* Recalcula silenciosamente quién está dentro del radio (sin disparar alertas) */
  sim.resetInside = function () {
    const c = S().citizen;
    sim.inside = {};
    if (!c.home) return;
    S().trucks.forEach((t) => {
      const prep = sim.prep[t.routeId];
      if (!prep || t.status !== 'en_ruta') return;
      const ll = U.pointAt(prep, sim.posOf(t.id, prep).d).ll;
      sim.inside[t.id] = U.dist(ll, c.home.ll) <= c.radius;
    });
  };

  /* Distancia por la ruta hasta entrar al radio del domicilio (-1 si no entra) */
  sim.aheadToEntry = function (t) {
    const c = S().citizen;
    const prep = sim.prep[t.routeId];
    if (!prep || !c.home) return -1;
    const p = sim.posOf(t.id, prep);
    for (let s = 0; s <= prep.total; s += 20) {
      let d = p.d + p.dir * s;
      if (prep.closed) d = ((d % prep.total) + prep.total) % prep.total;
      else if (d > prep.total || d < 0) break;
      if (U.dist(U.pointAt(prep, d).ll, c.home.ll) <= c.radius) return s;
    }
    return -1;
  };

  sim.info = function (t) {
    const prep = sim.prep[t.routeId];
    if (!prep) return null;
    const p = sim.posOf(t.id, prep);
    const c = S().citizen;
    const ll = U.pointAt(prep, p.d).ll;
    const homeDist = c.home ? U.dist(ll, c.home.ll) : null;
    const ahead = sim.aheadToEntry(t);
    const v = BASE * S().sim.speed;
    return {
      truck: t,
      route: RV.store.route(t.routeId),
      pct: p.d / (prep.total || 1),
      homeDist,
      inside: homeDist != null && homeDist <= c.radius,
      ahead,
      etaRealMin: ahead >= 0 ? ahead / REAL / 60 : null,
      etaSimSec: ahead >= 0 && v > 0 ? ahead / v : null,
      moving: sim.isMoving(t)
    };
  };

  /* Camión de referencia para el ciudadano: el de la simulación o el más cercano */
  sim.focusInfo = function () {
    const st = S();
    if (sim.demo) {
      const t = RV.store.truck(sim.demo.truckId);
      if (t) return sim.info(t);
    }
    let best = null;
    st.trucks.forEach((t) => {
      if (t.status !== 'en_ruta' || !sim.prep[t.routeId]) return;
      const i = sim.info(t);
      if (i && (best == null || i.homeDist < best.homeDist)) best = i;
    });
    return best;
  };

  const fireAlert = (t) => {
    const st = S();
    const r = RV.store.route(t.routeId);
    const radius = st.citizen.radius;
    const entry = { id: U.uid('al'), ts: Date.now(), plate: t.plate, route: r ? r.name : '', color: r ? r.color : '#64748B', radius };
    RV.store.update('alerts', (s) => {
      s.citizen.alertLog = [entry].concat(s.citizen.alertLog || []).slice(0, 6);
    });
    if (sim.demo && sim.demo.truckId === t.id) sim.demo.fired = true;
    if (RV.app && RV.app.role === 'ciudadano') {
      const short = r ? r.name.split('·')[0].trim() : 'ruta';
      ui.toast({
        type: 'alert',
        title: '¡Atención! El camión de la ' + short + ' está a menos de ' + U.fmtDist(radius) + ' de tu domicilio',
        msg: 'Placa ' + t.plate + ' · Saca tus residuos separados ahora.',
        actions: [{ label: 'Ver camión', primary: true, onClick: () => RV.mapview.focusTruck(t.id) }]
      });
      if (st.citizen.sound) ui.chime();
    }
    sim.subs.forEach((fn) => fn({ type: 'alert', truck: t }));
  };

  sim.startDemo = function (routeId, speed, follow) {
    const st = S();
    const c = st.citizen;
    if (!c.home) return { error: 'Primero registra tu domicilio.' };
    const t = st.trucks.find((x) => x.routeId === routeId && x.status === 'en_ruta');
    if (!t) return { error: 'Esta ruta no tiene un camión en servicio. Asígnale uno desde la vista Administrador.' };
    const prep = sim.prep[routeId];
    if (!prep) return { error: 'La ruta no tiene trazado.' };
    const entry = U.firstEntry(prep, c.home.ll, c.radius);
    let start = 0;
    if (entry >= 0) {
      start = entry - 1100;
      if (start < 0) start = prep.closed ? start + prep.total : 0;
      for (let k = 0; k < 30 && U.dist(U.pointAt(prep, start).ll, c.home.ll) <= c.radius; k++) {
        start -= 120;
        if (start < 0) start = prep.closed ? start + prep.total : 0;
      }
    }
    sim.pos[t.id] = { d: start, dir: 1 };
    sim.inside[t.id] = false;
    sim.demo = { truckId: t.id, routeId, entry, fired: false, startedAt: Date.now() };
    sim.follow = follow ? t.id : null;
    RV.store.update(['trucks', 'sim'], (s) => {
      const tt = s.trucks.find((x) => x.id === t.id);
      if (tt) tt.active = true;
      s.sim.speed = speed;
      s.sim.paused = false;
    });
    if (follow) RV.mapview.focusLL(U.pointAt(prep, start).ll, 15.5);
    return { truck: t, entry };
  };
  sim.stopDemo = function () {
    sim.demo = null;
    sim.follow = null;
    sim.subs.forEach((fn) => fn({ type: 'demo' }));
  };
  sim.setFollow = (on) => {
    sim.follow = on && sim.demo ? sim.demo.truckId : null;
  };

  sim.setSpeed = (x) =>
    RV.store.update('sim', (s) => {
      s.sim.speed = x;
    });
  sim.togglePause = () =>
    RV.store.update('sim', (s) => {
      s.sim.paused = !s.sim.paused;
    });
  sim.resetPositions = function () {
    sim.pos = {};
    sim.demo = null;
    sim.follow = null;
    U.lsDel(KEY);
    sim.resetInside();
    RV.store.emit('sim');
  };
  sim.onTick = (fn) => {
    sim.subs.add(fn);
    return () => sim.subs.delete(fn);
  };

  const save = () => {
    const out = {};
    Object.keys(sim.pos).forEach((k) => (out[k] = { d: Math.round(sim.pos[k].d), dir: sim.pos[k].dir }));
    U.lsSet(KEY, JSON.stringify(out));
  };

  let lastTs = 0, lastTick = 0, lastSave = 0, lastFollow = 0;
  function loop(ts) {
    const dt = lastTs ? Math.min(0.1, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    const st = S();
    const speed = st.sim.speed;
    const paused = st.sim.paused;
    const home = st.citizen.home;
    const radius = st.citizen.radius;
    let anyIn = false;
    st.trucks.forEach((t) => {
      const prep = sim.prep[t.routeId];
      if (!prep || t.status !== 'en_ruta' || prep.total <= 0) return;
      const p = sim.posOf(t.id, prep);
      const moving = t.active && !paused;
      if (moving) {
        p.d += p.dir * BASE * speed * dt;
        if (prep.closed) p.d = ((p.d % prep.total) + prep.total) % prep.total;
        else {
          if (p.d > prep.total) {
            p.d = 2 * prep.total - p.d;
            p.dir = -1;
          }
          if (p.d < 0) {
            p.d = -p.d;
            p.dir = 1;
          }
        }
      }
      const ll = U.pointAt(prep, p.d).ll;
      RV.mapview.moveTruck(t.id, ll);
      if (home) {
        const inside = U.dist(ll, home.ll) <= radius;
        if (inside) anyIn = true;
        if (inside && !sim.inside[t.id] && moving) fireAlert(t);
        sim.inside[t.id] = inside;
      }
    });
    if (anyIn !== sim._hot) {
      sim._hot = anyIn;
      RV.mapview.setFenceHot(anyIn);
    }
    if (sim.follow && ts - lastFollow > 700) {
      lastFollow = ts;
      const m = RV.mapview.truckMarkers[sim.follow];
      if (m) {
        const ll = m.getLatLng();
        if (!RV.mapview.map.getBounds().pad(-0.28).contains(ll)) RV.mapview.map.panTo(ll, { animate: true, duration: 0.8 });
      }
    }
    if (ts - lastTick > 250) {
      lastTick = ts;
      sim.subs.forEach((fn) => {
        try {
          fn({ type: 'tick' });
        } catch (e) {
          console.error(e);
        }
      });
    }
    if (ts - lastSave > 2000) {
      lastSave = ts;
      save();
    }
    requestAnimationFrame(loop);
  }

  sim.init = function () {
    try {
      const raw = U.lsGet(KEY);
      if (raw) sim.pos = JSON.parse(raw) || {};
    } catch (e) {
      sim.pos = {};
    }
    sim.prepRoutes();
    RV.store.on(['routes', '*'], () => {
      sim.prepRoutes();
      sim.resetInside();
    });
    RV.store.on(['citizen'], () => sim.resetInside());
    sim.resetInside();
    requestAnimationFrame(loop);
  };
})();
