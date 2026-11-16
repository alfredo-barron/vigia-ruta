/* =========================================================
   CONFIGURACIÓN DE VIGÍA RUTA
   ---------------------------------------------------------
   1) Si dejas "supabase" vacío, la app funciona en MODO DEMO:
      los datos se guardan solo en ese navegador (sirve para
      probar con varias pestañas en la misma computadora).
   2) Para usarla con VARIOS CELULARES pega aquí los datos de
      tu proyecto de Supabase (ver README.md, paso 2).
      Están en Supabase → Project Settings → API (o "Connect").
   ========================================================= */
window.VIGIA_CONFIG = {

  supabase: {
    url: "https://kehovytisspuswetdjeh.supabase.co",       // Ej. "https://abcdefghijklmnop.supabase.co"
    anonKey: "sb_publishable_1N-x8ATw7xQuZfiQ1xxPqw_zyER4LL-"    // La llave pública: "anon public" o "publishable key" (empieza con eyJ… o sb_publishable_…)
                   // ⚠️ NUNCA pongas aquí la "service_role" / "secret key"
  },

  // Centro del mapa: Ciudad Valles, S.L.P.
  centro: [21.9866, -99.0128],
  zoom: 14,

  // Camiones recolectores (puedes agregar más)
  unidades: [
    { id: "U07", nombre: "Unidad 07", ruta: "Ruta Oriente", color: "#12a150" },
    { id: "U12", nombre: "Unidad 12", ruta: "Ruta Norte",   color: "#2563eb" },
    { id: "U15", nombre: "Unidad 15", ruta: "Ruta Poniente", color: "#7c3aed" }
  ],

  velocidadPromedioKmh: 12, // velocidad promedio del camión contando paradas (para calcular minutos)
  factorCalles: 1.35,       // la distancia en línea recta se multiplica por esto para aproximar calles
  avisoMinutos: 10,         // avisar al vecino cuando falten estos minutos
  retrasoCamionLleno: 15,   // minutos que suma la incidencia "camión lleno"
  segundosSinSenal: 180,    // después de esto el camión se muestra "sin señal"

  pinPanel: "1234"          // PIN del panel municipal (solo para el prototipo, no es seguridad real)
};
