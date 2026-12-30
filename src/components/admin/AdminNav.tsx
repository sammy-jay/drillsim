"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, Award, Building2, CreditCard, GraduationCap, Inbox, LayoutDashboard, Menu, ScrollText, ShieldCheck, Users, X } from "lucide-react";
import { cn } from "@/components/ui/Panel";
import { ThemeToggle } from "@/components/shell/ThemeToggle";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "People", icon: Users },
  { href: "/admin/workspaces", label: "Workspaces", icon: Building2 },
  { href: "/admin/billing", label: "Billing & licences", icon: CreditCard },
  { href: "/admin/learning", label: "Learning", icon: GraduationCap },
  { href: "/admin/certificates", label: "Certificates", icon: Award },
  { href: "/admin/messages", label: "Messages", icon: Inbox },
  { href: "/admin/errors", label: "Errors", icon: AlertTriangle },
  { href: "/admin/audit", label: "Audit log", icon: ScrollText },
];

function Links({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = ITEMS.map((i) => i.href)
    .filter((h) => pathname === h || pathname.startsWith(h + "/"))
    .sort((a, b) => b.length - a.length)[0];
  return (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const on = href === active;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={on ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition",
              on ? "bg-accent-soft font-medium text-ink ring-1 ring-inset ring-accent-line" : "text-ink-2 hover:bg-panel-2 hover:text-ink",
            )}
          >
            {on && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-accent" />}
            <Icon size={15} strokeWidth={1.8} className={on ? "text-accent" : "text-ink-3"} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2 px-3">
      <span className="icon-3d size-7 rounded-md">
        <ShieldCheck size={15} className="text-accent" />
      </span>
      <span className="leading-tight">
        <span className="block text-[14px] font-semibold text-ink">DrillSim admin</span>
        <span className="block text-[11px] text-ink-3">Staff only · every change is logged</span>
      </span>
    </div>
  );
}

const back = "flex items-center gap-2 rounded-lg px-3 py-2 text-[13px] text-ink-3 transition hover:bg-panel-2 hover:text-ink";

export function AdminSidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-6 border-r border-line bg-panel/70 px-3 py-5 backdrop-blur lg:flex print:hidden">
      <Brand />
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">
        <Links />
      </div>
      <div className="flex items-center justify-between gap-2">
        <Link href="/dashboard" className={back}>
          <ArrowLeft size={14} /> Back to the app
        </Link>
        <ThemeToggle compact />
      </div>
    </aside>
  );
}

export function AdminMobileBar() {
  const [open, setOpen] = useState(false);
  return (
    <div className="sticky top-0 z-30 border-b border-line bg-panel/90 backdrop-blur lg:hidden print:hidden">
      <div className="flex h-14 items-center justify-between px-3">
        <Brand />
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"} className="grid size-9 place-items-center rounded-md text-ink-2 hover:bg-panel-2">
          {open ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>
      {open && (
        <div className="space-y-3 border-t border-line px-3 py-3">
          <Links onNavigate={() => setOpen(false)} />
          <Link href="/dashboard" className={back}>
            <ArrowLeft size={14} /> Back to the app
          </Link>
        </div>
      )}
    </div>
  );
}
