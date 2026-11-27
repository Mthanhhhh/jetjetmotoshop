$ErrorActionPreference='Stop'
& (Join-Path $PSScriptRoot 'Start-Database.ps1')
Set-Location (Join-Path $PSScriptRoot 'backend')
.\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=local' '-Dspring-boot.run.jvmArguments=-Djava.net.preferIPv4Stack=true'

