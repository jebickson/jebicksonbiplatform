import { CircleAlert, Database } from "lucide-react";
import { Button } from "./ui/button";

export function Empty({ title = "Nothing to display", detail = "Try changing the active filters.", children }: {
  title?: string; detail?: string; children?: React.ReactNode;
}) {
  return <div className="empty"><span className="feature-icon"><Database size={20}/></span><h2>{title}</h2><p>{detail}</p>{children}</div>;
}

export function Failure({ error, retry }: { error: string; retry?: () => void }) {
  return <div className="failure" role="alert"><CircleAlert size={19}/><span>{error}</span>{retry && <Button variant="outline" onClick={retry}>Retry</Button>}</div>;
}

export function Skeleton() {
  return <div className="loading" aria-label="Loading" role="status"><div/><div/><div/></div>;
}

export function Pagination({ page, more, setPage }: { page: number; more: boolean; setPage: (value: number) => void }) {
  return <div className="pagination"><Button variant="outline" onClick={() => setPage(page - 1)} disabled={page === 1}>Previous</Button><span>Page {page}</span><Button variant="outline" onClick={() => setPage(page + 1)} disabled={!more}>Next</Button></div>;
}
