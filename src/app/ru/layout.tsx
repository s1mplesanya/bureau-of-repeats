import type { ReactNode } from "react";
import { Html } from "@/components/shell";
import "@/app/globals.css";
export default function Layout({ children }: { children: ReactNode }) {
  return <Html locale="ru">{children}</Html>;
}
