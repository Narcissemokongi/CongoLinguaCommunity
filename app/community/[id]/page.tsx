"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Entry = {
  id: string; language_id: string; region_id: string | null; submitted_by: string;
  contribution_type: "word" | "expression" | "sentence"; term: string;
  definition: string | null; translation_fr: string | null; variant_name: string | null;
  example_sentence: string | null; example_translation_fr: string | null; notes: string | null;
  status: string; rights_status: string | null; source_description: string | null;
  source_url: string | null; source_permission_note: string | null; duplicate_of: string | null;
  created_at: string; updated_at: string;
};
type Profile = { id: string; display_name: string; username: string | null };
type History = { id: string; actor_id: string | null; event_type: string; details: Record<string, unknown> | null; created_at: string };

const typeLabels = { word: "Mot", expression: "Expression", sentence: "Phrase" };
const statusLabels: Record<string,string> = {
  pending: "En attente", community_consensus: "Consensus communautaire",
  contested: "À discuter", rejected: "Rejetée", archived: "Archivée"
};
const eventLabels: Record<string,string> = {
  vote_confirmed: "Confirmation communautaire", vote_contested: "Avis demandant une discussion",
  consensus_reached: "Consensus communautaire atteint", proposal_approved: "Proposition approuvée",
  proposal_rejected: "Proposition refusée", status_changed: "État modifié",
  rights_status_changed: "Statut des droits modifié", duplicate_linked: "Doublon relié"
};

