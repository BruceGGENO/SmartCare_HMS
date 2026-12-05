SET XACT_ABORT ON;
SET NOCOUNT ON;
GO
IF OBJECT_ID('dbo.DoctorProfile','U') IS NULL CREATE TABLE dbo.DoctorProfile(UserId uniqueidentifier PRIMARY KEY REFERENCES dbo.[User](UserId), Specialty nvarchar(100) NOT NULL, StartHour int NOT NULL CHECK(StartHour BETWEEN 0 AND 23), EndHour int NOT NULL CHECK(EndHour BETWEEN 1 AND 24), CHECK(StartHour<EndHour));
IF OBJECT_ID('dbo.PatientActivation','U') IS NULL CREATE TABLE dbo.PatientActivation(CodeHash char(64) PRIMARY KEY, PatientId int NOT NULL REFERENCES dbo.Patient(PatientId), Expires datetime2 NOT NULL, Used bit NOT NULL DEFAULT 0);
IF OBJECT_ID('dbo.VisitAuthorization','U') IS NULL CREATE TABLE dbo.VisitAuthorization(CodeHash char(64) PRIMARY KEY, AdmissionId int NOT NULL REFERENCES dbo.Admission(AdmissionId), Expires datetime2 NOT NULL, Used bit NOT NULL DEFAULT 0);
IF OBJECT_ID('dbo.VisitorPass','U') IS NULL CREATE TABLE dbo.VisitorPass(PassCode uniqueidentifier PRIMARY KEY, AdmissionId int NOT NULL REFERENCES dbo.Admission(AdmissionId), VisitorName nvarchar(200) NOT NULL, VisitAt datetime2 NOT NULL, Used bit NOT NULL DEFAULT 0);
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicDoctors AS
SELECT u.UserId,u.DisplayName,d.Name Department,p.Specialty,p.StartHour,p.EndHour FROM dbo.DoctorProfile p JOIN dbo.[User] u ON u.UserId=p.UserId JOIN dbo.Staff s ON s.UserId=u.UserId JOIN dbo.Department d ON d.DepartmentId=s.DepartmentId JOIN dbo.UserRole r ON r.UserId=u.UserId AND r.RoleName='Doctor' WHERE u.IsActive=1 AND s.IsActive=1 AND d.IsActive=1;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicDoctorSave @UserId uniqueidentifier,@Specialty nvarchar(100),@StartHour int,@EndHour int AS
BEGIN
IF NOT EXISTS(SELECT 1 FROM dbo.UserRole r JOIN dbo.Staff s ON s.UserId=r.UserId WHERE r.UserId=@UserId AND r.RoleName='Doctor' AND s.IsActive=1) THROW 51300,'Doctor must have linked active staff record.',1;
MERGE dbo.DoctorProfile WITH(HOLDLOCK) AS t USING(SELECT @UserId UserId) s ON t.UserId=s.UserId WHEN MATCHED THEN UPDATE SET Specialty=@Specialty,StartHour=@StartHour,EndHour=@EndHour WHEN NOT MATCHED THEN INSERT VALUES(@UserId,@Specialty,@StartHour,@EndHour);
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicIssueActivation @PatientId int,@CodeHash char(64) AS
BEGIN
IF NOT EXISTS(SELECT 1 FROM dbo.Patient WHERE PatientId=@PatientId AND UserId IS NULL) THROW 51300,'Patient unavailable.',1;
INSERT dbo.PatientActivation(CodeHash,PatientId,Expires) VALUES(@CodeHash,@PatientId,DATEADD(hour,24,SYSUTCDATETIME()));
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicRegister @UserName nvarchar(100),@FullName nvarchar(200),@Phone nvarchar(30),@Birth date,@Sex nvarchar(20),@Hash nvarchar(200),@Salt nvarchar(200),@CodeHash char(64)=NULL AS
BEGIN
SET XACT_ABORT ON; BEGIN TRAN;
DECLARE @uid uniqueidentifier=NEWID(),@pid int,@mrn nvarchar(20);
IF @CodeHash IS NOT NULL BEGIN
 SELECT @pid=PatientId FROM dbo.PatientActivation WITH(UPDLOCK,HOLDLOCK) WHERE CodeHash=@CodeHash AND Used=0 AND Expires>SYSUTCDATETIME();
 IF @pid IS NULL OR NOT EXISTS(SELECT 1 FROM dbo.Patient WITH(UPDLOCK,HOLDLOCK) WHERE PatientId=@pid AND UserId IS NULL) THROW 51300,'Activation unavailable.',1;
 SELECT @FullName=FullName,@mrn=Mrn FROM dbo.Patient WHERE PatientId=@pid;
 UPDATE dbo.PatientActivation SET Used=1 WHERE PatientId=@pid;
END ELSE BEGIN
 IF EXISTS(SELECT 1 FROM dbo.Patient WITH(UPDLOCK,HOLDLOCK) WHERE Phone=@Phone AND DateOfBirth=@Birth) THROW 51300,'Contact reception for registration.',1;
 SET @mrn='SC-'+LEFT(REPLACE(CONVERT(varchar(36),NEWID()),'-',''),17);
