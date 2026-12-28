import type { Metadata } from "next";
import { Definitions } from "./definitions";

export const metadata: Metadata = { title: "Informes parametrizados" };

export default function Page() {
  return <Definitions />;
}
