-- Turnos de canchas: crea la base canchas_test completa (estructura + datos de prueba inventados).
--
-- Uso: abrir en SSMS y ejecutar (F5), o bien:
--   sqlcmd -S SERVIDOR\INSTANCIA -E -b -i canchas_test.sql
--
-- Si la base ya existe no modifica nada. No usar para la base real del legado.
-- Equivale a test/create-test-db.ps1; si cambian test/schema.sql o test/seed.sql, actualizar también este archivo.
SET NOEXEC OFF;
USE [master];
GO
IF DB_ID('canchas_test') IS NOT NULL
BEGIN
  RAISERROR('La base canchas_test ya existe. No se modifica nada.', 16, 1);
  SET NOEXEC ON; -- lo que sigue se compila pero no se ejecuta
END
GO
CREATE DATABASE [canchas_test] COLLATE Modern_Spanish_CI_AS;
GO
ALTER DATABASE [canchas_test] SET COMPATIBILITY_LEVEL = 100;
ALTER DATABASE [canchas_test] SET RECOVERY SIMPLE;
GO
USE [canchas_test];
GO
IF DB_NAME() <> 'canchas_test'
BEGIN
  RAISERROR('No se pudo crear o abrir canchas_test. No se crean tablas.', 16, 1);
  SET NOEXEC ON;
END
GO

-- ===== Estructura =====
-- Estructura copiada de la base canchas (docs/discovery/db-snapshot.json). Solo para bases de prueba.
CREATE TABLE [NUM001] (
  [NumCod] char(10) NOT NULL,
  [NumDsc] char(30) NOT NULL,
  [NumUlt] int NOT NULL,
  PRIMARY KEY ([NumCod])
);
CREATE TABLE [PAR001] (
  [ParCod] smallint NOT NULL,
  [ParEmp] char(40) NOT NULL,
  [ParHorApe] char(5) NOT NULL,
  [ParHorCie] char(5) NOT NULL,
  [ParDirExp] char(100) NOT NULL,
  [ParDirRes] char(100) NOT NULL,
  [ParPorSen] smallint NOT NULL,
  [ParCanMax] smallint NOT NULL,
  PRIMARY KEY ([ParCod])
);
CREATE TABLE [MNU001] (
  [MnuCod] smallint NOT NULL,
  [MnuTit] char(40) NOT NULL,
  [MnuPgm] char(20) NOT NULL,
  [MnuOrd] smallint NOT NULL,
  [MnuEst] char(1) NOT NULL,
  PRIMARY KEY ([MnuCod])
);
CREATE TABLE [INF001] (
  [InfCod] smallint NOT NULL,
  [InfTit] char(40) NOT NULL,
  [InfPgm] char(20) NOT NULL,
  PRIMARY KEY ([InfCod])
);
CREATE TABLE [LOG001] (
  [LogNro] decimal(10,0) IDENTITY(1,1) NOT NULL,
  [LogFec] datetime NOT NULL,
  [LogHor] char(8) NOT NULL,
  [LogUsu] char(10) NOT NULL,
  [LogPgm] char(20) NOT NULL,
  [LogTxt] char(250) NOT NULL,
  PRIMARY KEY ([LogNro])
);
CREATE TABLE [TMP001] (
  [TmpUsu] char(10) NOT NULL,
  [TmpLin] int NOT NULL,
  [TmpTxt1] char(40) NOT NULL,
  [TmpTxt2] char(40) NOT NULL,
  [TmpNum1] money NOT NULL,
  [TmpNum2] money NOT NULL,
  [TmpNum3] money NOT NULL,
  PRIMARY KEY ([TmpUsu], [TmpLin])
);
CREATE TABLE [CAN001] (
  [CanCod] smallint NOT NULL,
  [CanNom] char(30) NOT NULL,
  [CanTip] smallint NOT NULL,
  [CanDsc] char(100) NOT NULL,
  [CanPre] money NOT NULL,
  [CanDur] smallint NOT NULL,
  [CanEst] char(1) NOT NULL,
  [CanFot] char(100) NOT NULL,
  [CanFecAlt] datetime NOT NULL,
  [CanUsuAlt] char(10) NOT NULL,
  PRIMARY KEY ([CanCod])
);
CREATE TABLE [CLI001] (
  [CliCod] int NOT NULL,
  [CliNom] char(40) NOT NULL,
  [CliTel] char(20) NOT NULL,
  [CliEma] char(60) NOT NULL,
  [CliObs] char(200) NOT NULL,
  [CliDeu] money NOT NULL,
  [CliFecUlt] datetime NOT NULL,
  [CliCanRes] int NOT NULL,
  [CliFecAlt] datetime NOT NULL,
  PRIMARY KEY ([CliCod])
);
CREATE TABLE [BLO001] (
  [BloNro] int NOT NULL,
  [CanCod] smallint NOT NULL,
  [BloFec] datetime NOT NULL,
  [BloHorDes] char(5) NOT NULL,
  [BloHorHas] char(5) NOT NULL,
  [BloMot] smallint NOT NULL,
  [BloObs] char(200) NOT NULL,
  [BloUsu] char(10) NOT NULL,
  PRIMARY KEY ([BloNro])
);
CREATE TABLE [RES001] (
  [ResNro] int NOT NULL,
  [ResFec] datetime NOT NULL,
  [CanCod] smallint NOT NULL,
  [ResHorIni] char(5) NOT NULL,
  [ResHorFin] char(5) NOT NULL,
  [CliCod] int NOT NULL,
  [ResTel] char(20) NOT NULL,
  [ResPre] money NOT NULL,
  [ResPag] money NOT NULL,
  [ResSal] money NOT NULL,
  [ResEst] char(1) NOT NULL,
  [ResEstPag] char(1) NOT NULL,
  [ResMotCan] char(100) NOT NULL,
  [ResObs] char(200) NOT NULL,
  [ResUsu] char(10) NOT NULL,
  [ResFecAlt] datetime NOT NULL,
  [ResHorAlt] char(8) NOT NULL,
  [ResFlg] char(1) NOT NULL,
  PRIMARY KEY ([ResNro])
);
CREATE TABLE [RES001PAGO] (
  [ResNro] int NOT NULL,
  [PagLin] smallint NOT NULL,
  [PagFec] datetime NOT NULL,
  [PagImp] money NOT NULL,
  [PagMed] smallint NOT NULL,
  [PagObs] char(100) NOT NULL,
  [PagAnu] char(1) NOT NULL,
  [PagUsu] char(10) NOT NULL,
  [PagFecAnu] datetime NOT NULL,
  PRIMARY KEY ([ResNro], [PagLin])
);
CREATE NONCLUSTERED INDEX [IBLO0011] ON [BLO001] ([CanCod]);
CREATE NONCLUSTERED INDEX [IRES0011] ON [RES001] ([CliCod]);
CREATE NONCLUSTERED INDEX [IRES0012] ON [RES001] ([CanCod]);
ALTER TABLE [BLO001] ADD CONSTRAINT [IBLO0011] FOREIGN KEY ([CanCod]) REFERENCES [CAN001] ([CanCod]);
ALTER TABLE [RES001] ADD CONSTRAINT [IRES0011] FOREIGN KEY ([CliCod]) REFERENCES [CLI001] ([CliCod]);
ALTER TABLE [RES001] ADD CONSTRAINT [IRES0012] FOREIGN KEY ([CanCod]) REFERENCES [CAN001] ([CanCod]);
ALTER TABLE [RES001PAGO] ADD CONSTRAINT [IRES001PAGO1] FOREIGN KEY ([ResNro]) REFERENCES [RES001] ([ResNro]);

