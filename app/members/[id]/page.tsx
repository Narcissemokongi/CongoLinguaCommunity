"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Profile = { id: string; username: string | null; display_name: string; bio: string | null; avatar_url: string | null; created_at: string };
type Contribution = { id: string; term: string; translation_fr: string | null; contribution_type: string; status: string; created_at: string; language_id: string };
type Language = { id: string; name_fr: string };

const statusLabels: Record<string, string> = {
  pending: "En attente",
  community_consensus: "Consensus communautaire",
  contested: "À discuter",
  rejected: "Rejetée",
  archived: "Archivée",
};

export default function MemberProfilePage() {
  const params = useParams<{ id: string }>();
  const memberId = params.id;
  const [supabase] = useState(() => createClient());
  const [profile, setProfile] = useState<Profile | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const [{ data: profileData, error: profileError }, { data: contributionData }, { data: languageData }] = await Promise.all([
        supabase.from("profiles").select("id, username, display_name, bio, avatar_url, created_at").eq("id", memberId).maybeSingle(),
        supabase.from("contributions").select("id, term, translation_fr, contribution_type, status, created_at, language_id").eq("submitted_by", memberId).order("created_at", { ascending: false }).limit(50),
        supabase.from("languages").select("id, name_fr"),
      ]);
      if (!active) return;
      if (profileError || !profileData) setNotFound(true);
      else setProfile(profileData as Profile);
      setContributions((contributionData ?? []) as Contribution[]);
      setLanguages((languageData ?? []) as Language[]);
      setLoading(false);
    }
    if (memberId) load();
    return () => { active = false; };
  }, [memberId, supabase]);

  return (
    <main>
      <header className="shell topbar">
        <BrandLogo priority />
        <nav className="navlinks"><Link href="/community">Communauté</Link><Link href="/dashboard">Mon espace</Link></nav>
      </header>
      <section className="shell section member-page">
        {loading ? <p role="status">Chargement du profil...</p> : notFound || !profile ? (
          <div className="community-empty"><h1>Profil introuvable</h1><p>Ce profil n’est pas disponible.</p><Link className="btn btn-primary" href="/community">Retour à la communauté</Link></div>
        ) : (
          <>
            <div className="member-hero">
              <div className="member-avatar" aria-hidden="true">
                {profile.avatar_url ? <img src={profile.avatar_url} alt="" /> : profile.display_name.trim().charAt(0).toLocaleUpperCase()}
              </div>
              <div className="member-identity">
                <span className="eyebrow">MEMBRE DE LA COMMUNAUTÉ</span>
                <h1>{profile.display_name}</h1>
                {profile.username && <p className="member-username">@{profile.username}</p>}
                {profile.bio && <p className="member-bio">{profile.bio}</p>}
                <p className="member-since">Membre depuis le {new Date(profile.created_at).toLocaleDateString("fr-FR")}</p>
              </div>
            </div>
            <div className="member-summary">
              <div><strong>{contributions.length}</strong><span>Contribution(s) récentes</span></div>
              <div><strong>{contributions.filter((item) => item.status === "community_consensus").length}</strong><span>Avec consensus communautaire</span></div>
            </div>
            <div className="community-results-head"><h2>Ses contributions</h2><span>50 plus récentes au maximum</span></div>
            {contributions.length === 0 ? (
              <div className="community-empty"><h3>Aucune contribution publiée</h3><p>Ce membre n’a pas encore partagé de contenu.</p></div>
            ) : (
              <div className="community-list">
                {contributions.map((item) => (
                  <article className="community-card" key={item.id}>
                    <div className="community-card-top">
                      <span className="community-tag">{languages.find((language) => language.id === item.language_id)?.name_fr ?? "Langue"}</span>
                      <span className={`status-pill status-${item.status}`}>{statusLabels[item.status] ?? item.status}</span>
                    </div>
                    <h3>{item.term}</h3>
                    {item.translation_fr && <p className="community-translation">{item.translation_fr}</p>}
                    <p className="community-date">Proposé le {new Date(item.created_at).toLocaleDateString("fr-FR")}</p>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </section>
      <footer className="shell footer"><p>CongoLingua Community · Ensemble, valorisons nos langues.</p></footer>
    </main>
  );
}
