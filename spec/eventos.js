/* Pruebas de los rubros de eventos — `node spec/eventos.js`
 *
 * Los rubros 54–62 se llamaban "PEÑA-…" (categoría "Peñas y Eventos") y pasaron a "EVENTO - …"
 * ("Eventos"); se sumaron 63 INSCRIPCIONES y 64 PREMIOS. Se verifica:
 *  - que el catálogo del front (RUBROS) y el del back (RUBROS_MAP) digan lo mismo para 54–64;
 *  - que migrarRubrosEventos reescriba nombre y categoría de los movimientos viejos, sin tocar
 *    otros rubros, que el modo simulación no escriba y que correrla dos veces no cambie nada;
 *  - el rubro 65 LAVADO DE INDUMENTARIA: que esté una sola vez en cada catálogo y que un egreso
 *    se guarde con su nombre y su categoría.
 */
const fs = require("fs");
const path = require("path");
global.Logger = { log: () => {} };
const H = require("./harness.js");
const { reset, hoja, filas, movRow, igual, check, seccion, resumen, rubro, handleAction } = H;

seccion("Catálogos sincronizados (54–64)");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const front = {};
for (const m of html.matchAll(/\{cod:"(\d+)",\s+nombre:"([^"]+)",\s+cat:"([^"]+)"\}/g)) front[m[1]] = { nombre: m[2], cat: m[3] };
for (let c = 54; c <= 64; c++) {
  igual(`rubro ${c} igual en front y back`, front[String(c)], rubro(c));
  check(`rubro ${c} es EVENTO - … / Eventos`, rubro(c) && rubro(c).nombre.startsWith("EVENTO - ") && rubro(c).cat === "Eventos");
}
igual("63 es inscripciones", rubro(63).nombre, "EVENTO - INSCRIPCIONES");
igual("64 es premios", rubro(64).nombre, "EVENTO - PREMIOS");

seccion("Migración de movimientos viejos");
const MOV_COLS_H = ["ID","MES","Fecha","CodRubro","Rubro","Categoria","Concepto","Egreso","Ingreso","MontoFinal",
  "Cuenta","CuentaDestino","ModoPago","JugadorCT","Adherente","Observacion","Comprobante","SeguroReintegro",
  "Tipo","timestamp","PartidoID","EventoID","Vinculos","ItemsDetalle","JugadorID","AdherenteID","Adjuntos",
  "ImpDC","CuentaID","CuentaDestinoID","MiembrosGrupo"];
reset();
hoja("Movimientos", MOV_COLS_H, [
  movRow({ id:"a", fecha:"2026-03-13", codRubro:"54", rubro:"PEÑA-BUFFET",        categoria:"Peñas y Eventos", ingreso:1000 }),
  movRow({ id:"b", fecha:"2026-03-13", codRubro:"61", rubro:"PEÑA-OTROS GASTOS",  categoria:"Peñas y Eventos", egreso:500 }),
  movRow({ id:"c", fecha:"2026-03-13", codRubro:"1",  rubro:"ENTRADAS | CANCHA",  categoria:"Ingresos de cancha", ingreso:200 }),
  movRow({ id:"d", fecha:"2026-03-13", codRubro:"7",  rubro:"PEÑAS - INGRESOS VARIOS", categoria:"Ingresos varios", ingreso:300 }),
]);
igual("simulación cuenta 2 filas", H.migrarRubrosEventos(true), 2);
igual("simulación no escribe", filas("Movimientos")[0][4], "PEÑA-BUFFET");
igual("aplica 2 filas", H.migrarRubrosEventos(), 2);
const f = filas("Movimientos");
igual("54 renombrado", [f[0][4], f[0][5]], ["EVENTO - BUFFET", "Eventos"]);
igual("61 renombrado", [f[1][4], f[1][5]], ["EVENTO - OTROS GASTOS", "Eventos"]);
igual("rubro 1 intacto", [f[2][4], f[2][5]], ["ENTRADAS | CANCHA", "Ingresos de cancha"]);
igual("rubro 7 intacto", f[3][4], "PEÑAS - INGRESOS VARIOS");
igual("segunda corrida no cambia nada", H.migrarRubrosEventos(), 0);

seccion("Rubro 65 · Lavado de indumentaria");
const LAVADO = { nombre: "LAVADO DE INDUMENTARIA", cat: "Indumentaria y Equipamiento" };
const codeGs = fs.readFileSync(path.join(__dirname, "..", "Code.gs"), "utf8");
igual("el 65 está una sola vez en el front", (html.match(/\{cod:"65"/g) || []).length, 1);
igual("y una sola vez en el back",           (codeGs.match(/"65":\s*\{ nombre:/g) || []).length, 1);
igual("el nombre no se repite en otro código",
      [html, codeGs].map(t => (t.match(/nombre:"LAVADO DE INDUMENTARIA"/g) || []).length), [1, 1]);
igual("nombre y categoría en el front", front["65"], LAVADO);
igual("nombre y categoría en el back",  rubro(65), LAVADO);
igual("la categoría está escrita igual que en el 35 y el 27", [rubro(35).cat, rubro(27).cat], [LAVADO.cat, LAVADO.cat]);

reset();
hoja("Movimientos", MOV_COLS_H);
// Se manda sin rubro ni categoría: los tiene que completar el servidor a partir del código.
const altaLavado = (id, partidoId) => handleAction({ action: "saveMov", mov: {
  id, mes: "202612", fecha: "2026-12-20", codRubro: "65", concepto: "Lavado de camisetas", egreso: 18000,
  cuenta: "EFECTIVO", modoPago: "EFECTIVO", tipo: "EGRESO", partidoId } });
check("se guarda sin partido", altaLavado("lav1", "").ok);
check("y con partido",         altaLavado("lav2", "p1").ok);
const lav = filas("Movimientos");
igual("código, nombre y categoría", [String(lav[0][3]), lav[0][4], lav[0][5]], ["65", LAVADO.nombre, LAVADO.cat]);
igual("va como egreso", [lav[0][7], lav[0][8], lav[0][9], lav[0][18]], [18000, 0, 18000, "EGRESO"]);
igual("el partido queda sólo en el que lo llevaba", [lav[0][20], lav[1][20]], ["", "p1"]);

resumen();
