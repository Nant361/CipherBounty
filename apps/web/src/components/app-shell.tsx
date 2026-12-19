"use client";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { createConfig, injected, useConnection, WagmiProvider } from "wagmi";
import { bscTestnet } from "viem/chains";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Menu, Moon, Sun } from "lucide-react";
import { Toaster } from "sonner";
import { rpcTransport } from "@/lib/network";
import { api } from "@/lib/api";
import { Bnb, Dialog } from "./common";
import { WalletButton, WalletScope } from "./wallet";

const routes = [
  ["/programs", "Programs"], ["/reports", "My reports"], ["/rewards", "Rewards"], ["/workspace", "Workspace"],
] as const;
function Navbar() {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const prefix = pathname.match(/^\/programs\/0x[a-fA-F0-9]{40}(?=\/|$)/)?.[0] ?? "";
  const section = pathname.slice(prefix.length);
  const active = pathname === "/" || pathname === "/demo" ? null :
    ["/reports","/rewards","/workspace"].includes(section) ? section : "/programs";
  function links() {
    return routes.map(([href, label]) =>
      <Link key={href} href={href === "/programs" ? href : prefix + href} prefetch={active === null ? false : undefined}
        aria-current={active === href ? "page" : undefined}
        onClick={() => setMenu(false)}>{label}</Link>);
  }
  return <header className="site-head"><div className="container nav-inner">
    <Link href="/" className="brand">
      <Image src="/cipher.png" alt="" priority width={44} height={44} />CipherBounty
    </Link>
    <nav aria-label="Main" className="desktop-nav">{links()}</nav>
    <div className="actions">
      <span className="network"><Bnb/>BSC Testnet</span>
      <WalletButton/>
      <button className="icon menu-btn" aria-label="Open navigation" aria-expanded={menu}
        onClick={() => setMenu(true)}><Menu /></button>
    </div>
    {menu && <Dialog title="Navigation" close={() => setMenu(false)}>
      <nav aria-label="Mobile" className="mobile-nav">{links()}</nav>
      <span className="row"><Bnb />BSC Testnet</span>
    </Dialog>}
  </div></header>;
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

function Theme() {
  const dark = useSyncExternalStore(subscribeTheme,
    () => document.documentElement.dataset.theme === "dark", () => false);
  return <button className="link" onClick={() => {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("cb-theme", theme); } catch {}
  }}>{dark ? <Sun size={16}/> : <Moon size={16} />}{dark ? "Light mode" : "Dark mode"}</button>;
}

function Isolated({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 5000 } },
  }));
  useEffect(() => () => { client.removeQueries({ type: "inactive" }); }, [client]);
  return <QueryClientProvider client={client}><WalletScope>
    <a className="skip" href="#content">Skip to content</a>
    <Navbar />
    <main className="container" id="content">{children}</main>
    <footer className="container"><span>CipherBounty <span className="muted">/</span> BSC Testnet</span><Theme/></footer>
    <Toaster position="bottom-right" duration={3200} />
  </WalletScope></QueryClientProvider>;
}
function IdentityBoundary({ children }: { children: ReactNode }) {
  const connection = useConnection();
  const active = connection.isConnected && connection.chainId === 97 ? connection.address : undefined;
  const previous = useRef(active);
  useEffect(() => {
    const old = previous.current;
    previous.current = active;
    if (old && old !== active) void api("auth/logout", old, {}).catch(() => {
      // Local state is still discarded immediately. Server sessions expire in one hour.
    });
  }, [active]);
  return <Isolated key={connection.address + "-" + connection.chainId}>{children}</Isolated>;
}
export function AppShell({ children }: { children: ReactNode }) {
  const [config] = useState(() => createConfig({
    chains: [bscTestnet], ssr: true, connectors: [injected({ shimDisconnect: true })],
    transports: { [bscTestnet.id]: rpcTransport() },
  }));
  return <WagmiProvider config={config}>
    <IdentityBoundary>{children}</IdentityBoundary>
  </WagmiProvider>;
}
