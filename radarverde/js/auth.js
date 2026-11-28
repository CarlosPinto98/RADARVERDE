/* RadarVerde · autenticación de demostración (sin backend)
   Cuentas en localStorage; sesión en sessionStorage (una por pestaña).
   OJO: es solo para la demo. Todo vive en el navegador y no es seguridad real. */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;
  const KEY = 'radarverde.demo.auth';
  const SES = 'radarverde.demo.session';

  /* ofuscación simple (no es cifrado): evita guardar la clave en texto plano */
  const hash = (s) => {
    let h = 5381;
    const t = 'rv|' + s;
    for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };

  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  /* separa «Ana María Pérez Gómez» en nombres y apellidos (mitad y mitad) */
  const splitName = (full) => {
    const p = clean(full).split(' ').filter(Boolean);
    if (p.length < 2) return { firstName: p[0] || '', lastName: '' };
    const k = Math.ceil(p.length / 2);
    return { firstName: p.slice(0, k).join(' '), lastName: p.slice(k).join(' ') };
  };

  const seedUsers = () => [
    { id: 'u_admin', firstName: 'Administrador', lastName: 'Demo', name: 'Administrador Demo', username: 'admin', email: 'admin@radarverde.demo', role: 'administrador', pass: hash('admin123') },
    { id: 'u_operador', firstName: 'Operador', lastName: 'Demo', name: 'Operador Demo', username: 'operador', email: 'operador@radarverde.demo', role: 'operador', pass: hash('operador123') },
    { id: 'u_ciudadano', firstName: 'Ciudadano', lastName: 'Demo', name: 'Ciudadano Demo', username: 'ciudadano', email: 'ciudadano@radarverde.demo', role: 'ciudadano', pass: hash('ciudadano123') }
  ];

  const auth = (RV.auth = { users: [], session: null, DEMO: seedUsers().map((u) => ({ username: u.username, role: u.role })) });

  const ssGet = () => { try { return window.sessionStorage.getItem(SES); } catch (e) { return null; } };
  const ssSet = (v) => { try { v == null ? window.sessionStorage.removeItem(SES) : window.sessionStorage.setItem(SES, v); } catch (e) {} };

  /* Cuentas guardadas con versiones anteriores: el rol «reciclador» pasó a ser «operador» y el nombre se separó en nombres y apellidos */
  const migrate = () => {
    let changed = false;
    auth.users.forEach((u) => {
      if (u.role === 'reciclador') {
        u.role = 'operador';
        if (u.id === 'u_reciclador') {
          u.id = 'u_operador';
          u.username = 'operador';
          u.email = 'operador@radarverde.demo';
          u.pass = hash('operador123');
          u.name = 'Operador Demo';
          delete u.firstName;
          delete u.lastName;
        }
        changed = true;
      }
      if (!u.firstName && !u.lastName) {
        Object.assign(u, splitName(u.name));
        changed = true;
      }
    });
    if (changed) auth.save();
  };

  auth.load = function () {
    try { auth.users = JSON.parse(U.lsGet(KEY)) || []; } catch (e) { auth.users = []; }
    if (!auth.users.length) { auth.users = seedUsers(); auth.save(); }
    migrate();
    const id = ssGet();
    auth.session = id || null;
    if (auth.session && !auth.user()) auth.logout();
  };
  auth.save = () => U.lsSet(KEY, JSON.stringify(auth.users));
  auth.user = () => auth.users.find((u) => u.id === auth.session) || null;
  auth.role = () => (auth.user() || {}).role || null;

  /* identifier = usuario o correo */
  auth.demoAvailable = (username, password) => auth.users.some((u) => u.username === username && u.pass === hash(password));
  auth.login = function (identifier, password) {
    auth.load();
    const id = U.norm(identifier);
    if (!id || !password) return { error: 'Escribe tu usuario o correo y tu contraseña.' };
    const u = auth.users.find((x) => U.norm(x.username) === id || U.norm(x.email) === id);
    if (!u || u.pass !== hash(password)) return { error: 'Usuario o contraseña incorrectos.' };
    auth.session = u.id;
    ssSet(u.id);
    return { ok: true, user: u };
  };

  window.addEventListener('storage', (event) => {
    if (event.key === KEY) {
      const previous = auth.user();
      auth.load();
      if (previous && previous.role !== auth.role()) return window.location.reload();
      window.dispatchEvent(new Event('rv-accounts-changed'));
    }
  });
  const editableRole = (role) => ['ciudadano', 'operador'].includes(role);

  function saveAccount({ name, email, role = 'ciudadano', password = '', username }, existing) {
    name = clean(name);
    email = (email || '').trim();
    if (!editableRole(role)) return { error: 'Selecciona Ciudadano u Operador.' };
    if (!name || !email) return { error: 'Escribe el nombre y el correo.' };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Escribe un correo válido.' };
    if ((!existing || password) && password.length < 6) return { error: 'La contraseña debe tener al menos 6 caracteres.' };
    const personalAlias = existing && existing.username !== existing.email ? existing.username : null;
    username = personalAlias || (username || '').trim() || email;
    const others = auth.users.filter((u) => u !== existing);
    const taken = (key) => others.some((u) => [u.username, u.email].some((v) => U.norm(v) === U.norm(key)));
    if (taken(email)) return { error: 'Ese correo ya está registrado. Usa otro correo o inicia sesión.' };
    if (taken(username)) return { error: 'El nombre de usuario ya está en uso.' };
    const u = existing || { id: U.uid('u') };
    Object.assign(u, splitName(name), { name, email, username, role });
    if (password) u.pass = hash(password);
    if (!existing) auth.users.push(u);
    auth.save();
    return { ok: true, user: u };
  }

  auth.register = function (data) {
    auth.load();
    const res = saveAccount(data);
    if (res.ok) {
      auth.session = res.user.id;
      ssSet(auth.session);
    }
    return res;
  };

  auth.manageAccount = function (action, id, data) {
    auth.load();
    if (auth.role() !== 'administrador') return { error: 'Se requiere una cuenta de administrador.' };
    if (action === 'create') return saveAccount(data);
    const u = auth.users.find((item) => item.id === id);
    if (!u || !editableRole(u.role)) return { error: 'Esta cuenta no está disponible para edición.' };
    if (action === 'delete') {
      auth.users = auth.users.filter((item) => item.id !== id);
      auth.save();
    } else if (action === 'edit') {
      const result = saveAccount(data, u);
      if (result.error) return result;
    } else return { error: 'Acción desconocida.' };

    if (RV.store.state.trucks.some((truck) => truck.operatorId === id)) {
      RV.store.update('trucks', (state) => {
        state.trucks.filter((truck) => truck.operatorId === id).forEach((truck) => {
          if (action === 'delete' || u.role !== 'operador') {
            truck.operatorId = null;
            truck.driver = '';
          } else truck.driver = u.name;
        });
      });
    }
    return { ok: true };
  };

  /* cada persona puede cambiar sus nombres y apellidos cuando quiera */
  auth.updateProfile = function (id, { firstName, lastName }) {
    auth.load();
    const u = auth.users.find((x) => x.id === id);
    if (!u) return { error: 'No se encontró tu cuenta.' };
    firstName = clean(firstName);
    lastName = clean(lastName);
    if (!firstName) return { error: 'Escribe tus nombres.' };
    if (!lastName) return { error: 'Escribe tus apellidos.' };
    if (firstName.length > 40 || lastName.length > 40) return { error: 'Los nombres y los apellidos pueden tener hasta 40 caracteres cada uno.' };
    u.firstName = firstName;
    u.lastName = lastName;
    u.name = firstName + ' ' + lastName;
    auth.save();
    return { ok: true, user: u };
  };

  auth.logout = function () { auth.session = null; ssSet(null); };
})();