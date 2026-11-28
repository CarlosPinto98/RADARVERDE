# RadarVerde · Santa Marta (prototipo funcional)

Demo web para avisar a la ciudadanía cuándo pasa el camión de basura y conectar a los vecinos con recicladores de oficio. Funciona sin servidor ni claves de API: todo el estado vive en el navegador (`localStorage`).

## Cómo ejecutarlo

- **Opción rápida:** abre `radarverde-standalone.html` con doble clic (un solo archivo, sin dependencias).
- **Versión modular:** abre `index.html` directamente o sírvelo con cualquier servidor estático:
  `python3 -m http.server 8080` → http://localhost:8080
- Si hay conexión a internet, el mapa intenta cargar teselas de OpenStreetMap (CARTO Positron, sin API key). Si no cargan, queda el mapa base vectorial esquemático de Santa Marta incluido en el código. El botón «Ver esquema / Ver calles OSM» alterna entre ambos.

## Guion de demo (2 minutos)

1. **Ciudadano › Mi zona:** tu casa ya está registrada en la Calle 19 con Carrera 4. Pulsa **Simular recorrido del camión**: el camión de la Ruta Centro avanza y, al entrar al radio (300 m por defecto), aparece la alerta con sonido.
2. Cambia el radio con el slider, busca «Calle 22 # 5-30» o «Rodadero», o usa **Fijar mi casa aquí** y haz clic en el mapa. El pin de la casa también se puede arrastrar.
3. **Recicladores:** filtra por material y pulsa **Contactar / Solicitar recolección**. El reciclador responde solo (respuesta automática simulada) y acepta la solicitud.
4. **Mi perfil:** activa «¿Eres reciclador…?», elige materiales y teléfono y publica. Apareces de inmediato en el directorio.
5. **Reciclador:** bandeja con conversaciones reales de la demo; responde, acepta solicitudes y márcalas como completadas. Cambia «Actuando como» para ver otros perfiles.
6. **Administrador:** traza una ruta con clics en el mapa, registra un camión y vincúlalo, añade un contenedor con un clic y arrástralo, publica un aviso («Retraso de 30 min por lluvias») y vuelve a la vista Ciudadano para verlo como banner.
7. **Reiniciar demo** (barra superior) restaura los datos de prueba.

Truco: abre la demo en dos pestañas (una como Ciudadano y otra como Reciclador). Los mensajes se sincronizan entre pestañas.

## Estructura

```
index.html            Shell de la app (barra superior, riel, panel, mapa)
css/app.css           Sistema visual (tokens, componentes, mapa, responsivo)
vendor/leaflet.*      Leaflet 1.9.4 (local, BSD-2)
js/util.js            DOM, formato y geometría (haversine, distancia a ruta, punto a lo largo de la ruta)
js/seed.js            Geografía esquemática de Santa Marta, catálogos y datos de prueba
js/store.js           Estado + persistencia en localStorage + eventos + sincronización entre pestañas
js/ui.js              Iconos SVG, toasts, modales, confirmaciones, alerta sonora (Web Audio)
js/basemap.js         Mapa base vectorial (costa, cerros, río, vías, barrios) + teselas opcionales
js/mapview.js         Capas (rutas, contenedores, camiones, casa/geocerca, recicladores) y modos de dibujo
js/sim.js             Motor de simulación de camiones y detección de entrada a la geocerca
js/chat.js            Chat ciudadano ⇄ reciclador, solicitudes de recolección y respuestas automáticas
js/views/citizen.js   Vista Ciudadano
js/views/recycler.js  Vista Reciclador
js/views/admin.js     Vista Administrador (CRUD de rutas, camiones, contenedores, avisos)
js/app.js             Arranque, cambio de rol (#ciudadano, #reciclador, #administrador) y navegación
```

## Modelo de datos (localStorage `radarverde.demo.state`)

- `routes[]`: `id, name, color, days[0-6, lunes=0], start, end, path[[lat,lng]]`
- `trucks[]`: `id, plate, model, capacity, driver, routeId, status (en_ruta | estacion | mantenimiento), active`
- `containers[]`: `id, type (organico | reciclable | ordinario), status (disponible | casi_lleno | lleno | mantenimiento), ll, ref, capacity, emptiedAt`
- `recyclers[]`: `id, name, materials[], zone, phone, schedule, status, visible, active, ll, autoReply, isMine`
- `conversations[]`: `citizenId, recyclerId, messages[{from, kind: text | request, text, request?}], unreadCitizen, unreadRecycler`
- `notices[]`: `level (info | warning | critical), routeId | null, title, text, createdAt`
- `citizen`: `home {ll, label}, radius, sound, dismissed[], alertLog[]`
- Posiciones de los camiones: `radarverde.demo.sim`

## Límites del prototipo y camino a producción

- El mapa base es un esquema aproximado; la geocodificación solo entiende la retícula del centro (Calle 10–30 × Carrera 1–19) y una lista de barrios. En producción: geocodificador real (Nominatim propio, Pelias) y teselas servidas por la entidad.
- Los camiones se simulan sobre la polilínea. En producción: GPS en el vehículo → API (MQTT o WebSocket) → misma lógica de geocerca en el servidor.
- Las alertas son visuales y sonoras dentro de la página. En producción: notificaciones push (Web Push o FCM) y SMS para quien no use la app.
- Sin autenticación ni backend: los roles se cambian con el selector de demo.
