/* RadarVerde · mapa base vectorial (sin teselas externas) + intento de teselas CARTO/OSM.
   Si las teselas cargan (p. ej. al abrir el archivo localmente), se muestran encima;
   si el entorno las bloquea, el esquema vectorial queda como mapa base. */
(function () {
  'use strict';
  const RV = window.RV;
  const U = RV.util;

  const scalePoly = (poly, s) => {
    const c = poly.reduce((a, p) => [a[0] + p[0] / poly.length, a[1] + p[1] / poly.length], [0, 0]);
    return poly.map((p) => [c[0] + (p[0] - c[0]) * s, c[1] + (p[1] - c[1]) * s]);
  };

  /* Proveedor de las calles reales: 'osm' (OpenStreetMap) o 'esri' (Esri World Street Map).
     Si las teselas salen con el mensaje "Access blocked", cambia 'osm' por 'esri'. */
  const TILE_PROVIDER = 'osm';
  const PROVIDERS = {
    osm: {
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      options: { maxZoom: 19, crossOrigin: false, referrerPolicy: 'strict-origin-when-cross-origin' },
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    },
    esri: {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      options: { maxZoom: 19, maxNativeZoom: 18, crossOrigin: false },
      attribution: 'Tiles © <a href="https://www.esri.com">Esri</a>'
    }
  };
  const P = PROVIDERS[TILE_PROVIDER] || PROVIDERS.osm;

  const basemap = (RV.basemap = { tilesOk: false, showTiles: true } /* arranca con las calles reales (OSM); el botón alterna con el esquema */);

  basemap.init = function (map) {
    const geo = RV.geo;
    map.createPane('basePane').style.zIndex = 150;
    const lp = map.createPane('labelPane');
    lp.style.zIndex = 380;
    lp.style.pointerEvents = 'none';

    const r = L.svg({ pane: 'basePane', padding: 0.6 });
    const o = (cls, extra) => Object.assign({ renderer: r, pane: 'basePane', interactive: false, className: cls }, extra || {});

    /* Tierra, isla y puerto */
    L.polygon(geo.land, o('bm-land', { weight: 1.2 })).addTo(map);
    L.polygon(geo.island, o('bm-land bm-island', { weight: 1 })).addTo(map);

    /* Relieve con curvas de nivel concéntricas */
    geo.hills.forEach((h) => {
      [1, 0.74, 0.5, 0.28].forEach((s, i) => L.polygon(scalePoly(h.poly, s), o('bm-hill bm-hill-' + i, { weight: 0.8 })).addTo(map));
    });
    L.polygon(geo.port, o('bm-port', { weight: 1 })).addTo(map);
    geo.piers.forEach((p) => L.polyline(p, o('bm-pier', { weight: 4 })).addTo(map));

    /* Río Manzanares */
    L.polyline(geo.river, o('bm-river', { weight: 3 })).addTo(map);

    /* Retícula menor: centro (calles y carreras) + barrios */
    const minor = [];
    const { calleMin, calleMax, carreraMin, carreraMax } = geo.GRID;
    for (let c = calleMin; c <= calleMax; c++) minor.push([geo.G(c, carreraMin), geo.G(c, carreraMax)]);
    for (let k = carreraMin; k <= carreraMax; k++) minor.push([geo.G(calleMin, k), geo.G(calleMax, k)]);
    geo.zones.forEach((z) => {
      for (let lat = z.lat[0]; lat <= z.lat[1] + 1e-9; lat += z.d[0]) minor.push([[lat, z.lng[0]], [lat, z.lng[1]]]);
      for (let lng = z.lng[0]; lng <= z.lng[1] + 1e-9; lng += z.d[1]) minor.push([[z.lat[0], lng], [z.lat[1], lng]]);
    });
    L.polyline(minor, o('bm-minor', { weight: 1.4 })).addTo(map);

    /* Vías: carcasa + relleno */
    const centroMain = [
      [geo.G(10, 1), geo.G(30, 1)], // Carrera 1 · Camellón
      [geo.G(10, 5), geo.G(30, 5)], // Carrera 5
      [geo.G(22, 1), geo.G(22, 19)] // Calle 22
    ];
    const secondary = Object.keys(geo.roads).filter((k) => !geo.primary.includes(k)).map((k) => geo.roads[k]);
    const primary = geo.primary.map((k) => geo.roads[k]).concat(centroMain);
    L.polyline(secondary, o('bm-road2-case', { weight: 5 })).addTo(map);
    L.polyline(primary, o('bm-road1-case', { weight: 7 })).addTo(map);
    L.polyline(secondary, o('bm-road2', { weight: 3.4 })).addTo(map);
    L.polyline(primary, o('bm-road1', { weight: 5 })).addTo(map);

    /* Rótulos */
    const label = (text, ll, cls, rot) =>
      L.marker(ll, {
        pane: 'labelPane',
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: 'bm-label ' + cls,
          iconSize: [0, 0],
          html: '<span' + (rot ? ' style="transform:translate(-50%,-50%) rotate(' + rot.toFixed(1) + 'deg)"' : '') + '>' + U.esc(text) + '</span>'
        })
      }).addTo(map);
    geo.labels.hoods.forEach(([t, ll]) => label(t, ll, 'lbl-hood'));
    geo.labels.sea.forEach(([t, ll]) => label(t, ll, 'lbl-sea'));
    geo.labels.hills.forEach(([t, ll]) => label(t, ll, 'lbl-hill'));
    geo.labels.poi.forEach(([t, ll]) => label(t, ll, 'lbl-poi'));
    geo.labels.streets.forEach(([t, a, b]) => {
      let rot = U.bearing(a, b) - 90;
      if (rot > 90) rot -= 180;
      if (rot < -90) rot += 180;
      label(t, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 'lbl-street', rot);
    });

    /* Clases de zoom para escalar trazos y rótulos por CSS */
    const container = map.getContainer();
    const setZ = () => {
      const z = map.getZoom();
      container.classList.toggle('z-lo', z < 13.75);
      container.classList.toggle('z-mid', z >= 13.75 && z < 15.5);
      container.classList.toggle('z-hi', z >= 15.5);
    };
    map.on('zoomend', setZ);
    setZ();

    /* Teselas de calles reales (sin API key): el proveedor se elige arriba en TILE_PROVIDER */
    const tiles = L.tileLayer(P.url, P.options);
    tiles.on('tileload', () => {
      if (basemap.tilesOk) return;
      basemap.tilesOk = true;
      container.classList.add('tiles-ok');
      map.attributionControl.addAttribution(P.attribution);
      basemap.onTilesReady && basemap.onTilesReady();
    });
    container.classList.toggle('tiles-hidden', !basemap.showTiles);
    tiles.addTo(map);

    /* OpenStreetMap bloquea las teselas si la página no envía Referer, y un archivo abierto con doble clic (file://) no lo envía */
    if (TILE_PROVIDER === 'osm' && location.protocol === 'file:') {
      setTimeout(() => {
        if (RV.ui && RV.ui.toast) {
          RV.ui.toast({
            type: 'info',
            title: 'Para ver las calles reales',
            msg: 'Abriste el archivo directamente y OpenStreetMap suele bloquear las calles así. Ejecuta «python -m http.server 8080» en la carpeta radarverde y entra a http://localhost:8080',
            duration: 14000
          });
        }
      }, 2500);
    }
    basemap.tiles = tiles;
    map.attributionControl.setPrefix('Leaflet');
    map.attributionControl.addAttribution('Esquema vial aproximado de Santa Marta · demo');
  };

  basemap.toggleTiles = function (map) {
    basemap.showTiles = !basemap.showTiles;
    map.getContainer().classList.toggle('tiles-hidden', !basemap.showTiles);
    return basemap.showTiles;
  };
})();