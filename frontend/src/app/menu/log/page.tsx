import type { Metadata } from "next";
import { OperationLog } from "./log";

export const metadata: Metadata = { title: "Log de operaciones" };

export default function Page() {
  return <OperationLog />;
}
