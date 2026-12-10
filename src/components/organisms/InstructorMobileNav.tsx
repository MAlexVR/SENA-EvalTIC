"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import Image from "next/image";
import {
  LayoutDashboard,
  ClipboardList,
  Users2,
  BarChart2,
  LogOut,
  UserCog,
  Menu,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

const navItems = [
  { href: "/instructor/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/instructor/evaluaciones", label: "Evaluaciones", icon: ClipboardList },
  { href: "/instructor/fichas", label: "Fichas", icon: Users2 },
  { href: "/instructor/resultados", label: "Resultados", icon: BarChart2 },
  { href: "/instructor/perfil", label: "Mi Perfil", icon: Settings },
];

const adminItems = [
  { href: "/instructor/instructores", label: "Instructores", icon: UserCog },
  { href: "/instructor/configuracion", label: "Configuración", icon: SlidersHorizontal },
];

export function InstructorMobileNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(href + "/");

  const initials = session?.user?.name
    ?.split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() ?? "IN";

  // Derive current page title
  const currentItem = [...navItems, ...adminItems].find((item) =>
    isActive(item.href)
  );

  return (
    <header className="md:hidden flex items-center justify-between bg-sena-blue text-white px-4 py-3 border-b border-white/10 shrink-0">
      <div className="flex items-center gap-3">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="text-white hover:bg-white/10 h-9 w-9"
            >
              <Menu size={20} />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 bg-sena-blue border-r border-white/10 p-0 text-white">
            {/* Brand */}
            <div className="flex items-center gap-3 pl-[22px] pr-3 py-5 border-b border-white/10">
              <Image
          src="/assets/logos/escudo-semilleros.svg"
          alt="Grupo de investigación GICS"
          width={48}
          height={48}
          className="shrink-0 rounded-full ring-2 ring-white"
        />
              <div>
                <p className="text-2xl leading-7 font-bold text-white truncate">EvalTIC</p>
                <p className="text-[17px] leading-6 text-white/80 truncate">Panel Instructor</p>
              </div>
            </div>

            {/* Nav */}
            <nav className="px-3 py-4 space-y-1">
              <p className="text-[11px] font-semibold text-white/70 uppercase tracking-wide px-2 mb-1.5">Menú principal</p>
              {navItems.filter((item) => item.href !== "/instructor/perfil").map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 border-l-[3px] px-[9px] rounded-md text-sm font-medium transition-colors",
                      active
                        ? "border-sena-green bg-white/10 text-white font-semibold"
                        : "border-transparent text-white/80 hover:bg-white/10 hover:text-white"
                    )}
                  >
                    <Icon size={18} className="shrink-0" />
                    {item.label}
                  </Link>
                );
              })}

              {session?.user?.isAdmin && (
                <>
                  <Separator className="bg-white/10 my-3" />
                  <p className="text-[11px] font-semibold text-white/70 uppercase tracking-wide px-2 mb-1.5">Administración</p>
                  {adminItems.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                        className={cn(
                          "flex min-h-11 items-center gap-3 border-l-[3px] px-[9px] rounded-md text-sm font-medium transition-colors",
                          active
                            ? "border-sena-green bg-white/10 text-white font-semibold"
                            : "border-transparent text-white/80 hover:bg-white/10 hover:text-white"
                        )}
                      >
                        <Icon size={18} className="shrink-0" />
                        {item.label}
                      </Link>
                    );
                  })}
                </>
              )}
            </nav>

            {/* User */}
            <div className="absolute bottom-0 left-0 right-0 border-t border-white/10 py-4">
              <div className="flex items-center gap-3 pl-[22px] pr-3 mb-3 min-w-0">
                <Avatar className="h-12 w-12 shrink-0 ring-2 ring-white">
                  <AvatarFallback className="bg-sena-green-dark text-white text-base font-bold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="text-base leading-7 font-bold text-white truncate">
                    {session?.user?.name ?? "Instructor"}
                  </p>
                  <p className="text-[13px] leading-6 text-white/80 truncate">{session?.user?.email}</p>
                </div>
              </div>
              <Link
                href="/instructor/perfil"
                onClick={() => setOpen(false)}
                aria-current={isActive("/instructor/perfil") ? "page" : undefined}
                className={cn(
                  "mx-3 flex min-h-11 items-center gap-3 border-l-[3px] px-[9px] rounded-md text-sm font-medium",
                  isActive("/instructor/perfil")
                    ? "border-sena-green bg-white/10 text-white font-semibold"
                    : "border-transparent text-white/80 hover:bg-white/10 hover:text-white",
                )}
              >
                <Settings size={18} className="shrink-0" />
                Mi Perfil
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => signOut({ callbackUrl: "/instructor/login" })}
                className="mx-3 w-[calc(100%-1.5rem)] h-11 justify-start text-white/80 hover:text-white hover:bg-white/10 text-sm gap-3 px-3 has-[>svg]:px-3"
              >
                <LogOut size={18} />
                Cerrar sesión
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        <div className="flex items-center gap-2">
          <span className="text-sm font-bold">EvalTIC</span>
          {currentItem && (
            <>
              <span className="text-white/70">/</span>
              <span className="text-sm text-white/70">{currentItem.label}</span>
            </>
          )}
        </div>
      </div>

      <Avatar className="h-8 w-8">
        <AvatarFallback className="bg-sena-green-dark text-white text-xs font-bold">
          {initials}
        </AvatarFallback>
      </Avatar>
    </header>
  );
}
