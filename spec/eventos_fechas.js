/* Pruebas de las fechas dentro de un evento (evento padre / hijos) — `node spec/eventos_fechas.js`
 *
 * El Torneo Nocturno tiene varias fechas: cada fecha es un evento hijo (Eventos.EventoPadreID) y
 * Movimientos no cambia — EventoID apunta a una fecha o al padre (lo que es de todo el torneo).
 * Se verifica:
 *  - backend: la columna nueva en hojas viejas, guardar con padre, la regla de un solo nivel, no
 *    borrar un evento con fechas, checkIntegridad y el sitio público (el Nocturno sale como uno);
 *  - frontend: Resumen › Eventos (padre = directos + fechas, sin doble conteo, subfilas, totales),
 *    el filtro por mes, el filtro de Movimientos (el padre incluye sus fechas), los selectores y
 *    que un evento sin fechas se vea igual que antes.
 */
const fs = require("fs"), path = require("path"), vm = require("vm");
global.Logger = { log: () => {} };
const H = require("./harness.js");
const { reset, hoja, filas, movRow, check, igual, seccion, resumen, handleAction } = H;

const EVE_VIEJA = ["ID","Nombre","Fecha","Activo"];          // hoja de antes de EventoPadreID
const EVE = EVE_VIEJA.concat(["EventoPadreID"]);
const MOV_H = ["ID","MES","Fecha","CodRubro","Rubro","Categoria","Concepto","Egreso","Ingreso","MontoFinal",
  "Cuenta","CuentaDestino","ModoPago","JugadorCT","Adherente","Observacion","Comprobante","SeguroReintegro",
  "Tipo","timestamp","PartidoID","EventoID","Vinculos","ItemsDetalle","JugadorID","AdherenteID","Adjuntos",
  "ImpDC","CuentaID","CuentaDestinoID","MiembrosGrupo"];

// ══ BACKEND ═══════════════════════════════════════════════════════════════

seccion("Hoja vieja sin EventoPadreID");
reset();
hoja("Eventos", EVE_VIEJA, [["e1", "Peña de marzo", "2026-03-22", "true"]]);
let lista = handleAction({ action: "listEventos" }).eventos;
igual("lee el evento viejo con padre vacío", lista, [{ id: "e1", nombre: "Peña de marzo", fecha: "2026-03-22", activo: true, eventoPadreId: "" }]);
igual("agrega el encabezado al final", H.SHEETS.Eventos.rows[0], EVE);
igual("no toca la fila existente", H.SHEETS.Eventos.rows[1], ["e1", "Peña de marzo", "2026-03-22", "true"]);
const rEdit = handleAction({ action: "saveEvento", evento: { id: "e1", nombre: "Peña de marzo", fecha: "2026-03-22" } });
check("editar un evento viejo sin padre funciona", rEdit.ok);
igual("queda con el padre vacío", filas("Eventos")[0], ["e1", "Peña de marzo", "2026-03-22", "true", ""]);

seccion("Alta del Nocturno con fechas");
reset();
hoja("Eventos", EVE, []);
const noct = handleAction({ action: "saveEvento", evento: { nombre: "Nocturno", fecha: "2026-11-01" } });
const f1 = handleAction({ action: "saveEvento", evento: { nombre: "Fecha 1", fecha: "2026-11-07", eventoPadreId: noct.id } });
const f2 = handleAction({ action: "saveEvento", evento: { nombre: "Fecha 2", fecha: "2026-12-05", eventoPadreId: noct.id } });
check("se guardan padre y fechas", noct.ok && f1.ok && f2.ok);
lista = handleAction({ action: "listEventos" }).eventos;
igual("listEventos devuelve el padre de cada fecha",
      lista.map(e => [e.nombre, e.eventoPadreId]).sort(),
      [["Fecha 1", noct.id], ["Fecha 2", noct.id], ["Nocturno", ""]]);

seccion("Un solo nivel");
let r = handleAction({ action: "saveEvento", evento: { nombre: "Sub-fecha", fecha: "2026-11-08", eventoPadreId: f1.id } });
check("una fecha no puede tener fechas", !r.ok && /ya es una fecha de otro evento/.test(r.error), r.error);
const otro = handleAction({ action: "saveEvento", evento: { nombre: "Torneo de verano", fecha: "2027-01-10" } });
r = handleAction({ action: "saveEvento", evento: { id: noct.id, nombre: "Nocturno", fecha: "2026-11-01", eventoPadreId: otro.id } });
check("un evento con fechas no puede pasar a ser fecha de otro", !r.ok && /tiene fechas propias/.test(r.error), r.error);
r = handleAction({ action: "saveEvento", evento: { id: noct.id, nombre: "Nocturno", fecha: "2026-11-01", eventoPadreId: noct.id } });
check("no puede pertenecer a sí mismo", !r.ok, r.error);
r = handleAction({ action: "saveEvento", evento: { nombre: "Huérfana", fecha: "2026-11-08", eventoPadreId: "no-existe" } });
check("el padre tiene que existir", !r.ok && /no existe/.test(r.error), r.error);
igual("ninguno de los rechazos escribió nada", filas("Eventos").length, 4);
r = handleAction({ action: "saveEvento", evento: { id: f2.id, nombre: "Fecha 2", fecha: "2026-12-05", eventoPadreId: otro.id } });
check("una fecha sí puede cambiar de padre", r.ok);
r = handleAction({ action: "saveEvento", evento: { id: f2.id, nombre: "Fecha 2", fecha: "2026-12-05", eventoPadreId: noct.id } });
check("y volver al Nocturno", r.ok);