END;
INSERT dbo.[User](UserId,UserName,DisplayName,PasswordHash,PasswordSalt) VALUES(@uid,@UserName,@FullName,@Hash,@Salt);
INSERT dbo.UserRole VALUES(@uid,'Patient');
IF @pid IS NULL INSERT dbo.Patient(UserId,Mrn,FullName,DateOfBirth,Phone,Sex) VALUES(@uid,@mrn,@FullName,@Birth,@Phone,@Sex);
ELSE UPDATE dbo.Patient SET UserId=@uid WHERE PatientId=@pid;
COMMIT; SELECT @mrn;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicBook @UserId uniqueidentifier,@DoctorId uniqueidentifier,@At datetime2,@Code char(8) AS
BEGIN
SET XACT_ABORT ON; BEGIN TRAN;
DECLARE @pid int,@dept nvarchar(100),@start int,@end int,@local datetime2=DATEADD(hour,2,@At);
SELECT @pid=PatientId FROM dbo.Patient WHERE UserId=@UserId;
SELECT @dept=d.Name,@start=p.StartHour,@end=p.EndHour FROM dbo.DoctorProfile p JOIN dbo.[User] u ON u.UserId=p.UserId JOIN dbo.Staff s ON s.UserId=u.UserId JOIN dbo.Department d ON d.DepartmentId=s.DepartmentId JOIN dbo.UserRole r ON r.UserId=u.UserId AND r.RoleName='Doctor' WHERE p.UserId=@DoctorId AND u.IsActive=1 AND s.IsActive=1 AND d.IsActive=1;
IF @pid IS NULL OR @dept IS NULL OR @At<=SYSUTCDATETIME() OR @At>DATEADD(day,60,SYSUTCDATETIME()) OR DATEPART(hour,@local)<@start OR DATEPART(hour,@local)>=@end OR DATEPART(minute,@local) NOT IN(0,30) OR DATEPART(second,@local)<>0 THROW 51300,'Invalid appointment slot.',1;
IF EXISTS(SELECT 1 FROM dbo.Appointment WITH(UPDLOCK,HOLDLOCK) WHERE Status IN('Booked','CheckedIn') AND (DoctorUserId=@DoctorId OR PatientId=@pid) AND ScheduledAtUtc>DATEADD(minute,-30,@At) AND ScheduledAtUtc<DATEADD(minute,30,@At)) THROW 51300,'Slot unavailable.',1;
INSERT dbo.Appointment(PatientId,DoctorUserId,Department,ScheduledAtUtc,CheckInCode) VALUES(@pid,@DoctorId,@dept,@At,@Code);
COMMIT; SELECT @Code;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicIssueVisit @AdmissionId int,@CodeHash char(64) AS
BEGIN
IF NOT EXISTS(SELECT 1 FROM dbo.Admission WHERE AdmissionId=@AdmissionId AND Status='Admitted') THROW 51300,'Admission unavailable.',1;
INSERT dbo.VisitAuthorization VALUES(@CodeHash,@AdmissionId,DATEADD(day,7,SYSUTCDATETIME()),0);
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicVisit @CodeHash char(64),@VisitorName nvarchar(200),@At datetime2 AS
BEGIN
SET XACT_ABORT ON; BEGIN TRAN;
DECLARE @id int,@pass uniqueidentifier=NEWID(),@local datetime2=DATEADD(hour,2,@At);
SELECT @id=v.AdmissionId FROM dbo.VisitAuthorization v WITH(UPDLOCK,HOLDLOCK) JOIN dbo.Admission a ON a.AdmissionId=v.AdmissionId WHERE v.CodeHash=@CodeHash AND v.Used=0 AND v.Expires>@At AND a.Status='Admitted';
IF @id IS NULL OR @At<=SYSUTCDATETIME() OR DATEPART(hour,@local) NOT IN(12,17) OR DATEPART(minute,@local)<>0 THROW 51300,'Visit unavailable.',1;
IF (SELECT COUNT(*) FROM dbo.VisitorPass WITH(UPDLOCK,HOLDLOCK) WHERE AdmissionId=@id AND VisitAt=@At)>=2 THROW 51300,'Visit unavailable.',1;
UPDATE dbo.VisitAuthorization SET Used=1 WHERE CodeHash=@CodeHash;
INSERT dbo.VisitorPass VALUES(@pass,@id,@VisitorName,@At,0);
COMMIT; SELECT CONVERT(varchar(36),@pass);
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicVerifyPass @Pass uniqueidentifier AS
BEGIN
UPDATE p SET Used=1 FROM dbo.VisitorPass p JOIN dbo.Admission a ON a.AdmissionId=p.AdmissionId WHERE p.PassCode=@Pass AND p.Used=0 AND a.Status='Admitted' AND SYSUTCDATETIME() BETWEEN DATEADD(minute,-15,p.VisitAt) AND DATEADD(hour,2,p.VisitAt);
SELECT @@ROWCOUNT;
END;
GO
DELETE dbo.RolePermission WHERE PermissionCode IN('portal.otp.login','outbox.read') OR (RoleName='Patient' AND PermissionCode='documents.read');
UPDATE dbo.OtpChallenge SET ConsumedAtUtc=SYSDATETIMEOFFSET() WHERE ConsumedAtUtc IS NULL;
IF NOT EXISTS(SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName='130_public_services') INSERT dbo.SchemaMigration(MigrationName) VALUES('130_public_services');
GO
