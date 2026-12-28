# Crea una base de pruebas con la estructura del legado y datos inventados.
# Nunca toca la base real: el nombre debe terminar en _test y la base no debe existir.
param(
  [string]$Server = 'VKMNOTE-207JDEL\SQLEXPRESS2008R2',
  [string]$Database = 'canchas_test',
  [string]$User, [string]$Password   # vacíos: autenticación integrada de Windows
)
$ErrorActionPreference = 'Stop'
if ($Database -notmatch '^[A-Za-z0-9_]+_test$') { throw "El nombre '$Database' no termina en _test. No se hace nada." }
$auth = if ($User) { "User Id=$User;Password=$Password" } else { 'Integrated Security=SSPI' }

function Invoke-Sql([string]$db, [string]$sql, [switch]$Scalar) {
  $c = New-Object System.Data.SqlClient.SqlConnection "Server=$Server;Database=$db;$auth;Connect Timeout=10;TrustServerCertificate=True"
  $c.Open()
  try {
    $k = $c.CreateCommand(); $k.CommandTimeout = 60; $k.CommandText = $sql
    if ($Scalar) { $k.ExecuteScalar() } else { [void]$k.ExecuteNonQuery() }
  } finally { $c.Close() }
}

if (Invoke-Sql 'master' "SELECT COUNT(*) FROM sys.databases WHERE name = '$Database'" -Scalar) {
  throw "La base '$Database' ya existe. No se modifica."
}
Invoke-Sql 'master' "CREATE DATABASE [$Database] COLLATE Modern_Spanish_CI_AS"
Invoke-Sql 'master' "ALTER DATABASE [$Database] SET COMPATIBILITY_LEVEL = 100"
Invoke-Sql 'master' "ALTER DATABASE [$Database] SET RECOVERY SIMPLE"
Invoke-Sql $Database (Get-Content "$PSScriptRoot/schema.sql" -Raw -Encoding utf8)
Invoke-Sql $Database (Get-Content "$PSScriptRoot/seed.sql" -Raw -Encoding utf8)
"Base '$Database' creada: $(Invoke-Sql $Database 'SELECT COUNT(*) FROM RES001' -Scalar) reservas, $(Invoke-Sql $Database 'SELECT COUNT(*) FROM RES001PAGO' -Scalar) pagos."
