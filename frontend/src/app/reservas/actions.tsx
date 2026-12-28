"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ReservationDetails } from "./details";
import { Payments } from "./payments";

/** Las listas de reservas abren el mismo detalle y los mismos pagos, y al cerrarlos se actualizan. */
export function useReservationDialogs({ cancelReason, back }: { cancelReason?: string; back: string }) {
  const client = useQueryClient();
  const [open, setOpen] = useState<{ kind: "details" | "payments"; id: number }>();
  const refresh = () => {
    client.invalidateQueries({ queryKey: ["reservations"] });
    client.invalidateQueries({ queryKey: ["dashboard"] });
  };
  const close = () => {
    setOpen(undefined);
    refresh();
  };
  return {
    refresh,
    showDetails: (id: number) => setOpen({ kind: "details", id }),
    showPayments: (id: number) => setOpen({ kind: "payments", id }),
    dialogs: (
      <>
        {open?.kind === "details" && <ReservationDetails id={open.id} cancelReason={cancelReason} back={back} onChange={refresh} onClose={close} />}
        {open?.kind === "payments" && <Payments reservationId={open.id} onClose={close} />}
      </>
    ),
  };
}
