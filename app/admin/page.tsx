"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Member = { user_id: string; email: string | null; display_name: string; role: "member" | "moderator" | "admin"; joined_at: string };
type Language = { id: string; code: string; name_fr: string; native_name: string; is_active: boolean };
type Region = { id: string; code: string; name_fr: string; region_type: string };

export default function AdminPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<Member[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [stats, setStats] = useState({ members: 0, contributions: 0, pending: 0, reports: 0 });
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setMessage(""); setError(false);
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { router.replace("/login"); return; }
    const { data: admin, error: adminError } = await supabase.rpc("current_user_is_admin");
    if (adminError || admin !== true) { setAllowed(false); setLoading(false); return; }
    setAllowed(true);

    const [memberResult, languageResult, regionResult, userCount, contributionCount, pendingCount, reportCount] = await Promise.all([
      supabase.rpc("admin_list_members"),
      supabase.from("languages").select("id, code, name_fr, native_name, is_active").order("name_fr"),
      supabase.from("regions").select("id, code, name_fr, region_type").order("name_fr"),
      supabase.from("profiles").select("*", {count:"exact",head:true}),
      supabase.from("contributions").select("*", {count:"exact",head:true}),
      supabase.from("contributions").select("*", {count:"exact",head:true}).in("status",["pending","contested"]),
      supabase.from("reports").select("*", {count:"exact",head:true}).in("status",["open","under_review"]),
    ]);
    if (memberResult.error) { setError(true); setMessage("Chargement des membres impossible : "+memberResult.error.message); }
    setMembers((memberResult.data ?? []) as Member[]);
    setLanguages((languageResult.data ?? []) as Language[]);
    setRegions((regionResult.data ?? []) as Region[]);
    setStats({members:userCount.count ?? 0,contributions:contributionCount.count ?? 0,pending:pendingCount.count ?? 0,reports:reportCount.count ?? 0});
    setLoading(false);
  },[router,supabase]);

  useEffect(()=>{ void load(); },[load]);

  async function changeRole(member: Member, role: Member["role"]) {
    if (role===member.role) return;
    if (!window.confirm("Modifier le rôle de "+member.display_name+" en « "+role+" » ?")) return;
    setBusy(member.user_id); setMessage(""); setError(false);
    const {error:changeError}=await supabase.rpc("admin_set_member_role",{p_user_id:member.user_id,p_role:role});
    if(changeError){setError(true);setMessage("Modification refusée : "+changeError.message);}
    else {setMessage("Rôle mis à jour."); await load();}
    setBusy("");
  }

  const shown=members.filter(m=>(m.display_name+" "+(m.email??"")).toLowerCase().includes(filter.toLowerCase()));
  if(loading) return <main className="shell section"><p role="status">Vérification des droits administrateur…</p></main>;

  return <main>
    <header className="shell topbar"><BrandLogo priority/><nav className="navlinks"><Link href="/">Accueil</Link><Link href="/dashboard">Mon espace</Link><Link href="/moderation">Modération</Link></nav></header>
    <section className="shell section admin-page">
      {!allowed ? <div className="moderation-denied"><span className="eyebrow">ACCÈS RESTREINT</span><h1>Administration</h1><p>Cette zone est réservée aux administrateurs de CongoLingua Community.</p><Link className="btn btn-primary" href="/dashboard">Retour à mon espace</Link></div> : <>
        <span className="eyebrow">PILOTAGE DE LA PLATEFORME</span><h1>Administration</h1>
        <p className="moderation-intro">Gérez les accès, surveillez l’activité et gardez une vue d’ensemble sur le patrimoine linguistique documenté.</p>
        <div className="moderation-stats admin-stats">
          <article><strong>{stats.members}</strong><span>Membres inscrits</span></article>
          <article><strong>{stats.contributions}</strong><span>Contributions</span></article>
          <article><strong>{stats.pending}</strong><span>À examiner</span></article>
          <article><strong>{stats.reports}</strong><span>Signalements ouverts</span></article>
        </div>
        {message&&<div className={`notice${error?" error":""}`} role={error?"alert":"status"}>{message}</div>}

        <div className="moderation-section-heading"><div><span className="eyebrow">ACCÈS ET RESPONSABILITÉS</span><h2>Gestion des membres</h2></div><span>{members.length} comptes chargés · maximum 500</span></div>
        <div className="admin-toolbar"><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Rechercher par nom ou e-mail" aria-label="Rechercher un membre"/><button className="btn btn-outline btn-small" onClick={()=>void load()}>Actualiser</button></div>
        <div className="admin-member-list">
          {shown.map(member=><article className="admin-member" key={member.user_id}>
            <div className="admin-member-info"><strong>{member.display_name}</strong><span>{member.email??"E-mail non disponible"}</span><small>Inscrit le {new Date(member.joined_at).toLocaleDateString("fr-FR")}</small></div>
            <div className="admin-role-control"><label htmlFor={`role-${member.user_id}`}>Rôle</label><select id={`role-${member.user_id}`} value={member.role} disabled={busy===member.user_id} onChange={e=>void changeRole(member,e.target.value as Member["role"])}><option value="member">Membre</option><option value="moderator">Modérateur</option><option value="admin">Administrateur</option></select></div>
          </article>)}
          {shown.length===0&&<div className="community-empty"><h3>Aucun membre trouvé</h3><p>Essayez un autre nom ou une autre adresse e-mail.</p></div>}
        </div>

        <div className="moderation-section-heading"><div><span className="eyebrow">RÉFÉRENTIEL LINGUISTIQUE</span><h2>Langues actives</h2></div><span>{languages.filter(l=>l.is_active).length} actives</span></div>
        <div className="admin-reference-grid">{languages.map(l=><article className="admin-reference" key={l.id}><strong>{l.name_fr}</strong><span>{l.native_name} · {l.code}</span><small>{l.is_active?"Active":"Désactivée"}</small></article>)}</div>

        <div className="moderation-section-heading"><div><span className="eyebrow">COUVERTURE GÉOGRAPHIQUE</span><h2>Régions enregistrées</h2></div><span>{regions.length} régions</span></div>
        <div className="admin-reference-grid">{regions.map(r=><article className="admin-reference" key={r.id}><strong>{r.name_fr}</strong><span>{r.code}</span><small>{r.region_type}</small></article>)}</div>
        <p className="admin-note">La gestion des comptes utilise des fonctions SQL protégées. Les clés secrètes Supabase ne sont jamais envoyées au navigateur. Les fonctions d’ajout/modification des langues, régions et suspension de comptes seront ajoutées dans une prochaine étape sécurisée.</p>
      </>}
    </section>
    <footer className="shell footer">CongoLingua Community · Administration sécurisée.</footer>
  </main>;
}
