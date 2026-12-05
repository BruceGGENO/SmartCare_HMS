-- SmartCare HMS — Consolidated Reference Seed Data
-- Run once after 01_schema.sql on a fresh database.

USE [SmartCareHMS_Arthur];
GO
SET NOCOUNT ON;
GO

-- 1. Roles
INSERT INTO dbo.Role (RoleName)
SELECT v.RoleName FROM (VALUES
    (N'Super Admin'), (N'Hospital Admin'), (N'Receptionist'),
    (N'Doctor'), (N'Nurse'), (N'Lab Technician'),
    (N'Pharmacist'), (N'Billing Staff'), (N'Patient')
) v(RoleName)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Role r WHERE r.RoleName = v.RoleName);

-- 2. Permissions
INSERT INTO dbo.Permission (PermissionCode, Description)
SELECT v.Code, v.Code FROM (VALUES
    (N'audit.read'), (N'outbox.read'), (N'documents.upload'), (N'documents.read'),
    (N'appointments.read'), (N'appointments.book'), (N'appointments.reschedule'), (N'appointments.cancel'),
    (N'appointments.checkin'), (N'appointments.patients.read'), (N'appointments.doctors.read'),
    (N'portal.appointments.read'), (N'portal.history.read'), (N'portal.packages.read'), (N'portal.otp.login'),
    (N'patients.read'), (N'patients.register'), (N'patients.clinical.read'), (N'patients.clinical.write'), (N'patients.icd.read'),
    (N'billing.read'), (N'billing.create'), (N'billing.pay'), (N'revenue.read'), (N'revenue.manage'),
    (N'lab.read'), (N'lab.order'), (N'lab.result'),
    (N'pharmacy.read'), (N'pharmacy.prescribe'), (N'pharmacy.dispense'),
    (N'beds.read'), (N'beds.assign'), (N'discharge.read'), (N'discharge.manage'),
    (N'waiting.read'), (N'waiting.manage'), (N'forecast.read'),
    (N'users.read'), (N'users.create'), (N'users.update'), (N'users.status.manage'),
    (N'users.password.reset'), (N'users.roles.manage'),
    (N'roles.read'), (N'roles.create'), (N'roles.permissions.manage'), (N'permissions.read'),
    (N'departments.read'), (N'departments.manage'),
    (N'staff.read'), (N'staff.create'), (N'staff.update'), (N'staff.status.manage')
) v(Code)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Permission p WHERE p.PermissionCode = v.Code);

-- 3. Super Admin gets all permissions
INSERT INTO dbo.RolePermission (RoleName, PermissionCode)
SELECT N'Super Admin', p.PermissionCode
FROM dbo.Permission p
WHERE NOT EXISTS (
    SELECT 1 FROM dbo.RolePermission rp WHERE rp.RoleName = N'Super Admin' AND rp.PermissionCode = p.PermissionCode
);

-- 4. Hospital Departments
INSERT INTO dbo.Department (Name, IsActive)
SELECT v.Name, 1 FROM (VALUES
    (N'General Medicine'), (N'Cardiology'), (N'Pediatrics'),
    (N'Neurology'), (N'Orthopedics'), (N'Dermatology'),
    (N'Emergency & Trauma'), (N'Laboratory & Diagnostics'),
    (N'Pharmacy'), (N'Administration & Reception')
) v(Name)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Department d WHERE d.Name = v.Name);

-- 5. Reference Lab Tests, Drugs, Wards, Beds & ICD-10 Codes
INSERT INTO dbo.LabTest (Code, Name, Specimen)
SELECT v.Code, v.Name, v.Specimen FROM (VALUES
    (N'CBC', N'Complete Blood Count', N'Blood'),
    (N'CMP', N'Comprehensive Metabolic Panel', N'Blood'),
    (N'CRP', N'C-Reactive Protein', N'Blood'),
    (N'UA',  N'Urinalysis', N'Urine'),
    (N'CXR', N'Chest X-Ray', N'Imaging')
) v(Code, Name, Specimen)
WHERE NOT EXISTS (SELECT 1 FROM dbo.LabTest t WHERE t.Code = v.Code);

INSERT INTO dbo.Drug (Code, Name, Strength, StockQty)
SELECT v.Code, v.Name, v.Strength, v.StockQty FROM (VALUES
    (N'AMX500', N'Amoxicillin', N'500mg', 100),
    (N'PCM500', N'Paracetamol', N'500mg', 200),
    (N'IBU400', N'Ibuprofen',   N'400mg', 150),
    (N'MET500', N'Metformin',   N'500mg', 120),
    (N'OMZ20',  N'Omeprazole',  N'20mg',  100)
) v(Code, Name, Strength, StockQty)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Drug d WHERE d.Code = v.Code);

INSERT INTO dbo.Ward (Name, Code)
SELECT v.Name, v.Code FROM (VALUES
    (N'General Ward A', N'GWA'),
    (N'ICU', N'ICU'),
    (N'Maternity', N'MAT')
) v(Name, Code)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Ward w WHERE w.Code = v.Code);

INSERT INTO dbo.Bed (WardId, Code, Status)
SELECT w.WardId, v.BedCode, N'Available'
FROM (VALUES
    (N'GWA', N'GWA-101'), (N'GWA', N'GWA-102'), (N'GWA', N'GWA-103'),
    (N'ICU', N'ICU-201'), (N'ICU', N'ICU-202'),
    (N'MAT', N'MAT-301'), (N'MAT', N'MAT-302')
) v(WardCode, BedCode)
JOIN dbo.Ward w ON w.Code = v.WardCode
WHERE NOT EXISTS (SELECT 1 FROM dbo.Bed b WHERE b.Code = v.BedCode);

INSERT INTO dbo.IcdCode (Code, Description)
SELECT v.Code, v.Description FROM (VALUES
    (N'J06.9', N'Acute upper respiratory infection, unspecified'),
    (N'J18.9', N'Pneumonia, unspecified'),
    (N'I10',   N'Essential (primary) hypertension'),
    (N'E11.9', N'Type 2 diabetes mellitus without complications'),
    (N'A09',   N'Infectious gastroenteritis and colitis, unspecified'),
    (N'R50.9', N'Fever, unspecified'),
    (N'R51',   N'Headache'),
    (N'M54.5', N'Low back pain'),
    (N'N39.0', N'Urinary tract infection, site not specified'),
    (N'Z00.00', N'Encounter for general adult medical examination')
) v(Code, Description)
WHERE NOT EXISTS (SELECT 1 FROM dbo.IcdCode c WHERE c.Code = v.Code);
GO
