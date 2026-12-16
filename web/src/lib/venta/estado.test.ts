import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "./api.ts";
import { EstadoVenta } from "./estado.svelte.ts";

vi.mock("./api.ts", () => ({
  fetchSalidas: vi.fn<() => Promise<unknown[]>>(async () => []),
  errorVenta: vi.fn<(e: unknown) => unknown>(() => null),
}));
vi.mock("#lib/api/mercure.ts", () => ({
  suscribir: vi.fn<() => () => void>(() => () => undefined),
}));
vi.mock("#lib/estado/acceso.svelte.ts", () => ({
  acceso: { alCambiar: () => () => undefined, estacionTrabajo: null },
}));
vi.mock("#lib/estado/sesion.svelte.ts", () => ({
  antesDeCerrarSesion: () => () => undefined,
}));
vi.mock("#lib/estado/avisos.svelte.ts", () => ({
  avisos: { error: vi.fn<() => void>(), exito: vi.fn<() => void>() },
}));
vi.mock("#lib/autorizacion/estado.svelte.ts", () => ({ autorizaciones: {} }));

describe("ida y vuelta en la venta", () => {
  let v: EstadoVenta;
  beforeEach(() => {
    vi.mocked(api.fetchSalidas).mockClear();
    v = new EstadoVenta();
    v.fecha = "2026-12-20";
    v.estacionId = 1;
    v.destinoId = 2;
  });

  it("el regreso sale con las estaciones al revés y el mismo día, y cada sentido conserva sus filtros", async () => {
    await v.fijarIdaVuelta(true);
    await v.cambiarSentido("regreso");
    expect([v.sentido, v.estacionId, v.destinoId, v.fecha]).toEqual([
      "regreso",
      2,
      1,
      "2026-12-20",
    ]);
    expect(api.fetchSalidas).toHaveBeenLastCalledWith(
      { fecha: "2026-12-20" },
      2,
      1,
    );

    v.fecha = "2026-12-23";
    await v.cambiarSentido("ida");
    expect([v.estacionId, v.destinoId, v.fecha]).toEqual([1, 2, "2026-12-20"]);
    expect(v.fechaDe("regreso")).toBe("2026-12-23");

    await v.cambiarSentido("regreso");
    expect(v.fecha).toBe("2026-12-23");
  });

  it("el regreso nunca queda antes que la ida", async () => {
    await v.fijarIdaVuelta(true);
    await v.cambiarSentido("regreso");
    await v.cambiarSentido("ida");
    v.fecha = "2026-12-27";
    await v.cambiarSentido("regreso");
    expect(v.fecha).toBe("2026-12-27");
  });

  it("sin ida y vuelta no se pasa al regreso; al apagarla vuelve a la ida", async () => {
    await v.cambiarSentido("regreso");
    expect(v.sentido).toBe("ida");
    await v.fijarIdaVuelta(true);
    await v.cambiarSentido("regreso");
    await v.fijarIdaVuelta(false);
    expect([v.idaVuelta, v.sentido, v.estacionId, v.destinoId]).toEqual([
      false,
      "ida",
      1,
      2,
    ]);
  });
});
