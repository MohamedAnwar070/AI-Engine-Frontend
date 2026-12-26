import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LogOut, Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { navigationGroups } from "@/config/navigation";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";

function isCurrent(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Wordmark() {
  return (
    <Link to="/" className="inline-flex min-h-11 items-center text-base font-semibold lg:min-h-9">
      Perfect Engine
    </Link>
  );
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const { user, hasPermissions, logout } = useAuth();
  const groups = navigationGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => hasPermissions(item.permissions ?? [])) }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1 px-3 text-xs text-muted-foreground">{group.label}</p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const current = isCurrent(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      to={item.href}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors lg:min-h-9",
                        current
                          ? "bg-primary font-medium text-primary-foreground"
                          : "text-foreground hover:bg-accent active:bg-muted",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {item.title}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      {user ? (
        <div className="border-t p-3">
          <p className="truncate px-3 pb-1 text-xs text-muted-foreground" title={user.email}>
            {user.email}
          </p>
          <Button variant="ghost" className="w-full justify-start gap-3 px-3 font-normal" onClick={logout}>
            <LogOut aria-hidden="true" />
            Sign out
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Fixed sidebar from 1024px; below that, a top bar with a labelled menu. */
export function Sidebar() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r bg-card lg:flex">
        <div className="flex h-14 items-center border-b px-6">
          <Wordmark />
        </div>
        <Navigation />
      </aside>

      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card px-4 lg:hidden">
        <Wordmark />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger asChild>
            <Button variant="outline">
              <Menu aria-hidden="true" />
              Menu
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="flex w-72 flex-col gap-0 bg-card p-0">
            <SheetTitle className="flex h-14 items-center border-b px-6 text-base">Perfect Engine</SheetTitle>
            <SheetDescription className="sr-only">Main navigation</SheetDescription>
            <Navigation onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </header>
    </>
  );
}
