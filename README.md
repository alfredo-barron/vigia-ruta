# VIGÍA Ruta · ¿Ya viene el camión? 🚛

App web para celular (PWA) que muestra **en tiempo real dónde va el camión de la basura** en Ciudad Valles, S.L.P., sobre el mapa real de la ciudad (OpenStreetMap).

- **Publicación (hosting):** Render, como *Static Site* gratuito.
- **Base de datos y tiempo real:** Supabase (PostgreSQL + Realtime), plan gratuito.

| Rol | Qué hace | Dónde se usa |
|---|---|---|
| 🏠 **Vecino** | Ve el camión en el mapa y cuántos minutos le faltan para llegar a su casa. Recibe el aviso “¡Saca tu basura!”, confirma si pasó, califica y reporta con foto. | Celular |
| 🚛 **Chofer** | Comparte la ubicación GPS del camión, marca colonias atendidas y avisa incidencias (camión lleno, avería). | Celular del chofer |
| 🖥️ **Panel municipal** | Mapa en vivo, reportes ciudadanos con seguimiento, respuestas de los vecinos y datos de la encuesta VIGÍA. | Computadora (PIN `1234`) |

---

## Paso 0 · Lo que necesitan

- Una cuenta de **GitHub** (gratis): <https://github.com>
- Una cuenta de **Supabase** (gratis, se puede entrar con la cuenta de GitHub): <https://supabase.com>
- Una cuenta de **Render** (gratis, se puede entrar con la cuenta de GitHub): <https://render.com>
- Esta carpeta descomprimida.

> Recomendación: un solo integrante del equipo crea las tres cuentas y comparte el acceso con los demás. Así todo queda en un solo lugar.

---

## Paso 1 · Subir el código a GitHub

1. En GitHub: **New repository** → nombre `vigia-ruta` → *Public* → **Create repository**.
2. En la página del repositorio vacío: **uploading an existing file**.
3. Arrastra **todo el contenido** de la carpeta: `index.html`, `README.md`, `sw.js`, `manifest.webmanifest`, `supabase.sql`, `render.yaml` y las carpetas `css`, `js` e `icons`.
   - Si GitHub no deja arrastrar carpetas desde tu navegador, usa **GitHub Desktop** o sube los archivos de cada carpeta escribiendo la ruta (por ejemplo `js/app.js`).
4. **Commit changes**.

---

## Paso 2 · Crear la base de datos en Supabase

1. En Supabase: **New project**.
   - Name: `vigia-ruta`
   - Database password: genera una y **guárdala** (no la pongas en el código).
   - Region: **East US (North Virginia)** o la más cercana disponible.
2. Espera 1 o 2 minutos a que el proyecto termine de crearse.
3. Menú izquierdo → **SQL Editor** → **New query**. Pega **todo** el contenido de `supabase.sql` → **Run**. Debe decir *Success. No rows returned*.
4. Revisa que se crearon las tablas: menú **Table Editor** → deben aparecer `unidades`, `reportes` y `confirmaciones`.
5. Copia los datos de conexión. Están en el botón **Connect** (arriba) o en **Project Settings → API / API Keys**:
   - **Project URL**: algo como `https://abcdefghijk.supabase.co`
   - **Llave pública**: aparece como *anon public* o como *publishable key*.
6. Abre `js/config.js` y pégalos:
   ```js
   supabase: {
     url: "https://abcdefghijk.supabase.co",
     anonKey: "eyJhbGciOi..."   // o sb_publishable_...
   },
   ```
7. Sube a GitHub el `js/config.js` modificado. En el repositorio entra a `js/config.js` → ✏️ *Edit* → pega → **Commit changes**.

> 🔐 **Muy importante:** usa solo la llave **pública** (*anon* / *publishable*). **Nunca** pongas la llave *service_role* / *secret* en el código. Esa da control total de la base de datos y cualquiera podría verla.

---

## Paso 3 · Publicar la app en Render