seccion("Borrar un evento con fechas");
r = handleAction({ action: "deleteEvento", id: noct.id });
check("se rechaza con un mensaje claro", !r.ok && /tiene 2 fechas cargadas/.test(r.error), r.error);
check("el padre sigue activo", filas("Eventos").find(x => x[0] === noct.id)[3] === "true");
check("borrar una fecha sí se puede", handleAction({ action: "deleteEvento", id: f2.id }).ok);
r = handleAction({ action: "deleteEvento", id: noct.id });
check("con 1 fecha el mensaje va en singular", !r.ok && /tiene 1 fecha cargada\./.test(r.error), r.error);
check("borrada la última fecha, el padre se puede borrar",
      handleAction({ action: "deleteEvento", id: f1.id }).ok && handleAction({ action: "deleteEvento", id: noct.id }).ok);

seccion("checkIntegridad");
reset();
hoja("Movimientos", MOV_H, []);
hoja("Eventos", EVE, [
  ["p",  "Nocturno",      "2026-11-01", "true",  ""],
  ["h1", "Fecha 1",       "2026-11-07", "true",  "p"],      // bien
  ["h2", "Fecha 2",       "2026-11-14", "true",  "nada"],   // padre inexistente
  ["h3", "Fecha 3",       "2026-11-21", "true",  "h1"],     // dos niveles
  ["b",  "Torneo viejo",  "2025-11-01", "false", ""],
  ["h4", "Fecha 4",       "2025-11-07", "true",  "b"],      // padre dado de baja
  ["h5", "Fecha vieja",   "2025-11-08", "false", "nada"],   // dada de baja: no se reporta
]);
let ci = handleAction({ action: "checkIntegridad" });
const ev = ci.problemas.filter(p => p.grupo === "Eventos");
igual("reporta los tres casos de Eventos", ev.map(p => p.nivel), ["error", "error", "aviso"]);
check("padre inexistente", /"Fecha 2" pertenece a un evento que no existe/.test(ev[0].detalle), ev[0].detalle);
check("dos niveles", /"Fecha 3" pertenece a "Fecha 1", que a su vez es fecha/.test(ev[1].detalle), ev[1].detalle);
check("padre dado de baja", /"Fecha 4" pertenece a "Torneo viejo", que está dado de baja/.test(ev[2].detalle), ev[2].detalle);
reset();
hoja("Movimientos", MOV_H, []);
hoja("Eventos", EVE_VIEJA, [["e1", "Peña de marzo", "2026-03-22", "true"]]);
ci = handleAction({ action: "checkIntegridad" });
igual("una hoja vieja sin padres no reporta nada", ci.problemas.filter(p => p.grupo === "Eventos"), []);

seccion("Sitio público: el Nocturno sale como un solo evento");
reset();
hoja("Config", ["Clave","Valor"], [["publicado_hasta", "2026-12-31"]]);
hoja("Partidos", ["ID","Fecha","Rival","NumeroFecha","Condicion","Activo","Torneo","EntradasDamas","EntradasCaballeros"], []);
hoja("Eventos", EVE, [
  ["e1", "Peña de agosto", "2026-08-15", "true", ""],
  ["p",  "Nocturno",       "2026-11-01", "true", ""],
  ["h1", "Fecha 1",        "2026-11-07", "true", "p"],
  ["h2", "Fecha 2",        "2026-12-05", "true", "p"],
]);
const pm = (id, fecha, cod, ingreso, egreso, eventoId) =>
  movRow({ id, fecha, codRubro: cod, categoria: "Eventos", ingreso, egreso, tipo: ingreso ? "INGRESO" : "EGRESO", eventoId });