GO

-- ===== Datos de prueba =====
-- Datos inventados. Ninguna persona, teléfono o importe es real.
SET NOCOUNT ON;
DECLARE @hoy datetime; SET @hoy = CONVERT(datetime, CONVERT(char(8), GETDATE(), 112), 112);

INSERT INTO PAR001 (ParCod, ParEmp, ParHorApe, ParHorCie, ParDirExp, ParDirRes, ParPorSen, ParCanMax)
VALUES (1, 'Complejo de prueba', '08:00', '24:00', '', '', 30, 6);

INSERT INTO CAN001 (CanCod, CanNom, CanTip, CanDsc, CanPre, CanDur, CanEst, CanFot, CanFecAlt, CanUsuAlt)
SELECT n, 'Cancha ' + CAST(n AS varchar(2)), CASE n % 4 WHEN 0 THEN 5 WHEN 1 THEN 7 WHEN 2 THEN 8 ELSE 11 END,
       '', 1000 + n * 100, 60, CASE WHEN n = 8 THEN 'I' ELSE 'A' END, '', @hoy - 400, 'PRUEBA'
FROM (SELECT 1 n UNION SELECT 2 UNION SELECT 3 UNION SELECT 4 UNION SELECT 5 UNION SELECT 6 UNION SELECT 7 UNION SELECT 8) x;

SELECT TOP 3000 IDENTITY(int, 1, 1) AS n INTO #n FROM sys.all_columns a CROSS JOIN sys.all_columns b;

INSERT INTO CLI001 (CliCod, CliNom, CliTel, CliEma, CliObs, CliDeu, CliFecUlt, CliCanRes, CliFecAlt)
SELECT n, 'Cliente ' + RIGHT('000' + CAST(n AS varchar(4)), 4), '000' + RIGHT('00000' + CAST(n AS varchar(5)), 6),
       'cliente' + CAST(n AS varchar(4)) + '@example.com', '', 0, '17530101', 0, @hoy - 400
FROM #n WHERE n <= 120;

