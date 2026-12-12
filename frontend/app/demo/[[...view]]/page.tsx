import { notFound } from "next/navigation";
import { Workspace } from "@/components/workspace";
import { demoPages } from "@/lib/navigation";

export const metadata = { title: "Live Demo · Jebickson BI" };

export default async function DemoPage({ params }: { params: Promise<{ view?: string[] }> }) {
  const { view = [] } = await params;
  const section = view[0] ?? "dashboard";
  if (view.length > 1 || !demoPages.has(section)) notFound();
  return <Workspace section={section} demo/>;
}
