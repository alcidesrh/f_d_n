-- Sincronización temporal con FDN (ADR-042, ADR-084): las tablas que se instalan
-- en el SQL Server del legado. Compatible con SQL Server 2012. Se puede repetir.
-- Los triggers van en triggers.sql: entre los dos, la instalación registra la
-- instancia principal, para que el primer cambio que anoten ya tenga cola.
--
-- * sync_config: el interruptor (el bundle del legado lo lee), dónde está la
--   principal y con qué clave se la llama, quién es y la versión de este esquema.
-- * sync_instancia: las instancias de FDN que leen el legado. Una es la
--   principal (la única que escribe allá); las demás solo traen.
-- * sync_cola: qué filas de boleto, encomienda, salida y factura_generada
--   cambiaron y qué clientes se crearon, una vez por cada instancia activa.
--   Cada instancia lee, marca y limpia solo lo suyo.

IF OBJECT_ID('dbo.sync_config', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sync_config (
        id INT NOT NULL PRIMARY KEY,
        activo BIT NOT NULL DEFAULT 0,
        cambiado_en DATETIME NULL
    );
    INSERT INTO dbo.sync_config (id, activo) VALUES (1, 0);
END
GO

-- Dónde está FDN y con qué clave se llama (los escribe la instalación desde el
-- entorno de FDN). si_falla: 'permitir' (vender aunque FDN no responda; defecto) o 'bloquear'.
IF COL_LENGTH('dbo.sync_config', 'fdn_url') IS NULL
    ALTER TABLE dbo.sync_config ADD fdn_url NVARCHAR(255) NULL, fdn_clave NVARCHAR(255) NULL,
        si_falla VARCHAR(10) NOT NULL CONSTRAINT df_sync_config_si_falla DEFAULT 'permitir';
GO

-- La instancia principal y la versión de este esquema (2: una cola por instancia).
-- La escribe la instalación al terminar: el código de otra versión no sincroniza.
IF COL_LENGTH('dbo.sync_config', 'principal') IS NULL
    ALTER TABLE dbo.sync_config ADD principal VARCHAR(40) NULL, version_esquema INT NULL;
GO

-- visto_en: el latido de cada ciclo. La principal da de baja a la que pasa días
-- sin latido y borra su cola (una laptop apagada no la deja crecer sin fin).
IF OBJECT_ID('dbo.sync_instancia', 'U') IS NULL
    CREATE TABLE dbo.sync_instancia (
        nombre VARCHAR(40) NOT NULL PRIMARY KEY,
        activa BIT NOT NULL DEFAULT 1,
        solo_traer BIT NOT NULL DEFAULT 1,
        alta DATETIME NOT NULL DEFAULT GETDATE(),
        visto_en DATETIME NULL,
        version_codigo INT NULL,
        baja_en DATETIME NULL,
        motivo_baja NVARCHAR(200) NULL
    );
GO

-- El id de sync_cola sale de una SECUENCIA, no de IDENTITY: un INSERT en una
-- tabla con IDENTITY dentro del trigger cambiaría @@IDENTITY, que es lo que lee
-- el driver del legado (PDO sqlsrv) como id de la fila que acaba de insertar.
-- Con IDENTITY, una factura nueva tomaba el id de su fila de la cola.
IF OBJECT_ID('dbo.sync_cola_id', 'SO') IS NULL
    CREATE SEQUENCE dbo.sync_cola_id AS BIGINT START WITH 1 INCREMENT BY 1;
GO

IF OBJECT_ID('dbo.sync_cola', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.sync_cola (
        id BIGINT NOT NULL PRIMARY KEY CONSTRAINT df_sync_cola_id DEFAULT (NEXT VALUE FOR dbo.sync_cola_id),
        instancia VARCHAR(40) NOT NULL,
        tabla VARCHAR(30) NOT NULL,
        registro_id BIGINT NOT NULL,
        creado DATETIME NOT NULL DEFAULT GETDATE(),
        procesado DATETIME NULL,
        intentos INT NOT NULL DEFAULT 0,
        error NVARCHAR(MAX) NULL
    );
    CREATE INDEX idx_sync_cola_pendiente ON dbo.sync_cola (instancia, procesado, id);
END
GO
