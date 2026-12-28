import type { Metadata } from "next";
import { ParametersForm } from "./parameters";

export const metadata: Metadata = { title: "Parámetros generales" };

export default function Page() {
  return <ParametersForm />;
}
