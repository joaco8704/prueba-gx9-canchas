import type { Metadata } from "next";
import { MenuOptions } from "./options";

export const metadata: Metadata = { title: "Opciones de menú" };

export default function Page() {
  return <MenuOptions />;
}
