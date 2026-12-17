/**
 * Cuándo se ve la barra de carga del shell. Las peticiones cortas no la
 * encienden (así no destella con cada guardado o refresco); una vez a la
 * vista se queda un mínimo, y unas peticiones seguidas la mantienen encendida
 * en lugar de apagarla y volver a encenderla entre una y otra.
 */

/** Lo que tiene que durar una carga para que se vea. */
export const RETRASO_MS = 300;
/** Lo que se queda a la vista como mínimo, una vez encendida. */
export const MINIMO_MS = 700;
/** Lo que espera al terminar, por si empieza otra petición enseguida. */
export const GRACIA_MS = 200;

export interface ControlCarga {
  /** Avisa que hay (o ya no hay) peticiones en curso. */
  cambiar(cargando: boolean): void;
  /** Cancela lo pendiente sin avisar más. */
  detener(): void;
}

export function controlarCarga(
  mostrar: (visible: boolean) => void,
  {
    retraso = RETRASO_MS,
    minimo = MINIMO_MS,
    gracia = GRACIA_MS,
    ahora = () => Date.now(),
  } = {},
): ControlCarga {
  let visible = false;
  let desde = 0;
  let entrar: ReturnType<typeof setTimeout> | undefined;
  let salir: ReturnType<typeof setTimeout> | undefined;

  function limpiar() {
    clearTimeout(entrar);
    clearTimeout(salir);
    entrar = salir = undefined;
  }

  return {
    cambiar(cargando) {
      if (cargando) {
        clearTimeout(salir);
        salir = undefined;
        if (visible || entrar !== undefined) return;
        entrar = setTimeout(() => {
          entrar = undefined;
          visible = true;
          desde = ahora();
          mostrar(true);
        }, retraso);
        return;
      }
      clearTimeout(entrar);
      entrar = undefined;
      if (!visible || salir !== undefined) return;
      salir = setTimeout(
        () => {
          salir = undefined;
          visible = false;
          mostrar(false);
        },
        Math.max(gracia, minimo - (ahora() - desde)),
      );
    },
    detener: limpiar,
  };
}
