<#
.SYNOPSIS
  Applies incremental SmartCare HMS migrations (160-190) to an existing database.

.EXAMPLE
  .\Apply-Migrations.ps1
  .\Apply-Migrations.ps1 -Server "localhost\SQLEXPRESS" -Database "SmartCareHMS_Arthur"
#>
param(
    [string] $Server = "Arthur\SQLEXPRESS",
    [string] $Database = "SmartCareHMS_Arthur"
)

$ErrorActionPreference = "Stop"
$scriptsRoot = Join-Path $PSScriptRoot "scripts"

$migrations = @(
    "160_totp_mfa.sql",
    "170_hospital_admin_and_departments.sql",
    "180_appointment_business_rules.sql",
    "190_phone_checkin.sql",
    "200_doctor_bed_admit.sql",
    "210_discharge_clearance_rules.sql",
    "220_pharmacy_prescription_validation.sql"
)

foreach ($file in $migrations) {
    $path = Join-Path $scriptsRoot $file
    if (-not (Test-Path $path)) {
        throw "Missing script: $path"
    }
    Write-Host "Applying $file to $Server / $Database ..." -ForegroundColor Cyan
    & sqlcmd -S $Server -d $Database -E -C -I -b -i $path
    if ($LASTEXITCODE -ne 0) {
        throw "Failed running $file (exit code $LASTEXITCODE)."
    }
}

Write-Host "All migrations (160-190) applied successfully." -ForegroundColor Green
