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
