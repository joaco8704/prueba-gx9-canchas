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
