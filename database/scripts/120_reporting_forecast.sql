CREATE OR ALTER PROCEDURE dbo.sp_GetOccupancyForecast
    @Days INT = 7
AS
BEGIN
    SET NOCOUNT ON;

    IF @Days < 1 SET @Days = 1;
    IF @Days > 30 SET @Days = 30;

    DECLARE @Total INT = (SELECT COUNT(*) FROM dbo.Bed);
    DECLARE @Occupied INT = (SELECT COUNT(*) FROM dbo.Bed WHERE Status = N'Occupied');
    IF @Total = 0
    BEGIN
        SELECT CAST(SYSUTCDATETIME() AS DATE) AS ForecastDate, 0 AS TotalBeds, 0 AS CurrentOccupiedBeds, 0 AS PredictedOccupiedBeds, CAST(0 AS DECIMAL(5,1)) AS PredictedOccupancyPercent, N'NoCapacity' AS Method;
        RETURN;
    END;

    DECLARE @Rate DECIMAL(9,4) = CAST(@Occupied AS DECIMAL(9,4)) / CAST(@Total AS DECIMAL(9,4));
    DECLARE @Admits7 INT = (
        SELECT COUNT(*) FROM dbo.Admission
        WHERE AdmittedAtUtc >= DATEADD(DAY, -7, SYSDATETIMEOFFSET())
    );
    DECLARE @Discharges7 INT = (
        SELECT COUNT(*) FROM dbo.Admission
        WHERE DischargedAtUtc IS NOT NULL
          AND DischargedAtUtc >= DATEADD(DAY, -7, SYSDATETIMEOFFSET())
    );
    DECLARE @NetDaily DECIMAL(9,4) =
        CAST((@Admits7 - @Discharges7) AS DECIMAL(9,4)) / 7.0 / CAST(@Total AS DECIMAL(9,4));

    ;WITH N AS (
        SELECT 0 AS DayOffset
        UNION ALL SELECT DayOffset + 1 FROM N WHERE DayOffset + 1 < @Days
    )
    SELECT
        DATEADD(DAY, n.DayOffset, CAST(SYSUTCDATETIME() AS DATE)) AS ForecastDate,
        @Total AS TotalBeds,
        @Occupied AS CurrentOccupiedBeds,
        CAST(ROUND(
            CASE
                WHEN (@Rate + (@NetDaily * n.DayOffset)) < 0 THEN 0
                WHEN (@Rate + (@NetDaily * n.DayOffset)) > 1 THEN 1
                ELSE @Rate + (@NetDaily * n.DayOffset)
            END * @Total, 0) AS INT) AS PredictedOccupiedBeds,
        CAST(ROUND(
            CASE
                WHEN (@Rate + (@NetDaily * n.DayOffset)) < 0 THEN 0
                WHEN (@Rate + (@NetDaily * n.DayOffset)) > 1 THEN 1
                ELSE @Rate + (@NetDaily * n.DayOffset)
            END * 100, 1) AS DECIMAL(5,1)) AS PredictedOccupancyPercent,
        N'Heuristic' AS Method
    FROM N
    ORDER BY n.DayOffset
    OPTION (MAXRECURSION 30);
END
GO
