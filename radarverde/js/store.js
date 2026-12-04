/* RadarVerde · estado de la aplicación con persistencia en localStorage
   Temas de eventos: routes, trucks, containers, notices, recyclers, citizen, chat, suggestions, sim, '*' (todo) */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const KEY = 'radarverde.demo.state';
  const listeners = new Set();
  let snapshot = '';
  let generation = 0;
  let pending = 0;
  let sending = Promise.resolve();
  let polling = false;

  function pushToServer(before, after) {
    generation++;
    pending++;
    sending = sending.then(async () => {
      let warned = false;
      for (;;) {
        try {
          const response = await fetch('/api/state', {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ before: JSON.parse(before || '{}'), after: JSON.parse(after) })
          });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          break;
        } catch (error) {
          if (!warned && RV.ui) RV.ui.toast({ type: 'warning', title: 'Guardado pendiente', msg: 'Comprueba el servidor y mantén abierta esta pestaña mientras se reintenta.' });
          warned = true;
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }
      pending--;
      if (!pending) refresh();
    });
  }

  function accept(raw) {
    const data = JSON.parse(raw);
    if (!data || data.version !== RV.SEED_VERSION) return;
    const state = migrate(data);
    const json = JSON.stringify(state);
    if (json === snapshot) return;
    store.state = state;
    snapshot = json;
    if (window.RV_SERVER) U.lsSet(KEY, json);
    store.emit('*');
  }

  async function refresh() {
    if (!window.RV_SERVER || pending || polling) return;
    const started = generation;
    polling = true;
    try {
      const response = await fetch('/api/state', { cache: 'no-store' });
      if (response.status !== 200) return;
      const raw = await response.text();
      if (!pending && started === generation) accept(raw);
    } catch (e) {
      // El siguiente ciclo reintenta cuando regrese la conexión.
    } finally { polling = false; }
  }
  /* Datos guardados antes de que existieran las sugerencias: se agregan sin borrar lo demás */
  const migrate = (s) => {
    if (!Array.isArray(s.suggestions)) s.suggestions = RV.seed().suggestions;
    /* camiones guardados antes de existir el rol Operador: se asigna el operador de demostración a los dos primeros */
    (s.trucks || []).forEach((t) => {
      if (!('operatorId' in t)) {
        t.operatorId = t.id === 't1' || t.id === 't2' ? 'u_operador' : null;
        if (t.operatorId) t.driver = 'Operador Demo';
      }
    });
    // Antes de separar las cuentas, el único domicilio pertenecía al perfil de demostración.
    if (!s.citizenProfiles) {
      s.citizenProfiles = { u_ciudadano: Object.assign(s.citizen, { myRecyclerId: s.myRecyclerId || null }) };
    }
    Object.defineProperties(s, {
      citizen: { enumerable: false, configurable: true, get() {
        const user = RV.auth && RV.auth.user();
        const id = user && user.role === 'ciudadano' ? user.id : 'u_ciudadano';
        let profile = s.citizenProfiles[id];
        if (!profile) {
          profile = { id, home: null, radius: 300, sound: true, dismissed: [], alertLog: [], myRecyclerId: null };
          s.citizenProfiles[id] = profile;
        }
        if (user && user.role === 'ciudadano') {
          profile.name = user.name;
          profile.email = user.email;
        }
        return profile;
      } },
      myRecyclerId: { enumerable: false, configurable: true,
        get() { return s.citizen.myRecyclerId; },
        set(value) { s.citizen.myRecyclerId = value; }
      }
    });
    return s;
  };

  const store = (RV.store = {
    state: null,
    persisted: true,

    load() {
      /* si el servidor (server.py) tiene un state.json, manda sobre el localStorage */
      const raw = window.RV_BOOT_STATE || U.lsGet(KEY);
      if (raw) {
        try {
          const s = JSON.parse(raw);
          if (s && s.version === RV.SEED_VERSION) {
            this.state = migrate(s);
            snapshot = JSON.stringify(this.state);
            if (window.RV_SERVER && (!window.RV_BOOT_STATE || JSON.stringify(JSON.parse(raw)) !== snapshot)) {
              pushToServer(window.RV_BOOT_STATE || '', snapshot);
            }
            return;
          }
        } catch (e) {}
      }
      this.state = migrate(RV.seed());
      this.save();
    },

    save() {
      const json = JSON.stringify(this.state);
      this.persisted = U.lsSet(KEY, json) || !!window.RV_SERVER;
      if (window.RV_SERVER && snapshot !== json) pushToServer(snapshot, json);
      snapshot = json;
    },

    /* Suscripción: topics = 'routes' | ['routes','trucks'] ; devuelve función para cancelar */
    on(topics, fn) {
      const set = new Set([].concat(topics));
      const l = { set, fn };
      listeners.add(l);
      return () => listeners.delete(l);
    },

    emit(topic, payload) {
      [...listeners].forEach((l) => {
        if (topic === '*' || l.set.has(topic) || l.set.has('*')) {
          try {
            l.fn(topic, payload);
          } catch (e) {
            console.error('[RadarVerde] listener error', e);
          }
        }
      });
    },

    /* Aplica un cambio, guarda y notifica */
    update(topic, mutator) {
      if (!window.RV_SERVER) {
        const raw = U.lsGet(KEY);
        if (raw && raw !== snapshot) accept(raw);
      }
      const r = mutator(this.state);
      this.save();
      [].concat(topic).forEach((t) => this.emit(t));
      return r;
    },

    reset() {
      this.state = migrate(RV.seed());
      this.save();
      this.emit('*');
    },

    /* --------- Consultas frecuentes --------- */
    route(id) {
      return this.state.routes.find((r) => r.id === id) || null;
    },
    truck(id) {
      return this.state.trucks.find((t) => t.id === id) || null;
    },
    recycler(id) {
      return this.state.recyclers.find((r) => r.id === id) || null;
    },
    conversation(id) {
      return this.state.conversations.find((c) => c.id === id) || null;
    },
    trucksOfRoute(routeId) {
      return this.state.trucks.filter((t) => t.routeId === routeId);
    },
    publicRecyclers() {
      return this.state.recyclers.filter((r) => r.active && r.visible);
    },
    citizenUnread() {
      const me = this.state.citizen.id;
      return this.state.conversations.filter((c) => c.citizenId === me).reduce((a, c) => a + (c.unreadCitizen || 0), 0);
    },
    recyclerUnread(rid) {
      return this.state.conversations.filter((c) => c.recyclerId === rid).reduce((a, c) => a + (c.unreadRecycler || 0), 0);
    }
  });

  /* Sincronización entre pestañas: abre la demo en dos ventanas (ciudadano y reciclador) */
  window.addEventListener('storage', (e) => {
    if (window.RV_SERVER || e.key !== KEY) return;
    try {
      const latest = U.lsGet(KEY);
      if (latest) accept(latest);
    } catch (err) {}
  });
  if (window.RV_SERVER) {
    setInterval(refresh, 1500);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
  }
})();
