import type { Metadata } from "next";
import { EnvironmentBar } from "@/components/environment-bar";
import { Nav } from "@/components/nav";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Turnos de canchas", template: "%s · Turnos de canchas" },
  description: "Gestión de turnos de canchas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <EnvironmentBar />
        <Nav />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
