import { PublicPage } from "@/components/public-page";
import { pageMeta } from "@/lib/site";
import type { Query } from "@/lib/data";
export const metadata = pageMeta("en", "/stats");
export default function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <PublicPage locale="en" section="/stats" searchParams={searchParams}/>;
}
