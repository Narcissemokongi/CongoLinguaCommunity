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

type Region = {
  id: string;
  name_fr: string;
};

export default function NewContributionPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [languageId, setLanguageId] = useState("");
  const [regionId, setRegionId] = useState("");
  const [type, setType] = useState<"word" | "expression" | "sentence">("word");
  const [term, setTerm] = useState("");
  const [definition, setDefinition] = useState("");
  const [translation, setTranslation] = useState("");
  const [variant, setVariant] = useState("");
  const [example, setExample] = useState("");
  const [exampleTranslation, setExampleTranslation] = useState("");
  const [notes, setNotes] = useState("");
  const [sourceDescription, setSourceDescription] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [permissionNote, setPermissionNote] = useState("");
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

      const [{ data: languageData, error: languageError }, { data: regionData }] =
        await Promise.all([
          supabase
            .from("languages")
            .select("id, name_fr, native_name")
            .eq("is_active", true)
            .order("name_fr"),
          supabase.from("regions").select("id, name_fr").order("name_fr"),
        ]);

      if (!active) return;

      if (languageError) {
        setIsError(true);
        setMessage("Impossible de charger les langues : " + languageError.message);
      } else {
        setLanguages(languageData ?? []);
        if (languageData?.length) setLanguageId(languageData[0].id);
      }

      setRegions(regionData ?? []);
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
      region_id: regionId || null,
      submitted_by: user.id,
      contribution_type: type,
      term: term.trim(),
      definition: definition.trim() || null,
      translation_fr: translation.trim() || null,
      variant_name: variant.trim() || null,
      example_sentence: example.trim() || null,
      example_translation_fr: exampleTranslation.trim() || null,
      notes: notes.trim() || null,
      source_description: sourceDescription.trim() || null,
      source_url: sourceUrl.trim() || null,
      source_permission_note: permissionNote.trim() || null,
      status: "pending",
      rights_status: "pending",
    });

    if (error) {
      setIsError(true);
      setMessage("Votre contribution n'a pas pu être enregistrée : " + error.message);
      setBusy(false);
      return;
    }

    setMessage("Votre proposition a bien été envoyée. Elle apparaît maintenant en attente d'examen par la communauté.");
    setTerm("");
    setDefinition("");
    setTranslation("");
    setVariant("");
    setExample("");
    setExampleTranslation("");
    setNotes("");
    setSourceDescription("");
    setSourceUrl("");
    setPermissionNote("");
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
        <h1>Partager une connaissance</h1>
        <p>
          Chaque mot, expression ou phrase aide à préserver et transmettre
          les langues de la République démocratique du Congo.
        </p>

        <div className="form-card contribution-card">
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="language">Langue *</label>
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
              <label htmlFor="region">Province ou région (facultatif)</label>
              <select id="region" value={regionId} onChange={(event) => setRegionId(event.target.value)}>
                <option value="">Non précisée</option>
                {regions.map((region) => (
                  <option value={region.id} key={region.id}>{region.name_fr}</option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="type">Type de contribution *</label>
              <select id="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
                <option value="word">Mot</option>
                <option value="expression">Expression</option>
                <option value="sentence">Phrase</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="term">Mot, expression ou phrase *</label>
              <input id="term" required maxLength={500} value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Saisissez le contenu dans la langue choisie" />
            </div>

            <div className="field">
              <label htmlFor="definition">Définition ou explication</label>
              <textarea id="definition" rows={3} maxLength={3000} value={definition} onChange={(event) => setDefinition(event.target.value)} placeholder="Que signifie ce mot ou cette expression ?" />
            </div>

            <div className="field">
              <label htmlFor="translation">Traduction en français</label>
              <input id="translation" maxLength={1000} value={translation} onChange={(event) => setTranslation(event.target.value)} placeholder="Traduction ou équivalent en français" />
            </div>

            <div className="field">
              <label htmlFor="variant">Variante locale ou forme utilisée</label>
              <input id="variant" maxLength={200} value={variant} onChange={(event) => setVariant(event.target.value)} placeholder="Précisez la variante si vous la connaissez" />
            </div>

            <div className="field">
              <label htmlFor="example">Exemple d'utilisation</label>
              <textarea id="example" rows={3} maxLength={2000} value={example} onChange={(event) => setExample(event.target.value)} placeholder="Une phrase qui montre comment employer ce terme" />
            </div>

            <div className="field">
              <label htmlFor="exampleTranslation">Traduction de l'exemple</label>
              <textarea id="exampleTranslation" rows={2} maxLength={2000} value={exampleTranslation} onChange={(event) => setExampleTranslation(event.target.value)} placeholder="Traduction française de l'exemple" />
            </div>

            <div className="field">
              <label htmlFor="notes">Notes et contexte</label>
              <textarea id="notes" rows={3} maxLength={3000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Contexte d'utilisation, source connue ou précisions utiles" />
            </div>

            <div className="field">
              <label htmlFor="sourceDescription">Source ou origine de l’information</label>
              <textarea id="sourceDescription" rows={2} maxLength={1000} value={sourceDescription} onChange={(event) => setSourceDescription(event.target.value)} placeholder="Connaissance familiale, entretien, ouvrage ou publication..."/>
            </div>
            <div className="field">
              <label htmlFor="sourceUrl">Lien vers la source (facultatif)</label>
              <input id="sourceUrl" type="url" maxLength={2048} value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)} placeholder="https://..."/>
            </div>
            <div className="field">
              <label htmlFor="permissionNote">Précisions sur les droits et l’autorisation</label>
              <textarea id="permissionNote" rows={2} maxLength={1000} value={permissionNote} onChange={(event) => setPermissionNote(event.target.value)} placeholder="Précisez si le contenu est personnel, librement partageable ou soumis à autorisation..."/>
            </div>
            <div className="notice">
              Après l'envoi, votre proposition sera enregistrée avec le statut « En attente ».
              La validation communautaire et l'autorisation d'utilisation des données sont
              deux vérifications distinctes. N'envoyez pas de contenu dont vous ne pouvez
              pas partager les droits.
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
