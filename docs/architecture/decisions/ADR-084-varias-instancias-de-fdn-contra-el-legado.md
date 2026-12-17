# ADR-084: Varias instancias de FDN contra el mismo legado

**Estado:** Aceptada (2026-12-12).

## Contexto

Hay dos FDN del mismo repositorio contra el legado de producción: el de la VPS, que sincroniza en los dos sentidos (ADR-042), y el de la laptop, para desarrollo. Los triggers del legado anotaban cada cambio una sola vez en `sync_cambio`, y el primer FDN que lo leía lo marcaba como procesado. El 2026-12-12 la laptop, en «solo traer», se estaba llevando los cambios cada minuto: a la VPS le faltaron 6 018 boletos y 1 431 encomiendas de ocho días (salida 8528992 del legado, 4049 aquí, sin vendidos). Además, nada impedía que la laptop instalara o desinstalara en el legado, cambiara su `sync_config` o escribiera boletos si alguien olvidaba `SINCRONIZACION_SOLO_TRAER=1`.

## Decisión

- **Cada instancia tiene nombre** (`SINCRONIZACION_INSTANCIA`: minúsculas, dígitos, `-` y `_`, hasta 40; `vps`, `laptop`). Sin nombre no sincroniza.
- **Una cola por instancia en el legado.** `sync_instancia` registra las instancias (activa, solo traer, alta, último latido, versión del código, baja y su motivo). Los triggers anotan cada cambio en `sync_cola` una vez por **instancia activa**, menos la que lo escribió. `sync_cola` toma su id de una secuencia (`sync_cola_id`): un `INSERT` con `IDENTITY` en un trigger cambiaría el `@@IDENTITY` que lee el legado. Cada instancia lee, marca y limpia solo sus filas (`instancia = :yo`). `sync_cambio` desaparece.
- **Quién escribió**: la sesión de FDN se marca con `CONTEXT_INFO` = `'FDNSYNC:'` + nombre (rellenado a 40). El trigger se salta solo esa instancia; la marca `'FDNSYNC'` sin nombre (el código de la versión 1) se salta a todas, como antes. Los triggers de protección (`trg_sync_proteger_*`, 51001–51003) no cambian.
- **Una principal.** `sync_config.principal` dice cuál instancia escribe en el legado; `sync_config.version_esquema` la versión de las tablas y triggers (2; el código la compara con `Instancias::VERSION_ESQUEMA` y no sincroniza si no coinciden). `ConexionLegado` lo hace cumplir antes de cada escritura:
  - «solo traer»: solo escribe en `sync_cola` y `sync_instancia`, y nunca esquema (`CREATE`, `ALTER`, `DROP`, `TRUNCATE`, `EXEC`, permisos);
  - completa: solo si es la principal (leído del legado, recordado 60 s); si no, `NoEsPrincipal`;
  - el instalador, solo desde la principal, sin «solo traer» (o con `--tomar-principal`, que pasa a la anterior a solo traer).
- **Instalar es repetible sin hueco**: las tablas se crean si faltan y se les agregan columnas; cada trigger se crea vacío si falta y luego se altera (`ALTER TRIGGER` es atómico: no hay instante sin trigger, como con `DROP` + `CREATE`). Desde la versión 1, lo pendiente de `sync_cambio` pasa a la cola de la principal en una transacción y la tabla se quita. Con `SET LOCK_TIMEOUT 10000`: si el legado tiene la tabla tomada, falla en vez de quedarse esperando.
- **Alta y baja** (`app:sincronizacion:instancia lista|alta|baja`): el alta, desde la instancia que solo trae, vacía su cola anterior, la activa y le copia lo que la principal aún no procesó. La baja deja de anotarle y borra su cola. La principal da de baja a las que llevan 3 días sin latido (cada ciclo lo actualiza) y borra su cola por lotes de 2 000 (debajo del escalamiento de bloqueos de SQL Server).
- **Una instancia «solo traer» importa todo**, también lo que nació en FDN (`FDN:`): no lo escribió ella, y en su base es un registro más del legado (importador, `ActualizadorBoletos`, conciliación).
- **Copia de la VPS para la laptop** (`make copia-vps si=1`, `scripts/copia-vps.sh`): alta primero y la copia después, así nada queda en medio (lo que la VPS procesó antes del alta está en la copia; lo que no, en la cola de la laptop; algo puede venir dos veces y traerlo otra vez no cambia nada). Restaura con `pg_dump`/`pg_restore` por SSH, neutraliza (`app:copia:neutralizar`: sin credenciales de Forcon, Cybersource ni correo, sin tokens, push, mensajes en cola ni caché, la sincronización apagada) y aplica las migraciones. Se niega en la VPS, con `scripts/db-remota.sh on` y si las dos bases tienen la misma identidad de clúster (`system_identifier`).
- La administración (`/administracion/sincronizacion`) muestra la versión, la principal y las instancias con su latido y lo pendiente en su cola, y avisa si falta el nombre, si la versión no coincide, si una instancia completa no es la principal o si una «solo traer» no está dada de alta.

## Cómo se trabaja con dos

- El código llega a la VPS con `make deploy` (`git pull`); la laptop trabaja en ramas o en `main` y empuja. Las dos corren el mismo código cuando se despliega.
- Un cambio en `instalar.sql` o `triggers.sql` que la versión anterior del código no entienda sube `Instancias::VERSION_ESQUEMA`. Orden: desplegar en la VPS, instalar desde ella (`app:sincronizacion:instalar-legado`) y actualizar la laptop; entretanto la que tiene la otra versión no sincroniza y lo dice.
- La laptop no instala ni desinstala, no cambia `si_falla` ni el interruptor del legado: eso es de la principal.

## Consecuencias

- Las instancias no se quitan cambios entre ellas: cada una tiene su cola, y apagar una no afecta a las otras. Una apagada acumula; si pasa 3 días sin latido, se le borra y al volver hay que rehacer la copia.
- Cada cambio del legado cuesta una fila por instancia activa (dos hoy).
- Una instancia que olvide `SINCRONIZACION_SOLO_TRAER=1` no escribe en el legado (`NoEsPrincipal`) ni sincroniza: lo dicen el ciclo y la administración.
- Lo que se venda en la laptop queda solo en ella; si el legado vende después el mismo asiento, esa salida no se puede traer allí. Mejor no vender en local en salidas de producción.
- Quitar la sincronización (ADR-042) quita también `sync_instancia` y `sync_cola`.
