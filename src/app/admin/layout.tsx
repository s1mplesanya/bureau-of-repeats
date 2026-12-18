import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Html } from "@/components/shell";
import "@/app/globals.css";
export const metadata: Metadata={title:"Модерация · Бюро повторений",robots:{index:false,follow:false}};
export default function Layout({children}:{children:ReactNode}) {
  return <Html locale="ru" publicSite={false}>{children}</Html>;
}