hoja("Movimientos", MOV_H, [
  pm("a", "2026-08-15", "54", 500, 0, "e1"),
  pm("b", "2026-11-01", "63", 300, 0, "p"),     // inscripciones, al padre
  pm("c", "2026-11-07", "54", 1000, 0, "h1"),
  pm("d", "2026-11-07", "55", 0, 400, "h1"),
  pm("e", "2026-12-05", "54", 800, 0, "h2"),
  pm("f", "2026-12-06", "64", 0, 200, "p"),     // premios, al padre
]);
const pub = H.datosPublicos().periodos.find(x => x.id === "2026-S2");
igual("dos eventos: la peña y el Nocturno", pub.eventos, [
  { nombre: "Peña de agosto", monto: 500 },
  { nombre: "Nocturno",       monto: 300 + 1000 - 400 + 800 - 200 },
]);

// ══ FRONTEND ══════════════════════════════════════════════════════════════

// Mismo cargador que frontend.js (se toma de ahí para no duplicarlo).
const src = fs.readFileSync(path.join(__dirname, "frontend.js"), "utf8");
const app = eval("(" + src.slice(src.indexOf("function cargarApp"), src.indexOf("const app = cargarApp();")).trim() + ")")();

const fm = (id, fecha, cod, ingreso, egreso, eventoId) => ({
  id, fecha, mes: fecha.slice(0,4) + fecha.slice(5,7), codRubro: cod, rubro: "", categoria: "Eventos",
  concepto: id, ingreso, egreso, montoFinal: ingreso || egreso, tipo: ingreso ? "INGRESO" : "EGRESO",
  cuenta: "EFECTIVO", eventoId });
function sembrar() {
  app.eventos = [
    { id: "e1", nombre: "Peña de agosto", fecha: "2026-08-15", activo: true },          // evento viejo: sin eventoPadreId
    { id: "p",  nombre: "Nocturno",       fecha: "2026-11-01", activo: true, eventoPadreId: "" },
    { id: "h2", nombre: "Fecha 2",        fecha: "2026-12-05", activo: true, eventoPadreId: "p" },
    { id: "h1", nombre: "Fecha 1",        fecha: "2026-11-07", activo: true, eventoPadreId: "p" },
  ];
  app.movimientos = [
    fm("a", "2026-08-15", "54", 500, 0, "e1"),
    fm("x", "2026-08-15", "57", 0, 100, "e1"),
    fm("b", "2026-11-01", "63", 300, 0, "p"),
    fm("c", "2026-11-07", "54", 1000, 0, "h1"),
    fm("d", "2026-11-07", "55", 0, 400, "h1"),
    fm("e", "2026-12-05", "54", 800, 0, "h2"),
    fm("f", "2026-12-06", "64", 0, 200, "p"),
    fm("g", "2026-12-06", "1",  999, 0, "p"),  // rubro que no es de Eventos: no entra
  ];
}
sembrar();
const porId = rows => Object.fromEntries(rows.map(r => [r.eventoId, r]));

seccion("Resumen › Eventos: padre = directos + fechas");
let rows = app.calcEventosResumen("2026", "");
igual("una fila por evento raíz", rows.map(r => r.eventoId).sort(), ["e1", "p"]);
let R = porId(rows);
igual("el padre suma directos y fechas", R.p.totalNetoPena, 300 + 1000 - 400 + 800 - 200);
igual("columnas del padre", [R.p.buffet, R.p.gastosBuffet, R.p.inscripciones, R.p.premios], [1800, -400, 300, -200]);
igual("cada movimiento una sola vez en el padre", R.p.movimientos.map(m => m.id).sort(), ["b", "c", "d", "e", "f"]);
igual("subfilas: las fechas en orden y después General", R.p.subs.map(s => s.nombre), ["Fecha 1", "Fecha 2", "General"]);
igual("neto de cada subfila", R.p.subs.map(s => s.totalNetoPena), [600, 800, 100]);
igual("las subfilas suman lo mismo que el padre", R.p.subs.reduce((s, x) => s + x.totalNetoPena, 0), R.p.totalNetoPena);
igual("cantidad de fechas", R.p.cantFechas, 2);
igual("total del año sin doble conteo (Nocturno + peña)", rows.reduce((s, r) => s + r.totalNetoPena, 0), 1500 + 400);
let html = app.renderEventosResumen();
check("la línea de totales cuenta eventos raíz y no duplica montos",
      html.includes("2 eventos · Total neto: +" + app.fmt(1900)), html.match(/[^>]*Total neto[^<]*/)?.[0]);

seccion("Desplegar el padre");
app.eventoResVista = "tabla";
app.eventoResExpandido.clear();
html = app.renderEventosResTabla(app.calcEventosResumen("2026", ""));
check("cerrado no muestra subfilas", !html.includes("↳ Fecha 1"));
check("muestra cuántas fechas tiene", html.includes("▸ 2 fechas"));
app.eventoResExpandido.add("p");
html = app.renderEventosResTabla(app.calcEventosResumen("2026", ""));
check("abierto muestra una subfila por fecha y la General",
      html.includes("↳ Fecha 1") && html.includes("↳ Fecha 2") && html.includes("↳ General"));
