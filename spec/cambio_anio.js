/* ══════════════════════════════════════════════════════════════
 * Pruebas del cambio de año — `node spec/cambio_anio.js`
 *
 * Con datos de 2026 y 2027 a la vez: torneos por año (repetidos, filtro, etiquetas), saldo
 * acumulado que arrastra el historial, y partidos de otro año distinguibles en los selectores.
 * Carga el <script> de index.html en Node, igual que spec/frontend.js.
 * ══════════════════════════════════════════════════════════════ */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

// ── Carga del <script> de index.html en un contexto de Node ───
const elementos = {};   // id → elemento falso, para las funciones que leen un formulario
function cargarApp() {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const bloques = html.match(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/);
  if (!bloques) throw new Error("No se encontró el bloque <script> de index.html");
  const noop = () => {};
  const el = {
    value: "", textContent: "", innerHTML: "", checked: false, disabled: false,
    dataset: {}, style: {}, options: [], classList: { add: noop, remove: noop, toggle: noop },
    addEventListener: noop, querySelector: () => null, querySelectorAll: () => [],
    closest: () => null, focus: noop, click: noop, appendChild: noop, remove: noop
  };
  const ctx = {
    console,
    document: { addEventListener: noop, getElementById: id => elementos[id] || null, querySelector: () => null,
                querySelectorAll: () => [], createElement: () => Object.assign({}, el),
                body: el, documentElement: el },
    window: { addEventListener: noop, matchMedia: () => ({ matches: false, addListener: noop }) },
    navigator: { onLine: true, serviceWorker: { register: () => Promise.resolve() } },
    localStorage: (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null),
      setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; },
      clear: () => { for (const k in m) delete m[k]; } }; })(),
    fetch: () => Promise.reject(new Error("sin red en las pruebas")),
    setTimeout, clearTimeout, setInterval, clearInterval,
    alert: noop, confirm: () => true, Blob: function () {}, URL: { createObjectURL: () => "" }
  };
  ctx.globalThis = ctx; ctx.self = ctx; ctx.window.document = ctx.document;
  vm.createContext(ctx);
  // const/let de nivel superior → var, para poder leerlos y sembrarlos (ver spec/frontend.js).
  vm.runInContext(bloques[1].replace(/^(const|let) /gm, "var "), ctx, { filename: "index.html<script>" });
  return ctx;
}

const app = cargarApp();

// ── Mini framework de aserciones ─────────────────────────────
let _ok = 0, _fail = 0;
function check(d, cond, det) {
  if (cond) { _ok++; console.log("  ✓ " + d); }
  else { _fail++; console.log("  ✗ " + d + (det !== undefined ? "\n      → " + det : "")); }
}
function igual(d, actual, esperado) {
  const a = JSON.stringify(actual), e = JSON.stringify(esperado);
  check(d, a === e, a === e ? "" : "esperado " + e + ", vino " + a);
}
function seccion(t) { console.log("\n── " + t + " " + "─".repeat(Math.max(0, 58 - t.length))); }

// ── Reemplazos: fecha fija, pantalla y avisos capturados ─────
let pantalla = "", avisos = [];
app.today      = () => "2027-01-10";
app.nowMes     = () => "2027-01";
app.setContent = html => { pantalla = html; };
app.toast      = msg => { avisos.push(msg); };
app.closeModal = () => {};
app.renderEntidades = () => {};
app.setBtnState = () => {};

const par = (id, fecha, torneo, numeroFecha, rival, extra) =>
  Object.assign({ id, fecha, torneo, numeroFecha, rival, condicion: "LOCAL", activo: true }, extra);
const mov = (id, fecha, tipo, monto, cuenta, extra) => Object.assign({ id, fecha,
  mes: fecha.slice(0, 7).replace("-", ""), tipo, codRubro: "1", rubro: "ENTRADAS", categoria: "Ingresos de cancha",
  concepto: "", ingreso: tipo === "INGRESO" ? monto : 0, egreso: tipo === "EGRESO" ? monto : 0,
  montoFinal: monto, cuenta, cuentaDestino: "" }, extra);

