import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { pages } from "@/lib/navigation";

type Props = { params: Promise<{ section: string }> };
export function generateStaticParams() { return pages.map(({ path }) => ({ section: path })); }
export const dynamicParams = false;
export async function generateMetadata({ params }: Props) {
  const { section } = await params;
  return { title: pages.find((page) => page.path === section)?.label ?? "Workspace" };
}
export default async function Page({ params }: Props) {
  const { section } = await params;
  if (!pages.some((page) => page.path === section)) notFound();
  return <Workspace section={section}/>;
}
