"use client";
import { useEffect, useState, useContext, useSyncExternalStore, createContext, type ReactNode } from "react";
import { useConnect, useConnectors, useDisconnect, useSwitchChain, type Connector } from "wagmi";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowUpRight, Wallet, type LucideIcon, ShieldCheck } from "lucide-react";
import type { Address, WalletClient } from "viem";
import { toast } from "sonner";
import { api, errorLabel } from "@/lib/api";
import { assertWallet, useWallet } from "@/lib/use-wallet";
import { short, type Project } from "@/lib/program";
import { useProject } from "@/lib/use-program";
import { CopyAddress, Dialog, Empty } from "./common";

type Identity = ReturnType<typeof useWallet> & { connect: () => void; signedIn: boolean; authenticating: boolean;
  signIn: () => void; sessionError?: string; checking: boolean };
const WalletContext = createContext<Identity | null>(null);
export function useIdentity() {
  return useContext(WalletContext)!;
}
export type Session = { wallet: WalletClient; account: Address; project: Project };

function ConnectorOption({ connector, select, pending }: {
  connector: Connector; select: () => void; pending: boolean;
}) {
  const [available, setAvailable] = useState<boolean>();
  useEffect(() => {
    void connector.getProvider().then(provider => setAvailable(Boolean(provider))).catch(() => setAvailable(false));
  }, [connector]);
  if (available === false) return <div className="notice">
    <p>No browser wallet detected. Install an EVM wallet or open this page in your wallet browser.</p>
    <a className="link" href="https://metamask.io/download/" target="_blank" rel="noreferrer">
      Get MetaMask <ArrowUpRight size={16} /></a></div>;
  return <button className="btn secondary wide" disabled={!available || pending} onClick={select}>
    <Wallet size={17} />{connector.id === "injected" ? "Browser wallet" : connector.name}</button>;
}

export function WalletScope({ children }: { children: ReactNode }) {
  const identity = useWallet();
  const { account, wallet, wrongChain } = identity;
  const connectors = useConnectors();
  const options = connectors.length > 1 ? connectors.filter(c => c.id !== "injected") : connectors;
  const connect = useConnect(), disconnect = useDisconnect(), switcher = useSwitchChain();
  const [open, setOpen] = useState(false);
  const [signing,setSigning] = useState(false);
  const [error,setError] = useState<string>();
  const cache = useQueryClient();
  const sessionKey = ["session", account] as const;
  const session = useQuery({
    queryKey: sessionKey, enabled: !!wallet && !!account, refetchInterval: 60_000,
    queryFn: async () => (await api<{ wallet: Address | null }>("auth/session", account)).wallet === account,
  });
  useEffect(() => {
    const expire = (event: Event) => {
      if ((event as CustomEvent).detail === account) cache.setQueryData(["session", account], false);
    };
    window.addEventListener("cb-expired", expire);
    return () => window.removeEventListener("cb-expired", expire);
  }, [account, cache]);
  async function signIn() {
    if (!wallet || !account || signing) return;
    setSigning(true);
    setError(undefined);
    try {
      const { message } = await api<{ message: string }>("auth/nonce", account, { address: account });
      const signer = await assertWallet(wallet);
      const signature = await wallet.signMessage({ message, account: signer });
      await assertWallet(wallet);
      const verified = await api<{ wallet: Address }>("auth/verify", account, { signature });
      cache.setQueryData(sessionKey, verified.wallet === account);
      setOpen(false);
    } catch (err) { setError(errorLabel(err)); }
    finally { setSigning(false); }
  }
  async function leave() {
    try { await api("auth/logout", account, {}); }
    catch { toast.warning("Server sign-out failed. The session expires within one hour."); }
    cache.clear();
    disconnect.mutate();
    setOpen(false);
  }
  return <WalletContext.Provider value={{...identity, connect: () => {setError(undefined); setOpen(true);},
    signedIn: session.data === true && !session.isError, signIn, authenticating: signing, checking: !!wallet && session.isPending,
    sessionError: error || (session.isError ? errorLabel(session.error) : undefined)}}>
    {children}
    {open && <Dialog title={wrongChain ? "Switch network" : account ? "Your wallet" : "Connect wallet"}
      close={() => setOpen(false)}>
      {!account ? <>
        <p>Choose a wallet for BSC Testnet. Connecting lets the app see your public address.</p>
        {options.map(c => <ConnectorOption key={c.uid} connector={c} pending={connect.isPending}
          select={() => connect.mutate({ connector: c }, {
            onSuccess: () => setOpen(false), onError: err => setError(errorLabel(err)),
          })} />)}
      </> : <>
        <CopyAddress value={account} full />
        {wrongChain ? <>
          <p>Transactions and private reports require BSC Testnet (chain 97).</p>
          <button className="btn" disabled={switcher.isPending} onClick={() => switcher.mutate({ chainId: 97 }, {
            onError: err => setError(errorLabel(err)), onSuccess: () => setOpen(false),
          })}>Switch to BSC Testnet</button>
        </> : session.data ? <p>Signed in on BSC Testnet.</p> :
          <button className="btn" onClick={signIn} disabled={signing || !wallet}>{signing ? "Confirm in wallet…" : "Sign in"}</button>}
        <button className="btn secondary" onClick={leave}>Disconnect</button>
      </>}
      {error && <p role="alert">{error}</p>}
    </Dialog>}
  </WalletContext.Provider>;
}

const subscribeHydration = () => () => {};
export function WalletButton() {
  const { account, wrongChain, connect } = useIdentity();
  const ready = useSyncExternalStore(subscribeHydration, () => true, () => false);
  const label = wrongChain ? "Switch network" : account ? short(account) : "Connect wallet";
  const Icon: LucideIcon = wrongChain ? AlertCircle : Wallet;
  return <button className="btn wallet-btn" aria-label={label} disabled={!ready} onClick={connect}>
    <Icon size={18} /><span>{label}</span></button>;
}

export function AuthGate({ children, creating = false }: { children: (session: Session) => ReactNode; creating?: boolean }) {
  const project = useProject();
  const { account, wallet, wrongChain, checking, connect, signedIn, signIn, sessionError, authenticating, isReconnecting } = useIdentity();
  if (isReconnecting || checking) return <p role="status">Checking your wallet…</p>;
  if (!account || wrongChain) return <Empty title={wrongChain ? "Switch to BSC Testnet" : "Connect your wallet"}
    action={<button className="btn" onClick={connect}><Wallet size={17}/>{wrongChain ? "Switch network" : "Connect wallet"}</button>}>
    {wrongChain ? "This program runs on chain 97. Switch networks before continuing." : creating ?
      "Use the wallet that will own the escrow and approve rewards. Deployment costs testnet gas." :
      "Use the wallet linked to your reports and rewards. You’ll sign a message to access private data."}
  </Empty>;
  if (!signedIn || !wallet) return <Empty title="Sign in with your wallet"
    action={<><button className="btn" onClick={signIn} disabled={!wallet || authenticating}><ShieldCheck size={17}/>
      {authenticating ? "Confirm in wallet…" : "Sign in"}</button>
      {sessionError && <p role="alert">{sessionError}</p>}</>}>
    Confirm ownership of {short(account)}. This signature costs no gas.
  </Empty>;
  return children({ wallet, account, project });
}