/** Guarda un partido por el mismo camino que el modal. Devuelve el aviso que salió. */
async function guardar(id, fecha, torneo, nfecha, rival) {
  const val = { "par-fecha": fecha, "par-torneo": torneo, "par-nfecha": nfecha, "par-rival": rival || "Rival",
                "par-condicion": "LOCAL", "par-ent-damas": "", "par-ent-caballeros": "" };
  for (const k in val) elementos[k] = { value: val[k] };
  avisos = [];
  await app.savePartido(id);
  for (const k in val) delete elementos[k];
  return avisos[0];
}

(async () => {
// ══════════════════════════════════════════════════════════════
seccion("1 · Año del partido y del torneo");
igual("el año sale de la fecha", app.anioPartido({ fecha: "2027-03-15" }), "2027");
igual("sin fecha, vacío", [app.anioPartido({ fecha: "" }), app.anioPartido({}), app.anioPartido(null)], ["", "", ""]);
igual("torneo con año", app.torneoConAnio({ fecha: "2027-03-15", torneo: "Apertura" }), "Apertura 2027");
igual("sin torneo, vacío", app.torneoConAnio({ fecha: "2027-03-15", torneo: "" }), "");
igual("sin fecha, sólo el torneo", app.torneoConAnio({ fecha: "", torneo: "Apertura" }), "Apertura");

// ══════════════════════════════════════════════════════════════
seccion("2 · Repetidos: torneo + número de fecha + año");
let nuevoId = 0, guardados = [];
app.Storage.savePartido = async p => { guardados.push(p); return { ok: true, id: p.id || "n" + (++nuevoId) }; };
app.partidos = [par("a26", "2026-03-08", "Apertura", "Fecha 1", "Colon")];

igual("la Fecha 1 del Apertura 2027 se guarda aunque exista la de 2026",
      await guardar("", "2027-03-07", "Apertura", "Fecha 1", "Union"), "Partido agregado ✓");
igual("lo que se manda a guardar en Torneo no lleva año", guardados[0].torneo, "Apertura");
igual("una segunda de 2027 se rechaza, con los datos reales",
      await guardar("", "2027-03-14", "Apertura", "fecha 1", "Otro"), "Ya hay una Fecha 1 en el Apertura 2027.");
igual("y no se mandó a guardar", guardados.length, 1);
igual("la del Clausura 2027 sí entra", await guardar("", "2027-08-01", "Clausura", "Fecha 1"), "Partido agregado ✓");
igual("editar un partido sin cambiarlo no da repetido",
      await guardar("a26", "2026-03-08", "Apertura", "Fecha 1", "Colon"), "Partido actualizado ✓");
igual("pasarlo a 2027 se valida contra 2027",
      await guardar("a26", "2027-03-08", "Apertura", "Fecha 1", "Colon"), "Ya hay una Fecha 1 en el Apertura 2027.");
igual("y a 2025, donde no hay otra, se puede",
      await guardar("a26", "2025-03-08", "Apertura", "Fecha 1", "Colon"), "Partido actualizado ✓");
app.partidos = [par("x", "2027-03-07", "Apertura", "Fecha 1", "Colon", { activo: false }), par("y", "", "Apertura", "Fecha 1", "Sin fecha")];
igual("uno dado de baja o uno sin fecha no bloquean",
      await guardar("", "2027-03-07", "Apertura", "Fecha 1"), "Partido agregado ✓");
igual("un número pelado se nombra como fecha",
      app.msgPartidoRepetido(par("z", "2027-03-07", "Apertura", "3", "R")), "Ya hay una Fecha 3 en el Apertura 2027.");

// ══════════════════════════════════════════════════════════════
seccion("3 · Resumen › Por partido: filtro por año y torneo");
app.partidos = [
  par("a26", "2026-03-08", "Apertura", "Fecha 1", "Colon"),
  par("c26", "2026-11-22", "Clausura", "Fecha 15", "Union"),
  par("a27", "2027-03-07", "Apertura", "Fecha 1", "Colon"),
  par("am27", "2027-01-05", "", "Amistoso", "Sarmiento"),
  par("sf", "", "Apertura", "Fecha 9", "Sin fecha"),
  par("nada", undefined, undefined, "Fecha 8", "Sin nada")
];
app.movimientos = app.partidos.map((p, i) =>
  mov("e" + i, p.fecha || "2026-05-01", "INGRESO", 1000 * (i + 1), "MP", { partidoId: p.id }));
app.partidoResFiltroTorneo = ""; app.partidoResFiltroPartidoId = "";
const idsTabla = () => app.partidoResFiltrarYOrdenar().map(r => r.p.id).sort();

igual("opciones: del año más nuevo al más viejo, sólo lo que existe", app.torneoOpciones(app.partidos),
      ["Todo 2027", "Apertura 2027", "Todo 2026", "Apertura 2026", "Clausura 2026"]);
igual("Todos los torneos trae todo, también lo que no tiene fecha ni torneo", idsTabla().length, 6);
app.partidoResFiltroTorneo = "Apertura 2027";
igual("Apertura 2027 no trae partidos de 2026", idsTabla(), ["a27"]);
igual("nombre del archivo, con año y sin espacios", app.partidoResNombreArchivo(), "por_partido_Apertura-2027_todos_2027-01-10.xlsx");
app.partidoResFiltroTorneo = "Todo 2026";
igual("Todo 2026 trae Apertura y Clausura", idsTabla(), ["a26", "c26"]);
app.partidoResFiltroTorneo = "Todo 2027";
igual("un partido sin torneo entra en Todo 2027", idsTabla(), ["a27", "am27"]);

app.partidoResFiltroTorneo = ""; app.partidoResFiltroPartidoId = "a26";
elementos["partido-res-body"] = { innerHTML: "" }; elementos["partido-res-partido"] = { innerHTML: "" };
app.setPartidoResFiltroTorneo("Apertura 2027");
igual("al elegir otro torneo se limpia el partido que no pertenece", app.partidoResFiltroPartidoId, "");
const opts = elementos["partido-res-partido"].innerHTML;
check("el selector de partidos muestra sólo los del torneo", opts.includes('value="a27"') && !opts.includes('value="a26"'), opts);
app.partidoResFiltroPartidoId = "a27";
app.setPartidoResFiltroTorneo("Todo 2027");
igual("uno que sí pertenece se conserva", app.partidoResFiltroPartidoId, "a27");
app.partidoResFiltroTorneo = "Apertura"; app.partidoResFiltroPartidoId = "";
check("un filtro que ya no existe vuelve a Todos", app.renderPartidoResumen().includes("Todo 2027") && app.partidoResFiltroTorneo === "");

let excel = null;
app.XLSX = { utils: { book_new: () => ({}), aoa_to_sheet: f => { excel = f; return {}; }, book_append_sheet() {} }, writeFile() {} };
app.exportPartidoResExcel();
igual("columna Torneo del Excel, con año", excel.slice(1).map(f => f[1]).sort(),
      ["", "", "Apertura", "Apertura 2026", "Apertura 2027", "Clausura 2026"]);
check("Entidades › Partidos: etiqueta con año", app.renderPartidos().includes(">Apertura 2027</span>"));

// ══════════════════════════════════════════════════════════════
seccion("4 · Saldo acumulado con el historial completo");
app.cuentas = ["MP", "EFECTIVO"];
app.partidos = [];
app.movimientos = [
  mov("1", "2026-03-10", "INGRESO", 100000, "MP"),
  mov("2", "2026-07-10", "EGRESO",   30000, "MP"),
  mov("3", "2026-12-20", "INTERNO",  20000, "MP", { cuentaDestino: "EFECTIVO" }),
  mov("4", "2026-12-31", "INGRESO",   5000, "EFECTIVO"),
  mov("5", "2026-12-31", "AJUSTE",    -700, "MP"),
  mov("6", "2027-01-04", "INGRESO",  12000, "MP"),
  mov("7", "2027-01-05", "EGRESO",    2000, "EFECTIVO"),
  mov("8", "2027-01-06", "INTERNO",   3000, "EFECTIVO", { cuentaDestino: "MP" }),
  mov("9", "2027-02-01", "INGRESO", 999999, "MP")
];
igual("diciembre 2026, con el ajuste restado", app.calcSaldoAcumulado("2026-12", ""), 75000 - 700);
igual("enero 2027 = diciembre 2026 + enero", app.calcSaldoAcumulado("2027-01", ""), 74300 + 12000 - 2000);
igual("MP a diciembre, con el interno que salió y su ajuste", app.calcSaldoAcumulado("2026-12", "MP"), 50000 - 700);
igual("MP en enero = diciembre + enero, con el interno que entró", app.calcSaldoAcumulado("2027-01", "MP"), 49300 + 12000 + 3000);
for (const mes of ["2026-07", "2026-12", "2027-01"]) {
  const saldos = app.calcSaldosCuentas(app.movimientos.filter(m => m.fecha.slice(0, 7) <= mes));
  igual("sin filtro es la suma de los saldos por cuenta en " + mes, app.calcSaldoAcumulado(mes, ""), saldos.MP + saldos.EFECTIVO);
  igual("con filtro es el saldo de esa cuenta en " + mes, [app.calcSaldoAcumulado(mes, "MP"), app.calcSaldoAcumulado(mes, "EFECTIVO")], [saldos.MP, saldos.EFECTIVO]);
}
igual("EFECTIVO en enero", app.calcSaldoAcumulado("2027-01", "EFECTIVO"), 25000 - 2000 - 3000);
igual("viene de 2026, sin filtro", app.saldoVieneDeTexto("2027-01", ""), "Viene de 2026: " + app.fmt(74300));
igual("viene de 2026, con filtro de cuenta", app.saldoVieneDeTexto("2027-01", "MP"), "Viene de 2026: " + app.fmt(49300));
igual("no aparece si no hay nada anterior al año", app.saldoVieneDeTexto("2026-12", ""), "");
igual("ni si esa cuenta no tenía movimientos", app.saldoVieneDeTexto("2027-01", "NUEVA"), "");

/** Lo que muestra Resumen › Mensual, leído del HTML que dibuja. */
function acumuladoDeResumen(mes) {
  app.sharedMes = mes; app.resumenSubTab = "mensual"; pantalla = "";
  app.renderResumen();
  const m = pantalla.match(/Saldo acumulado hasta[^<]*<\/div>\s*<div[^>]*>([^<]*)</);
  return m ? m[1] : null;
}
const comoTexto = n => (n < 0 ? "-" : "") + app.fmt(n);
// Un movimiento importado con el MES distinto al de su fecha: tiene que contar igual en las dos pantallas.
app.movimientos.push(mov("10", "2027-01-31", "EGRESO", 400, "MP", { mes: "202702" }));
for (const mes of ["2026-07", "2026-12", "2027-01", "2027-02"])
  igual("coincide con Resumen › Mensual en " + mes, comoTexto(app.calcSaldoAcumulado(mes, "")), acumuladoDeResumen(mes));

app.movimientos = [mov("n1", "2026-05-01", "EGRESO", 123456789, "MP"), mov("n2", "2027-01-02", "INGRESO", 10, "MP")];
igual("un saldo negativo lleva el signo", app.saldoVieneDeTexto("2027-01", ""), "Viene de 2026: -" + app.fmt(123456789));
for (const vista of ["tabla", "cards"]) {
  app.movVista = vista; app.sharedMes = "2027-01"; pantalla = "";
  ["kpi-saldo-acc", "kpi-saldo-viene"].forEach(id => { elementos[id] = { textContent: "", className: "" }; });
  app.renderMovimientos();
  check("vista " + vista + ": etiqueta 'Saldo acumulado', sin año", pantalla.includes(">Saldo acumulado</div>") && !pantalla.includes("Saldo acum. "));
  igual("vista " + vista + ": 'Viene de' debajo del acumulado", elementos["kpi-saldo-viene"].textContent, "Viene de 2026: -" + app.fmt(123456789));
}

// ══════════════════════════════════════════════════════════════
seccion("5 · Etiquetas: el año sólo si no es el actual");
app.partidos = [par("a26", "2026-03-08", "Apertura", "Fecha 1", "Colon"), par("a27", "2027-03-07", "Apertura", "Fecha 1", "Colon"),
                par("sf", "", "", "Fecha 9", "Boca")];
igual("del año en curso, igual que siempre", app.partidoLabel("a27", "2027"), "Fecha 1 — Colon");
igual("de otro año, con el año", app.partidoLabel("a26", "2027"), "Fecha 1 — Colon · 2026");
igual("mirado desde 2026, es al revés", [app.partidoLabel("a26", "2026"), app.partidoLabel("a27", "2026")],
      ["Fecha 1 — Colon", "Fecha 1 — Colon · 2027"]);
igual("sin fecha no se le inventa un año", app.partidoLabel("sf", "2027"), "Fecha 9 — Boca");
igual("sin pasar el año usa el de hoy", app.partidoResLabel(app.partidos[0]), "Fecha 1 — Colon · 2026");
igual("Jugadores $: etiqueta de partido", [app.pjPartidoLabel("a26"), app.pjPartidoLabel("a27")], ["Fecha 1 · Colon · 2026", "Fecha 1 · Colon"]);
igual("Jugadores $: etiqueta corta", [app.pjPartidoCorto("a26"), app.pjPartidoCorto("a27")], ["Colon 08/03 · 2026", "Colon 07/03"]);
pantalla = ""; app.renderNuevo();
check("Nuevo movimiento: el selector distingue los dos",
      pantalla.includes("Fecha 1 — Colon (Local) · 08/03 · 2026<") && pantalla.includes("Fecha 1 — Colon (Local) · 07/03<"));
app.movVista = "tabla"; pantalla = ""; app.renderMovimientos();
check("filtro de Movimientos, vista tabla", pantalla.includes("Fecha 1 — Colon · 2026</option>") && pantalla.includes("Fecha 1 — Colon</option>"));
const hoja = app.movFiltrosSheetHtml([], []);
check("filtro de Movimientos, vista cards", hoja.includes("Fecha 1 — Colon · 2026</option>") && hoja.includes("Fecha 1 — Colon</option>"));
app.movimientos = [mov("p1", "2026-03-08", "INGRESO", 5000, "MP", { partidoId: "a26" })];
const placa = app.placaDatosDePartido("a26");
igual("la placa no cambia", [placa.label, placa.json.fecha, placa.json.sub], ["Fecha 1 — Colon", "1", "vs. Colon · 08/03/2026"]);

// ══════════════════════════════════════════════════════════════
seccion("6 · Transferencias en enero");
app.partidos = [
  par("ene", "2027-01-08", "", "Amistoso", "Sarmiento"),
  par("dic", "2026-12-05", "Clausura", "Final", "Union"),
  par("nov", "2026-11-01", "Clausura", "Fecha 14", "Colon"),        // 70 días: afuera de los 60
  par("oct", "2026-10-04", "Clausura", "Fecha 10", "Brown"),
  par("mar", "2026-03-08", "Apertura", "Fecha 1", "Boca"),
  par("abr", "2026-04-08", "Apertura", "Fecha 5", "River"),
  par("sf",  "", "", "Fecha 9", "Sin fecha")
];
app.configJugadores = [{ idJugador: "j1", nombre: "PEREZ", frecuencia: "partido", alias: "", premios: [] }];
const pago = (id, pid, estado, tipo) => ({ id, jugadorId: "j1", jugadorNombre: "PEREZ", estado, tipo, etiqueta: "", mes: "", montoFinal: 1000,
  partidoId: pid, partidosIncluidos: tipo === "partido" ? [pid] : [] });
app.pagosJugadores = [pago("f1", "nov", "pendiente", "partido"), pago("f2", "oct", "pagado", "partido"), pago("f3", "abr", "pendiente", "premio")];
app.pjPartidosSel = [];
const vista = () => app.pjPartidosALaVista("2027-01-10").map(p => p.id);
check("aparece el de noviembre con pago pendiente", vista().includes("nov"));
check("y uno de abril con un premio pendiente", vista().includes("abr"));
igual("año en curso, últimos 60 días y pendientes, del más nuevo al más viejo", vista(), ["ene", "dic", "nov", "abr"]);
app.pjPartidosSel = ["mar"];
check("uno viejo ya tildado se sigue viendo", vista().includes("mar"));
app.pjPartidosSel = [];
let html = app.renderTransferencias();
check("el resto queda detrás de Ver anteriores, con la cantidad", html.includes("Ver anteriores (3)") && !html.includes("Boca"));
check("los chips de 2026 llevan el año y los de 2027 no", html.includes("Union · 05/12 · 2026<") && html.includes("Sarmiento · 08/01<"));
app.pjVerAnteriores = true;
html = app.renderTransferencias();
check("Ver anteriores los muestra todos", html.includes("Boca · 08/03 · 2026<") && html.includes("Brown") && html.includes(">Sin fecha<") && html.includes("Ocultar anteriores"));

// ── Cuotas de adherentes de cada año ─────────────────────────
seccion("Cuotas de cada año");
{
  const hoja = { config: {}, adh: [
    { id: "a1", nombre: "PEREZ", cuotaMensual: 30000, cuotasAnuales: 10 },
    { id: "a2", nombre: "GOMEZ", cuotaMensual: 10000, cuotasAnuales: 10 } ] };
  const copia = x => JSON.parse(JSON.stringify(x));
  let pedidos = [], fallaConfig = false, errores = [];
  app.saveSnapshotToCache = app.hideOverlay = app.showOverlay = () => {};
  app.handleSaveError = app.handleDeleteError = (b, e) => { errores.push(e.message); };
  Object.assign(app.Storage, {
    getConfig: async () => ({ ok: true, config: copia(hoja.config) }),
    listAdherentes: async () => ({ ok: true, adherentes: copia(hoja.adh) }),
    saveConfig: async (k, v) => { pedidos.push(k); if (fallaConfig) return { ok: false }; hoja.config[k] = v; return { ok: true }; },
    saveAdherente: async a => { pedidos.push("adh"); if (a.id) Object.assign(hoja.adh.find(x => x.id === a.id), a); else hoja.adh.push({ ...a, id: "a3" }); return { ok: true, id: a.id || "a3" }; },
    deleteAdherente: async id => { pedidos.push("baja"); hoja.adh = hoja.adh.filter(a => a.id !== id); return { ok: true }; }
  });
  const aporte = (id, fecha, monto, nombre, aid) => mov(id, fecha, "INGRESO", monto, "MP", { codRubro: "6", adherente: nombre, adherenteId: aid });
  const deuda = (anio, n) => (app.calcAdherentesPorAnio(anio).find(r => r.adherente === n) || {}).diferencia;
  const editar = async (id, nombre, cuota, cant) => {
    elementos["adh-nombre"] = { value: nombre }; elementos["adh-cuota"] = { value: String(cuota) }; elementos["adh-cuotas-anuales"] = { value: String(cant) };
    await app.saveAdherenteModal(id);
  };
  app.adherentes = copia(hoja.adh); app.cuotasPorAnio = {};
  app.movimientos = [aporte("c1", "2026-12-05", 100000, "PEREZ", "a1"), aporte("c2", "2026-11-05", 5000, "GOMEZ", "a2")];

  fallaConfig = true;
  await editar("a1", "PEREZ", 50000, 10);
  igual("si no se pueden guardar las de 2026, no se hace el cambio", [pedidos, errores.length, app.adherentes[0].cuotaMensual], [["cuotasAdh_2026"], 1, 30000]);
  fallaConfig = false; pedidos = [];
  await editar("a1", "PEREZ", 50000, 10);
  igual("el primer cambio de 2027 guarda antes las cuotas de 2026", pedidos, ["cuotasAdh_2026", "adh"]);
  igual("la deuda de 2026 no cambia", deuda("2026", "PEREZ"), -200000);
  igual("2027 usa la cuota nueva", deuda("2027", "PEREZ"), -500000);
  igual("diciembre 2026 sigue cubierto con la cuota vieja", app.calcPendientesEnMes("2026-12").pendientes, ["GOMEZ"]);
  igual("pendiente de enero con la cuota nueva", app.calcPendientesMesActual().totalPendiente, 60000);

  pedidos = [];
  await editar("a1", "PEREZ HNOS", 60000, 10);
  igual("los cambios siguientes no vuelven a guardar 2026", pedidos, ["adh"]);
  igual("con otro nombre conserva su cuota de 2026, sin duplicarse", [deuda("2026", "PEREZ HNOS"), app.calcAdherentesPorAnio("2026").length], [-200000, 2]);
  await editar("", "NUEVO", 1000, 10);
  igual("uno agregado en 2027 no aparece debiendo 2026", deuda("2026", "NUEVO"), undefined);
  await app.deleteAdherente("a2");
  igual("uno dado de baja en 2027 conserva su deuda de 2026", [deuda("2026", "GOMEZ"), deuda("2027", "GOMEZ")], [-95000, undefined]);

  app.cuotasPorAnio = {};
  app.applyCuotasPorAnio({ ...hoja.config, cuotasAdh_2025: "roto", seeded: "1" });
  igual("al volver a abrir la app se leen de Config", [Object.keys(app.cuotasPorAnio), deuda("2026", "PEREZ HNOS")], [["2026"], -200000]);
  app.cuotasPorAnio = {}; pedidos = [];
  await app.asegurarCuotasAnioAnterior();
  igual("si otro dispositivo ya las guardó, no se pisan", [pedidos, deuda("2026", "PEREZ HNOS")], [[], -200000]);
  check("en enero, ya guardadas, no hay botón", !app.renderCuotasAnio().includes("<button") && app.renderCuotasAnio().includes("vale para 2027"));

  app.today = () => "2026-12-24"; app.nowMes = () => "2026-12";
  hoja.config = {}; app.cuotasPorAnio = {}; pedidos = [];
  check("en diciembre se ofrece guardar las del año", app.renderCuotasAnio().includes("Guardar cuotas de 2026"));
  const btn = elementos["btn-cuotas-anio"] = { dataset: {}, disabled: false, textContent: "" };
  await app.tocarGuardarCuotas("2026");
  igual("el botón las guarda", pedidos, ["cuotasAdh_2026"]);
  await editar("a1", "PEREZ HNOS", 90000, 10);
  igual("cargar la de 2027 en diciembre no toca 2026", [deuda("2026", "PEREZ HNOS"), app.adherentes.find(a => a.id === "a1").cuotaMensual], [-500000, 90000]);
  btn.disabled = false; pedidos = [];
  await app.tocarGuardarCuotas("2026");
  igual("volver a guardar pide un segundo toque", pedidos, []);
  await app.tocarGuardarCuotas("2026");
  igual("con el segundo toque reemplaza", [pedidos, deuda("2026", "PEREZ HNOS")], [["cuotasAdh_2026"], -800000]);
  app.today = () => "2026-06-10"; app.cuotasPorAnio = {}; pedidos = [];
  await app.asegurarCuotasAnioAnterior();
  igual("a mitad de 2026 no se ofrece ni se guarda nada", [app.renderCuotasAnio(), pedidos], ["", []]);
  app.today = () => "2027-01-10"; app.nowMes = () => "2027-01";
}

console.log("\n" + "═".repeat(64));
console.log(_fail === 0 ? `TODO OK — ${_ok} verificaciones` : `${_fail} FALLARON — ${_ok} ok`);
process.exitCode = _fail === 0 ? 0 : 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
