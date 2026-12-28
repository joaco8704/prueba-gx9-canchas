"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { menu } from "./menu";

export function Nav() {
  const path = usePathname();
  const ref = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(undefined);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);

  return (
    <nav ref={ref} aria-label="Principal" className="flex flex-wrap gap-1 border-b border-slate-200 bg-white px-4 print:hidden">
      <Link href="/" aria-current={path === "/" ? "page" : undefined} onClick={() => setOpen(undefined)} className="py-3 pr-4 font-semibold">
        Turnos de canchas
      </Link>
      {menu.map(({ title, items }) => {
        const current = items.some((i) => i.href === path);
        return (
          <div
            key={title}
            className="relative"
            onKeyDown={(e) => {
              if (e.key !== "Escape" || open !== title) return;
              setOpen(undefined);
              e.currentTarget.querySelector("button")?.focus();
            }}
          >
            <button
              type="button"
              aria-expanded={open === title}
              onClick={() => setOpen(open === title ? undefined : title)}
              className={`border-b-2 px-3 py-3 ${current ? "border-emerald-700 text-emerald-800" : "border-transparent text-slate-700 hover:border-slate-300"}`}
            >
              {title} <span aria-hidden>▾</span>
            </button>
            {open === title && (
              <ul className="absolute left-0 z-10 min-w-52 rounded-b border border-slate-200 bg-white py-1 shadow-lg">
                {items.map(({ label, href }) => (
                  <li key={label}>
                    <Link href={href} aria-current={href === path ? "page" : undefined} onClick={() => setOpen(undefined)} className="block px-4 py-2 hover:bg-slate-100 aria-[current=page]:font-semibold">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}
