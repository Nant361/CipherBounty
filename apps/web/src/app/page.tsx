import { ProgramDetail } from "@/components/program";
import { snapshot } from "@/server/chain";

export const dynamic = "force-dynamic";
export default async function Home() {
  const initial = await snapshot().catch(() => undefined);
  return <ProgramDetail initial={initial}/>;
}
