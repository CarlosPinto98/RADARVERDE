/* RadarVerde · geografía esquemática de Santa Marta y datos de prueba */
(function () {
  'use strict';
  const RV = (window.RV = window.RV || {});
  const U = RV.util;

  /* ------------------------------------------------------------------
     Retícula del centro: calles (E–O, crecen hacia el sur) y
     carreras (N–S, crecen hacia el oriente desde el mar).
     G(calle, carrera) -> [lat, lng]   (aproximación esquemática)
  ------------------------------------------------------------------ */
  const LAT10 = 11.247,
    DLAT = 0.00066,
    LNG1 = -74.2138,
    DLNG = 0.00095;
  const G = (calle, carrera) => [
    +(LAT10 - (calle - 10) * DLAT).toFixed(6),
    +(LNG1 + (carrera - 1) * DLNG).toFixed(6)
  ];
  const GRID = { calleMin: 10, calleMax: 30, carreraMin: 1, carreraMax: 19 };

  const geo = (RV.geo = { G, GRID });

  /* Línea de costa (norte -> sur). La tierra queda al oriente. */
  const coast = [
    [11.305, -74.203], [11.29, -74.201], [11.284, -74.2], [11.279, -74.199], [11.276, -74.1985],
    [11.273, -74.1948], [11.2712, -74.1958], [11.2695, -74.195], [11.268, -74.1928], [11.266, -74.1913],
    [11.2638, -74.1918], [11.2615, -74.195], [11.2603, -74.2], [11.2592, -74.206], [11.2576, -74.212],
    [11.2557, -74.217], [11.2527, -74.2214], [11.2502, -74.2233], [11.2483, -74.2207], [11.2478, -74.2172],
    [11.2469, -74.216], [11.246, -74.2151], [11.244, -74.2148], [11.241, -74.2149], [11.238, -74.2148],
    [11.2355, -74.2147], [11.2342, -74.2148], [11.232, -74.2156], [11.2295, -74.2172], [11.2272, -74.2198],
    [11.2252, -74.2238], [11.2233, -74.2288], [11.2202, -74.2334], [11.2168, -74.2352], [11.2145, -74.2328],
    [11.2125, -74.23], [11.21, -74.2287], [11.206, -74.2285], [11.202, -74.228], [11.1985, -74.2272],
    [11.196, -74.229], [11.1938, -74.233], [11.191, -74.2322], [11.1885, -74.2295], [11.1845, -74.2288],
    [11.1805, -74.2292], [11.175, -74.2302], [11.16, -74.233], [11.145, -74.235]
  ];
  geo.land = coast.concat([[11.145, -74.14], [11.305, -74.14]]);
  geo.island = (() => {
    const c = [11.2506, -74.2302], pts = [];
    for (let a = 0; a < 360; a += 30) {
      const r = 0.00055 + (a % 60 ? 0.00012 : 0);
      pts.push([c[0] + r * Math.cos((a * Math.PI) / 180), c[1] + r * 1.15 * Math.sin((a * Math.PI) / 180)]);
    }
    return pts;
  })();

  geo.hills = [
    { name: 'Cerros de Taganga', poly: [[11.2535, -74.2185], [11.2525, -74.212], [11.2515, -74.206], [11.2525, -74.2], [11.256, -74.1965], [11.259, -74.1985], [11.2578, -74.205], [11.256, -74.2115], [11.254, -74.216]] },
    { name: 'Cerro Ziruma', poly: [[11.2262, -74.22], [11.224, -74.2255], [11.2205, -74.2318], [11.2165, -74.233], [11.214, -74.23], [11.2128, -74.224], [11.214, -74.2175], [11.218, -74.214], [11.223, -74.215]] },
    { name: 'Colinas orientales', poly: [[11.274, -74.193], [11.27, -74.185], [11.262, -74.182], [11.256, -74.185], [11.252, -74.188], [11.248, -74.186], [11.247, -74.179], [11.256, -74.174], [11.27, -74.176], [11.28, -74.185], [11.279, -74.196]] },
    { name: 'Estribaciones de la Sierra Nevada', poly: [[11.22, -74.196], [11.215, -74.201], [11.208, -74.204], [11.199, -74.206], [11.19, -74.208], [11.185, -74.198], [11.19, -74.18], [11.205, -74.175], [11.218, -74.18], [11.223, -74.188]] }
  ];
  geo.port = [[11.2483, -74.2205], [11.2499, -74.2224], [11.2517, -74.221], [11.2527, -74.2182], [11.251, -74.215], [11.2486, -74.2156], [11.2478, -74.217]];
  geo.piers = [
    [[11.2496, -74.2219], [11.2479, -74.2246]],
    [[11.2487, -74.2203], [11.2469, -74.2228]],
    [[11.2478, -74.218], [11.2463, -74.2196]]
  ];
  geo.river = [[11.2342, -74.2148], [11.2328, -74.211], [11.2312, -74.206], [11.23, -74.2], [11.229, -74.195], [11.2268, -74.19], [11.225, -74.184], [11.224, -74.178], [11.2232, -74.171]];

  /* Vías principales y secundarias */
  geo.roads = {
    troncal: [[11.17, -74.2235], [11.185, -74.219], [11.196, -74.215], [11.205, -74.211], [11.214, -74.2065], [11.2215, -74.2], [11.2255, -74.1935], [11.2275, -74.1865], [11.229, -74.179], [11.23, -74.172], [11.233, -74.165]],
    libertador: [G(14, 5), G(14, 12), [11.2425, -74.199], [11.2395, -74.1945], [11.236, -74.189], [11.2325, -74.183], [11.2302, -74.1775], [11.229, -74.172]],
    ferrocarril: [[11.2496, -74.2085], [11.247, -74.203], [11.244, -74.197], [11.2405, -74.1915], [11.236, -74.188], [11.23, -74.187], [11.2228, -74.1885]],
    santaRita: [G(30, 5), [11.2305, -74.2085], [11.2268, -74.2045], [11.2232, -74.2005], [11.2215, -74.2]],
    taganga: [[11.247, -74.21], [11.249, -74.208], [11.252, -74.2045], [11.256, -74.2], [11.2595, -74.1955], [11.2625, -74.1915], [11.265, -74.1895], [11.2668, -74.1888]],
    bastidasTaganga: [[11.2635, -74.1872], [11.258, -74.19], [11.253, -74.1925], [11.249, -74.1945], [11.2455, -74.196], [11.2425, -74.199]],
    rodadero: [[11.205, -74.211], [11.2055, -74.216], [11.206, -74.221]],
    gaira: [[11.1995, -74.221], [11.1978, -74.2175], [11.196, -74.215]],
    puerto: [[11.2482, -74.2165], [11.2492, -74.2125], [11.249, -74.208]],
    malecon: [[11.2112, -74.2275], [11.209, -74.2272], [11.205, -74.227], [11.201, -74.2265], [11.1992, -74.2258]]
  };
  geo.primary = ['troncal', 'libertador', 'ferrocarril', 'santaRita'];

  /* Zonas residenciales con retícula menor */
  geo.zones = [
    { name: 'Pescaíto', lat: [11.2478, 11.2512], lng: [-74.213, -74.204], d: [0.0006, 0.0008] },
    { name: 'Bastidas', lat: [11.244, 11.2515], lng: [-74.1958, -74.1885], d: [0.0007, 0.0008] },
    { name: 'Los Almendros', lat: [11.234, 11.2408], lng: [-74.1955, -74.188], d: [0.0007, 0.0008] },
    { name: 'Bavaria', lat: [11.2268, 11.2322], lng: [-74.206, -74.1955], d: [0.0006, 0.0008] },
    { name: 'Mamatoco', lat: [11.227, 11.2345], lng: [-74.1845, -74.176], d: [0.0007, 0.0008] },
    { name: 'Gaira', lat: [11.1935, 11.202], lng: [-74.2195, -74.2105], d: [0.0007, 0.0008] },
    { name: 'El Rodadero', lat: [11.1992, 11.2105], lng: [-74.2258, -74.2208], d: [0.0007, 0.001] },
    { name: 'Taganga', lat: [11.2628, 11.2688], lng: [-74.1903, -74.1862], d: [0.0006, 0.0007] }
  ];

  geo.labels = {
    hoods: [
      ['Centro Histórico', G(17.2, 6.2)], ['Pescaíto', [11.2503, -74.2088]], ['Bastidas', [11.2482, -74.1921]],
      ['Los Almendros', [11.2374, -74.1917]], ['Jardín', G(24, 15)], ['Bavaria', [11.2296, -74.2008]],
      ['Mamatoco', [11.2322, -74.1802]], ['Taganga', [11.2672, -74.1882]], ['El Rodadero', [11.2048, -74.2234]],
      ['Gaira', [11.1972, -74.2148]], ['Puerto', [11.2505, -74.2192]]
    ],
    sea: [
      ['Mar Caribe', [11.231, -74.236]], ['Bahía de Santa Marta', [11.2405, -74.2196]], ['Bahía de Taganga', [11.2668, -74.1975]],
      ['Isla El Morro', [11.2495, -74.2302]]
    ],
    hills: [['Cerro Ziruma', [11.2196, -74.2245]], ['Cerros de Taganga', [11.2548, -74.2085]], ['Sierra Nevada', [11.2035, -74.1915]]],
    poi: [
      ['Catedral', G(16.5, 4.4)], ['Parque de los Novios', G(19.6, 3.4)], ['Mercado Público', G(11.4, 10.2)],
      ['Quinta de San Pedro Alejandrino', [11.2282, -74.1822]], ['Unimagdalena', [11.2226, -74.1886]], ['Marina', [11.2464, -74.2164]]
    ],
    streets: [
      ['Troncal del Caribe', [11.214, -74.2065], [11.2215, -74.2]],
      ['Av. del Libertador', [11.2395, -74.1945], [11.236, -74.189]],
      ['Av. del Ferrocarril', [11.247, -74.203], [11.244, -74.197]],
      ['Carrera 5', G(22, 5), G(25, 5)],
      ['Calle 22', G(22, 10), G(22, 13)],
      ['Camellón', G(16, 1), G(20, 1)],
      ['Vía a Taganga', [11.256, -74.2], [11.2595, -74.1955]]
    ]
  };

  /* Directorio de lugares para la búsqueda de direcciones */
  geo.places = [
    { name: 'Centro Histórico', ll: G(17, 4), alias: ['centro'] },
    { name: 'Catedral de Santa Marta', ll: G(16.5, 4.5), alias: ['catedral', 'basilica'] },
    { name: 'Parque de los Novios', ll: G(19.5, 3.5), alias: ['novios'] },
    { name: 'Camellón Rodrigo de Bastidas', ll: G(20, 1.2), alias: ['camellon', 'malecon', 'bahia'] },
    { name: 'Marina Santa Marta', ll: [11.2462, -74.214], alias: ['marina'] },
    { name: 'Mercado Público', ll: G(11.5, 10), alias: ['mercado'] },
    { name: 'Pescaíto', ll: [11.2496, -74.2085], alias: [] },
    { name: 'Bastidas', ll: [11.2478, -74.192], alias: [] },
    { name: 'Los Almendros', ll: [11.2372, -74.1915], alias: ['almendros'] },
    { name: 'Jardín', ll: G(24, 15), alias: ['el jardin'] },
    { name: 'Bavaria', ll: [11.2296, -74.2005], alias: [] },
    { name: 'Mamatoco', ll: [11.231, -74.18], alias: [] },
    { name: 'Quinta de San Pedro Alejandrino', ll: [11.2282, -74.1822], alias: ['quinta', 'san pedro'] },
    { name: 'Universidad del Magdalena', ll: [11.2228, -74.1885], alias: ['unimagdalena', 'universidad'] },
    { name: 'Taganga', ll: [11.266, -74.1885], alias: [] },
    { name: 'El Rodadero', ll: [11.205, -74.224], alias: ['rodadero'] },
    { name: 'Gaira', ll: [11.1978, -74.215], alias: [] }
  ];
  geo.zonesList = ['Centro Histórico', 'Pescaíto', 'Bastidas', 'Los Almendros', 'Jardín', 'Bavaria', 'Mamatoco', 'Taganga', 'El Rodadero', 'Gaira'];
  geo.bounds = [[11.168, -74.252], [11.29, -74.162]];

  /* ---------- Geocodificación local (sin servicios externos) ---------- */
  geo.search = (q) => {
    const n = U.norm(q);
    if (!n) return [];
    const out = [];
    const m = n.match(/(calle|cll|clle|cl|carrera|cra|kra|kr|cr|cra\.)\s*\.?\s*(\d{1,2})\s*[a-z]?\s*(?:#|no\.?|n°|nº|numero|con|x|y|-)\s*(\d{1,2})/);
    if (m) {
      const isCalle = /^c(alle|ll|lle|l)$/.test(m[1]);
      const calle = +(isCalle ? m[2] : m[3]);
      const carrera = +(isCalle ? m[3] : m[2]);
      if (calle >= GRID.calleMin && calle <= GRID.calleMax && carrera >= GRID.carreraMin && carrera <= GRID.carreraMax) {
        out.push({ name: 'Calle ' + calle + ' con Carrera ' + carrera, sub: 'Centro · retícula vial', ll: G(calle, carrera), kind: 'address' });
      } else {
        out.push({ name: 'Calle ' + calle + ' con Carrera ' + carrera, sub: 'Fuera de la retícula del centro en esta demo', ll: null, kind: 'invalid' });
      }
    }
    geo.places.forEach((p) => {
      const hay = [p.name].concat(p.alias).map(U.norm);
      if (hay.some((h) => h.includes(n) || (n.length > 3 && n.includes(h)))) out.push({ name: p.name, sub: 'Barrio o lugar de referencia', ll: p.ll, kind: 'place' });
    });
    return out.slice(0, 6);
  };
  geo.describe = (ll) => {
    const [lat, lng] = ll;
    const c = Math.round(10 + (LAT10 - lat) / DLAT);
    const k = Math.round(1 + (lng - LNG1) / DLNG);
    if (c >= GRID.calleMin && c <= GRID.calleMax && k >= GRID.carreraMin && k <= GRID.carreraMax) {
      return 'Calle ' + c + ' con Carrera ' + k + ', Centro';
    }
    let best = null, bd = Infinity;
    geo.places.forEach((p) => {
      const d = U.dist(ll, p.ll);
      if (d < bd) { bd = d; best = p; }
    });
    if (best && bd < 1600) return (bd < 250 ? '' : 'Cerca de ') + best.name;
    return 'Santa Marta · ' + lat.toFixed(4) + ', ' + lng.toFixed(4);
  };
  geo.zoneOf = (ll) => {
    let best = 'Centro Histórico', bd = Infinity;
    geo.places.forEach((p) => {
      if (!geo.zonesList.includes(p.name) && p.name !== 'Centro Histórico') return;
      const d = U.dist(ll, p.ll);
      if (d < bd) { bd = d; best = p.name; }
    });
    return best;
  };

  /* ---------- Catálogos ---------- */
  RV.MATERIALS = [
    { id: 'carton', label: 'Cartón' },
    { id: 'pet', label: 'Plástico PET' },
    { id: 'vidrio', label: 'Vidrio' },
    { id: 'chatarra', label: 'Chatarra' },
    { id: 'electronicos', label: 'Electrónicos' },
    { id: 'papel', label: 'Papel' },
    { id: 'aluminio', label: 'Aluminio' }
  ];
  RV.matLabel = (id) => (RV.MATERIALS.find((m) => m.id === id) || { label: id }).label;
  RV.CONTAINER_TYPES = {
    organico: { label: 'Orgánicos', short: 'Orgánico', color: '#15803D' },
    reciclable: { label: 'Reciclables', short: 'Reciclable', color: '#1D4ED8' },
    ordinario: { label: 'Ordinarios', short: 'Ordinario', color: '#334155' }
  };
  RV.CONTAINER_STATUS = {
    disponible: { label: 'Disponible', tone: 'ok' },
    casi_lleno: { label: 'Casi lleno', tone: 'warn' },
    lleno: { label: 'Lleno', tone: 'danger' },
    mantenimiento: { label: 'En mantenimiento', tone: 'muted' }
  };
  RV.TRUCK_STATUS = {
    en_ruta: { label: 'En ruta', tone: 'ok' },
    estacion: { label: 'En estación', tone: 'info' },
    mantenimiento: { label: 'Mantenimiento', tone: 'muted' }
  };
  RV.ROUTE_COLORS = ['#0D9488', '#4F46E5', '#C026D3', '#0284C7', '#65A30D', '#EA580C', '#DB2777', '#475569'];

  RV.SUGGESTION_CATS = {
    rutas: 'Rutas y horarios',
    contenedores: 'Contenedores',
    recicladores: 'Recicladores',
    app: 'La aplicación',
    otro: 'Otro tema'
  };

  /* ---------- Datos de prueba ---------- */
  RV.SEED_VERSION = 3;
  RV.seed = function () {
    const now = Date.now();
    const min = 60000, hr = 3600000;

    const routes = [
      {
        id: 'r_centro', name: 'Ruta Centro Histórico', color: '#0D9488', days: [0, 1, 2, 3, 4, 5], start: '06:00', end: '10:00',
        path: [G(11, 1), G(11, 10), G(17, 10), G(17, 5), G(27, 5), G(27, 1), G(11, 1)]
      },
      {
        id: 'r_norte', name: 'Ruta Norte · Pescaíto, Taganga y Bastidas', color: '#4F46E5', days: [0, 2, 4], start: '14:00', end: '18:00',
        path: [G(10, 5), [11.249, -74.208], [11.252, -74.2045], [11.256, -74.2], [11.2595, -74.1955], [11.2625, -74.1915], [11.265, -74.1895],
          [11.2668, -74.1888], [11.266, -74.1868], [11.2635, -74.1872], [11.258, -74.19], [11.253, -74.1925], [11.249, -74.1945],
          [11.2455, -74.196], [11.2425, -74.199], G(14, 12), G(14, 5), G(10, 5)]
      },
      {
        id: 'r_sur', name: 'Ruta Sur · El Rodadero y Gaira', color: '#C026D3', days: [1, 3, 5], start: '07:00', end: '11:00',
        path: [[11.205, -74.211], [11.2055, -74.216], [11.206, -74.221], [11.2098, -74.221], [11.2098, -74.2272], [11.205, -74.227],
          [11.201, -74.2265], [11.1992, -74.2258], [11.1995, -74.221], [11.1978, -74.2175], [11.196, -74.215], [11.205, -74.211]]
      }
    ];

    const trucks = [
            { id: 't1', plate: 'SNX 482', model: 'Compactador International 4300', capacity: 16, driver: 'Operador Demo', operatorId: 'u_operador', routeId: 'r_centro', status: 'en_ruta', active: true },
      { id: 't2', plate: 'TKR 917', model: 'Compactador Chevrolet FVR', capacity: 14, driver: 'Operador Demo', operatorId: 'u_operador', routeId: 'r_norte', status: 'en_ruta', active: true },
      { id: 't3', plate: 'SMA 305', model: 'Compactador Hino 500', capacity: 12, driver: 'Rafael Mendoza', operatorId: null, routeId: 'r_sur', status: 'en_ruta', active: true },
      { id: 't4', plate: 'TPN 228', model: 'Volqueta Kenworth T370', capacity: 10, driver: 'Édgar Charris', operatorId: null, routeId: null, status: 'mantenimiento', active: false }
    ];

    const containers = [
      { id: 'c1', type: 'organico', status: 'disponible', ll: G(11.6, 9.4), ref: 'Mercado Público, Calle 11 con Carrera 9', capacity: 1100, emptiedAt: now - 3 * hr },
      { id: 'c2', type: 'reciclable', status: 'casi_lleno', ll: G(19.3, 3.2), ref: 'Parque de los Novios, costado norte', capacity: 2400, emptiedAt: now - 26 * hr },
      { id: 'c3', type: 'ordinario', status: 'disponible', ll: G(22.4, 1.3), ref: 'Camellón Rodrigo de Bastidas, frente a la Calle 22', capacity: 1100, emptiedAt: now - 5 * hr },
      { id: 'c4', type: 'reciclable', status: 'disponible', ll: [11.2062, -74.2246], ref: 'El Rodadero, Carrera 2 con Calle 8', capacity: 2400, emptiedAt: now - 8 * hr },
      { id: 'c5', type: 'organico', status: 'mantenimiento', ll: [11.2476, -74.1948], ref: 'Bastidas, junto al polideportivo', capacity: 1100, emptiedAt: now - 52 * hr },
      { id: 'c6', type: 'ordinario', status: 'lleno', ll: [11.2652, -74.1898], ref: 'Taganga, entrada al malecón', capacity: 3200, emptiedAt: now - 30 * hr },
      { id: 'c7', type: 'reciclable', status: 'disponible', ll: [11.2233, -74.1893], ref: 'Universidad del Magdalena, portería principal', capacity: 2400, emptiedAt: now - 2 * hr },
      { id: 'c8', type: 'ordinario', status: 'casi_lleno', ll: [11.2312, -74.1806], ref: 'Mamatoco, plaza principal', capacity: 1100, emptiedAt: now - 20 * hr }
    ];

    const recyclers = [
      {
        id: 'rc1', name: 'Marleny Rodríguez', color: '#0B8F6A', materials: ['carton', 'pet', 'vidrio', 'papel'], zone: 'Centro Histórico',
        phone: '301 555 0142', schedule: 'Lun–Sáb · 6:00–14:00', status: 'disponible', visible: true, active: true, ll: [11.2418, -74.2068],
        bio: 'Recicladora de oficio desde 2011. Recojo en triciclo por todo el centro.', rating: 4.9, pickups: 312, autoReply: true, isMine: false
      },
      {
        id: 'rc2', name: 'Wilmer Pacheco', color: '#2563EB', materials: ['chatarra', 'electronicos', 'carton', 'aluminio'], zone: 'Bastidas',
        phone: '302 555 0187', schedule: 'Lun–Vie · 7:00–16:00', status: 'en_ruta', visible: true, active: true, ll: [11.2486, -74.1934],
        bio: 'Chatarra, electrodomésticos y aparatos dañados. Tengo carretilla para objetos grandes.', rating: 4.7, pickups: 188, autoReply: true, isMine: false
      },
      {
        id: 'rc3', name: 'Yuranis Barros', color: '#7C3AED', materials: ['pet', 'vidrio', 'aluminio', 'carton'], zone: 'El Rodadero',
        phone: '304 555 0119', schedule: 'Mar–Dom · 8:00–15:00', status: 'disponible', visible: true, active: true, ll: [11.2042, -74.2228],
        bio: 'Trabajo con hoteles y edificios de El Rodadero y Gaira. Vidrio y PET separados, por favor.', rating: 4.8, pickups: 241, autoReply: true, isMine: false
      }
    ];

    const citizen = {
      id: 'u_ana', name: 'Ana Martínez', email: 'ana.martinez@ejemplo.co',
      home: { ll: G(19, 4), label: 'Calle 19 con Carrera 4, Centro' },
      radius: 300, sound: true, dismissed: [], alertLog: []
    };

    const conversations = [
      {
        id: 'cv1', citizenId: 'u_ana', citizenName: 'Ana Martínez', citizenAddr: 'Calle 19 con Carrera 4, Centro', citizenLL: G(19, 4),
        recyclerId: 'rc1', unreadCitizen: 0, unreadRecycler: 0, updatedAt: now - 25 * hr,
        messages: [
          { id: 'm1', from: 'citizen', kind: 'text', text: 'Hola Marleny, tengo cuatro cajas de cartón de una mudanza. ¿Pasas por la Calle 19?', ts: now - 26 * hr },
          { id: 'm2', from: 'recycler', kind: 'text', text: '¡Hola Ana! Sí, paso por el Parque de los Novios en la mañana. Déjalas dobladas y te las recojo mañana a las 9.', ts: now - 25.6 * hr },
          { id: 'm3', from: 'citizen', kind: 'text', text: 'Perfecto, quedan en la portería. ¡Gracias!', ts: now - 25 * hr }
        ]
      },
      {
        id: 'cv2', citizenId: 'u_carlos', citizenName: 'Carlos Pérez', citizenAddr: 'Edificio Bahía, Calle 15 con Carrera 6', citizenLL: G(15, 6),
        recyclerId: 'rc1', unreadCitizen: 0, unreadRecycler: 2, updatedAt: now - 39 * min,
        messages: [
          { id: 'm4', from: 'citizen', kind: 'request', ts: now - 40 * min, text: 'Solicitud de recolección',
            request: { materials: ['carton', 'pet'], qty: '1 a 3 cajas o bolsas', slot: 'Mañana en la mañana', note: 'Portería del edificio, preguntar por don Álvaro.', status: 'pendiente' } },
          { id: 'm5', from: 'citizen', kind: 'text', text: 'Son botellas de gaseosa lavadas y cajas de una tienda.', ts: now - 39 * min }
        ]
      },
      {
        id: 'cv3', citizenId: 'u_daniela', citizenName: 'Daniela Cantillo', citizenAddr: 'Bastidas, Carrera 22 con Calle 12', citizenLL: [11.2468, -74.1912],
        recyclerId: 'rc2', unreadCitizen: 0, unreadRecycler: 1, updatedAt: now - 15 * min,
        messages: [
          { id: 'm6', from: 'citizen', kind: 'text', text: 'Buenas, ¿usted recibe una nevera vieja que ya no enfría?', ts: now - 2 * hr },
          { id: 'm7', from: 'recycler', kind: 'text', text: 'Sí señora, la chatarra grande la recojo con carretilla. ¿En qué dirección está?', ts: now - 1.8 * hr },
          { id: 'm8', from: 'citizen', kind: 'text', text: 'Carrera 22 con Calle 12, casa esquinera de rejas verdes.', ts: now - 15 * min }
        ]
      }
    ];

    const notices = [
      { id: 'n1', level: 'warning', routeId: 'r_norte', title: 'Retraso en la Ruta Norte', text: 'El paso por Taganga se retrasa 30 min por lluvias en la vía.', createdAt: now - 25 * min },
      { id: 'n2', level: 'info', routeId: null, title: 'Jornada de reciclaje', text: 'Este sábado recibimos electrónicos en el Parque de los Novios, de 8:00 a 12:00.', createdAt: now - 3 * hr }
    ];

    /* Sugerencias de la ciudadanía para la administración.
       status: nueva | leida | respondida ; seenByAuthor: el ciudadano ya vio la respuesta */
    const suggestions = [
      { id: 's1', authorId: 'u_carlos', authorName: 'Carlos Pérez', authorEmail: 'carlos.perez@ejemplo.co', category: 'contenedores',
        text: 'Sería bueno poner un contenedor de reciclables cerca del Edificio Bahía, en la Calle 15. El más cercano siempre está lleno.',
        status: 'nueva', reply: '', createdAt: now - 50 * min, repliedAt: null, seenByAuthor: true },
      { id: 's2', authorId: 'u_daniela', authorName: 'Daniela Cantillo', authorEmail: 'daniela.cantillo@ejemplo.co', category: 'rutas',
        text: 'En Bastidas el camión pasa muy tarde los jueves. ¿Se podría adelantar el horario de la Ruta Norte?',
        status: 'leida', reply: '', createdAt: now - 5 * hr, repliedAt: null, seenByAuthor: true },
      { id: 's3', authorId: 'u_ciudadano', authorName: 'Ciudadano demo', authorEmail: 'ciudadano@radarverde.demo', category: 'app',
        text: 'Me gustaría recibir un aviso cuando el camión esté a dos cuadras de mi casa.',
        status: 'respondida', reply: '¡Gracias! Ya puedes ajustar la distancia del aviso en «Mi zona». Seguimos mejorando la app.', createdAt: now - 28 * hr, repliedAt: now - 20 * hr, seenByAuthor: true }
    ];

    return {
      version: RV.SEED_VERSION,
      routes, trucks, containers, recyclers, citizen, conversations, notices, suggestions,
      myRecyclerId: null,
      sim: { speed: 3, paused: false }
    };
  };
})();
