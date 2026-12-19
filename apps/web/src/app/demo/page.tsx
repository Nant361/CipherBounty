import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Walkthrough } from "@/components/walkthrough";
import { TestnetReceipts } from "@/components/testnet-receipts";
import styles from "./demo.module.css";

export const metadata = {
  title: "Guided demo",
  description: "Follow an encrypted reward from a declined reservation to a paid claim. Check public receipts on BSC Testnet.",
};

export default function Demo() {
  return <div className={styles.guide}>
    <Link href="/" className="back"><ArrowLeft size={17} aria-hidden/>Overview</Link>
    <h1>Guided demo</h1>
    <p className={styles.subtitle}>Replay a local V2 contract test with synthetic values. No wallet, signatures or gas required.</p>
    <Walkthrough/>
    <TestnetReceipts/>
    <div className={styles.more}>
      <Link href="/#privacy" className="link">Compare role access</Link>
      <Link href="/programs" prefetch={false} className="btn secondary">Browse programs</Link>
    </div>
  </div>;
}
