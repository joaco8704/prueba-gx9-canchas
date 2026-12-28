import type { Metadata } from "next";
import { ReportRows } from "./rows";

export const metadata: Metadata = { title: "Tabla temporal de informes" };

export default function Page() {
  return <ReportRows />;
}
