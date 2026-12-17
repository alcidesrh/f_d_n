import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { controlarCarga } from "./carga.ts";

describe("controlarCarga", () => {
  let vistas: boolean[];
  const nuevo = () =>
    controlarCarga((v) => vistas.push(v), {
      retraso: 300,
      minimo: 700,
      gracia: 200,
    });

  beforeEach(() => {
    vi.useFakeTimers();
    vistas = [];
  });
  afterEach(() => vi.useRealTimers());

  it("no se enciende con una petición corta", () => {
    const c = nuevo();
    c.cambiar(true);
    vi.advanceTimersByTime(250);
    c.cambiar(false);
    vi.advanceTimersByTime(2000);
    expect(vistas).toEqual([]);
  });

  it("se enciende tras el retraso y se queda el mínimo", () => {
    const c = nuevo();
    c.cambiar(true);
    vi.advanceTimersByTime(300);
    expect(vistas).toEqual([true]);
    vi.advanceTimersByTime(100);
    c.cambiar(false);
    vi.advanceTimersByTime(500);
    expect(vistas).toEqual([true]);
    vi.advanceTimersByTime(100);
    expect(vistas).toEqual([true, false]);
  });

  it("tras una carga larga espera la gracia antes de apagarse", () => {
    const c = nuevo();
    c.cambiar(true);
    vi.advanceTimersByTime(3000);
    c.cambiar(false);
    vi.advanceTimersByTime(199);
    expect(vistas).toEqual([true]);
    vi.advanceTimersByTime(1);
    expect(vistas).toEqual([true, false]);
  });

  it("peticiones seguidas no la apagan y la vuelven a encender", () => {
    const c = nuevo();
    c.cambiar(true);
    vi.advanceTimersByTime(1000);
    c.cambiar(false);
    vi.advanceTimersByTime(100);
    c.cambiar(true);
    vi.advanceTimersByTime(1000);
    c.cambiar(false);
    vi.advanceTimersByTime(1000);
    expect(vistas).toEqual([true, false]);
  });

  it("detener cancela lo pendiente", () => {
    const c = nuevo();
    c.cambiar(true);
    c.detener();
    vi.advanceTimersByTime(1000);
    expect(vistas).toEqual([]);
  });
});
