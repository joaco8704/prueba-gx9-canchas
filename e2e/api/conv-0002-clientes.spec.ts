import { booking, CLIENT, customer, day, expect, given, number, setNumber, test, type Api, type Schemas } from "../support/test";

const valid = { name: "Juan Pérez", phone: "PW-099111", email: "juan@example.com", notes: "Zurdo" };
const get = (api: Api, id = CLIENT) => api.get<Schemas["CustomerDetail"]>(`/customers/${id}`);

test("CONV-0002 TC-01 TC-04: el alta toma el número siguiente y arranca sin deuda ni reservas", async ({ api }) => {
  await given(setNumber("CLI", 900020));
  // Los datos calculados se ignoran aunque se envíen: no son editables.
  const { customer: c } = await api.ok<Schemas["CustomerSaved"]>("POST", "/customers", { ...valid, debt: 999, reservationCount: 9 });
  expect(c).toMatchObject({ ...valid, id: 900021, debt: 0, reservationCount: 0, lastReservationOn: null, createdOn: day() });
  expect(await get(api, 900021)).toEqual(c);
});

test("CONV-0002 TC-02 TC-03: exige nombre y un teléfono que no se repita", async ({ api }) => {
  await given(customer({ phone: "PW-1" }), customer({ id: 900002, phone: "PW-2" }));
  await api.rejected("POST", "/customers", { ...valid, name: "" }, "Falta el nombre");
  await api.rejected("POST", "/customers", { ...valid, phone: "" }, "El telefono es obligatorio");
  await api.rejected("POST", "/customers", { ...valid, phone: "PW-1" }, "Ya existe un cliente con ese telefono");
  const { version } = await get(api, 900002);
  await api.rejected("PUT", "/customers/900002", { customer: { ...valid, phone: "PW-1" }, version }, "Ya existe un cliente con ese telefono");
});

test("CONV-0002 TC-05: modificar un cliente con deuda avisa, graba y no pisa la deuda", async ({ api }) => {
  await given(customer({ debt: 500 }));
  const { version } = await get(api);
  await given(`UPDATE CLI001 SET CliDeu = 800 WHERE CliCod = ${CLIENT};`); // el legado registra otra reserva
  const saved = await api.ok<Schemas["CustomerSaved"]>("PUT", `/customers/${CLIENT}`, { customer: { ...valid, name: "Deudor" }, version });
  expect(saved.warnings).toEqual(["El cliente tiene deuda"]);
  expect(await get(api)).toMatchObject({ name: "Deudor", debt: 800 });
});

test("CONV-0002 TC-06 TC-09: un cliente con cualquier reserva no se borra", async ({ api }) => {
  await given(customer({ count: 0 }), customer({ id: 900002 }), booking({ id: 900001, status: "C" }));
  await api.rejected("DELETE", `/customers/${CLIENT}`, undefined, "El cliente tiene reservas, no se puede eliminar");
  await api.ok("DELETE", "/customers/900002");
  expect((await api.send("GET", "/customers/900002")).status).toBe(404);
});

test("CONV-0002 TC-08: busca por parte del nombre y comienzo del teléfono", async ({ api }) => {
  await given(customer({ name: "Juan Xperez", phone: "PW-099111" }), customer({ id: 900002, name: "Ana Xperez", phone: "PW-098222" }));
  const ids = async (query: string) => (await api.all<Schemas["CustomerRow"]>(`/customers?${query}`, 1)).map((c) => c.id);
  expect(await ids("name=Xpere&phone=PW-099")).toEqual([900001]);
  expect(await ids("name=xperez")).toEqual([900001, 900002]);
  expect(await ids("phone=099111")).toEqual([]);
});

test("CONV-0002 TC-10: el historial lista todo y los totales no suman las canceladas", async ({ api }) => {
  await given(customer(), booking({ id: 900001, paid: 400, status: "S" }), booking({ id: 900002, price: 500, status: "C" }));
  expect((await api.all<Schemas["HistoryRow"]>(`/customers/${CLIENT}/reservations`, 1)).map((r) => r.id)).toEqual([900001, 900002]);
  expect(await api.get(`/customers/${CLIENT}/reservations/summary`)).toEqual({ price: 1000, paid: 400, balance: 600 });
});

test("CONV-0002 TC-11 CA-2: recalcular iguala la deuda a la suma de saldos activos", async ({ api }) => {
  await given(customer({ debt: 9999, count: 9 }), booking({ id: 900001, price: 600 }), booking({ id: 900002, price: 200, balance: 200, status: "C" }));
  await api.ok("POST", "/customers/recalculate-debt");
  expect(await get(api)).toMatchObject({ debt: 600, reservationCount: 2 });
  expect(await number("SELECT SUM(CliDeu) FROM CLI001")).toBe(await number("SELECT SUM(ResSal) FROM RES001 WHERE ResEst <> 'C'"));
});

test("CONV-0002 TC-12 TC-13: importar un CSV muestra la vista previa sin grabar y después crea solo los nuevos", async ({ api }) => {
  await given(setNumber("CLI", 900100), customer({ phone: "PW-1" }));
  const file = 'Nombre;Teléfono;Email;Observaciones\r\nNuevo Ñandú;PW-9;n@example.com;"Paga; en efectivo"\r\nOtro;PW-1;;\r\n;PW-8;;\r\n';
  const count = () => number("SELECT COUNT(*) FROM CLI001");
  const before = await count();
  const preview = await api.ok<Schemas["ImportResult"]>("POST", "/customers/import/preview", undefined, { file });
  expect(preview.rows.map((r) => [r.status, r.message])).toEqual([["new", ""], ["existing", expect.any(String)], ["error", "Falta el nombre"]]);
  expect(await count()).toBe(before);
  expect(await api.ok("POST", "/customers/import", undefined, { file })).toMatchObject({ new: 1, existing: 1, errors: 1 });
  expect(await count()).toBe(before + 1);
  expect(await get(api, 900101)).toMatchObject({ name: "Nuevo Ñandú", phone: "PW-9", email: "n@example.com", notes: "Paga; en efectivo" });
});
