# Enables the installed MongoDB 9 Windows service as single-node replica set rs0.
# Requires an elevated PowerShell because mongod.cfg lives under Program Files.
$ErrorActionPreference = 'Stop'

$log = Join-Path $PSScriptRoot 'replica-set-enable.log'
function Write-Log([string]$message) {
  $line = '{0} {1}' -f (Get-Date -Format o), $message
  Add-Content -Path $log -Value $line
  Write-Host $line
}

try {
  $cfg = 'C:\Program Files\MongoDB\Server\9.0\bin\mongod.cfg'
  if (-not (Test-Path $cfg)) {
    throw "MongoDB config not found at $cfg"
  }

  $backup = "$cfg.bak-kisansetu"
  if (-not (Test-Path $backup)) {
    Copy-Item $cfg $backup
    Write-Log "Backed up config to $backup"
  }

  $text = [System.IO.File]::ReadAllText($cfg)
  if ($text -notmatch 'replSetName:\s*rs0') {
    $pattern = '(?m)^#replication:\s*\r?\n'
    $replacement = "replication:`r`n  replSetName: rs0`r`n"
    $updated = [regex]::Replace($text, $pattern, $replacement, 1)
    if ($updated -eq $text) {
      throw 'Could not find the #replication marker in mongod.cfg. Set replSetName: rs0 manually.'
    }
    $utf8 = New-Object System.Text.UTF8Encoding $false
    [System.IO.File]::WriteAllText($cfg, $updated, $utf8)
    Write-Log 'Updated mongod.cfg with replSetName rs0'
  } else {
    Write-Log 'mongod.cfg already configures replSetName rs0'
  }

  Restart-Service -Name MongoDB -Force
  $service = Get-Service -Name MongoDB
  Write-Log "MongoDB service status: $($service.Status)"
  if ($service.Status -ne 'Running') {
    throw 'MongoDB service did not return to Running.'
  }

  Write-Log 'SUCCESS'
  exit 0
} catch {
  Write-Log "ERROR $($_.Exception.Message)"
  exit 1
}