export default function CommunityEntryPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [language, setLanguage] = useState("");
  const [region, setRegion] = useState("");
  const [author, setAuthor] = useState<Profile | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [confirmations, setConfirmations] = useState(0);
  const [contests, setContests] = useState(0);
  const [myVote, setMyVote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [isError, setIsError] = useState(false);

  const loadEntry = useCallback(async () => {
    setLoading(true);
    const [{ data: auth }, { data, error }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.from("contributions").select("id, language_id, region_id, submitted_by, contribution_type, term, definition, translation_fr, variant_name, example_sentence, example_translation_fr, notes, status, rights_status, source_description, source_url, source_permission_note, duplicate_of, created_at, updated_at").eq("id", params.id).maybeSingle()
    ]);
    setUser(auth.user ?? null);
    if (error || !data) {
      setEntry(null);
      setIsError(true);
      setNotice(error?.message ?? "Cette fiche est introuvable ou n'est pas accessible.");
      setLoading(false);
      return;
    }
    const current = data as Entry;
    setEntry(current);
    const [lang, area, profile, votes, events] = await Promise.all([
      supabase.from("languages").select("name_fr, native_name").eq("id", current.language_id).maybeSingle(),
      current.region_id ? supabase.from("regions").select("name_fr").eq("id", current.region_id).maybeSingle() : Promise.resolve({ data: null }),
      supabase.from("profiles").select("id, display_name, username").eq("id", current.submitted_by).maybeSingle(),
      supabase.from("votes").select("vote_type").eq("contribution_id", current.id),
      supabase.from("validation_history").select("id, actor_id, event_type, details, created_at").eq("contribution_id", current.id).order("created_at", { ascending: false }).limit(30)
    ]);
    setLanguage(lang.data ? lang.data.name_fr + (lang.data.native_name ? " · " + lang.data.native_name : "") : "Langue");
    setRegion(area.data?.name_fr ?? "");
    setAuthor(profile.data as Profile | null);
    const voteRows = votes.data ?? [];
    setConfirmations(voteRows.filter((v: {vote_type:string}) => v.vote_type === "confirm").length);
    setContests(voteRows.filter((v: {vote_type:string}) => v.vote_type === "contest").length);
    setHistory((events.data ?? []) as History[]);
    if (auth.user) {
      const { data: ownVote } = await supabase.from("votes").select("vote_type").eq("contribution_id", current.id).eq("user_id", auth.user.id).maybeSingle();
      setMyVote(ownVote?.vote_type ?? "");
    } else setMyVote("");
    setLoading(false);
  }, [params.id, supabase]);

  useEffect(() => { void loadEntry(); }, [loadEntry]);

  async function vote(voteType: "confirm" | "contest") {
    if (!entry) return;
    if (!user) { router.push("/login"); return; }
    if (entry.submitted_by === user.id) { setIsError(true); setNotice("Vous ne pouvez pas évaluer votre propre contribution."); return; }
    if (myVote) { setIsError(true); setNotice("Votre avis a déjà été enregistré."); return; }
    setBusy(true); setNotice(""); setIsError(false);
    const { error } = await supabase.from("votes").insert({ contribution_id: entry.id, user_id: user.id, vote_type: voteType });
    if (error) { setIsError(true); setNotice(error.code === "23505" ? "Votre avis existe déjà." : "Impossible d'enregistrer votre avis : " + error.message); }
    else { setNotice("Merci, votre avis a été enregistré."); await loadEntry(); }
    setBusy(false);
  }

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks">
          <Link href="/">Accueil</Link><Link href="/community">Catalogue</Link>
          {user ? <Link href="/dashboard">Mon espace</Link> : <Link href="/login">Connexion</Link>}
        </nav>
      </header>
      <section className="shell section entry-detail-page">
        <Link href="/community" className="entry-back">← Retour au catalogue</Link>
        {loading ? <div className="community-empty">Chargement de la fiche linguistique…</div> : !entry ? (
          <div className="community-empty"><h1>Fiche indisponible</h1><p>{notice}</p><Link className="btn btn-primary" href="/community">Revenir au catalogue</Link></div>
        ) : <>
          <div className="entry-detail-heading">
            <div className="community-tags"><span className="community-tag">{language}</span><span className="community-tag muted">{typeLabels[entry.contribution_type]}</span>{region && <span className="community-tag muted">{region}</span>}</div>
            <span className={`status-pill status-${entry.status}`}>{statusLabels[entry.status] ?? entry.status}</span>
          </div>
          <h1>{entry.term}</h1>
          {entry.translation_fr && <p className="entry-detail-translation">{entry.translation_fr}</p>}
          <div className="entry-detail-grid">
            <article className="entry-detail-panel">
              <span className="eyebrow">SENS ET USAGE</span>
              <h2>Définition</h2><p>{entry.definition || "Aucune définition n'a encore été renseignée."}</p>
              {entry.variant_name && <><h2>Variante linguistique</h2><p>{entry.variant_name}</p></>}
              {entry.example_sentence && <><h2>Exemple d'utilisation</h2><blockquote>{entry.example_sentence}</blockquote>{entry.example_translation_fr && <p className="entry-detail-example-translation">{entry.example_translation_fr}</p>}</>}
              {entry.notes && <><h2>Contexte et observations</h2><p className="entry-detail-preserve">{entry.notes}</p></>}
            </article>
            <aside className="entry-detail-panel entry-detail-meta">
              <span className="eyebrow">DOCUMENTATION</span>
              <h2>Origine de l'information</h2>
              <p><strong>Source :</strong> {entry.source_description || "Non renseignée"}</p>
              {entry.source_url && <p><strong>Référence :</strong> <a href={entry.source_url} target="_blank" rel="noreferrer">Consulter la source externe ↗</a></p>}
              <p><strong>Autorisation :</strong> {entry.source_permission_note || "Aucune précision fournie"}</p>
              <p><strong>Statut des droits :</strong> {entry.rights_status || "À vérifier"}</p>
              <div className="entry-detail-author"><strong>Contribution</strong>{author ? <Link href={`/members/${author.id}`}>{author.display_name}{author.username ? " · @" + author.username : ""}</Link> : <span>Membre contributeur</span>}<small>Ajoutée le {new Date(entry.created_at).toLocaleDateString("fr-FR")}</small></div>
              {entry.duplicate_of && <p>Cette fiche a été reliée à une autre contribution comme doublon.</p>}
            </aside>
          </div>
          <section className="entry-vote-panel">
            <div><span className="eyebrow">ÉVALUATION COLLECTIVE</span><h2>Que pensez-vous de cette entrée ?</h2><p>Les confirmations reflètent l'accord des membres, pas une certification scientifique.</p></div>
            <div className="entry-vote-stats"><strong>{confirmations}<small> confirmations</small></strong><strong>{contests}<small> avis à discuter</small></strong></div>
            {entry.status !== "community_consensus" && entry.status !== "archived" && entry.status !== "rejected" && (
              <div className="community-vote-actions">
                {myVote ? <span className="community-own-note">Votre avis : {myVote === "confirm" ? "confirmé" : "à discuter"}</span> : entry.submitted_by === user?.id ? <span className="community-own-note">Vous êtes l'auteur de cette fiche.</span> : <><button className="btn btn-outline btn-small" disabled={busy} onClick={() => void vote("contest")}>À discuter</button><button className="btn btn-primary btn-small" disabled={busy} onClick={() => void vote("confirm")}>{busy ? "Envoi…" : "Je confirme"}</button></>}
              </div>
            )}
            {notice && <p className={`notice ${isError ? "error" : ""}`} role={isError ? "alert" : "status"}>{notice}</p>}
          </section>
          <section className="entry-history">
            <div className="eyebrow">TRAÇABILITÉ</div><h2>Historique de validation</h2>
            {history.length ? <ol>{history.map((event) => <li key={event.id}><strong>{eventLabels[event.event_type] ?? event.event_type.replaceAll("_", " ")}</strong><time>{new Date(event.created_at).toLocaleString("fr-FR")}</time>{event.details && Object.keys(event.details).length > 0 && <p>{Object.entries(event.details).filter(([key]) => !["user_id","actor_id"].includes(key)).map(([key,value]) => key.replaceAll("_"," ")+": "+String(value)).join(" · ")}</p>}</li>)}</ol> : <p>Aucun événement de validation n'est encore enregistré.</p>}
          </section>
        </>}
      </section>
      <footer className="shell footer"><p>CongoLingua Community · Ensemble, valorisons nos langues.</p></footer>
    </main>
  );
}