app.eventoResExpandido.add("p/" + "h1");
html = app.renderEventosResTabla(app.calcEventosResumen("2026", ""));
check("una subfila se despliega a sus movimientos", html.includes("evt_p/h1"));
app.eventoResVista = "cards";
html = app.renderEventosResCards(app.calcEventosResumen("2026", ""));
check("en cards también salen las subfilas", html.includes("↳ Fecha 2") && html.includes("↳ General"));
app.eventoResExpandido.clear();

seccion("Filtro por mes");
rows = app.calcEventosResumen("2026", "11");
R = porId(rows);
igual("noviembre: sólo el Nocturno", rows.map(r => r.eventoId), ["p"]);
igual("con Fecha 1 y la inscripción", R.p.subs.map(s => s.nombre), ["Fecha 1", "General"]);
igual("neto de noviembre", R.p.totalNetoPena, 300 + 1000 - 400);
igual("dice 1 fecha", R.p.cantFechas, 1);
rows = app.calcEventosResumen("2026", "12");
igual("diciembre: Fecha 2 y los premios", porId(rows).p.subs.map(s => s.nombre), ["Fecha 2", "General"]);
app.movimientos = app.movimientos.filter(m => m.id !== "f");
igual("sin movimientos directos en el mes no hay General", porId(app.calcEventosResumen("2026", "12")).p.subs.map(s => s.nombre), ["Fecha 2"]);
sembrar();

seccion("Un evento sin fechas se ve igual que antes");
R = porId(app.calcEventosResumen("2026", ""));
check("sin subfilas", R.e1.subs === undefined && R.e1.cantFechas === undefined);
igual("su clave de despliegue sigue siendo su ID", R.e1.key, "e1");
igual("mismos montos", [R.e1.buffet, R.e1.gastosComida, R.e1.totalNetoComida, R.e1.totalNetoPena], [500, -100, -100, 400]);
html = app.renderEventosResTabla([R.e1]);
check("la fila no menciona fechas", !html.includes("fecha") && html.includes("Peña de agosto"));
igual("en el selector sale como siempre",
      app.eventoOptionsHtml("", "general").match(/<option value="e1"[^>]*>[^<]*<\/option>/)[0],
      `<option value="e1" >Peña de agosto · 15/08/2026</option>`);
igual("su nombre en el chip del filtro", app.eventoLabel("e1"), "Peña de agosto");

seccion("Selectores de evento");
const opts = app.eventoOptionsHtml("h1", "general");
check("el Nocturno va como optgroup", opts.includes(`<optgroup label="Nocturno">`));
const enGrupo = opts.slice(opts.indexOf("<optgroup"), opts.indexOf("</optgroup>"));
igual("primero el general, después las fechas en orden",
      [...enGrupo.matchAll(/>([^<>]+)<\/option>/g)].map(m => m[1]),
      ["Nocturno (general)", "Nocturno · Fecha 1", "Nocturno · Fecha 2"]);
check("marca la fecha elegida", /<option value="h1" selected>/.test(opts));
check("las fechas no salen sueltas", (opts.match(/value="h1"/g) || []).length === 1);
check("en el filtro el padre dice 'todas las fechas'", app.eventoOptionsHtml("", "todas las fechas").includes("Nocturno (todas las fechas)"));
igual("label de una fecha", app.eventoLabel("h2"), "Nocturno · Fecha 2");
igual("raíces del más nuevo al más viejo", app.eventosRaiz().map(e => e.id), ["p", "e1"]);

seccion("Filtro por evento en Movimientos");
app.sharedMes = "2026-11";
app.movColFiltros = {};
const filtrar = ev => { app.listFiltros = { rubro: "", cat: "", cuenta: "", tipo: "", adherente: "", jugadorCT: "", partido: "", evento: ev, search: "" };
                        return app.getMovimientosFiltrados().map(m => m.id).sort(); };
igual("el padre incluye sus fechas", filtrar("p"), ["b", "c", "d"]);
igual("una fecha, sólo esa fecha", filtrar("h1"), ["c", "d"]);
app.sharedMes = "2026-08";
igual("un evento sin fechas, como antes", filtrar("e1"), ["a", "x"]);

seccion("Entidades › Eventos");
html = app.renderEventos();
const nombres = [...html.matchAll(/<div class="entity-name">(.*?)<\/div>/g)].map(m => m[1].replace(/<[^>]+>/g, ""));
igual("fechas indentadas debajo del padre, en orden", nombres, ["Nocturno", "↳ Fecha 1", "↳ Fecha 2", "Peña de agosto"]);
check("el padre dice cuántas fechas tiene", html.includes("01/11/2026 · 2 fechas"));
igual("plural", [app.plural(1, "fecha"), app.plural(3, "fecha"), app.plural(2, "evento")], ["1 fecha", "3 fechas", "2 eventos"]);

resumen();
