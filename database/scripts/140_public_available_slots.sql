SET XACT_ABORT ON;
GO
CREATE OR ALTER PROCEDURE dbo.sp_PublicAvailableSlots
 @UserId uniqueidentifier, @DoctorId uniqueidentifier, @LocalDate date
AS
BEGIN
 SET NOCOUNT ON;
 DECLARE @pid int, @start int, @end int, @now datetime2=SYSUTCDATETIME();
 SELECT @pid=p.PatientId FROM dbo.Patient p JOIN dbo.[User] u ON u.UserId=p.UserId WHERE p.UserId=@UserId AND u.IsActive=1;
 SELECT @start=p.StartHour,@end=p.EndHour FROM dbo.DoctorProfile p JOIN dbo.[User] u ON u.UserId=p.UserId JOIN dbo.Staff s ON s.UserId=u.UserId JOIN dbo.Department d ON d.DepartmentId=s.DepartmentId JOIN dbo.UserRole r ON r.UserId=u.UserId AND r.RoleName='Doctor' WHERE p.UserId=@DoctorId AND u.IsActive=1 AND s.IsActive=1 AND d.IsActive=1;
 IF @pid IS NULL OR @start IS NULL OR @end IS NULL THROW 51300,'Invalid appointment slot.',1;
 ;WITH slots AS (
 SELECT DATEADD(hour,@start,CAST(@LocalDate AS datetime2)) AS LocalAt
 UNION ALL SELECT DATEADD(minute,30,LocalAt) FROM slots WHERE DATEADD(minute,30,LocalAt)<DATEADD(hour,@end,CAST(@LocalDate AS datetime2))
 )
 SELECT CONVERT(char(5),LocalAt,108) AS SlotTime,
 CAST(CASE WHEN DATEADD(hour,-2,LocalAt)>@now AND DATEADD(hour,-2,LocalAt)<=DATEADD(day,60,@now) AND NOT EXISTS(
 SELECT 1 FROM dbo.Appointment a WHERE a.Status IN ('Booked','CheckedIn') AND (a.DoctorUserId=@DoctorId OR a.PatientId=@pid) AND a.ScheduledAtUtc>DATEADD(minute,-30,DATEADD(hour,-2,LocalAt)) AND a.ScheduledAtUtc<DATEADD(minute,30,DATEADD(hour,-2,LocalAt))) THEN 1 ELSE 0 END AS bit) AS Available
 FROM slots WHERE @start<@end ORDER BY LocalAt OPTION(MAXRECURSION 48);
END;
GO
IF NOT EXISTS (SELECT 1 FROM dbo.SchemaMigration WHERE MigrationName=N'140_public_available_slots') INSERT dbo.SchemaMigration(MigrationName) VALUES(N'140_public_available_slots');
GO
