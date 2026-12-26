import type { ReactNode } from "react";
import { useLocation } from "react-router-dom";

import { Sidebar } from "./Sidebar";
import { useAuth } from "@/lib/auth";

interface MainLayoutProps {
  children: ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  const location = useLocation();
  const { isAuthenticated, isLoading } = useAuth();
  const showNavigation = location.pathname !== "/login" && !isLoading && isAuthenticated;

  return (
    <div className="min-h-dvh">
      {showNavigation ? (
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
        >
          Skip to content
        </a>
      ) : null}
      {showNavigation ? <Sidebar /> : null}
      <main id="main" tabIndex={-1} className={showNavigation ? "outline-none lg:ml-56" : "outline-none"}>
        {children}
      </main>
    </div>
  );
}