1. En Render: **New + → Static Site**.
2. Conecta tu cuenta de GitHub y elige el repositorio `vigia-ruta`.
3. Configura:
   - **Name:** `vigia-ruta`. La dirección quedará como `https://vigia-ruta.onrender.com`; si el nombre ya existe, Render agrega letras al final.
   - **Branch:** `main`
   - **Build Command:** déjalo **vacío**
   - **Publish Directory:** `.` (un punto)
4. **Create Static Site**. En 1 o 2 minutos aparece *Live* y la dirección de la app.
5. Abre la dirección en el celular. En la pantalla de inicio debe decir **“Conectado a Supabase”**.

✅ Cada vez que hagan un cambio en GitHub, Render vuelve a publicar la app **solo**.

> Alternativa: en Render, **New + → Blueprint**, elige el repositorio y usa el archivo `render.yaml` que ya viene incluido.

---

## Paso 4 · Instalarla en los celulares de los chicos

Compártanles la dirección, por ejemplo con un código QR en el pizarrón.

- **Android (Chrome):** abrir la dirección → menú ⋮ → **Instalar app** o **Agregar a la pantalla principal**.
- **iPhone (Safari):** abrir la dirección → botón **Compartir** → **Agregar a inicio**.

Al entrar por primera vez hay que **permitir la ubicación**. También conviene **permitir las notificaciones**, que se piden al activar los avisos.

---

## Paso 5 · Demostración en clase (guion de 5 minutos)

| Quién | Qué hace |
|---|---|
| **Alumno 1 (chofer)** | *Soy chofer* → Unidad 07 → su nombre → **Iniciar ruta** (permite la ubicación). Si están en el salón, mejor **🧪 Simular recorrido**. |
| **Alumno 2 (vecino)** | *Soy vecino* → elige su colonia → **Tocar en el mapa** cerca del centro → activa **Avisarme**. Ve al camión moverse y los minutos que faltan. |
| **Proyector (panel)** | *Panel municipal* → PIN `1234`. Se ve el camión en vivo y su recorrido. |
| **Alumno 2** | **📣 Reportar** → “Acumulación” → foto → Enviar. *Aparece al instante en el panel.* |
| **Alumno 1** | Toca **Camión lleno**. *Al vecino le aparece el retraso.* |
| **Alumno 1** | Escribe la colonia del vecino → **Marcar colonia como atendida**. *Al vecino le pregunta “¿Pasó el camión?”*. |
| **Proyector** | Cambia el reporte a “Resuelto” y muestra las calificaciones. |

---

## Antes de presentar (checklist)

- [ ] **Entrar a Supabase 1 o 2 días antes.** En el plan gratuito, los proyectos con muy poca actividad durante una semana se **pausan**. Si dice *Paused*, presiona **Restore** y espera unos minutos. Los datos no se pierden.
- [ ] Abrir la app en Render. La pantalla de inicio debe decir “Conectado a Supabase”.
- [ ] Probar el chofer con **Simular recorrido** y el vecino en otro celular.
- [ ] Borrar los datos de prueba: SQL Editor → `truncate unidades, reportes, confirmaciones;` → Run.
- [ ] Tener a la mano el **modo demo** como plan B por si falla internet. Se activa dejando `url` y `anonKey` vacíos y funciona en pestañas de la misma computadora.

---

## Probar en la computadora sin internet (modo demo)

```bash
python -m http.server 8000
```
Abrir `http://localhost:8000`. Con `config.js` vacío, los datos se comparten entre pestañas del mismo navegador. No la abras con doble clic (`file://`).

---

## ¿Cómo funciona? (resumen técnico)

```
 Celular CHOFER ──GPS──► Supabase (PostgreSQL) ──Realtime──► Celulares VECINOS
       ▲                        ▲    │                         │
       │                        │    └──────Realtime──────► PANEL municipal
       └──── incidencias ───────┘◄──── reportes / “¿pasó?” ───┘
                     App web publicada en Render (HTML + CSS + JavaScript)
```

