"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError(false);

    try {
      const supabase = createClient();

      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            display_name: displayName,
          },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signUpError) throw signUpError;

      if (data.session) {
        setMessage(
          "Votre compte est créé. Votre profil et votre rôle membre ont été générés automatiquement."
        );
      } else {
        setMessage(
          "Inscription enregistrée. Consultez votre boîte e-mail pour confirmer votre adresse avant de vous connecter."
        );
      }
    } catch (err) {
      setError(true);
      setMessage(
        err instanceof Error ? err.message : "Inscription impossible."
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

        <h1>Rejoignez-nous</h1>

        <p>
          Créez votre compte pour partager les langues et participer à leur
          documentation.
        </p>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="displayName">Nom affiché</label>
            <input
              id="displayName"
              autoComplete="name"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>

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
            <label htmlFor="password">
              Mot de passe (8 caractères minimum)
            </label>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button className="btn btn-primary" disabled={busy}>
            {busy ? "Création du compte…" : "Créer mon compte"}
          </button>
        </form>

        {message ? (
          <div
            className={`notice${error ? " error" : ""}`}
            role="status"
          >
            {message}
          </div>
        ) : null}

        <div className="form-foot">
          Déjà membre ? <Link href="/login">Se connecter</Link>
        </div>
      </section>
    </main>
  );
}