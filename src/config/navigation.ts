import { createElement, type ReactNode } from "react";
import { Activity, BookOpen, ClipboardCheck, FolderKanban, Home, type LucideIcon, Plug, Settings } from "lucide-react";

import { ApprovalsNavLabel } from "@/components/approvals/ApprovalsNavLabel";

export interface NavItem {
  title: ReactNode;
  href: string;
  icon: LucideIcon;
  /** Permissions required to see this item. Empty or missing means visible to any signed-in user. */
  permissions?: string[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navigationGroups: NavGroup[] = [
  {
    label: "Build",
    items: [
      { title: "Home", href: "/", icon: Home },
      { title: "Projects", href: "/projects", icon: FolderKanban, permissions: ["projects:read"] },
      { title: "LLM providers", href: "/llm-providers", icon: Plug, permissions: ["providers:read"] },
    ],
  },
  {
    label: "Run",
    items: [
      { title: createElement(ApprovalsNavLabel), href: "/approvals", icon: ClipboardCheck, permissions: ["agent:approve"] },
      { title: "Operations", href: "/operations", icon: Activity, permissions: ["monitoring:read"] },
    ],
  },
  {
    label: "Setup",
    items: [
      { title: "Guide", href: "/docs", icon: BookOpen },
      { title: "Settings", href: "/settings", icon: Settings },
    ],
  },
];
