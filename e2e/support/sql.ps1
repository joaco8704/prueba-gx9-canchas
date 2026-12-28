# Conexión que queda abierta: lee de la entrada un SQL por línea (base64) y responde sus filas en JSON (base64).
param([string]$Server, [string]$Database)
$ErrorActionPreference = 'Stop'
$connection = New-Object System.Data.SqlClient.SqlConnection "Server=$Server;Database=$Database;Integrated Security=SSPI;Connect Timeout=10;Pooling=False"
$connection.Open()
$utf8 = New-Object System.Text.UTF8Encoding $false
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $command = $connection.CreateCommand()
    $command.CommandTimeout = 60
    $command.CommandText = $utf8.GetString([Convert]::FromBase64String($line))
    $reader = $command.ExecuteReader()
    $rows = New-Object System.Collections.ArrayList
    do {
      while ($reader.Read()) {
        $row = @(for ($i = 0; $i -lt $reader.FieldCount; $i++) { [Convert]::ToString($reader.GetValue($i), [Globalization.CultureInfo]::InvariantCulture) })
        [void]$rows.Add($row)
      }
    } while ($reader.NextResult())
    $reader.Close()
    $answer = @{ rows = $rows }
  } catch {
    if ($reader) { $reader.Close() }
    $answer = @{ error = $_.Exception.GetBaseException().Message }
  }
  [Console]::Out.WriteLine([Convert]::ToBase64String($utf8.GetBytes((ConvertTo-Json $answer -Compress -Depth 4))))
}
