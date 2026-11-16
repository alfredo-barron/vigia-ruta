/* =========================================================
   VIGÍA Ruta · app para vecinos, choferes y municipio
   ========================================================= */
const CFG = window.VIGIA_CONFIG;
const DB = window.VIGIA_STORE;
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hoy = () => new Date().toDateString();
const esHoy = ts => ts && new Date(ts).toDateString() === hoy();
const hora = ts => new Date(ts).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
const claveColonia = n => String(n).replace(/[.#$\[\]\/]/g, "_");
const LS = {
  get: (k, d) => { try { const v = localStorage.getItem("vigia_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem("vigia_" + k, JSON.stringify(v)); } catch (e) {} }
};
let vista = "inicio";
const UNI = Object.fromEntries(CFG.unidades.map(u => [u.id, u]));

// distancia en km entre dos puntos (fórmula de Haversine)
function distKm(a, b) {
  const R = 6371, rad = x => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function activa(u) {
  return u && u.lat != null && ["en_ruta", "lleno", "averia"].includes(u.estado) && (Date.now() - (u.ts || 0)) / 1000 < CFG.segundosSinSenal;
}
function minutosRetraso(u) { return u && u.retrasoHasta ? Math.max(0, (u.retrasoHasta - Date.now()) / 60000) : 0; }

/* ---------------- utilidades de interfaz ---------------- */
let toastT;
function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 3200); }
function abrir(id) { $(id).classList.add("on"); }
function cerrar(id) { $(id).classList.remove("on"); }
document.querySelectorAll(".modal").forEach(m => m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-close]")) m.classList.remove("on"); }));
$("dl-colonias").innerHTML = window.VIGIA_COLONIAS.map(c => `<option value="${esc(c)}">`).join("");
const coloniaValida = n => window.VIGIA_COLONIAS.find(c => c.toLowerCase() === String(n || "").trim().toLowerCase());

function crearMapa(el, opts = {}) {
  const m = L.map(el, { zoomControl: !!opts.zoom, attributionControl: true }).setView(CFG.centro, CFG.zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: "© OpenStreetMap"
  }).addTo(m);
  return m;
}
function iconoCamion(u, info) {
  const c = (UNI[u] && UNI[u].color) || "#0b0f0e";
  const cls = !activa(info) ? "off" : info.estado !== "en_ruta" ? "warn" : "";
  return L.divIcon({ className: "", html: `<div class="tk ${cls}" style="--c:${c}">🚛<b>${esc((UNI[u] && UNI[u].nombre.replace("Unidad ", "")) || u)}</b></div>`, iconSize: [60, 30], iconAnchor: [20, 15] });
}
const iconoCasa = L.divIcon({ className: "", html: `<div class="home">🏠</div>`, iconSize: [26, 26], iconAnchor: [13, 24] });

/* ---------------- avisos (banner, vibración, sonido, notificación) ---------------- */
let bannerT;
function avisar(titulo, cuerpo) {
  $("bn-t").textContent = titulo; $("bn-b").textContent = cuerpo;
  $("banner").classList.add("on"); clearTimeout(bannerT); bannerT = setTimeout(() => $("banner").classList.remove("on"), 7000);
  try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; o.connect(g); g.connect(ctx.destination); g.gain.setValueAtTime(.15, ctx.currentTime);
    o.start(); o.stop(ctx.currentTime + .25);
  } catch (e) {}
  if ("Notification" in window && Notification.permission === "granted" && navigator.serviceWorker) {
    navigator.serviceWorker.ready.then(r => r.showNotification(titulo, { body: cuerpo, icon: "icons/icon-192.png", vibrate: [200, 100, 200], tag: "vigia" })).catch(() => {});
  }
}

/* =========================================================
   DATOS EN VIVO (compartidos por las tres vistas)
   ========================================================= */
let UNIDADES = {}, REPORTES = {}, CONFIRM = {};
const rastros = {}; // historial de posiciones por unidad (solo en memoria)
DB.onUnidades(d => {
  UNIDADES = d;
  Object.entries(d).forEach(([id, u]) => {
    if (u.lat == null) return;
    const r = rastros[id] = rastros[id] || [];
    const last = r[r.length - 1];
    if (!last || last[0] !== u.lat || last[1] !== u.lon) { r.push([u.lat, u.lon]); if (r.length > 400) r.shift(); }
  });
  refrescar();
});
DB.onReportes(d => { REPORTES = d; if (vista === "panel") renderPanel(); });
DB.onConfirmaciones(d => { CONFIRM = d; if (vista === "panel") renderPanel(); });
setInterval(refrescar, 15000);
function refrescar() {
  if (vista === "vecino") renderVecino();
  if (vista === "panel") renderPanel();
  if (vista === "chofer") renderChoferEstado();
}

/* =========================================================
   NAVEGACIÓN
   ========================================================= */
function ir(v) {
  if (!["inicio", "vecino", "chofer", "panel"].includes(v)) v = "inicio";
  vista = v;
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("on", s.id === "s-" + v));
  if (location.hash.slice(1) !== v) history.replaceState(null, "", "#" + v);
  if (v !== "inicio") LS.set("rol", v);
  if (v === "vecino") iniciarVecino();
  if (v === "chofer") iniciarChofer();
  if (v === "panel") iniciarPanel();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if (b) ir(b.dataset.go); });
