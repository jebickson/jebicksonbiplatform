"use client";
import { Failure } from "@/components/states";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="boot"><Failure error="This page could not be rendered." retry={reset}/></main>;
}
