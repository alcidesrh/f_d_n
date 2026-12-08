import { describe, expect, it } from "vitest";
import { avisosConfiguracion, type EstadoAdministracion } from "@/core/sincronizacion/administracion";
import { bytes, fechaDeVersion } from "../api";

describe("formato del sistema", () => {
  it("bytes legibles", () => {
    expect(bytes(512)).toBe("512 B");
    expect(bytes(1536)).toBe("1.5 KB");
    expect(bytes(3 * 1024 ** 3)).toBe("3 GB");
  });

  it("fecha de una migración por su versión", () => {
    expect(fechaDeVersion("Version20261207120000")).toMatch(/2026/);
    expect(fechaDeVersion("otra")).toBe("otra");
  });
});

describe("avisos de la sincronización", () => {
  const base: EstadoAdministracion = {
    activo: true,
    instalada: true,
    configuracion: { soloTraer: false, urlFdn: "https://fdn", claveConfigurada: true, usuarioLegado: "5", servidorLegado: "x", baseLegado: "y", geografiaOrigenConfigurado: false },
    pendientesAqui: null,
    precompras: { boletos: 0, ventas: 0 },
    maxIntentos: 20,
  };

  it("sin problemas, sin avisos", () => {
    expect(avisosConfiguracion(base, { accesible: true, instalado: true, activo: true, claveCoincide: true, ms: 5 })).toEqual([]);
  });

  it("avisa de clave, interruptor desalineado y legado sin instalar", () => {
    expect(avisosConfiguracion({ ...base, configuracion: { ...base.configuracion, claveConfigurada: false } }, null).join()).toMatch(/SINCRONIZACION_CLAVE/);
    expect(avisosConfiguracion(base, { accesible: true, instalado: true, activo: false, ms: 5 }).join()).toMatch(/no coincide/);
    expect(avisosConfiguracion(base, { accesible: true, instalado: false, ms: 5 }).join()).toMatch(/instálelos/);
    expect(avisosConfiguracion(base, { accesible: true, instalado: true, activo: true, claveCoincide: false, ms: 5 }).join()).toMatch(/clave guardada/);
  });

  it("en solo traer no pide clave ni URL", () => {
    const soloTraer = { ...base, configuracion: { ...base.configuracion, soloTraer: true, claveConfigurada: false, urlFdn: "", usuarioLegado: null } };
    expect(avisosConfiguracion(soloTraer, null)).toEqual([]);
  });
});
