/* RadarVerde · estado de la aplicación con persistencia en localStorage
   Temas de eventos: routes, trucks, containers, notices, recyclers, citizen, chat, suggestions, sim, '*' (todo) */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const KEY = 'radarverde.demo.state';
  const listeners = new Set();
  /* envía el estado a server.py (state.json); las peticiones van en fila para que gane siempre la última */
  let sending = Promise.resolve();
  const pushToServer = (json) => {
    sending = sending.then(() =>
      fetch('/api/state', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: json })
        .then((r) => { if (!r.ok) console.error('[RadarVerde] no se pudo guardar en el servidor', r.status); })
        .catch((e) => console.error('[RadarVerde] no se pudo guardar en el servidor', e))
    );
  };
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
      if (window.RV_SERVER) pushToServer(json);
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
      // Combina las fichas escritas por otras pestañas antes de modificar la actual.
      const raw = U.lsGet(KEY);
      if (raw) {
        try {
          const profiles = JSON.parse(raw).citizenProfiles;
          if (profiles) Object.assign(this.state.citizenProfiles, profiles);
        } catch (e) {}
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
    if (e.key !== KEY || !e.newValue) return;
    try {
      const s = JSON.parse(e.newValue);
      if (s && s.version === RV.SEED_VERSION) {
        store.state = migrate(s);
        store.emit('*');
      }
    } catch (err) {}
  });
})();