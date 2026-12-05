-- Allow Doctors (in addition to Nurses) to admit patients to beds and transfer beds.
INSERT INTO dbo.RolePermission (RoleName, PermissionCode)
SELECT N'Doctor', N'beds.assign'
WHERE EXISTS (SELECT 1 FROM dbo.Permission WHERE PermissionCode = N'beds.assign')
  AND NOT EXISTS (
      SELECT 1 FROM dbo.RolePermission WHERE RoleName = N'Doctor' AND PermissionCode = N'beds.assign'
  );
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'200_doctor_bed_admit')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'200_doctor_bed_admit');
END;
GO
