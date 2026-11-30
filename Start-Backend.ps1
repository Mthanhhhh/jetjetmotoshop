$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot 'Start-Database.ps1')
. (Join-Path $PSScriptRoot 'tools/Project-Common.ps1')
$projectEnvironment = Read-ProjectEnvironment $PSScriptRoot
$activeProfiles = Get-ProjectSetting $projectEnvironment 'SPRING_PROFILES_ACTIVE' 'local'
Set-Location (Join-Path $PSScriptRoot 'backend')
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=$activeProfiles" '-Dspring-boot.run.jvmArguments=-Djava.net.preferIPv4Stack=true -Xmx512m'