window.addEventListener("hashchange", () => { const h = location.hash.slice(1); if (h !== vista) ir(h); });
$("modo").innerHTML = DB.modo === "supabase"
  ? "Conectado a <b>Supabase</b>: los datos se comparten entre todos los celulares."
  : "<b>Modo demo</b>: los datos solo se comparten entre pestañas de este navegador. Configura Supabase en <code>js/config.js</code> para usar varios celulares.";
window.addEventListener("vigia-error", e => toast("⚠️ " + e.detail + ". Revisa tu conexión."));
DB.onConexion(ok => { if (DB.modo === "supabase" && $("p-live")) $("p-live").style.color = ok ? "" : "#a52219"; });

/* =========================================================
   VECINO
   ========================================================= */
let mV = null, casaMk = null; const mkV = {};
let casa = LS.get("casa", null), colonia = LS.get("colonia", null);
let alertas = LS.get("alertas", false);
const notificado = {}, distMin = {};
let preguntando = null, estrellasPend = null;

function iniciarVecino() {
  if (!mV) {
    mV = crearMapa("map-vecino");
    $("v-alert").checked = alertas; $("v-aviso-min").textContent = CFG.avisoMinutos;
  }
  setTimeout(() => mV.invalidateSize(), 50);
  pintarCasa();
  if (casa) mV.setView([casa.lat, casa.lon], 15);
  $("v-colonia").textContent = colonia || "Elegir colonia";
  if (!colonia || !casa) setTimeout(abrirModalColonia, 300);
  renderVecino();
}
function pintarCasa() {
  if (!mV) return;
  if (casa) { if (!casaMk) casaMk = L.marker([casa.lat, casa.lon], { icon: iconoCasa }).addTo(mV); else casaMk.setLatLng([casa.lat, casa.lon]); }
}
function renderVecino() {
  if (!mV) return;
  // marcadores de camiones
  Object.entries(UNIDADES).forEach(([id, u]) => {
    if (u.lat == null || u.estado === "fuera") { if (mkV[id]) { mV.removeLayer(mkV[id]); delete mkV[id]; } return; }
    if (!mkV[id]) mkV[id] = L.marker([u.lat, u.lon], { icon: iconoCamion(id, u), zIndexOffset: 500 }).addTo(mV);
    mkV[id].setLatLng([u.lat, u.lon]).setIcon(iconoCamion(id, u));
  });
  const box = $("v-eta");
  if (!casa) {
    box.innerHTML = `<div class="eta"><div class="big">🏠</div><div><b>Ubica tu casa</b><span>Así calculamos cuántos minutos le faltan al camión.</span></div></div>
      <button class="btn dark full" style="margin-top:10px" onclick="abrirModalColonia()">Elegir colonia y casa</button>`;
    return;
  }
  const activas = Object.entries(UNIDADES).filter(([, u]) => activa(u));
  if (!activas.length) {
    box.innerHTML = `<div class="eta"><div class="big">😴</div><div><b>No hay camiones en ruta ahora</b><span>Cuando un chofer inicie su ruta lo verás aquí en el mapa.</span></div></div>`;
    renderPregunta(); return;
  }
  // calcular tiempo estimado para cada unidad
  const calc = activas.map(([id, u]) => {
    const d = distKm(casa, u);
    const min = d * CFG.factorCalles / CFG.velocidadPromedioKmh * 60 + minutosRetraso(u);
    return { id, u, d, min };
  }).sort((a, b) => a.min - b.min);
  calc.forEach(c => {
    distMin[c.id] = Math.min(distMin[c.id] == null ? 99 : distMin[c.id], c.d);
    if (alertas && c.u.estado === "en_ruta" && c.min <= CFG.avisoMinutos && !notificado[c.id]) {
      notificado[c.id] = true;
      avisar("🔔 ¡Saca tu basura!", `${UNI[c.id] ? UNI[c.id].nombre : c.id} llega en ~${Math.max(1, Math.round(c.min))} min.`);
    }
    if (c.min > CFG.avisoMinutos + 8) notificado[c.id] = false;
    // ¿ya pasó? estuvo a menos de 200 m y ahora se alejó
    if (distMin[c.id] < 0.2 && c.d > 0.35 && !preguntando && !LS.get("preg_" + hoy(), false)) preguntando = c.id;
  });
  // ¿algún chofer marcó mi colonia como atendida hoy?
  if (colonia && !preguntando && !LS.get("preg_" + hoy(), false)) {
    Object.entries(UNIDADES).forEach(([id, u]) => {
      const a = u.atendidas && u.atendidas[claveColonia(colonia)];
      if (a && esHoy(a.ts)) preguntando = id;
    });
  }
  const c = calc[0], nom = UNI[c.id] ? UNI[c.id].nombre : c.id, ruta = UNI[c.id] ? UNI[c.id].ruta : "";
  let big, titulo, sub, chip;
  if (c.u.estado === "averia") { big = "⚠️"; titulo = "Camión detenido por avería"; sub = "El municipio fue avisado."; chip = `<span class="chip r">Detenido</span>`; }
  else if (c.d < 0.15) { big = "🚛"; titulo = "¡El camión está en tu calle!"; sub = "Sal con tus bolsas ahora."; chip = `<span class="chip g">● Aquí</span>`; }
  else {
    const m = Math.max(1, Math.round(c.min));
    big = m > 99 ? "+99" : `${m}<small> min</small>`;
    titulo = c.min <= CFG.avisoMinutos ? "¡Ya casi llega! Saca tu basura" : "El camión viene en camino";
    sub = `A ${c.d < 1 ? Math.round(c.d * 1000) + " m" : c.d.toFixed(1) + " km"} de tu casa · llegada aprox. ${hora(Date.now() + c.min * 60000)}`;
    chip = c.u.estado === "lleno" ? `<span class="chip a">⏱ Retraso: camión lleno</span>` : `<span class="chip b">● En camino</span>`;
  }
  box.innerHTML = `<div class="eta"><div class="big">${big}</div><div><b>${titulo}</b><span>${sub}</span></div></div>
    <div class="units-mini">${chip}<span class="chip">${esc(nom)} · ${esc(ruta)}</span>${c.u.chofer ? `<span class="chip">👤 ${esc(c.u.chofer)}</span>` : ""}${c.u.colonia ? `<span class="chip">📍 ${esc(c.u.colonia)}</span>` : ""}</div>
    <p class="hint">Tiempo aproximado: se calcula con la distancia y la velocidad promedio del camión.</p>`;
  renderPregunta();
}
function renderPregunta() {
  const box = $("v-ask");
  if (estrellasPend) {
    box.innerHTML = `<div class="ask"><b>¿Cómo calificas el servicio de hoy?</b><div class="stars">${[1, 2, 3, 4, 5].map(i => `<button data-star="${i}">★</button>`).join("")}</div></div>`;
    return;
  }
  if (!preguntando || LS.get("preg_" + hoy(), false)) { box.innerHTML = ""; return; }
  box.innerHTML = `<div class="ask"><b>¿Pasó el camión por tu calle hoy?</b><div class="row" style="margin-top:4px"><button class="btn green" data-paso="1">✓ Sí pasó</button><button class="btn red" data-paso="0">✗ No pasó</button></div></div>`;
}
$("v-ask").addEventListener("click", e => {
  const p = e.target.closest("[data-paso]"), s = e.target.closest("[data-star]");
  if (p) {
    const paso = p.dataset.paso === "1";
    LS.set("preg_" + hoy(), true);
    if (paso) { estrellasPend = { unidad: preguntando }; }
    else {
      DB.agregarConfirmacion({ ts: Date.now(), colonia: colonia || "", unidad: preguntando || "", paso: false, estrellas: 0 });
      DB.agregarReporte({ ts: Date.now(), colonia: colonia || "", tipo: "No pasó", desc: "El vecino respondió en la app que el camión no pasó por su calle.", foto: "", estado: "Nuevo", lat: casa ? casa.lat : null, lon: casa ? casa.lon : null });
      toast("Gracias. Se generó un reporte para el municipio.");
    }
    preguntando = null; renderPregunta();
  }
  if (s) {
    DB.agregarConfirmacion({ ts: Date.now(), colonia: colonia || "", unidad: estrellasPend.unidad || "", paso: true, estrellas: +s.dataset.star });
    estrellasPend = null; renderPregunta(); toast("¡Gracias por calificar! ⭐");
  }
});
$("v-alert").addEventListener("change", e => {
  alertas = e.target.checked; LS.set("alertas", alertas);
  if (alertas && "Notification" in window && Notification.permission === "default") Notification.requestPermission();
  if (alertas) toast(`Te avisaremos cuando falten ${CFG.avisoMinutos} minutos`);
});
$("v-center").onclick = () => { if (casa) mV.setView([casa.lat, casa.lon], 16); else abrirModalColonia(); };
$("v-colonia-btn").onclick = () => abrirModalColonia();

