-- Sincronización temporal con FDN (ADR-042, ADR-084): los triggers que se
-- instalan en el SQL Server del legado. Compatible con SQL Server 2012. Se
-- puede repetir; van después de instalar.sql.
--
-- * trg_sync_*: anotan en sync_cola el id de lo que cambió, una vez por cada
--   instancia activa de sync_instancia; no tocan la lógica del legado.
-- * trg_sync_proteger_*: lo que nació en FDN es de FDN. Rechazan que el legado
--   anule o reasigne un boleto o una encomienda que vino de FDN
--   (identificador_web 'FDN:…'): se hace en FDN y la sincronización lo trae.
--
-- Lo que escribe FDN lleva en su sesión CONTEXT_INFO 'FDNSYNC:' y el nombre de
-- su instancia (40 caracteres, con espacios). Se anota a las demás, no a la que
-- lo escribió: un cambio no vuelve a la instancia de donde salió, y las que
-- solo traen ven lo que hizo la principal. 'FDNSYNC' sin nombre (el código de
-- la versión 1) no se anota a nadie. Los trg_sync_proteger_* dejan pasar todo
-- lo de FDN: la sincronización sí puede anular allá lo que se anuló aquí.
--
-- Cada trigger se crea vacío si no existe y luego se altera: ALTER TRIGGER
-- cambia la definición de una vez, sin el instante sin trigger de un DROP y
-- CREATE (lo que cambiara ahí no se anotaría).

