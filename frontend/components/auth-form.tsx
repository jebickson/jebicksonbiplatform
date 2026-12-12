"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LoaderCircle } from "lucide-react";
import { useState, type FormEvent } from "react";
import { api, message } from "@/services/api";
import { Brand } from "./brand";
import { Button } from "./ui/button";

export function AuthForm({ register = false }: { register?: boolean }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/auth/" + (register ? "register" : "login"), { method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      router.replace("/dashboard");
    } catch (error) {
      setError(message(error));
      setBusy(false);
    }
  }
  return <main className="auth-page"><div className="auth-top"><Brand/><Link href="/" className="text-link"><ArrowLeft size={15}/> Home</Link></div>
    <div className="auth-grid"><section className="auth-aside"><h2>Turn Business Data Into Intelligent Decisions.</h2><p>Explore your own datasets or try the synthetic retail dataset after signing in.</p></section>
    <section className="auth-card"><h1>{register ? "Create your account" : "Welcome back"}</h1><p>{register ? "Set up your Jebickson BI workspace." : "Sign in to your Jebickson BI workspace."}</p>
      <form onSubmit={submit}>
        {register && <label>Full name<input name="name" autoComplete="name" required maxLength={100}/></label>}
        <label>Email address<input name="email" type="email" autoComplete="email" required maxLength={254}/></label>
        <label>Password<input name="password" type="password" autoComplete={register ? "new-password" : "current-password"} minLength={register ? 10 : 1} maxLength={128} required/>{register && <small>Use at least 10 characters.</small>}</label>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <Button disabled={busy}>{busy ? <LoaderCircle className="spin" size={16}/> : <ArrowRight size={16}/>} {register ? "Create account" : "Sign in"}</Button>
      </form>
      <p>{register ? "Already have an account? " : "New to Jebickson BI? "}<Link className="text-link" href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
    </section></div>
  </main>;
}
