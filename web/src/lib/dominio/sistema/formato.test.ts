import { describe, expect, it } from "vitest";
import { avisosConfiguracion, type EstadoAdministracion } from "#lib/dominio/sincronizacion/administracion.ts";
import { bytes, fechaDeVersion } from "./formato.ts";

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
    configuracion: { soloTraer: false, instancia: "vps", instanciaValida: true, urlFdn: "https://fdn", claveConfigurada: true, usuarioLegado: "5", servidorLegado: "x", baseLegado: "y", geografiaOrigenConfigurado: false },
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

  describe("varias instancias (ADR-084)", () => {
    const instancia = { activa: true, soloTraer: true, principal: false, alta: null, vistoEn: null, versionCodigo: 2, bajaEn: null, motivoBaja: null, pendientes: 0, conError: 0, agotados: 0, masViejo: null };
    const legado = { accesible: true, instalado: true, activo: true, claveCoincide: true, version: 2, versionCodigo: 2, principal: "vps", ms: 5 };
    const laptop = { ...base, configuracion: { ...base.configuracion, soloTraer: true, instancia: "laptop" } };

    it("sin nombre de instancia, lo pide", () => {
      expect(avisosConfiguracion({ ...base, configuracion: { ...base.configuracion, instancia: "", instanciaValida: false } }, null).join()).toMatch(/Falta SINCRONIZACION_INSTANCIA/);
    });

    it("versión del legado distinta de la del código", () => {
      expect(avisosConfiguracion(base, { ...legado, version: 1 }).join()).toMatch(/instálela desde la principal/);
      expect(avisosConfiguracion(base, { ...legado, version: 3 }).join()).toMatch(/actualice el código/);
    });

    it("la principal sin avisos; otra sin solo traer, avisada", () => {
      expect(avisosConfiguracion(base, legado)).toEqual([]);
      const olvido = { ...base, configuracion: { ...base.configuracion, instancia: "laptop" } };
      const avisos = avisosConfiguracion(olvido, { ...legado, activo: false, claveCoincide: false }).join();
      expect(avisos).toMatch(/no es la principal/);
      expect(avisos).not.toMatch(/interruptor no coincide|clave guardada/);
    });

    it("solo traer: dada de alta, sin alta o de baja", () => {
      expect(avisosConfiguracion(laptop, { ...legado, instancias: [{ ...instancia, nombre: "laptop" }] })).toEqual([]);
      expect(avisosConfiguracion(laptop, { ...legado, instancias: [] }).join()).toMatch(/no está dada de alta/);
      expect(avisosConfiguracion(laptop, { ...legado, instancias: [{ ...instancia, nombre: "laptop", activa: false, motivoBaja: "sin latido en 3 días" }] }).join()).toMatch(/de baja.*sin latido/);
    });
  });
});