-- 35 reservas por día (7 canchas x 5 horarios), sin superposición: 60 días hacia atrás y 25 hacia adelante.
INSERT INTO RES001 (ResNro, ResFec, CanCod, ResHorIni, ResHorFin, CliCod, ResTel, ResPre, ResPag, ResSal, ResEst, ResEstPag, ResMotCan, ResObs, ResUsu, ResFecAlt, ResHorAlt, ResFlg)
SELECT n, @hoy - 60 + (n - 1) / 35, 1 + (n - 1) % 7,
       CAST(10 + 2 * (((n - 1) / 7) % 5) AS char(2)) + ':00', CAST(11 + 2 * (((n - 1) / 7) % 5) AS char(2)) + ':00',
       1 + (n * 7) % 120, '', 1000 + (1 + (n - 1) % 7) * 100, 0, 1000 + (1 + (n - 1) % 7) * 100,
       CASE WHEN n % 20 = 0 THEN 'C' ELSE 'R' END, 'N', CASE WHEN n % 20 = 0 THEN 'Motivo de prueba' ELSE '' END,
       '', 'PRUEBA', @hoy - 90, '10:00:00', 'N'
FROM #n;

-- Dos de cada tres tienen un pago: la mitad parcial y la mitad total. Uno de cada 15 está anulado.
INSERT INTO RES001PAGO (ResNro, PagLin, PagFec, PagImp, PagMed, PagObs, PagAnu, PagUsu, PagFecAnu)
SELECT ResNro, 1, CASE WHEN ResFec > @hoy THEN @hoy ELSE ResFec END, CASE WHEN ResNro % 2 = 0 THEN ResPre ELSE 500 END,
       1 + ResNro % 4, '', CASE WHEN ResNro % 15 = 1 THEN 'S' ELSE 'N' END, 'PRUEBA',
       CASE WHEN ResNro % 15 = 1 THEN @hoy ELSE '17530101' END
FROM RES001 WHERE ResNro % 3 <> 0;

UPDATE r SET ResPag = p.t FROM RES001 r JOIN (SELECT ResNro, SUM(PagImp) t FROM RES001PAGO WHERE PagAnu = 'N' GROUP BY ResNro) p ON p.ResNro = r.ResNro;
UPDATE RES001 SET ResSal = CASE WHEN ResEst = 'C' THEN 0 ELSE ResPre - ResPag END,
  ResEstPag = CASE WHEN ResPag = 0 THEN 'N' WHEN ResPag < ResPre THEN 'P' ELSE 'T' END;
UPDATE RES001 SET ResEst = CASE WHEN ResPag = 0 THEN 'R' WHEN ResPag < ResPre THEN 'S' ELSE 'P' END WHERE ResEst <> 'C';
UPDATE RES001 SET ResEst = 'U' WHERE ResEst = 'P' AND ResFec < @hoy - 1;
UPDATE c SET CliDeu = r.d, CliCanRes = r.k, CliFecUlt = r.u
FROM CLI001 c JOIN (SELECT CliCod, SUM(CASE WHEN ResEst <> 'C' THEN ResSal ELSE 0 END) d, COUNT(*) k, MAX(ResFec) u FROM RES001 GROUP BY CliCod) r ON r.CliCod = c.CliCod;

INSERT INTO BLO001 (BloNro, CanCod, BloFec, BloHorDes, BloHorHas, BloMot, BloObs, BloUsu)
SELECT n, 1 + n % 7, @hoy + n, '08:00', '10:00', 1 + n % 5, '', 'PRUEBA' FROM #n WHERE n <= 10;

INSERT INTO NUM001 (NumCod, NumDsc, NumUlt)
SELECT 'RES', 'Reservas', 3000 UNION ALL SELECT 'CLI', 'Clientes', 120 UNION ALL SELECT 'CAN', 'Canchas', 8 UNION ALL SELECT 'BLO', 'Bloqueos', 10;
INSERT INTO INF001 (InfCod, InfTit, InfPgm) SELECT 1, 'Listado de reservas', 'RRES095' UNION ALL SELECT 2, 'Ocupación', 'POCU050';
INSERT INTO MNU001 (MnuCod, MnuTit, MnuPgm, MnuOrd, MnuEst)
SELECT 1, 'Reserva rápida', 'WRES010', 1, 'S' UNION ALL SELECT 2, 'Clientes', 'WCLI020', 2, 'S'
UNION ALL SELECT 3, 'Programa inexistente', 'WXXX999', 3, 'S' UNION ALL SELECT 4, 'Opción inactiva', 'WCAN030', 4, 'N';
INSERT INTO LOG001 (LogFec, LogHor, LogUsu, LogPgm, LogTxt) VALUES (@hoy, '10:00:00', 'PRUEBA', 'SEED', 'Base de prueba creada');
DROP TABLE #n;

GO
SELECT (SELECT COUNT(*) FROM CAN001) AS Canchas, (SELECT COUNT(*) FROM CLI001) AS Clientes,
       (SELECT COUNT(*) FROM RES001) AS Reservas, (SELECT COUNT(*) FROM RES001PAGO) AS Pagos,
       (SELECT COUNT(*) FROM BLO001) AS Bloqueos;
GO
SET NOEXEC OFF;
GO
