import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CipherBounty Sandbox", template: "%s | CipherBounty" },
  description: "Submit a private test report and track your encrypted reward on BSC Testnet.",
  icons: { icon: "/cipher.png" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{__html:
      "try{if(localStorage.getItem('cb-theme')==='dark')document.documentElement.dataset.theme='dark'}catch{}"
    }}/></head>
    <body><AppShell>{children}</AppShell></body>
  </html>;
}
