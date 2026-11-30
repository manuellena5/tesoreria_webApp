/* Pruebas de los rubros de eventos — `node spec/eventos.js`
 *
 * Los rubros 54–62 se llamaban "PEÑA-…" (categoría "Peñas y Eventos") y pasaron a "EVENTO - …"
 * ("Eventos"); se sumaron 63 INSCRIPCIONES y 64 PREMIOS. Se verifica:
 *  - que el catálogo del front (RUBROS) y el del back (RUBROS_MAP) digan lo mismo para 54–64;
 *  - que migrarRubrosEventos reescriba nombre y categoría de los movimientos viejos, sin tocar
 *    otros rubros, que el modo simulación no escriba y que correrla dos veces no cambie nada.
 */
const fs = require("fs");
const path = require("path");
global.Logger = { log: () => {} };
const H = require("./harness.js");
const { reset, hoja, filas, movRow, igual, check, seccion, resumen, rubro } = H;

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

resumen();
