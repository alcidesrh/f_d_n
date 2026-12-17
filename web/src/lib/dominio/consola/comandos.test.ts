import { describe, expect, it } from "vitest";
import { agrupar, describirParametros, faltantes, limpiar, lineaConValores, palabraDeConfirmacion, valoresIniciales, viva, type Comando, type Operacion } from "./comandos.ts";

const conciliar: Comando = {
  comando: "app:sincronizacion:conciliar",
  tema: "sincronizacion",
  grupo: "Sincronización",
  titulo: "Conciliar un día",
  descripcion: "",
  riesgo: "cambia",
  parametros: [
    { nombre: "dia", etiqueta: "Día", tipo: "fecha", ayuda: "", requerido: false, opciones: [] },
    { nombre: "--reparar", etiqueta: "Reparar", tipo: "bool", ayuda: "", requerido: false, opciones: [] },
    { nombre: "--si-falla", etiqueta: "Si falla", tipo: "opcion", ayuda: "", requerido: true, opciones: ["permitir", "bloquear"] },
  ],
  ejecutable: true,
  nota: null,
  pantalla: null,
  linea: "",
};

describe("comandos de la administración", () => {
  it("arma valores iniciales y sabe lo que falta", () => {
    const v = valoresIniciales(conciliar);
    expect(v).toEqual({ dia: null, "--reparar": false, "--si-falla": null });
    expect(faltantes(conciliar, v)).toEqual(["Si falla"]);
    expect(faltantes(conciliar, { ...v, "--si-falla": "bloquear" })).toEqual([]);
  });

  it("escribe la línea de consola con los valores", () => {
    expect(lineaConValores(conciliar, { dia: "2026-12-01", "--reparar": true, "--si-falla": "bloquear" })).toBe(
      "bin/console app:sincronizacion:conciliar 2026-12-01 --reparar --si-falla=bloquear",
    );
    expect(lineaConValores(conciliar, valoresIniciales(conciliar))).toBe("bin/console app:sincronizacion:conciliar");
  });

  it("limpia lo vacío antes de mandarlo", () => {
    expect(limpiar({ dia: null, "--reparar": false, x: "", y: 0, z: true })).toEqual({ y: 0, z: true });
  });

  it("confirma lo delicado con el nombre corto", () => {
    expect(palabraDeConfirmacion(conciliar)).toBe("conciliar");
    expect(palabraDeConfirmacion({ ...conciliar, comando: "doctrine:migrations:migrate" })).toBe("migrate");
  });

  it("agrupa en orden y describe operaciones", () => {
    expect(agrupar([{ grupo: "A", n: 1 }, { grupo: "B", n: 2 }, { grupo: "A", n: 3 }]).map((g) => [g.grupo, g.items.length])).toEqual([["A", 2], ["B", 1]]);
    expect(describirParametros({ dia: "2026-12-01", "--reparar": true, "--simular": false })).toBe("dia 2026-12-01 · --reparar");
    expect(viva({ estado: "en_cola" } as Operacion)).toBe(true);
    expect(viva({ estado: "ok" } as Operacion)).toBe(false);
  });
});
