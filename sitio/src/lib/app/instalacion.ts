/**
 * Reglas puras de la instalación como app (PWA): si ya corre instalada y si el
 * navegador es el de un iPhone o iPad, donde no hay aviso de instalación y se
 * agrega a mano desde «Compartir».
 */

/** iPhone, iPod o iPad (el iPad moderno se presenta como Mac con pantalla táctil). */
export function esIos(agente: string, puntosTactiles: number): boolean {
  if (/iPhone|iPad|iPod/.test(agente)) return true
  return /Macintosh/.test(agente) && puntosTactiles > 1
}
