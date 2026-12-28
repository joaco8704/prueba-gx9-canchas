import type { Schemas } from "@/lib/api";

export type Slot = Schemas["Slot"];

// Textos y colores de WCAL010 y WCAL020 (BR-0017).
const states: Record<string, { text: string; color: string }> = {
  L: { text: "Libre", color: "rgb(255 255 255)" },
  R: { text: "Reservado", color: "rgb(255 255 128)" },
  S: { text: "Seña", color: "rgb(255 200 120)" },
  P: { text: "Pagado", color: "rgb(150 230 150)" },
  C: { text: "Cancelado", color: "rgb(200 200 200)" },
  U: { text: "Cumplido", color: "rgb(170 200 255)" },
  B: { text: "BLOQUEADO", color: "rgb(255 140 140)" },
};

export function slotText(slot: Slot) {
  const { text } = states[slot.state];
  return slot.reservationId ? `${text} ${slot.reservationId}` : text;
}

/** Turnos por hora. Con `onSelect`, cada celda se puede elegir. */
export function CalendarGrid({ columns, rows, busy, selected, onSelect }: { columns: string[]; rows: { time: string; slots: Slot[] }[]; busy: boolean; selected?: string; onSelect?: (time: string, column: number) => void }) {
  return (
    <div className="overflow-x-auto rounded border border-slate-200 bg-white" aria-busy={busy}>
      <table className="w-full table-fixed border-collapse text-sm" style={{ minWidth: `${4 + columns.length * 7.5}rem` }}>
        <thead className="bg-slate-100">
          <tr>
            <th scope="col" className="w-16 px-2 py-2 text-left font-semibold">
              Hora
            </th>
            {columns.map((c) => (
              <th key={c} scope="col" className="px-2 py-2 text-left font-semibold">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.time}>
              <th scope="row" className="border-t border-slate-200 px-2 text-left font-medium tabular-nums">
                {row.time}
              </th>
              {row.slots.map((slot, i) => {
                const style = { backgroundColor: states[slot.state].color };
                const current = selected === `${row.time}|${i}`;
                return (
                  <td key={columns[i]} className="border-t border-l border-slate-200 p-0 text-slate-900" style={style}>
                    {onSelect ? (
                      <button
                        type="button"
                        aria-pressed={current}
                        aria-label={`${columns[i]}, ${row.time}: ${slotText(slot)}`}
                        onClick={() => onSelect(row.time, i)}
                        className={`block w-full px-2 py-1.5 text-left ${current ? "outline-3 -outline-offset-3 outline-emerald-800 font-semibold" : "hover:outline-2 hover:-outline-offset-2 hover:outline-slate-500"}`}
                      >
                        {slotText(slot)}
                      </button>
                    ) : (
                      <div className="px-2 py-1.5">{slotText(slot)}</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