IF OBJECT_ID('dbo.trg_sync_boleto', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_boleto ON dbo.boleto AFTER INSERT, UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_boleto ON dbo.boleto AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT s.nombre, 'boleto', i.id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

IF OBJECT_ID('dbo.trg_sync_cliente', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_cliente ON dbo.cliente AFTER INSERT AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_cliente ON dbo.cliente AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT s.nombre, 'cliente', i.id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

IF OBJECT_ID('dbo.trg_sync_encomienda', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_encomienda ON dbo.encomienda AFTER INSERT, UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_encomienda ON dbo.encomienda AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT s.nombre, 'encomienda', i.id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

IF OBJECT_ID('dbo.trg_sync_encomienda_bitacora', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_encomienda_bitacora ON dbo.encomienda_bitacora AFTER INSERT AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_encomienda_bitacora ON dbo.encomienda_bitacora AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT DISTINCT s.nombre, 'encomienda', i.encomienda_id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

IF OBJECT_ID('dbo.trg_sync_salida', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_salida ON dbo.salida AFTER INSERT, UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_salida ON dbo.salida AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT s.nombre, 'salida', i.id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

IF OBJECT_ID('dbo.trg_sync_factura_generada', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_factura_generada ON dbo.factura_generada AFTER INSERT, UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_factura_generada ON dbo.factura_generada AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @c VARBINARY(128) = CONTEXT_INFO();
    IF SUBSTRING(@c, 1, 7) = 0x46444E53594E43 AND SUBSTRING(@c, 8, 1) <> 0x3A RETURN;
    DECLARE @de VARCHAR(40) = CASE WHEN SUBSTRING(@c, 1, 8) = 0x46444E53594E433A THEN RTRIM(CAST(SUBSTRING(@c, 9, 40) AS VARCHAR(40))) END;
    INSERT INTO dbo.sync_cola (instancia, tabla, registro_id)
        SELECT s.nombre, 'factura_generada', i.id FROM inserted i CROSS JOIN dbo.sync_instancia s
         WHERE s.activa = 1 AND (@de IS NULL OR s.nombre <> @de);
END
GO

-- Lo que nació en FDN es de FDN (ADR-042): el legado no lo anula ni lo
-- reasigna. Si lo intenta, THROW deshace la transacción entera y el legado
-- recibe el error 51001 (boleto), 51002 (su factura) o 51003 (encomienda).

-- Un boleto 'FDN:' que pasa a anulado (4) o reasignado (5), o un boleto que
-- nace de reasignar uno 'FDN:' (reasignado_id). Se mira el identificador_web
-- de antes del cambio: quitarle el prefijo en el mismo UPDATE no lo libra.
IF OBJECT_ID('dbo.trg_sync_proteger_boleto', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_proteger_boleto ON dbo.boleto AFTER INSERT, UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_proteger_boleto ON dbo.boleto AFTER INSERT, UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF SUBSTRING(CONTEXT_INFO(), 1, 7) = 0x46444E53594E43 RETURN;
    DECLARE @id BIGINT = NULL;
    IF UPDATE(estado_id)
        SELECT TOP 1 @id = d.id FROM inserted i JOIN deleted d ON d.id = i.id
         WHERE d.identificador_web LIKE 'FDN:%' AND i.estado_id IN (4, 5) AND ISNULL(d.estado_id, 0) <> i.estado_id;
    IF @id IS NULL AND UPDATE(reasignado_id)
        SELECT TOP 1 @id = o.id FROM inserted i
          JOIN dbo.boleto o ON o.id = i.reasignado_id
          LEFT JOIN deleted d ON d.id = i.id
         WHERE o.identificador_web LIKE 'FDN:%' AND ISNULL(d.reasignado_id, 0) <> i.reasignado_id;
    IF @id IS NULL RETURN;
    DECLARE @m NVARCHAR(400) = N'El boleto ' + CAST(@id AS NVARCHAR(20))
        + N' se vendió en el sistema nuevo (FDN): anúlelo o reasígnelo allá.';
    THROW 51001, @m, 1;
END
GO

-- La factura_generada de un boleto 'FDN:' que se anula (fecha_anulacion).
IF OBJECT_ID('dbo.trg_sync_proteger_factura_generada', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_proteger_factura_generada ON dbo.factura_generada AFTER UPDATE AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_proteger_factura_generada ON dbo.factura_generada AFTER UPDATE AS
BEGIN
    SET NOCOUNT ON;
    IF SUBSTRING(CONTEXT_INFO(), 1, 7) = 0x46444E53594E43 RETURN;
    IF NOT UPDATE(fecha_anulacion) RETURN;
    DECLARE @id BIGINT = NULL;
    SELECT TOP 1 @id = b.id FROM inserted i JOIN deleted d ON d.id = i.id
      JOIN dbo.boleto b ON b.factura_generada_id = i.id
     WHERE d.fecha_anulacion IS NULL AND i.fecha_anulacion IS NOT NULL AND b.identificador_web LIKE 'FDN:%';
    IF @id IS NULL RETURN;
    DECLARE @m NVARCHAR(400) = N'La factura del boleto ' + CAST(@id AS NVARCHAR(20))
        + N' es del sistema nuevo (FDN): anúlela allá.';
    THROW 51002, @m, 1;
END
GO

-- Una encomienda 'FDN:' con un evento anulada (6) o cancelada (7).
IF OBJECT_ID('dbo.trg_sync_proteger_encomienda', 'TR') IS NULL EXEC('CREATE TRIGGER dbo.trg_sync_proteger_encomienda ON dbo.encomienda_bitacora AFTER INSERT AS RETURN');
GO
ALTER TRIGGER dbo.trg_sync_proteger_encomienda ON dbo.encomienda_bitacora AFTER INSERT AS
BEGIN
    SET NOCOUNT ON;
    IF SUBSTRING(CONTEXT_INFO(), 1, 7) = 0x46444E53594E43 RETURN;
    DECLARE @id BIGINT = NULL;
    SELECT TOP 1 @id = e.id FROM inserted i JOIN dbo.encomienda e ON e.id = i.encomienda_id
     WHERE i.estado_id IN (6, 7) AND e.identificador_web LIKE 'FDN:%';
    IF @id IS NULL RETURN;
    DECLARE @m NVARCHAR(400) = N'La encomienda ' + CAST(@id AS NVARCHAR(20))
        + N' se recibió en el sistema nuevo (FDN): anúlela allá.';
    THROW 51003, @m, 1;
END
GO
