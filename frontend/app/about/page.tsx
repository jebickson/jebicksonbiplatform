import Link from "next/link";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

export const metadata = { title: "About Jebickson BI" };

export default function About() {
  return <div className="landing">
    <header className="landing-header"><Brand/><Link href="/demo/system">System status</Link></header>
    <main className="workspace-main"><section className="panel data-panel">
      <header><h1>About Jebickson BI</h1><p>Enterprise Business Intelligence Platform · Developed by Jebickson</p></header>
      <p>Jebickson BI brings sales, financial, customer, and inventory analytics into one workspace. Explore changes over time, test a business scenario, or export a report.</p>
      <p>The public workspace contains 6,400 synthetic transactions. Signed-in users can upload and analyze their own datasets in a private workspace.</p>
      <div className="button-row"><Button asChild><Link href="/demo">Explore Live Demo</Link></Button><Button variant="outline" asChild><Link href="/demo/system">System status</Link></Button></div>
    </section></main>
  </div>;
}
