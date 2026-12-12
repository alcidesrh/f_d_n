-- Quita del SQL Server del legado todo lo que instalaron `instalar.sql` y
-- `triggers.sql` (ADR-042, ADR-084), y la cola única de la versión 1 si quedó.
IF OBJECT_ID('dbo.trg_sync_boleto', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_boleto;
GO
IF OBJECT_ID('dbo.trg_sync_cliente', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_cliente;
GO
IF OBJECT_ID('dbo.trg_sync_encomienda', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_encomienda;
GO
IF OBJECT_ID('dbo.trg_sync_encomienda_bitacora', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_encomienda_bitacora;
GO
IF OBJECT_ID('dbo.trg_sync_salida', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_salida;
GO
IF OBJECT_ID('dbo.trg_sync_factura_generada', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_factura_generada;
GO
IF OBJECT_ID('dbo.trg_sync_proteger_boleto', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_proteger_boleto;
GO
IF OBJECT_ID('dbo.trg_sync_proteger_factura_generada', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_proteger_factura_generada;
GO
IF OBJECT_ID('dbo.trg_sync_proteger_encomienda', 'TR') IS NOT NULL DROP TRIGGER dbo.trg_sync_proteger_encomienda;
GO
IF OBJECT_ID('dbo.sync_cola', 'U') IS NOT NULL DROP TABLE dbo.sync_cola;
GO
IF OBJECT_ID('dbo.sync_instancia', 'U') IS NOT NULL DROP TABLE dbo.sync_instancia;
GO
IF OBJECT_ID('dbo.sync_cambio', 'U') IS NOT NULL DROP TABLE dbo.sync_cambio;
GO
IF OBJECT_ID('dbo.sync_config', 'U') IS NOT NULL DROP TABLE dbo.sync_config;
GO
IF OBJECT_ID('dbo.sync_cola_id', 'SO') IS NOT NULL DROP SEQUENCE dbo.sync_cola_id;
GO
IF OBJECT_ID('dbo.sync_cambio_id', 'SO') IS NOT NULL DROP SEQUENCE dbo.sync_cambio_id;
GO
