"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  ["/", "Home"],
  ["/proposals", "All items"],
  ["/meetings", "Meetings"],
  ["/methodology", "Methodology"],
  ["/saved", "Saved"],
] as const;
export function Navigation() {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {links.map(([href, label]) => (
        <Link
          key={href}
          href={href}
          aria-current={
            path === href ? "page" : path.startsWith(href + "/") ? "location" : undefined
          }
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
