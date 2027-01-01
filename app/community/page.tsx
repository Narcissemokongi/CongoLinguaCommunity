"use client";

import Link from "next/link";
import BrandLogo from "@/components/brand-logo";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Language = { id: string; name_fr: string; native_name: string };
type Region = { id: string; name_fr: string };
type Contribution = {
  id: string;
  language_id: string;
  region_id: string | null;
  submitted_by: string;
  contribution_type: "word" | "expression" | "sentence";
  term: string;
  definition: string | null;
  translation_fr: string | null;
  variant_name: string | null;
  example_sentence: string | null;
  example_translation_fr: string | null;
  notes: string | null;
  status: "pending" | "community_consensus" | "contested" | "rejected" | "archived";
  created_at: string;
};
type Vote = { contribution_id: string; vote_type: "confirm" | "contest" };
type PublicProfile = { id: string; display_name: string; username: string | null };

const typeLabels = { word: "Mot", expression: "Expression", sentence: "Phrase" };
const statusLabels = {
  pending: "En attente",
  community_consensus: "Consensus communautaire",
  contested: "À discuter",
  rejected: "Rejetée",
  archived: "Archivée",
};

export default function CommunityPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Contribution[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({});
  const [myVotes, setMyVotes] = useState<Record<string, Vote["vote_type"]>>({});
  const [languageFilter, setLanguageFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    // getSession lit la session locale : getUser() déclenchait un aller-retour réseau.
    const [{ data: sessionData }, { data: languageData }, { data: regionData }, { data: contributionData, error: contributionError }] =
      await Promise.all([
        supabase.auth.getSession(),
        supabase.from("languages").select("id, name_fr, native_name").eq("is_active", true).order("name_fr"),
        supabase.from("regions").select("id, name_fr").order("name_fr"),
        supabase.from("contributions")
          .select("id, language_id, region_id, submitted_by, contribution_type, term, definition, translation_fr, variant_name, example_sentence, example_translation_fr, notes, status, created_at")
          .in("status", ["pending", "community_consensus", "contested"])
          .order("created_at", { ascending: false })
          .limit(100),
      ]);

    const currentUser = sessionData.session?.user ?? null;
    setUser(currentUser);
    setLanguages(languageData ?? []);
    setRegions(regionData ?? []);

    if (contributionError) {
      setError(true);
      setMessage("Impossible de charger les contributions : " + contributionError.message);
      setItems([]);
      setProfiles({});
      setMyVotes({});
      setLoading(false);
      return;
    }

    const contributions = (contributionData ?? []) as Contribution[];
    setItems(contributions);

    const authorIds = Array.from(new Set(contributions.map((item) => item.submitted_by)));
    const contributionIds = contributions.map((item) => item.id);

    // Les profils et les votes utiles sont récupérés simultanément.
    const [profileResult, voteResult] = await Promise.all([
      authorIds.length
        ? supabase.from("profiles").select("id, display_name, username").in("id", authorIds)
        : Promise.resolve({ data: [] as PublicProfile[] }),
      currentUser && contributionIds.length
        ? supabase.from("votes").select("contribution_id, vote_type").eq("user_id", currentUser.id).in("contribution_id", contributionIds)
        : Promise.resolve({ data: [] as Vote[] }),
    ]);

    const profileMap: Record<string, PublicProfile> = {};
    (profileResult.data ?? []).forEach((profile: PublicProfile) => { profileMap[profile.id] = profile; });
    setProfiles(profileMap);

    const mappedVotes: Record<string, Vote["vote_type"]> = {};
    (voteResult.data ?? []).forEach((vote: Vote) => { mappedVotes[vote.contribution_id] = vote.vote_type; });
    setMyVotes(mappedVotes);

    setError(false);
    setMessage("");
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredItems = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    return items.filter((item) => {
      const matchesLanguage = languageFilter === "all" || item.language_id === languageFilter;
      const matchesStatus = statusFilter === "all" || (statusFilter === "active" ? item.status !== "rejected" && item.status !== "archived" : item.status === statusFilter);
      const language = languages.find((entry) => entry.id === item.language_id);
      const region = regions.find((entry) => entry.id === item.region_id);
      const haystack = [item.term, item.definition, item.translation_fr, item.variant_name, item.example_sentence, language?.name_fr, region?.name_fr].filter(Boolean).join(" ").toLocaleLowerCase();
      return matchesLanguage && matchesStatus && (!normalized || haystack.includes(normalized));
    });
  }, [items, languageFilter, statusFilter, search, languages, regions]);

  async function castVote(item: Contribution, voteType: Vote["vote_type"]) {
    if (!user) {
      router.push("/login");
      return;
    }
    if (item.submitted_by === user.id) {
      setError(true);
      setMessage("Vous ne pouvez pas voter sur votre propre contribution.");
      return;
    }
    if (myVotes[item.id]) {
      setError(true);
      setMessage("Vous avez déjà participé à l'évaluation de cette contribution.");
      return;
    }

    setBusyId(item.id);
    setMessage("");
    setError(false);

    const { error: voteError } = await supabase.from("votes").insert({
      contribution_id: item.id,
      user_id: user.id,
      vote_type: voteType,
    });

    if (voteError) {
      setError(true);
      setMessage(voteError.code === "23505"
        ? "Votre vote a déjà été enregistré."
        : "Le vote n'a pas pu être enregistré : " + voteError.message);
    } else {
      setMyVotes((previous) => ({ ...previous, [item.id]: voteType }));
      setMessage(voteType === "confirm"
        ? "Merci ! Votre confirmation a été enregistrée."
        : "Merci ! Votre signalement pour discussion a été enregistré.");
      await loadData();
    }
    setBusyId("");
  }

  async function proposeCorrection(item: Contribution) {
    if (!user) { router.push("/login"); return; }
    const fields = [
      ["definition", "Nouvelle définition", item.definition ?? ""],
      ["translation_fr", "Nouvelle traduction française", item.translation_fr ?? ""],
      ["variant_name", "Variante", item.variant_name ?? ""],
      ["example_sentence", "Nouvel exemple", item.example_sentence ?? ""],
      ["example_translation_fr", "Traduction de l’exemple", item.example_translation_fr ?? ""],
      ["notes", "Notes", item.notes ?? ""],
    ] as const;
    const correction: Record<string,string> = {};
    for (const [key,label,current] of fields) {
      const value=window.prompt(label+" (laisser vide pour ignorer)",current);
      if(value===null)return;
      if(value.trim())correction[key]=value.trim();
    }
    if(!Object.keys(correction).length){setError(true);setMessage("Renseignez au moins une correction.");return;}
    setBusyId(item.id);setError(false);setMessage("");
    const {error:proposalError}=await supabase.from("contribution_proposals").insert({contribution_id:item.id,proposed_by:user.id,proposal_type:"correction",correction_data:correction,details:"Proposition de correction communautaire"});
    if(proposalError){setError(true);setMessage("Proposition non envoyée : "+proposalError.message);}
    else setMessage("Votre proposition de correction a été envoyée aux modérateurs.");
    setBusyId("");
  }

  async function proposeDuplicate(item: Contribution) {
    if(!user){router.push("/login");return;}
    const candidates=items.filter(other=>other.id!==item.id&&other.language_id===item.language_id&&other.contribution_type===item.contribution_type&&other.status!=="archived");
    if(!candidates.length){setError(true);setMessage("Aucune autre contribution compatible à comparer.");return;}
    const choices=candidates.map((candidate,index)=>String(index+1)+". "+candidate.term+" — "+(candidate.translation_fr??"sans traduction")).join("\\n");
    const answer=window.prompt("Choisissez le numéro de la contribution identique :\\n"+choices);
    if(answer===null)return;
    const index=Number(answer)-1;
    if(!Number.isInteger(index)||index<0||index>=candidates.length){setError(true);setMessage("Numéro invalide.");return;}
    const target=candidates[index];
    const details=window.prompt("Pourquoi ces propositions semblent-elles être des doublons ? (facultatif)")??"";
    setBusyId(item.id);setError(false);setMessage("");
    const {error:proposalError}=await supabase.from("contribution_proposals").insert({contribution_id:item.id,proposed_by:user.id,proposal_type:"duplicate",duplicate_target_id:target.id,correction_data:{},details:details.trim()||null});
    if(proposalError){setError(true);setMessage("Signalement non envoyé : "+proposalError.message);}
    else setMessage("Le doublon potentiel a été transmis aux modérateurs.");
    setBusyId("");
  }
  const languageName = (id: string) => languages.find((language) => language.id === id)?.name_fr ?? "Langue";
  const regionName = (id: string | null) => id ? regions.find((region) => region.id === id)?.name_fr ?? "" : "";

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks">
          <Link href="/">Accueil</Link>
          {user ? <Link href="/dashboard">Mon espace</Link> : <Link href="/login">Connexion</Link>}
          <Link href="/contributions/new" className="btn btn-primary">Proposer un contenu</Link>
        </nav>
      </header>

      <section className="shell section community-page">
        <span className="eyebrow">LA FORCE DE LA COMMUNAUTÉ</span>
        <h1>Explorer et enrichir notre patrimoine</h1>
        <p className="community-intro">
          Consultez les propositions partagées par les membres. Votre connaissance
          aide à confirmer les usages, signaler les variantes et améliorer la qualité
          de notre collection linguistique.
        </p>

        <div className="community-toolbar">
          <div className="field community-search">
            <label htmlFor="community-search">Rechercher</label>
            <input id="community-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Un mot, une traduction, une région..." />
          </div>
          <div className="field">
            <label htmlFor="language-filter">Langue</label>
            <select id="language-filter" value={languageFilter} onChange={(event) => setLanguageFilter(event.target.value)}>
              <option value="all">Toutes les langues</option>
              {languages.map((language) => <option key={language.id} value={language.id}>{language.name_fr}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="status-filter">État</label>
            <select id="status-filter" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="active">À examiner et confirmées</option>
              <option value="all">Tous les états visibles</option>
              <option value="pending">En attente</option>
              <option value="community_consensus">Consensus communautaire</option>
              <option value="contested">À discuter</option>
            </select>
          </div>
        </div>

        {message && <div className={`notice${error ? " error" : ""}`} role={error ? "alert" : "status"}>{message}</div>}

        <div className="community-results-head">
          <h2>Contributions de la communauté</h2>
          <span>{loading ? "Chargement..." : `${filteredItems.length} résultat(s)`}</span>
        </div>

        {loading ? (
          <div className="community-empty">Chargement des contributions...</div>
        ) : filteredItems.length === 0 ? (
          <div className="community-empty">
            <h3>Aucune proposition trouvée</h3>
            <p>Essayez un autre mot-clé ou soyez le premier à partager une connaissance.</p>
            <Link href="/contributions/new" className="btn btn-primary">Ajouter une contribution</Link>
          </div>
        ) : (
          <div className="community-list">
            {filteredItems.map((item) => {
              const own = user?.id === item.submitted_by;
              const voted = myVotes[item.id];
              return (
                <article className="community-card" key={item.id}>
                  <div className="community-card-top">
                    <div className="community-tags">
                      <span className="community-tag">{languageName(item.language_id)}</span>
                      <span className="community-tag muted">{typeLabels[item.contribution_type]}</span>
                      {regionName(item.region_id) && <span className="community-tag muted">{regionName(item.region_id)}</span>}
                    </div>
                    <span className={`status-pill status-${item.status}`}>{statusLabels[item.status]}</span>
                  </div>

                  <h3><Link href={`/community/${item.id}`}>{item.term}</Link></h3>
                  {item.translation_fr && <p className="community-translation">{item.translation_fr}</p>}
                  {item.definition && <p className="community-definition">{item.definition}</p>}
                  {item.variant_name && <p className="community-detail"><strong>Variante :</strong> {item.variant_name}</p>}
                  {item.example_sentence && (
                    <div className="community-example">
                      <strong>Exemple</strong>
                      <p>{item.example_sentence}</p>
                      {item.example_translation_fr && <p className="community-example-translation">{item.example_translation_fr}</p>}
                    </div>
                  )}
                  {item.notes && <p className="community-detail"><strong>Contexte :</strong> {item.notes}</p>}

                  {user && !own && item.status !== "archived" && (
                    <div className="community-proposal-actions">
                      <button className="btn btn-outline btn-small" disabled={busyId===item.id} onClick={()=>void proposeCorrection(item)}>Proposer une correction</button>
                      <button className="btn btn-light btn-small" disabled={busyId===item.id} onClick={()=>void proposeDuplicate(item)}>Signaler un doublon</button>
                    </div>
                  )}
                  <div className="community-card-bottom">
                    <div className="community-author-date">
                      {profiles[item.submitted_by] ? (
                        <Link className="community-author-link" href={`/members/${item.submitted_by}`}>
                          Par {profiles[item.submitted_by].display_name}{profiles[item.submitted_by].username ? ` · @${profiles[item.submitted_by].username}` : ""}
                        </Link>
                      ) : <span className="community-date">Membre contributeur</span>}
                      <span className="community-date">Proposé le {new Date(item.created_at).toLocaleDateString("fr-FR")}</span>
                    </div>
                    {item.status !== "community_consensus" && (
                      <div className="community-vote-actions">
                        {own ? (
                          <span className="community-own-note">Votre proposition</span>
                        ) : voted ? (
                          <span className="community-own-note">Votre avis : {voted === "confirm" ? "confirmé" : "à discuter"}</span>
                        ) : (
                          <>
                            <button className="btn btn-outline btn-small" disabled={busyId === item.id} onClick={() => castVote(item, "contest")}>À discuter</button>
                            <button className="btn btn-primary btn-small" disabled={busyId === item.id} onClick={() => castVote(item, "confirm")}>{busyId === item.id ? "Envoi..." : "Je confirme"}</button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="community-footnote">Les confirmations expriment un accord communautaire, pas une certification scientifique.</p>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="shell footer">
        <p>CongoLingua Community · Ensemble, valorisons nos langues.</p>
      </footer>
    </main>
  );
}
