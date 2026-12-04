"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ABAS = [
  { href: "/", nome: "Lives" },
  { href: "/lives-antigas", nome: "Lives antigas" },
  { href: "/videos", nome: "Vídeos" },
] as const;

/** Menu do topo do painel (não aparece no login nem na política de privacidade). */
export function Menu() {
  const atual = usePathname();
  return (
    <nav aria-label="Seções do painel" className="sticky top-0 z-40 border-b border-line bg-background/90 backdrop-blur">
      <div className="mx-auto flex w-full max-w-[1180px] items-center gap-6 px-6">
        <span className="py-3.5 font-serif text-[15px] font-extrabold tracking-tight text-navy">Teacher Ana</span>
        <ul className="flex items-center gap-1">
          {ABAS.map((a) => {
            const ativa = a.href === "/" ? atual === "/" : atual.startsWith(a.href);
            return (
              <li key={a.href}>
                <Link
                  href={a.href}
                  aria-current={ativa ? "page" : undefined}
                  className={`relative block px-3 py-3.5 text-[14px] font-medium transition ${
                    ativa ? "text-navy after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:bg-brand" : "text-muted hover:text-navy"
                  }`}
                >
                  {a.nome}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
