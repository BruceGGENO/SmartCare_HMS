SET XACT_ABORT ON;
BEGIN TRAN;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Appointment') AND name='IX_SC_Appointment_Date')
 CREATE INDEX IX_SC_Appointment_Date ON dbo.Appointment(ScheduledAtUtc DESC,AppointmentId DESC) INCLUDE(Status,PatientId,DoctorUserId,Department);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Appointment') AND name='IX_SC_Appointment_DoctorDate')
 CREATE INDEX IX_SC_Appointment_DoctorDate ON dbo.Appointment(DoctorUserId,ScheduledAtUtc) INCLUDE(Status,PatientId,Department);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Appointment') AND name='IX_SC_Appointment_PatientDept')
 CREATE INDEX IX_SC_Appointment_PatientDept ON dbo.Appointment(PatientId,Department,Status);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Appointment') AND name='IX_SC_Appointment_Queue')
 CREATE INDEX IX_SC_Appointment_Queue ON dbo.Appointment(Status,Department,QueueEnteredAtUtc);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Patient') AND name='IX_SC_Patient_Name')
 CREATE INDEX IX_SC_Patient_Name ON dbo.Patient(FullName,PatientId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Patient') AND name='IX_SC_Patient_User')
 CREATE INDEX IX_SC_Patient_User ON dbo.Patient(UserId);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.RefreshToken') AND name='IX_SC_RefreshToken_Hash')
 CREATE INDEX IX_SC_RefreshToken_Hash ON dbo.RefreshToken(TokenHash);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.AuditLog') AND name='IX_SC_Audit_Date')
 CREATE INDEX IX_SC_Audit_Date ON dbo.AuditLog(OccurredAtUtc DESC);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id=OBJECT_ID('dbo.Staff') AND name='IX_SC_Staff_User')
 CREATE INDEX IX_SC_Staff_User ON dbo.Staff(UserId,IsActive) INCLUDE(DepartmentId);
COMMIT;