// ---- modal colonia / casa ----
let casaTmp = null;
function abrirModalColonia() {
  casaTmp = casa ? Object.assign({}, casa) : null;
  $("m-col-input").value = colonia || "";
  $("m-home-st").textContent = casaTmp ? "✅ Casa ubicada" : "Casa sin ubicar";
  abrir("m-colonia");
}
window.abrirModalColonia = abrirModalColonia;
$("m-gps").onclick = () => {
  if (!navigator.geolocation) return toast("Tu navegador no permite obtener la ubicación");
  $("m-home-st").textContent = "Buscando tu ubicación…";
  navigator.geolocation.getCurrentPosition(p => {
    casaTmp = { lat: p.coords.latitude, lon: p.coords.longitude };
    $("m-home-st").textContent = `✅ Ubicación obtenida (precisión ${Math.round(p.coords.accuracy)} m)`;
  }, err => { $("m-home-st").textContent = "No se pudo obtener la ubicación. Usa “Tocar en el mapa”."; }, { enableHighAccuracy: true, timeout: 15000 });
};
$("m-tap").onclick = () => {
  const col = $("m-col-input").value;
  cerrar("m-colonia"); toast("Toca en el mapa donde está tu casa");
  mV.once("click", ev => {
    casaTmp = { lat: ev.latlng.lat, lon: ev.latlng.lng };
    abrir("m-colonia"); $("m-col-input").value = col; $("m-home-st").textContent = "✅ Casa marcada en el mapa";
  });
};
$("m-save").onclick = () => {
  const c = coloniaValida($("m-col-input").value);
  if (!c) return toast("Elige una colonia de la lista");
  if (!casaTmp) return toast("Ubica tu casa con GPS o tocando el mapa");
  colonia = c; casa = casaTmp; LS.set("colonia", colonia); LS.set("casa", casa);
  $("v-colonia").textContent = colonia; pintarCasa(); mV.setView([casa.lat, casa.lon], 15);
  cerrar("m-colonia"); renderVecino();
};