- **Mapa:** Leaflet + mosaicos de OpenStreetMap, centrado en Ciudad Valles.
- **GPS del chofer:** `navigator.geolocation.watchPosition()`. Envía su posición cuando se mueve más de 15 m o pasan 10 s, y cada 30 s aunque esté parado.
- **Tiempo real:** el chofer actualiza su renglón en la tabla `unidades`. Supabase Realtime avisa del cambio a todos los celulares conectados.
- **Tiempo de llegada:** distancia camión–casa con la fórmula de **Haversine** × 1.35 (vueltas de las calles) ÷ 12 km/h (velocidad promedio con paradas). Si el camión está lleno se suman 15 min. Todo se ajusta en `js/config.js`.
- **“¿Ya pasó?”:** se pregunta si el camión estuvo a menos de 200 m de la casa y luego se alejó, o si el chofer marcó la colonia como atendida.
- **Fotos:** se reducen a 640 px en el celular antes de subirse.
- **PWA:** `manifest.webmanifest` + `sw.js` permiten instalarla como app.

### Tablas (ver `supabase.sql`)
| Tabla | Para qué | Columnas principales |
|---|---|---|
| `unidades` | Posición y estado de cada camión | `id, chofer, lat, lon, vel, ts, estado, colonia, retraso_hasta, atendidas` |
| `reportes` | Problemas reportados por vecinos | `id, ts, colonia, tipo, descripcion, foto, estado` |
| `confirmaciones` | “¿Pasó el camión?” y estrellas | `id, ts, colonia, unidad, paso, estrellas` |

### Archivos
```
index.html             pantallas de la app (inicio, vecino, chofer, panel)
css/app.css            estilos
js/config.js           ⚙️ configuración (Supabase, unidades, velocidades, PIN)
js/datos.js            conexión a Supabase o modo demo
js/app.js              lógica de vecino, chofer y panel
js/datos-encuesta.js   259 colonias y resultados de la encuesta VIGÍA
supabase.sql           tablas, permisos y tiempo real
render.yaml            configuración opcional para Render
manifest.webmanifest   datos para instalarla como app
sw.js                  service worker
```

---

## Problemas comunes

| Síntoma | Solución |
|---|---|
| Dice “Modo demo” en Render | `js/config.js` en GitHub no tiene la `url` o la `anonKey`. Revisa que hiciste *Commit*. |
| “No se pudo enviar la ubicación / el reporte” | El SQL no se ejecutó completo, o el proyecto de Supabase está **pausado**. Vuelve a correr `supabase.sql` o presiona **Restore**. |
| El vecino no ve moverse el camión | Revisa que el SQL haya corrido la parte **3) TIEMPO REAL**. En Supabase → *Database → Publications → supabase_realtime* deben estar las 3 tablas. |
| El GPS no funciona | La app debe abrirse con `https://` (Render) y hay que **permitir la ubicación** en el navegador. |
| El chofer deja de moverse en el mapa | Se apagó la pantalla o se cerró la app. La app intenta mantener la pantalla encendida; hay que dejarla abierta durante la ruta. |
| No se ven cambios nuevos | Recarga la página dos veces (el *service worker* guarda una copia) o borra los datos del sitio. |

---

## Limitaciones del prototipo

- **Reglas abiertas:** cualquiera con la dirección puede escribir. Una versión real usaría **Supabase Auth** para choferes y panel. El PIN `1234` no es seguridad real.
- **El chofer debe dejar la app abierta.** Para enviar la ubicación con la pantalla apagada se necesita una app nativa (Android/Kotlin o Flutter).
- **El tiempo es aproximado** porque usa línea recta. Mejora posible: rutas por calles con OSRM.
- **Avisos con la app cerrada:** requieren *push notifications* con un servidor; aquí llegan con la app abierta o en segundo plano reciente.
- **Plan gratuito de Supabase:** se pausa por inactividad. Para uso diario real se necesitaría un plan de pago o un servidor propio del municipio.
