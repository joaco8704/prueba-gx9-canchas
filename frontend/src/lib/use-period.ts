"use client";

import { useState } from "react";
import { today } from "./format";

/** BR-0063: los informes proponen desde el primer día del mes hasta hoy. */
export function usePeriod() {
  const [period, setPeriod] = useState(() => ({ from: `${today().slice(0, 8)}01`, to: today() }));
  return [period, setPeriod] as const;
}
