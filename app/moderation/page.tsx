"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Report = {
  id: string;
  contribution_id: string;
  reporter_id: string;
  reason: string;
  details: string | null;
  status: "open" | "under_review" | "resolved" | "dismissed";
  created_at: string;
  resolved_at: string | null;
};
type Contribution = {
  id: string;
  term: string;
  translation_fr: string | null;
  definition: string | null;
  status: string;
  rights_status: string;
  language_id: string;
  submitted_by: string;
};
type Profile = { id: string; display_name: string };
type Proposal = { id: string; contribution_id: string; proposed_by: string; proposal_type: "correction" | "duplicate"; correction_data: Record<string,string>; duplicate_target_id: string | null; details: string | null; status: "pending" | "approved" | "rejected"; created_at: string };
type Language = { id: string; name_fr: string };
type ReviewItem = { id: string; term: string; translation_fr: string | null; definition: string | null; status: string; rights_status: string; language_id: string; submitted_by: string; created_at: string };

const reportLabels: Record<string, string> = {
  incorrect_information: "Information incorrecte",
  spam: "Spam",
  rights_concern: "Droits et autorisations",
  offensive_content: "Contenu offensant",
  duplicate: "Doublon",
  other: "Autre motif",
};
const reportStatusLabels: Record<string, string> = {
  open: "Ouvert",
  under_review: "En cours d'examen",
  resolved: "Résolu",
  dismissed: "Classé sans suite",
};
const contributionStatusLabels: Record<string, string> = {
  pending: "En attente",
  community_consensus: "Consensus communautaire",
  contested: "À discuter",
  rejected: "Rejetée",
  archived: "Archivée",
};
const rightsLabels: Record<string, string> = {
  pending: "À vérifier",
  authorized: "Autorisé",
  restricted: "Restreint",
  unknown: "Inconnu",
};

