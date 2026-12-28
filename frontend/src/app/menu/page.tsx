import type { Metadata } from "next";
import { ConfigurableMenu } from "./configurable";

export const metadata: Metadata = { title: "Menú parametrizable" };

export default function Page() {
  return <ConfigurableMenu />;
}