// ---- reportes ----
const TIPOS = [["No pasó", "🚫"], ["Dejó basura", "🗑️"], ["Acumulación", "⛰️"], ["No respetó horario", "⏰"]];
let repTipo = null, repFoto = "";
$("r-tipos").innerHTML = TIPOS.map(([t, i]) => `<button class="opt" data-tipo="${t}"><span>${i}</span>${t}</button>`).join("");
$("r-tipos").addEventListener("click", e => {
  const b = e.target.closest("[data-tipo]"); if (!b) return; repTipo = b.dataset.tipo;
  document.querySelectorAll("#r-tipos .opt").forEach(o => o.classList.toggle("on", o === b)); $("r-send").disabled = false;
});
$("v-btn-reportar").onclick = () => {
  repTipo = null; repFoto = ""; $("r-send").disabled = true; $("r-desc").value = ""; $("r-col").value = colonia || "";
  document.querySelectorAll("#r-tipos .opt").forEach(o => o.classList.remove("on"));
  $("r-foto-lab").innerHTML = "📷 Agregar foto (opcional)"; abrir("m-reporte");
};
$("r-foto").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const fr = new FileReader();
  fr.onload = () => {
    const img = new Image();
    img.onload = () => { // reducir la foto para no llenar la base de datos
      const sc = Math.min(1, 640 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = img.width * sc; c.height = img.height * sc; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      repFoto = c.toDataURL("image/jpeg", .6); $("r-foto-lab").innerHTML = `<img src="${repFoto}" alt="foto">`;
    };
    img.src = fr.result;
  };
  fr.readAsDataURL(f);
});
$("r-send").onclick = () => {
  const col = coloniaValida($("r-col").value);
  if (!col) return toast("Elige una colonia de la lista");
  const k = DB.agregarReporte({ ts: Date.now(), colonia: col, tipo: repTipo, desc: $("r-desc").value.trim().slice(0, 300), foto: repFoto, estado: "Nuevo", lat: casa ? casa.lat : null, lon: casa ? casa.lon : null });
  cerrar("m-reporte"); toast("✅ Reporte enviado · folio " + folio(k));
};
const folio = k => "VG-" + String(k).slice(-5).toUpperCase();

