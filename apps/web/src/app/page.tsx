import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RolePreview } from "@/components/role-preview";
import styles from "./overview.module.css";

export default function Home() {
  return <div className={styles.overview}>
    <section className={styles.hero} aria-labelledby="pitch">
      <div className={styles.intro}>
        <h1 id="pitch">Bug bounties with <span>private payouts.</span></h1>
        <p>A public reward can hint at a bug’s severity before a fix ships.
          Our escrow uses Zama to check each reward against an encrypted budget.
          Anyone can verify the payout on BSC Testnet without seeing the amount.</p>
        <div className={styles.actions}>
          <Link className="btn" href="/demo">Start guided demo <ArrowRight size={17} aria-hidden/></Link>
          <Link className="btn secondary" href="/programs" prefetch={false}>Browse programs</Link>
        </div>
        <small>No wallet needed for the demo.</small>
      </div>
      <div className={styles.art}>
        <Image src="/escrow.png" alt="" fill sizes="(max-width: 760px) 135vw, (max-width: 1100px) 1200px, 1550px"
          loading="eager" fetchPriority="high" quality={90}/>
      </div>
    </section>
    <RolePreview/>
  </div>;
}
