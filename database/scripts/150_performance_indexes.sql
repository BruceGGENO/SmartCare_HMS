-- SmartCare HMS
-- 150_performance_indexes.sql
-- Nonclustered indexes on high-traffic filter and sort columns.

SET NOCOUNT ON;
GO

IF OBJECT_ID(N'dbo.Appointment', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Appointment') AND name = N'IX_Appointment_PatientId')
BEGIN
    CREATE NONCLUSTERED INDEX IX_Appointment_PatientId
        ON dbo.Appointment (PatientId, ScheduledAtUtc DESC);
END
GO

IF OBJECT_ID(N'dbo.Appointment', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Appointment') AND name = N'IX_Appointment_ScheduledAtUtc')
BEGIN
    CREATE NONCLUSTERED INDEX IX_Appointment_ScheduledAtUtc
        ON dbo.Appointment (ScheduledAtUtc DESC);
END
GO

IF OBJECT_ID(N'dbo.AuditLog', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.AuditLog') AND name = N'IX_AuditLog_OccurredAtUtc')
BEGIN
    CREATE NONCLUSTERED INDEX IX_AuditLog_OccurredAtUtc
        ON dbo.AuditLog (OccurredAtUtc DESC);
END
GO

IF OBJECT_ID(N'dbo.Invoice', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Invoice') AND name = N'IX_Invoice_PatientId')
BEGIN
    CREATE NONCLUSTERED INDEX IX_Invoice_PatientId
        ON dbo.Invoice (PatientId);
END
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'150_performance_indexes')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'150_performance_indexes');
END
GO
