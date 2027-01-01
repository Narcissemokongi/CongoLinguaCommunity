"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      const supabase = createClient();

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        throw error;
      }

      if (!data.session) {
        throw new Error("Connexion réussie, mais aucune session n'a été créée.");
      }

      router.replace("/dashboard");
      router.refresh();

    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Une erreur est survenue pendant la connexion."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="form-wrap">
      <section className="form-card">
        <Link href="/" className="brand">
          <span className="brand-mark">CL</span>
          <span>CongoLingua Community</span>
        </Link>

        <h1>Bon retour !</h1>
        <p>Connectez-vous pour participer à la communauté.</p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="email">Adresse e-mail</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="password">Mot de passe</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Connexion en cours..." : "Se connecter"}
          </button>
        </form>

        {message && (
          <div className="notice error" role="alert">
            {message}
          </div>
        )}

        <div className="form-foot">
          Pas encore membre ? <Link href="/signup">Créer un compte</Link>
        </div>
      </section>
    </main>
  );
}