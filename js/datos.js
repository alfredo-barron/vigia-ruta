/* =========================================================
   CAPA DE DATOS
   Misma interfaz para dos "motores":
   - Supabase (PostgreSQL + Realtime): varios celulares en vivo
   - Modo demo: localStorage (pestañas del mismo navegador)
   El resto de la app (app.js) no sabe cuál se está usando.
   ========================================================= */
(function () {
  const CFG = window.VIGIA_CONFIG;
  const S = CFG.supabase || {};
  const usaSupabase = !!(S.url && S.anonKey && window.supabase && window.supabase.createClient);

  /* ---------------- Supabase ---------------- */
  function SupabaseStore() {
    const sb = window.supabase.createClient(S.url, S.anonKey);

    // Nombres en la app  <->  columnas en la base de datos
    const aBD = {
      unidades: o => renombrar(o, { retrasoHasta: "retraso_hasta" }),
      reportes: o => renombrar(o, { desc: "descripcion" }),
      confirmaciones: o => o
    };
    const deBD = {
      unidades: o => renombrar(o, { retraso_hasta: "retrasoHasta" }),
      reportes: o => renombrar(o, { descripcion: "desc" }),
      confirmaciones: o => o
    };
    function renombrar(o, mapa) {
      const r = {};
      Object.keys(o || {}).forEach(k => { r[mapa[k] || k] = o[k]; });
      return r;
    }

    // copia local de cada tabla + quién está escuchando
    const cache = { unidades: {}, reportes: {}, confirmaciones: {} };
    const subs = { unidades: [], reportes: [], confirmaciones: [] };
    const avisar = t => subs[t].forEach(cb => cb(Object.assign({}, cache[t])));
    let conectado = false; const subsCon = [];

    async function cargar(t) {
      let q = sb.from(t).select("*");
      if (t !== "unidades") q = q.order("ts", { ascending: false }).limit(t === "reportes" ? 150 : 500);
      const { data, error } = await q;
      if (error) { console.error("Supabase " + t, error); return; }
      cache[t] = {};
      (data || []).forEach(f => { cache[t][f.id] = deBD[t](f); });
      avisar(t);
    }

    // Realtime: cada cambio en la base de datos llega a todos los celulares
    const canal = sb.channel("vigia-ruta");
    ["unidades", "reportes", "confirmaciones"].forEach(t => {
      canal.on("postgres_changes", { event: "*", schema: "public", table: t }, p => {
        if (p.eventType === "DELETE") delete cache[t][p.old.id];
        else cache[t][p.new.id] = deBD[t](p.new);
        avisar(t);
      });
    });
    canal.subscribe(estado => {
      conectado = estado === "SUBSCRIBED";
      subsCon.forEach(cb => cb(conectado));
      // al (re)conectar se recarga todo por si se perdió algún cambio
      if (conectado) ["unidades", "reportes", "confirmaciones"].forEach(cargar);
    });

    const on = t => cb => { subs[t].push(cb); cb(Object.assign({}, cache[t])); };
    const err = (msg) => ({ error }) => { if (error) { console.error(msg, error); window.dispatchEvent(new CustomEvent("vigia-error", { detail: msg })); } };
    const nuevoId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });

    return {
      modo: "supabase",
      onUnidades: on("unidades"),
      actualizarUnidad: (id, datos) => {
        cache.unidades[id] = Object.assign({}, cache.unidades[id], datos); avisar("unidades");
        sb.from("unidades").upsert(aBD.unidades(Object.assign({ id }, datos))).then(err("No se pudo enviar la ubicación"));
      },
      onReportes: on("reportes"),
      agregarReporte: r => {
        const id = nuevoId();
        cache.reportes[id] = Object.assign({ id }, r); avisar("reportes");
        sb.from("reportes").insert(aBD.reportes(Object.assign({ id }, r))).then(err("No se pudo enviar el reporte"));
        return id;
      },
      actualizarReporte: (id, d) => {
        if (cache.reportes[id]) { Object.assign(cache.reportes[id], d); avisar("reportes"); }
        sb.from("reportes").update(aBD.reportes(d)).eq("id", id).then(err("No se pudo actualizar el reporte"));
      },
      onConfirmaciones: on("confirmaciones"),
      agregarConfirmacion: c => {
        const id = nuevoId();
        cache.confirmaciones[id] = Object.assign({ id }, c); avisar("confirmaciones");
        sb.from("confirmaciones").insert(Object.assign({ id }, c)).then(err("No se pudo enviar la respuesta"));
      },
      onConexion: cb => { subsCon.push(cb); cb(conectado); }
    };
  }

  /* ---------------- Modo demo (sin internet) ---------------- */
  function LocalStore() {
    const KEY = "vigia_demo_v1";
    const leer = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
    let data = Object.assign({ unidades: {}, reportes: {}, confirmaciones: {} }, leer());
    const subs = { unidades: [], reportes: [], confirmaciones: [] };
    const avisar = r => subs[r].forEach(cb => cb(JSON.parse(JSON.stringify(data[r] || {}))));
    const guardar = r => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} avisar(r); };
    window.addEventListener("storage", e => {
      if (e.key !== KEY) return;
      data = Object.assign({ unidades: {}, reportes: {}, confirmaciones: {} }, leer());
      ["unidades", "reportes", "confirmaciones"].forEach(avisar);
    });
    const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const on = r => cb => { subs[r].push(cb); cb(JSON.parse(JSON.stringify(data[r] || {}))); };
    return {
      modo: "demo",
      onUnidades: on("unidades"),
      actualizarUnidad: (u, d) => { data.unidades[u] = Object.assign({}, data.unidades[u], d); guardar("unidades"); },
      onReportes: on("reportes"),
      agregarReporte: r => { const k = id(); data.reportes[k] = r; guardar("reportes"); return k; },
      actualizarReporte: (k, d) => { if (data.reportes[k]) { Object.assign(data.reportes[k], d); guardar("reportes"); } },
      onConfirmaciones: on("confirmaciones"),
      agregarConfirmacion: c => { data.confirmaciones[id()] = c; guardar("confirmaciones"); },
      onConexion: cb => cb(true)
    };
  }

  let store;
  try { store = usaSupabase ? SupabaseStore() : LocalStore(); }
  catch (e) { console.warn("No se pudo iniciar Supabase, uso modo demo", e); store = LocalStore(); }
  window.VIGIA_STORE = store;
})();
