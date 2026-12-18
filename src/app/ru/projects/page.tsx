import { PublicPage } from "@/components/public-page";
import { pageMeta } from "@/lib/site";
import type { Query } from "@/lib/data";
export const metadata = pageMeta("ru", "/projects");
export default function Page({ searchParams }: { searchParams: Promise<Query> }) {
  return <PublicPage locale="ru" section="/projects" searchParams={searchParams}/>;
}
