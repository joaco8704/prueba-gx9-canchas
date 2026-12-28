import type { Metadata } from "next";
import { Numerators } from "./numerators";

export const metadata: Metadata = { title: "Numeradores" };

export default function Page() {
  return <Numerators />;
}
