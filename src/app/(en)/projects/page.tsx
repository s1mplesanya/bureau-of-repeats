import { PublicPage } from "@/components/public-page";
import { pageMeta } from "@/lib/site";
import type { Query } from "@/lib/data";
export const metadata = pageMeta("en", "/projects");
export default function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <PublicPage locale="en" section="/projects" searchParams={searchParams}/>;
}