// ---- mi colonia ----
$("v-btn-colonia").onclick = () => {
  const d = colonia && window.VIGIA_ENCUESTA[colonia];
  let html = `<h3>${esc(colonia || "Mi colonia")}</h3><p class="hint">Lo que dijeron los vecinos en la encuesta VIGÍA</p>`;
  if (d) {
    const p = x => Math.round(x / d[0] * 100);
    html += `<div class="card"><b>¿El camión pasa?</b> <span class="chip ${d[4] === "No pasa" ? "r" : d[4] === "Servicio irregular" ? "a" : ""}">${esc(d[4])}</span>
      <div class="bar3"><i style="width:${p(d[1])}%;background:var(--green)"></i><i style="width:${p(d[3])}%;background:var(--amber)"></i><i style="width:${p(d[2])}%;background:var(--red)"></i></div>
      <div class="legend"><span><i style="background:var(--green)"></i>Sí ${d[1]}</span><span><i style="background:var(--amber)"></i>A veces ${d[3]}</span><span><i style="background:var(--red)"></i>No ${d[2]}</span></div>
      <p class="hint">${d[0]} encuesta${d[0] > 1 ? "s" : ""} en tu colonia.</p></div>`;
  } else html += `<div class="card"><p class="hint">Todavía no hay encuestas de tu colonia. ¡Invita a tus vecinos a contestarla!</p></div>`;
  html += `<div class="card"><b>En toda la ciudad (106 encuestas)</b><p class="hint">• 9 de cada 10 están poco o nada satisfechos.<br>• 6 de cada 10 llevan más de 2 semanas sin servicio.<br>• La queja más común: pasa con poca frecuencia.</p></div>
    <button class="btn dark full" data-close>Cerrar</button>`;
  $("mc-body").innerHTML = html; abrir("m-mi-colonia");
};

/* =========================================================
   CHOFER
   ========================================================= */
let chofer = LS.get("chofer", { unidad: CFG.unidades[0].id, nombre: "" });
let watchId = null, simT = null, wakeLock = null, ultimoEnvio = null, latidoT = null, enviados = 0, enRuta = false, ultimaPos = null;
let atendidas = {};
$("c-unidad").innerHTML = CFG.unidades.map(u => `<option value="${u.id}">${esc(u.nombre)} · ${esc(u.ruta)}</option>`).join("");

