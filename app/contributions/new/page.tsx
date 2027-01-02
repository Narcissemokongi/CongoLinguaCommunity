"use client";

import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Language = {
  id: string;
  name_fr: string;
  native_name: string;
};

export default function NewContributionPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [languageId, setLanguageId] = useState("");
  const [type, setType] = useState<"word" | "expression" | "sentence">("word");
  const [term, setTerm] = useState("");
  const [translation, setTranslation] = useState("");
  const [example, setExample] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadFormData() {
      const { data: authData } = await supabase.auth.getSession();
      const currentUser = authData.session?.user;

      if (!active) return;
      if (!currentUser) {
        router.replace("/login");
        return;
      }

      setUser(currentUser);

      const { data: languageData, error: languageError } = await supabase
        .from("languages")
        .select("id, name_fr, native_name")
        .eq("is_active", true)
        .order("name_fr");

      if (!active) return;

      if (languageError) {
        setIsError(true);
        setMessage("Impossible de charger les langues : " + languageError.message);
      } else {
        setLanguages(languageData ?? []);
        if (languageData?.length) setLanguageId(languageData[0].id);
      }

      setLoading(false);
    }

    loadFormData();
    return () => {
      active = false;
    };
  }, [router, supabase]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;

    setBusy(true);
    setMessage("");
    setIsError(false);

    const { error } = await supabase.from("contributions").insert({
      language_id: languageId,
      region_id: null,
      submitted_by: user.id,
      contribution_type: type,
      term: term.trim(),
      definition: null,
      translation_fr: translation.trim() || null,
      variant_name: null,
      example_sentence: example.trim() || null,
      example_translation_fr: null,
      notes: null,
      source_description: null,
      source_url: null,
      source_permission_note: null,
      status: "pending",
      rights_status: "pending",
    });

    if (error) {
      setIsError(true);
      setMessage("Votre contribution n'a pas pu être enregistrée : " + error.message);
      setBusy(false);
      return;
    }

    setMessage("Merci ! Votre contribution a bien été envoyée. Elle sera examinée par notre équipe.");
    setTerm("");
    setTranslation("");
    setExample("");
    setBusy(false);
  }

  if (loading) {
    return <main className="shell section"><p role="status">Préparation du formulaire...</p></main>;
  }

  if (!user) return null;

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks">
          <Link href="/dashboard">Mon espace</Link>
          <Link href="/">Accueil</Link>
        </nav>
      </header>

      <section className="shell section">
        <Link href="/dashboard" className="language-code">← Retour au tableau de bord</Link>
        <span className="eyebrow">CONTRIBUTION COMMUNAUTAIRE</span>
        <h1>Partagez un mot de votre langue</h1>
        <p>
          Vous connaissez un mot, une expression ou une phrase en langue congolaise ?
          Partagez-la avec la communauté. Cela ne prend qu'une minute.
        </p>

        <div className="form-card contribution-card">
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="language">Dans quelle langue ? *</label>
              <select id="language" required value={languageId} onChange={(event) => setLanguageId(event.target.value)}>
                <option value="" disabled>Choisir une langue</option>
                {languages.map((language) => (
                  <option value={language.id} key={language.id}>
                    {language.name_fr} — {language.native_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="type">Que souhaitez-vous partager ?</label>
              <select id="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
                <option value="word">Un mot</option>
                <option value="expression">Une expression</option>
                <option value="sentence">Une phrase</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="term">Mot, expression ou phrase *</label>
              <input
                id="term"
                required
                maxLength={500}
                value={term}
                onChange={(event) => setTerm(event.target.value)}
                placeholder="Écrivez ici dans votre langue"
              />
            </div>

            <div className="field">
              <label htmlFor="translation">Que signifie-t-il en français ? <span>(facultatif)</span></label>
              <input
                id="translation"
                maxLength={1000}
                value={translation}
                onChange={(event) => setTranslation(event.target.value)}
                placeholder="Donnez le sens si vous le connaissez"
              />
            </div>

            <div className="field">
              <label htmlFor="example">Exemple d'utilisation <span>(facultatif)</span></label>
              <textarea
                id="example"
                rows={3}
                maxLength={2000}
                value={example}
                onChange={(event) => setExample(event.target.value)}
                placeholder="Écrivez une phrase qui montre comment utiliser ce mot ou cette expression"
              />
              <small>Exemple : Mbote na yo, ndeko !</small>
            </div>

            <div className="notice">
              Vous pouvez envoyer votre contribution même si vous ne connaissez pas
              sa traduction ou si vous n'avez pas d'exemple. Chaque proposition sera
              examinée avant d'être intégrée à la collection.
            </div>

            <button className="btn btn-primary" type="submit" disabled={busy || !languageId || !term.trim()}>
              {busy ? "Envoi en cours..." : "Envoyer ma contribution"}
            </button>
          </form>

          {message && <div className={`notice${isError ? " error" : ""}`} role={isError ? "alert" : "status"}>{message}</div>}
        </div>
      </section>

      <footer className="shell footer">
        <p>CongoLingua Community · Ensemble, valorisons nos langues.</p>
      </footer>
    </main>
  );
}
