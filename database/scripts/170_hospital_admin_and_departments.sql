-- 1. Grant operational admin permissions (Staff, Departments, and read-only User lookup) to Hospital Admin.
-- Super Admin retains user credential management (create/update/status/password-reset) and RBAC governance.
DELETE FROM dbo.RolePermission
WHERE RoleName = N'Hospital Admin'
  AND PermissionCode IN (
      N'users.create',
      N'users.update',
      N'users.status.manage',
      N'users.password.reset'
  );
GO

INSERT INTO dbo.RolePermission (RoleName, PermissionCode)
SELECT N'Hospital Admin', p.PermissionCode
FROM dbo.Permission p
WHERE p.PermissionCode IN (
    N'staff.read',
    N'staff.create',
    N'staff.update',
    N'staff.status.manage',
    N'departments.read',
    N'departments.manage',
    N'users.read'
)
AND NOT EXISTS (
    SELECT 1
    FROM dbo.RolePermission rp
    WHERE rp.RoleName = N'Hospital Admin'
      AND rp.PermissionCode = p.PermissionCode
);
GO

-- 2. Seed standard hospital departments if not already present.
DECLARE @Departments TABLE (Name NVARCHAR(100) NOT NULL);
INSERT INTO @Departments (Name)
VALUES
    (N'General Medicine'),
    (N'Cardiology'),
    (N'Pediatrics'),
    (N'Neurology'),
    (N'Orthopedics'),
    (N'Dermatology'),
    (N'Emergency & Trauma'),
    (N'Laboratory & Diagnostics'),
    (N'Pharmacy'),
    (N'Administration & Reception');

INSERT INTO dbo.Department (Name, IsActive)
SELECT d.Name, 1
FROM @Departments d
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.Department existing WHERE existing.Name = d.Name
);
GO

IF OBJECT_ID(N'dbo.SchemaMigration', N'U') IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName = N'170_hospital_admin_and_departments')
BEGIN
    INSERT INTO dbo.SchemaMigration (MigrationName) VALUES (N'170_hospital_admin_and_departments');
END;
GO
