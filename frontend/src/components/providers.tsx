"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "@/lib/api";

let browserClient: QueryClient | undefined;

function getClient() {
  const create = () =>
    new QueryClient({
      defaultOptions: {
        // Los rechazos de la API no se reintentan: solo las fallas de red o del servidor.
        queries: { retry: (count, e) => count < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) },
      },
    });
  if (typeof window === "undefined") return create();
  return (browserClient ??= create());
}

export function Providers({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={getClient()}>{children}</QueryClientProvider>;
}