export default function ModerationPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<Report[]>([]);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [contributions, setContributions] = useState<Record<string, Contribution>>({});
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [languages, setLanguages] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("open");
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    const { data: auth } = await supabase.auth.getSession();
    const currentUser = auth.session?.user;
    if (!currentUser) {
      router.replace("/login");
      return;
    }
    setUser(currentUser);

    const { data: access, error: accessError } = await supabase.rpc("current_user_can_moderate");
    if (accessError || access !== true) {
      setAllowed(false);
      setLoading(false);
      return;
    }
    setAllowed(true);

    const [{ data: reportRows, error: reportError }, { data: languageRows }, { data: reviewRows, error: reviewError }, { data: proposalRows, error: proposalError }] = await Promise.all([
      supabase.from("reports").select("id, contribution_id, reporter_id, reason, details, status, created_at, resolved_at").order("created_at", { ascending: false }).limit(150),
      supabase.from("languages").select("id, name_fr"),
      supabase.from("contributions").select("id, term, translation_fr, definition, status, rights_status, language_id, submitted_by, created_at").in("status", ["pending", "contested"]).order("created_at", { ascending: true }).limit(100),
      supabase.from("contribution_proposals").select("id, contribution_id, proposed_by, proposal_type, correction_data, duplicate_target_id, details, status, created_at").eq("status", "pending").order("created_at", { ascending: true }).limit(150),
    ]);

    if (reportError || reviewError || proposalError) {
      setIsError(true);
      setMessage("Impossible de charger les files de modération : " + (reportError?.message ?? reviewError?.message ?? proposalError?.message));
      setLoading(false);
      return;
    }

    const rows = (reportRows ?? []) as Report[];
    const proposalList = (proposalRows ?? []) as Proposal[];
    setReports(rows);
    setReviewItems((reviewRows ?? []) as ReviewItem[]);
    setProposals(proposalList);
    const languageMap: Record<string, string> = {};
    (languageRows ?? []).forEach((row: Language) => { languageMap[row.id] = row.name_fr; });
    setLanguages(languageMap);

    const contributionIds = Array.from(new Set([...rows.map((row) => row.contribution_id), ...(reviewRows ?? []).map((row: ReviewItem) => row.id), ...proposalList.map((proposal) => proposal.contribution_id), ...proposalList.map((proposal) => proposal.duplicate_target_id).filter((id): id is string => Boolean(id))]));
    const reporterIds = Array.from(new Set([...rows.map((row) => row.reporter_id), ...(reviewRows ?? []).map((row: ReviewItem) => row.submitted_by), ...proposalList.map((proposal) => proposal.proposed_by)]));
    const [contributionDetails, profileDetails] = await Promise.all([
      contributionIds.length
        ? supabase.from("contributions").select("id, term, translation_fr, definition, status, rights_status, language_id, submitted_by").in("id", contributionIds)
        : Promise.resolve({ data: [] as Contribution[] }),
      reporterIds.length
        ? supabase.from("profiles").select("id, display_name").in("id", reporterIds)
        : Promise.resolve({ data: [] as Profile[] }),
    ]);
    const contributionMap: Record<string, Contribution> = {};
    (contributionDetails.data ?? []).forEach((item: Contribution) => { contributionMap[item.id] = item; });
    setContributions(contributionMap);
    const profileMap: Record<string, Profile> = {};
    (profileDetails.data ?? []).forEach((item: Profile) => { profileMap[item.id] = item; });
    setProfiles(profileMap);
    setLoading(false);
  }, [router, supabase]);

  useEffect(() => { loadQueue(); }, [loadQueue]);

  async function updateReport(report: Report, status: Report["status"]) {
    setBusyId(report.id); setMessage(""); setIsError(false);
    const { error } = await supabase.from("reports").update({
      status,
      resolved_at: status === "resolved" || status === "dismissed" ? new Date().toISOString() : null,
    }).eq("id", report.id);
    if (error) {
      setIsError(true); setMessage("Mise à jour refusée : " + error.message);
    } else {
      setMessage("Le signalement a été mis à jour.");
      await loadQueue();
    }
    setBusyId("");
  }

  async function reviewProposal(proposal: Proposal, decision: "approved" | "rejected") {
    const note = window.prompt(decision === "approved" ? "Note de validation (facultative) :" : "Motif du refus (facultatif) :");
    if (note === null) return;
    setBusyId(proposal.id); setMessage(""); setIsError(false);
    const { error } = await supabase.rpc("admin_review_contribution_proposal", { p_proposal_id: proposal.id, p_decision: decision, p_review_note: note.trim() || null });
    if (error) { setIsError(true); setMessage("Décision impossible : " + error.message); }
    else setMessage(decision === "approved" ? "Proposition acceptée et enregistrée." : "Proposition refusée et historisée.");
    await loadQueue();
    setBusyId("");
  }
  async function updateContribution(item: Contribution, values: { status?: string; rights_status?: string }) {
    setBusyId(item.id); setMessage(""); setIsError(false);
    const { error } = await supabase.from("contributions").update(values).eq("id", item.id);
    if (error) {
      setIsError(true); setMessage("Modification refusée : " + error.message);
    } else {
      setMessage("La contribution a été mise à jour.");
      await loadQueue();
    }
    setBusyId("");
  }

  const visibleReports = reports.filter((report) => filter === "all" || report.status === filter);
  const openCount = reports.filter((report) => report.status === "open" || report.status === "under_review").length;

  if (loading) return <main className="shell section"><p role="status">Vérification des droits et chargement de la modération...</p></main>;

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks">
          <Link href="/">Accueil</Link>
          <Link href="/dashboard">Mon espace</Link>
          <Link href="/community">Communauté</Link>
        </nav>
      </header>

      <section className="shell section moderation-page">
        {!allowed ? (
          <div className="moderation-denied">
            <span className="eyebrow">ACCÈS RESTREINT</span>
            <h1>Espace de modération</h1>
            <p>Cette zone est réservée aux modérateurs et administrateurs autorisés.</p>
            <Link className="btn btn-primary" href="/dashboard">Retour à mon espace</Link>
          </div>
        ) : (
          <>
            <span className="eyebrow">GOUVERNANCE COMMUNAUTAIRE</span>
            <h1>Espace de modération</h1>
            <p className="moderation-intro">Examinez les signalements, vérifiez les contenus et gérez séparément leur statut communautaire et leurs droits d’utilisation.</p>

            <div className="moderation-stats">
              <article><strong>{openCount}</strong><span>Signalements à traiter</span></article>
              <article><strong>{reports.length}</strong><span>Signalements chargés</span></article>
            </div>

            {message && <div className={`notice${isError ? " error" : ""}`} role={isError ? "alert" : "status"}>{message}</div>}

            <div className="moderation-section-heading"><div><span className="eyebrow">FILE PRIORITAIRE</span><h2>Contributions à examiner</h2></div><span>{reviewItems.length} élément(s)</span></div>
            {reviewItems.length === 0 ? (
              <div className="community-empty"><h3>Aucune contribution en attente</h3><p>Les contributions en attente ou contestées apparaîtront ici.</p></div>
            ) : (
              <div className="moderation-list">{reviewItems.map((item) => (
                <article className="moderation-card" key={item.id}>
                  <div className="moderation-card-head"><div><span className="moderation-reason">{languages[item.language_id] ?? "Langue"}</span><span className="community-date">Proposé le {new Date(item.created_at).toLocaleDateString("fr-FR")}</span></div><span className={`status-pill status-${item.status === "pending" ? "pending" : "contested"}`}>{contributionStatusLabels[item.status] ?? item.status}</span></div>
                  <div className="moderation-contribution"><h3>{item.term}</h3>{item.translation_fr && <p>{item.translation_fr}</p>}{item.definition && <p>{item.definition}</p>}
                    <div className="moderation-controls">
                      <label>État communautaire<select value={item.status} disabled={busyId === item.id} onChange={(event) => updateContribution(item as Contribution, { status: event.target.value })}>{Object.entries(contributionStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                      <label>Droits d’utilisation<select value={item.rights_status} disabled={busyId === item.id} onChange={(event) => updateContribution(item as Contribution, { rights_status: event.target.value })}>{Object.entries(rightsLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                    </div>
                    <Link className="community-author-link" href={`/members/${item.submitted_by}`}>Voir le profil du contributeur</Link>
                  </div>
                </article>
              ))}</div>
            )}

            <div className="moderation-section-heading"><div><span className="eyebrow">AMÉLIORATION COLLABORATIVE</span><h2>Corrections et doublons proposés</h2></div><span>{proposals.length} à examiner</span></div>
            {proposals.length === 0 ? <div className="community-empty"><h3>Aucune proposition d’amélioration</h3><p>Les corrections et doublons signalés par les membres apparaîtront ici.</p></div> : <div className="moderation-list">
              {proposals.map((proposal) => {
                const source = contributions[proposal.contribution_id];
                const target = proposal.duplicate_target_id ? contributions[proposal.duplicate_target_id] : null;
                const author = profiles[proposal.proposed_by]?.display_name ?? "Un membre";
                return <article className="moderation-card" key={proposal.id}>
                  <div className="moderation-card-head"><div><span className="moderation-reason">{proposal.proposal_type === "correction" ? "Correction proposée" : "Doublon potentiel signalé"}</span><span className="community-date">Par {author} · {new Date(proposal.created_at).toLocaleDateString("fr-FR")}</span></div><span className="status-pill status-pending">À examiner</span></div>
                  {source ? <div className="moderation-contribution"><h3>{source.term}</h3><p>{languages[source.language_id] ?? "Langue"} · {source.status}</p></div> : <p>Contribution d’origine indisponible.</p>}
                  {proposal.proposal_type === "correction" ? <div className="proposal-diff"><strong>Changements suggérés</strong>{Object.entries(proposal.correction_data ?? {}).map(([key, value]) => <p key={key}><b>{key} :</b> {value}</p>)}</div> : <div className="proposal-diff"><strong>Contribution proposée comme référence</strong><p>{target?.term ?? "Cible non chargée ou supprimée"}</p></div>}
                  {proposal.details && <p className="moderation-details">{proposal.details}</p>}
                  <div className="moderation-actions"><button className="btn btn-primary btn-small" disabled={busyId === proposal.id} onClick={() => void reviewProposal(proposal, "approved")}>Accepter</button><button className="btn btn-light btn-small" disabled={busyId === proposal.id} onClick={() => void reviewProposal(proposal, "rejected")}>Refuser</button></div>
                </article>;
              })}
            </div>}
            <div className="moderation-section-heading moderation-reports-heading"><div><span className="eyebrow">SUIVI DES ALERTES</span><h2>Signalements de la communauté</h2></div><span>{openCount} à traiter</span></div>

            <div className="moderation-filter">
              <label htmlFor="report-filter">Afficher</label>
              <select id="report-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
                <option value="open">Ouverts</option>
                <option value="under_review">En cours d'examen</option>
                <option value="resolved">Résolus</option>
                <option value="dismissed">Classés sans suite</option>
                <option value="all">Tous les signalements</option>
              </select>
              <button className="btn btn-outline btn-small" onClick={loadQueue}>Actualiser</button>
            </div>

            {visibleReports.length === 0 ? (
              <div className="community-empty"><h3>Aucun signalement dans cette catégorie</h3><p>Les nouveaux signalements apparaîtront ici.</p></div>
            ) : (
              <div className="moderation-list">
                {visibleReports.map((report) => {
                  const item = contributions[report.contribution_id];
                  return (
                    <article className="moderation-card" key={report.id}>
                      <div className="moderation-card-head">
                        <div><span className="moderation-reason">{reportLabels[report.reason] ?? report.reason}</span><span className="community-date">Signalé le {new Date(report.created_at).toLocaleDateString("fr-FR")} par {profiles[report.reporter_id]?.display_name ?? "un membre"}</span></div>
                        <span className={`status-pill status-${report.status === "open" ? "pending" : report.status === "under_review" ? "contested" : "community_consensus"}`}>{reportStatusLabels[report.status]}</span>
                      </div>
                      {report.details && <p className="moderation-details">{report.details}</p>}
                      {item ? (
                        <div className="moderation-contribution">
                          <span className="eyebrow">{languages[item.language_id] ?? "Langue"}</span>
                          <h3>{item.term}</h3>
                          {item.translation_fr && <p>{item.translation_fr}</p>}
                          {item.definition && <p>{item.definition}</p>}
                          <div className="moderation-controls">
                            <label>État de la contribution
                              <select value={item.status} disabled={busyId === item.id} onChange={(event) => updateContribution(item, { status: event.target.value })}>
                                {Object.entries(contributionStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                              </select>
                            </label>
                            <label>Droits d’utilisation
                              <select value={item.rights_status} disabled={busyId === item.id} onChange={(event) => updateContribution(item, { rights_status: event.target.value })}>
                                {Object.entries(rightsLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                              </select>
                            </label>
                          </div>
                          <Link className="community-author-link" href={`/members/${item.submitted_by}`}>Voir le profil du contributeur</Link>
                        </div>
                      ) : <p className="moderation-details">La contribution associée n’est plus accessible.</p>}
                      <div className="moderation-actions">
                        {report.status !== "under_review" && report.status !== "resolved" && report.status !== "dismissed" && <button className="btn btn-outline btn-small" disabled={busyId === report.id} onClick={() => updateReport(report, "under_review")}>Prendre en charge</button>}
                        {report.status !== "resolved" && <button className="btn btn-primary btn-small" disabled={busyId === report.id} onClick={() => updateReport(report, "resolved")}>Résoudre</button>}
                        {report.status !== "dismissed" && <button className="btn btn-light btn-small" disabled={busyId === report.id} onClick={() => updateReport(report, "dismissed")}>Classer sans suite</button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
      <footer className="shell footer"><p>CongoLingua Community · Modération responsable et transparente.</p></footer>
    </main>
  );
}
