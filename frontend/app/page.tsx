import Link from "next/link";
import { ArrowDownToLine, ArrowRight, ChartNoAxesCombined, Database, LayoutDashboard, ScanLine } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

const features = [
  { Icon: Database, title: "Bring your own data", detail: "Upload CSV, Excel, or JSON. Review column mappings and quality checks before importing." },
  { Icon: LayoutDashboard, title: "Track business performance", detail: "Explore revenue, profit, customer behavior, and inventory from one workspace." },
  { Icon: ScanLine, title: "Investigate and plan", detail: "Compare forecasting models, inspect unusual transactions, and ask questions about your data." },
  { Icon: ArrowDownToLine, title: "Share the numbers", detail: "Download a snapshot of your filtered analysis as PDF, Excel, or CSV." },
];

export default function Landing() {
  return <div className="landing">
    <header className="landing-header"><Brand /><nav aria-label="Account"><Link href="/login">Sign in</Link><Button asChild><Link href="/register">Create account <ArrowRight size={16}/></Link></Button></nav></header>
    <main>
      <section className="hero">
        <div className="hero-copy"><p className="eyebrow"><span/> BUSINESS INTELLIGENCE</p><h1>Turn Business Data Into Intelligent Decisions.</h1><p>Connect the numbers across sales, finance, customers, and inventory. Explore what happened, understand why, and plan what comes next.</p><div className="hero-actions"><Button asChild><Link href="/demo">Explore Live Demo <ArrowRight size={17} /></Link></Button><Button asChild variant="outline"><Link href="/register">Open your workspace</Link></Button></div></div>
        <div className="hero-art" aria-hidden="true">
          <div className="hero-window"><div className="window-heading"><span><ChartNoAxesCombined size={20}/> Performance overview</span><span className="window-dots">•••</span></div>
            <div className="window-summary"><div><span>Dataset</span><strong>Retail operations</strong></div><div><span>Comparison</span><strong>Previous period</strong></div></div>
            <div className="window-chart"><div><strong>Revenue trend</strong><span>Illustration</span></div><div className="illustration-bars">{[30, 42, 36, 53, 48, 62, 59, 72, 68, 82, 74, 93].map((height, index) => <i key={index} style={{height: height + "%"}} />)}</div><div className="chart-labels"><span>Jan</span><span>Apr</span><span>Jul</span><span>Oct</span><span>Dec</span></div></div>
          </div>
        </div>
      </section>
      <section className="landing-features" aria-label="Platform features">{features.map(({Icon,title,detail}) => <article key={title}><span className="feature-icon"><Icon size={20}/></span><h2>{title}</h2><p>{detail}</p></article>)}</section>
    </main>
    <footer className="landing-footer"><Brand/><span>Enterprise Business Intelligence Platform · Developed by Jebickson · <Link className="text-link" href="/about">About</Link></span></footer>
  </div>;
}