function iniciarChofer() {
  $("c-unidad").value = chofer.unidad; $("c-nombre").value = chofer.nombre || "";
  renderChoferEstado();
}
function datosUnidad() { return UNIDADES[chofer.unidad] || {}; }
function enviar(extra) {
  const u = UNI[chofer.unidad];
  DB.actualizarUnidad(chofer.unidad, Object.assign({ nombre: u.nombre, ruta: u.ruta, color: u.color, chofer: chofer.nombre || "", ts: Date.now() }, extra || {}));
}
async function pedirWakeLock() { try { if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen"); } catch (e) {} }
document.addEventListener("visibilitychange", () => { if (enRuta && document.visibilityState === "visible") pedirWakeLock(); });

function comenzar(simulado) {
  chofer = { unidad: $("c-unidad").value, nombre: $("c-nombre").value.trim().slice(0, 40) };
  if (!chofer.nombre) return toast("Escribe tu nombre");
  LS.set("chofer", chofer);
  const prev = datosUnidad();
  atendidas = prev.atendidas && Object.values(prev.atendidas).some(a => esHoy(a.ts)) ? prev.atendidas : {};
  enRuta = true; enviados = 0; ultimoEnvio = null;
  enviar({ estado: "en_ruta", inicio: Date.now(), atendidas, retrasoHasta: 0, simulado: !!simulado });
  $("c-setup").hidden = true; $("c-live").hidden = false;
  pedirWakeLock();
  if (simulado) iniciarSimulacion();
  else {
    if (!navigator.geolocation) { toast("Este celular no permite GPS en el navegador"); return; }
    watchId = navigator.geolocation.watchPosition(nuevaPosicion, err => {
      $("c-gps").textContent = "GPS sin permiso"; $("c-gps").className = "chip";
      toast(err.code === 1 ? "Permite el acceso a la ubicación para compartir la ruta" : "No se pudo leer el GPS, reintentando…");
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
  }
  // latido: aunque el camión esté parado, avisa que sigue conectado
  latidoT = setInterval(() => { if (ultimaPos) enviar({}); revisarRetraso(); }, 30000);
  renderChoferEstado();
}
function nuevaPosicion(p) {
  const pos = { lat: p.coords.latitude, lon: p.coords.longitude };
  ultimaPos = pos;
  $("c-gps").textContent = `GPS ● ±${Math.round(p.coords.accuracy)} m`; $("c-gps").className = "chip g";
  // enviar solo si se movió más de 15 m o pasaron 10 s (ahorra datos)
  const ahora = Date.now();
  if (ultimoEnvio && distKm(ultimoEnvio, pos) < 0.015 && ahora - ultimoEnvio.t < 10000) return;
  ultimoEnvio = Object.assign({ t: ahora }, pos);
  enviados++;
  enviar({ lat: pos.lat, lon: pos.lon, vel: p.coords.speed != null ? Math.round(p.coords.speed * 3.6) : null, prec: Math.round(p.coords.accuracy) });
  renderChoferEstado();
}
// recorrido simulado por el centro de Ciudad Valles (para probar sin manejar)
const SIM = [[21.9905, -99.0175], [21.9905, -99.0085], [21.9860, -99.0085], [21.9860, -99.0030], [21.9800, -99.0030], [21.9800, -99.0130], [21.9840, -99.0130], [21.9840, -99.0175]];
function iniciarSimulacion() {
  let i = 0, t = 0; const paso = 1000, vel = 25 / 3600; // 25 km/h en km por segundo
  simT = setInterval(() => {
    const a = SIM[i], b = SIM[(i + 1) % SIM.length];
    const seg = distKm({ lat: a[0], lon: a[1] }, { lat: b[0], lon: b[1] });
    t += vel / seg; if (t >= 1) { t = 0; i = (i + 1) % SIM.length; }
    nuevaPosicion({ coords: { latitude: a[0] + (b[0] - a[0]) * t, longitude: a[1] + (b[1] - a[1]) * t, accuracy: 5, speed: 25 / 3.6 } });
  }, paso);
}
function revisarRetraso() {
  const u = datosUnidad();
  if (u.estado === "lleno" && u.retrasoHasta && Date.now() > u.retrasoHasta) enviar({ estado: "en_ruta", retrasoHasta: 0 });
}
function terminar() {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  clearInterval(simT); clearInterval(latidoT); watchId = simT = latidoT = null;
  try { wakeLock && wakeLock.release(); } catch (e) {}
  enRuta = false; ultimaPos = null;
  enviar({ estado: "fuera" });
  $("c-setup").hidden = false; $("c-live").hidden = true; $("c-gps").textContent = "GPS apagado"; $("c-gps").className = "chip";
  toast("Ruta terminada. ¡Gracias!");
  renderChoferEstado();
}
function renderChoferEstado() {
  const u = datosUnidad(), def = UNI[chofer.unidad];
  $("c-titulo").textContent = def ? def.nombre + " · " + def.ruta : "Chofer";
  $("c-sub").textContent = chofer.nombre ? "Chofer: " + chofer.nombre : "Elige tu unidad";
  const est = enRuta ? u.estado : "fuera";
  const map = { en_ruta: ["🟢", "En ruta"], lleno: ["🟡", "Camión lleno · retraso"], averia: ["🔴", "Detenido por avería"], fuera: ["⚪", "Fuera de ruta"] };
  const [ic, txt] = map[est] || map.fuera;
  $("c-state-ic").textContent = ic; $("c-state").textContent = txt;
  $("c-meta").textContent = enRuta ? `${enviados} ubicaciones enviadas${u.vel != null ? " · " + u.vel + " km/h" : ""}${u.retrasoHasta && est === "lleno" ? " · faltan " + Math.ceil(minutosRetraso(u)) + " min" : ""}` : "";
  $("c-lleno").classList.toggle("on", est === "lleno"); $("c-averia").classList.toggle("on", est === "averia");
  $("c-reanudar").hidden = !(est === "lleno" || est === "averia");
  const lista = Object.values(atendidas || {}).filter(a => esHoy(a.ts)).sort((a, b) => b.ts - a.ts);
  $("c-done").innerHTML = lista.length ? lista.map(a => `<li>✅ ${esc(a.nombre)} <span>${hora(a.ts)}</span></li>`).join("") : `<li><span>Aún no marcas colonias atendidas</span></li>`;
}
$("c-start").onclick = () => comenzar(false);
$("c-sim").onclick = () => comenzar(true);
$("c-stop").onclick = terminar;
$("c-atendida").onclick = () => {
  const c = coloniaValida($("c-colonia").value);
  if (!c) return toast("Elige una colonia de la lista");
  atendidas = Object.assign({}, atendidas, { [claveColonia(c)]: { nombre: c, ts: Date.now() } });
  enviar({ atendidas, colonia: "" }); $("c-colonia").value = ""; toast("✅ " + c + " atendida"); renderChoferEstado();
};
$("c-colonia").addEventListener("change", e => { const c = coloniaValida(e.target.value); if (c && enRuta) enviar({ colonia: c }); });
$("c-lleno").onclick = () => { enviar({ estado: "lleno", retrasoHasta: Date.now() + CFG.retrasoCamionLleno * 60000 }); toast("Los vecinos verán un retraso de " + CFG.retrasoCamionLleno + " min"); };
$("c-averia").onclick = () => { enviar({ estado: "averia" }); toast("Avería reportada al panel municipal"); };
$("c-reanudar").onclick = () => { enviar({ estado: "en_ruta", retrasoHasta: 0 }); };

/* =========================================================
   PANEL MUNICIPAL
   ========================================================= */
let mP = null; const mkP = {}, lnP = {};
function iniciarPanel() {
  const ok = sessionStorage.getItem("vigia_pin") === "1";
  $("p-gate").hidden = ok; $("p-main").hidden = !ok;
  if (!ok) return;
  if (!mP) { mP = crearMapa("map-panel", { zoom: true }); }
  setTimeout(() => mP.invalidateSize(), 60);
  renderPanel(); renderEncuesta();
}
$("p-enter").onclick = () => {
  if ($("p-pin").value === String(CFG.pinPanel)) { try { sessionStorage.setItem("vigia_pin", "1"); } catch (e) {} iniciarPanel(); }
  else toast("PIN incorrecto");
};
$("p-pin").addEventListener("keydown", e => { if (e.key === "Enter") $("p-enter").click(); });
function renderPanel() {
  if (!mP || $("p-main").hidden) return;
  $("p-live").textContent = "● En vivo · " + hora(Date.now()) + (DB.modo === "demo" ? " · modo demo" : "");
  // mapa: camiones y su recorrido
  Object.entries(UNIDADES).forEach(([id, u]) => {
    if (u.lat == null) return;
    const col = (UNI[id] && UNI[id].color) || "#0b0f0e";
    if (!mkP[id]) mkP[id] = L.marker([u.lat, u.lon], { icon: iconoCamion(id, u), zIndexOffset: 500 }).addTo(mP);
    mkP[id].setLatLng([u.lat, u.lon]).setIcon(iconoCamion(id, u));
    const r = rastros[id] || [];
    if (!lnP[id]) lnP[id] = L.polyline(r, { color: col, weight: 4, opacity: .7 }).addTo(mP); else lnP[id].setLatLngs(r);
  });
  // reportes con ubicación
  // unidades
  const lista = Object.entries(UNIDADES);
  const act = lista.filter(([, u]) => activa(u));
  $("k-u").textContent = act.length + "/" + CFG.unidades.length;
  $("k-u2").textContent = act.some(([, u]) => u.estado === "averia") ? "⚠ hay una unidad detenida" : act.some(([, u]) => u.estado === "lleno") ? "⏱ hay una unidad con retraso" : "con GPS activo";
  const cols = new Set(); lista.forEach(([, u]) => Object.values(u.atendidas || {}).forEach(a => { if (esHoy(a.ts)) cols.add(a.nombre); }));
  $("k-c").textContent = cols.size;
  $("p-units").innerHTML = CFG.unidades.map(def => {
    const u = UNIDADES[def.id] || {};
    let ch = `<span class="chip">Sin conectar</span>`, where = "No ha iniciado ruta hoy";
    if (u.estado === "fuera") { ch = `<span class="chip">Fuera de ruta</span>`; where = u.ts ? "Última señal " + hora(u.ts) : where; }
    else if (u.estado && !activa(u)) { ch = `<span class="chip a">Sin señal</span>`; where = "Última señal " + hora(u.ts); }
    else if (u.estado === "averia") { ch = `<span class="chip r">Avería</span>`; where = "Detenido"; }
    else if (u.estado === "lleno") { ch = `<span class="chip a">Retraso</span>`; where = "Camión lleno, va al relleno"; }
    else if (u.estado === "en_ruta") { ch = `<span class="chip g">En ruta</span>`; where = u.colonia ? "Recogiendo en " + u.colonia : "En movimiento" + (u.vel != null ? " · " + u.vel + " km/h" : ""); }
    const n = Object.values(u.atendidas || {}).filter(a => esHoy(a.ts)).length;
    return `<div class="unit"><div class="t"><b><span style="color:${def.color}">●</span> ${esc(def.nombre)} · ${esc(def.ruta)}</b>${ch}</div>
      <div class="hint" style="margin:4px 0 0">${esc(where)}${u.chofer ? " · 👤 " + esc(u.chofer) : ""} · ${n} colonias atendidas${u.simulado && activa(u) ? " · (simulado)" : ""}</div>
      ${u.lat != null ? `<button data-ver="${def.id}">Ver en el mapa →</button>` : ""}</div>`;
  }).join("");
  // confirmaciones de hoy
  const conf = Object.values(CONFIRM).filter(c => esHoy(c.ts));
  const si = conf.filter(c => c.paso).length, no = conf.length - si, est = conf.filter(c => c.estrellas > 0).map(c => c.estrellas);
  $("k-s").textContent = est.length ? (est.reduce((a, b) => a + b, 0) / est.length).toFixed(1) + " ★" : "—";
  $("k-s2").textContent = est.length ? est.length + " calificaciones" : "sin calificaciones aún";
  $("p-conf").innerHTML = conf.length ? barras([["Sí pasó", si, "var(--green)"], ["No pasó", no, "var(--red)"]], conf.length)
    : `<div class="empty">Aún no hay respuestas hoy.</div>`;
  // reportes
  const reps = Object.entries(REPORTES).sort((a, b) => (b[1].ts || 0) - (a[1].ts || 0));
  const abiertos = reps.filter(([, r]) => r.estado !== "Resuelto");
  $("k-r").textContent = abiertos.length; $("k-r2").textContent = reps.filter(([, r]) => r.estado === "Nuevo").length + " nuevos";
  const html = reps.length ? reps.map(([k, r]) => `<tr><td><b>${folio(k)}</b></td><td>${r.ts ? (esHoy(r.ts) ? hora(r.ts) : new Date(r.ts).toLocaleDateString("es-MX")) : ""}</td><td>${esc(r.colonia)}</td><td>${esc(r.tipo)}</td><td>${esc(r.desc)}</td>
      <td>${r.foto && /^data:image\//.test(r.foto) ? `<img src="${r.foto}" data-foto="${k}" alt="foto">` : "—"}</td>
      <td><select data-k="${k}">${["Nuevo", "En atención", "Resuelto"].map(o => `<option ${o === r.estado ? "selected" : ""}>${o}</option>`).join("")}</select></td></tr>`).join("")
    : `<tr><td colspan="7" class="empty">Sin reportes todavía. Los que envíen los vecinos aparecerán aquí.</td></tr>`;
  if ($("p-reps")._h !== html) { $("p-reps")._h = html; $("p-reps").innerHTML = html; }
}
$("p-units").addEventListener("click", e => { const b = e.target.closest("[data-ver]"); if (!b) return; const u = UNIDADES[b.dataset.ver]; if (u && u.lat != null) mP.setView([u.lat, u.lon], 16); });
$("p-reps").addEventListener("change", e => { const s = e.target.closest("select[data-k]"); if (s) DB.actualizarReporte(s.dataset.k, { estado: s.value }); });
$("p-reps").addEventListener("click", e => {
  const im = e.target.closest("[data-foto]"); if (!im) return;
  $("mc-body").innerHTML = `<h3>Foto del reporte ${folio(im.dataset.foto)}</h3><img src="${im.src}" style="width:100%;border-radius:12px;margin:10px 0"><button class="btn dark full" data-close>Cerrar</button>`;
  abrir("m-mi-colonia");
});
function barras(filas, total) {
  const mx = Math.max(1, ...filas.map(f => f[1]));
  return filas.map(([l, n, c]) => `<div class="hb"><span>${esc(l)}</span><span class="tr"><i style="width:${n / mx * 100}%;background:${c || "var(--ink)"}"></i></span><span class="n">${total ? Math.round(n / total * 100) + "%" : n}</span></div>`).join("");
}
function renderEncuesta() {
  const D = window.VIGIA_DISTRIBUCIONES, E = window.VIGIA_ENCUESTA;
  const pasa = D["¿El camión pasa?"] || [];
  const top = Object.entries(E).filter(([, d]) => d[0] >= 5).sort((a, b) => b[1][2] / b[1][0] - a[1][2] / a[1][0]).slice(0, 10);
  $("p-enc").innerHTML = `<p class="hint">¿El camión pasa?</p>${barras(pasa.map((p, i) => [p[0], p[1], ["var(--green)", "var(--red)", "var(--amber)"][i]]), 106)}
    <p class="hint" style="margin-top:14px">Colonias con más respuestas de “No pasa” (5 o más encuestas)</p>
    ${top.map(([n, d]) => `<div class="hb"><span>${esc(n)}</span><span class="tr"><i style="width:${d[2] / d[0] * 100}%;background:var(--red)"></i><i style="width:${d[3] / d[0] * 100}%;background:var(--amber)"></i><i style="width:${d[1] / d[0] * 100}%;background:var(--green)"></i></span><span class="n">${Math.round(d[2] / d[0] * 100)}%</span></div>`).join("")}
    <div class="legend" style="margin-top:8px"><span><i style="background:var(--red)"></i>No pasa</span><span><i style="background:var(--amber)"></i>Algunas veces</span><span><i style="background:var(--green)"></i>Sí pasa</span></div>`;
}

/* =========================================================
   ARRANQUE
   ========================================================= */
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
const inicial = location.hash.slice(1);
ir(inicial || "inicio");
