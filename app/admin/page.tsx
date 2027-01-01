"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

type Member = { user_id: string; email: string | null; display_name: string; role: "member" | "moderator" | "admin"; joined_at: string; is_suspended: boolean; banned_until: string | null };
type Audit = { event_type: string; actor_email: string | null; old_role: string | null; new_role: string | null; reason: string | null; created_at: string };
type QualityRow = { contribution_id: string; term: string; language_name: string; contribution_type: string; status: string; rights_status: string; submitted_at: string; author_name: string; missing_definition: boolean; missing_translation: boolean; missing_source: boolean; rights_not_authorized: boolean; possible_duplicates: number; quality_flags: string[] };
type Language = { id: string; code: string; name_fr: string; native_name: string; description?: string | null; is_active: boolean };
type Region = { id: string; code: string | null; name_fr: string; region_type: string; parent_region_id?: string | null };

export default function AdminPage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [allowed, setAllowed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [members, setMembers] = useState<Member[]>([]);
  const [languages, setLanguages] = useState<Language[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [stats, setStats] = useState({ members: 0, contributions: 0, pending: 0, reports: 0, suspended: 0 });
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [auditFor, setAuditFor] = useState("");
  const [auditRows, setAuditRows] = useState<Audit[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [qualityRows, setQualityRows] = useState<QualityRow[]>([]);
  const [qualityLoading, setQualityLoading] = useState(false);
  const [qualityFilter, setQualityFilter] = useState("all");

  const load = useCallback(async () => {
    setLoading(true); setMessage(""); setError(false);
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session?.user) { router.replace("/login"); return; }
    const { data: admin, error: adminError } = await supabase.rpc("current_user_is_admin");
    if (adminError || admin !== true) { setAllowed(false); setLoading(false); return; }
    setAllowed(true);
    const [memberResult, languageResult, regionResult, userCount, contributionCount, pendingCount, reportCount, qualityResult] = await Promise.all([
      supabase.rpc("admin_list_members_v2"),
      supabase.from("languages").select("id, code, name_fr, native_name, is_active").order("name_fr"),
      supabase.from("regions").select("id, code, name_fr, region_type").order("name_fr"),
      supabase.from("profiles").select("*", {count:"exact",head:true}),
      supabase.from("contributions").select("*", {count:"exact",head:true}),
      supabase.from("contributions").select("*", {count:"exact",head:true}).in("status",["pending","contested"]),
      supabase.from("reports").select("*", {count:"exact",head:true}).in("status",["open","under_review"]),
      supabase.rpc("admin_contribution_quality"),
    ]);
    if (memberResult.error) { setError(true); setMessage("Chargement des membres impossible : "+memberResult.error.message); }
    const rows=(memberResult.data ?? []) as Member[];
    setMembers(rows);
    setLanguages((languageResult.data ?? []) as Language[]);
    setRegions((regionResult.data ?? []) as Region[]);
    setStats({members:userCount.count ?? 0,contributions:contributionCount.count ?? 0,pending:pendingCount.count ?? 0,reports:reportCount.count ?? 0,suspended:rows.filter(m=>m.is_suspended).length});
    if(qualityResult.error){setError(true);setMessage("Analyse qualité indisponible : "+qualityResult.error.message);}
    setQualityRows((qualityResult.data??[]) as QualityRow[]);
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

  async function changeStatus(member: Member, action: "suspend"|"reactivate") {
    const reason=window.prompt(action==="suspend"?"Motif de la suspension (facultatif) :":"Motif de la réactivation (facultatif) :");
    if(reason===null) return;
    const verb=action==="suspend"?"suspendre":"réactiver";
    if(!window.confirm("Confirmer : "+verb+" le compte de "+member.display_name+" ?")) return;
    setBusy(member.user_id); setMessage(""); setError(false);
    const {data,error:callError}=await supabase.functions.invoke("admin-manage-member",{body:{user_id:member.user_id,action,reason}});
    if(callError || data?.error){setError(true);setMessage("Opération impossible : "+(data?.error||callError?.message||"Erreur inconnue"));}
    else {setMessage(action==="suspend"?"Compte suspendu.":"Compte réactivé."); await load();}
    setBusy("");
  }

  async function showAudit(member: Member) {
    if(auditFor===member.user_id){setAuditFor("");setAuditRows([]);return;}
    setAuditFor(member.user_id);setAuditLoading(true);setAuditRows([]);
    const {data,error:auditError}=await supabase.rpc("admin_get_member_audit",{p_user_id:member.user_id});
    if(auditError){setError(true);setMessage("Historique indisponible : "+auditError.message);}
    setAuditRows((data??[]) as Audit[]);
    setAuditLoading(false);
  }

  async function manageLanguage(l: Language) {
    const name = window.prompt("Nom français :", l.name_fr); if (name === null) return;
    const native = window.prompt("Nom natif :", l.native_name); if (native === null) return;
    const code = window.prompt("Code unique :", l.code); if (code === null) return;
    const active = window.confirm("Garder cette langue active ? (Annuler = désactiver)");
    setBusy(l.id);
    const { error: e } = await supabase.rpc("admin_save_language", { p_id:l.id, p_code:code, p_name_fr:name, p_native_name:native, p_description:l.description ?? null, p_is_active:active });
    setError(!!e); setMessage(e ? e.message : "Langue mise à jour."); await load(); setBusy("");
  }
  async function addLanguage() {
    const code=window.prompt("Code unique (ex. kikongo) :"); if(!code)return;
    const name=window.prompt("Nom français :"); if(!name)return;
    const native=window.prompt("Nom natif :"); if(!native)return;
    const {error:e}=await supabase.rpc("admin_save_language",{p_id:null,p_code:code,p_name_fr:name,p_native_name:native,p_description:null,p_is_active:true});
    setError(!!e);setMessage(e?e.message:"Langue ajoutée.");await load();
  }
  async function manageRegion(r?: Region) {
    const name=window.prompt("Nom de la région :",r?.name_fr??""); if(name===null||!name.trim())return;
    const code=window.prompt("Code (facultatif) :",r?.code??""); if(code===null)return;
    const type=window.prompt("Type : province, city, territory, community ou other",r?.region_type??"province"); if(type===null)return;
    if(!["province","city","territory","community","other"].includes(type)){setError(true);setMessage("Type de région invalide.");return;}
    const {error:e}=await supabase.rpc("admin_save_region",{p_id:r?.id??null,p_code:code||null,p_name_fr:name,p_region_type:type,p_parent_region_id:r?.parent_region_id??null});
    setError(!!e);setMessage(e?e.message:(r?"Région mise à jour.":"Région ajoutée."));await load();
  }

  const qualityCounts = {
    incomplete: qualityRows.filter(q=>q.missing_definition||q.missing_translation).length,
    missingSource: qualityRows.filter(q=>q.missing_source).length,
    rights: qualityRows.filter(q=>q.rights_not_authorized).length,
    duplicates: qualityRows.filter(q=>Number(q.possible_duplicates)>0).length,
  };
  const visibleQuality = qualityRows.filter(q => qualityFilter==="all" ||
    (qualityFilter==="incomplete"&&(q.missing_definition||q.missing_translation)) ||
    (qualityFilter==="source"&&q.missing_source) ||
    (qualityFilter==="rights"&&q.rights_not_authorized) ||
    (qualityFilter==="duplicates"&&Number(q.possible_duplicates)>0));
  const shown=members.filter(m=>(m.display_name+" "+(m.email??"")).toLowerCase().includes(filter.toLowerCase()));
  if(loading) return <main className="shell section"><p role="status">Vérification des droits administrateur…</p></main>;

  return <main>
    <header className="shell topbar"><BrandLogo priority/><nav className="navlinks"><Link href="/">Accueil</Link><Link href="/dashboard">Mon espace</Link><Link href="/moderation">Modération</Link></nav></header>
    <section className="shell section admin-page">
      {!allowed ? <div className="moderation-denied"><span className="eyebrow">ACCÈS RESTREINT</span><h1>Administration</h1><p>Cette zone est réservée aux administrateurs de CongoLingua Community.</p><Link className="btn btn-primary" href="/dashboard">Retour à mon espace</Link></div> : <>
        <span className="eyebrow">PILOTAGE DE LA PLATEFORME</span><h1>Administration</h1>
        <p className="moderation-intro">Gérez les accès, surveillez l’activité et gardez une vue d’ensemble sur le patrimoine linguistique documenté.</p>
        <div className="moderation-stats admin-stats">
          <article><strong>{stats.members}</strong><span>Membres inscrits</span></article><article><strong>{stats.contributions}</strong><span>Contributions</span></article><article><strong>{stats.pending}</strong><span>À examiner</span></article><article><strong>{stats.reports}</strong><span>Signalements ouverts</span></article><article><strong>{stats.suspended}</strong><span>Comptes suspendus</span></article>
        </div>
        {message&&<div className={`notice${error?" error":""}`} role={error?"alert":"status"}>{message}</div>}
        <div className="moderation-section-heading"><div><span className="eyebrow">ACCÈS ET RESPONSABILITÉS</span><h2>Gestion des membres</h2></div><span>{members.length} comptes chargés · maximum 500</span></div>
        <div className="admin-toolbar"><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Rechercher par nom ou e-mail" aria-label="Rechercher un membre"/><button className="btn btn-outline btn-small" onClick={()=>void load()}>Actualiser</button></div>
        <div className="admin-member-list">
          {shown.map(member=><article className="admin-member" key={member.user_id}>
            <div className="admin-member-info"><strong>{member.display_name}</strong><span>{member.email??"E-mail non disponible"}</span><small>Inscrit le {new Date(member.joined_at).toLocaleDateString("fr-FR")}</small><small>{member.is_suspended?"Compte suspendu":"Compte actif"}</small></div>
            <div className="admin-role-control"><label htmlFor={`role-${member.user_id}`}>Rôle</label><select id={`role-${member.user_id}`} value={member.role} disabled={busy===member.user_id||member.user_id===undefined} onChange={e=>void changeRole(member,e.target.value as Member["role"])}><option value="member">Membre</option><option value="moderator">Modérateur</option><option value="admin">Administrateur</option></select></div>
            <div className="admin-member-actions">
              {member.role!=="admin"&&<button className={`btn btn-small ${member.is_suspended?"btn-primary":"btn-outline"}`} disabled={busy===member.user_id} onClick={()=>void changeStatus(member,member.is_suspended?"reactivate":"suspend")}>{busy===member.user_id?"Patientez…":member.is_suspended?"Réactiver":"Suspendre"}</button>}
              <button className="btn btn-light btn-small" onClick={()=>void showAudit(member)}>Historique</button>
            </div>
            {auditFor===member.user_id&&<div className="admin-audit-panel"><strong>Historique des actions</strong>{auditLoading?<p>Chargement…</p>:auditRows.length===0?<p>Aucune action enregistrée.</p>:auditRows.map((a,i)=><div className="admin-audit-row" key={i}><span>{a.event_type==="role_changed"?"Changement de rôle":a.event_type==="suspended"?"Suspension":"Réactivation"}</span><small>{new Date(a.created_at).toLocaleString("fr-FR")} · {a.actor_email??"Administrateur"}</small>{a.old_role&&<small>{a.old_role} → {a.new_role}</small>}{a.reason&&<small>Motif : {a.reason}</small>}</div>)}</div>}
          </article>)}
          {shown.length===0&&<div className="community-empty"><h3>Aucun membre trouvé</h3><p>Essayez un autre nom ou une autre adresse e-mail.</p></div>}
        </div>
        <div className="moderation-section-heading"><div><span className="eyebrow">RÉFÉRENTIEL LINGUISTIQUE</span><h2>Langues</h2></div><span>{languages.filter(l=>l.is_active).length} actives</span></div><button className="btn btn-primary btn-small" type="button" onClick={()=>void addLanguage()}>Ajouter une langue</button>
        <div className="admin-reference-grid">{languages.map(l=><article className="admin-reference" key={l.id}><strong>{l.name_fr}</strong><span>{l.native_name} · {l.code}</span><small>{l.is_active?"Active":"Désactivée"}</small><button className="btn btn-outline btn-small" type="button" disabled={busy===l.id} onClick={()=>void manageLanguage(l)}>Modifier</button></article>)}</div>
        <div className="moderation-section-heading"><div><span className="eyebrow">COUVERTURE GÉOGRAPHIQUE</span><h2>Régions enregistrées</h2></div><span>{regions.length} régions</span></div><button className="btn btn-primary btn-small" type="button" onClick={()=>void manageRegion()}>Ajouter une région</button>
        <div className="admin-reference-grid">{regions.map(r=><article className="admin-reference" key={r.id}><strong>{r.name_fr}</strong><span>{r.code}</span><small>{r.region_type}</small><button className="btn btn-outline btn-small" type="button" onClick={()=>void manageRegion(r)}>Modifier</button></article>)}</div>
        <div className="moderation-section-heading"><div><span className="eyebrow">CONTRÔLE DU CORPUS</span><h2>Qualité des contributions</h2></div><span>{qualityRows.length} analysées · maximum 500</span></div>
        <p className="moderation-intro">Cette analyse signale les informations à compléter et les doublons possibles. Elle ne supprime ni ne rejette automatiquement aucune contribution.</p>
        <div className="moderation-stats admin-stats">
          <article><strong>{qualityCounts.incomplete}</strong><span>Définition ou traduction absente</span></article>
          <article><strong>{qualityCounts.missingSource}</strong><span>Source non renseignée</span></article>
          <article><strong>{qualityCounts.rights}</strong><span>Droits non autorisés</span></article>
          <article><strong>{qualityCounts.duplicates}</strong><span>Doublons potentiels</span></article>
        </div>
        <div className="admin-toolbar">
          <select aria-label="Filtrer les problèmes de qualité" value={qualityFilter} onChange={e=>setQualityFilter(e.target.value)}>
            <option value="all">Tous les résultats</option><option value="incomplete">Informations incomplètes</option><option value="source">Sources manquantes</option><option value="rights">Droits à vérifier</option><option value="duplicates">Doublons potentiels</option>
          </select>
          <button className="btn btn-outline btn-small" type="button" disabled={qualityLoading} onClick={async()=>{setQualityLoading(true);const {data,error:e}=await supabase.rpc("admin_contribution_quality");if(e){setError(true);setMessage(e.message);}else setQualityRows((data??[]) as QualityRow[]);setQualityLoading(false);}}>{qualityLoading?"Analyse…":"Relancer l’analyse"}</button>
        </div>
        <div className="admin-quality-list">
          {visibleQuality.map(q=><article className="admin-quality-card" key={q.contribution_id}>
            <div><strong>{q.term}</strong><span>{q.language_name} · {q.contribution_type} · par {q.author_name}</span><small>Statut : {q.status} · Droits : {q.rights_status}</small></div>
            <div className="admin-quality-flags">{q.quality_flags.length ? q.quality_flags.map(flag => <span key={flag}>{flag}</span>) : <span className="quality-ok">Aucun problème détecté dans les contrôles disponibles</span>}</div>
            {Number(q.possible_duplicates)>0&&<small>{q.possible_duplicates} doublon(s) potentiel(s) dans la même langue et le même type.</small>}
            <Link className="btn btn-outline btn-small" href={"/community"}>Examiner dans la communauté</Link>
          </article>)}
          {visibleQuality.length===0&&<div className="community-empty"><h3>Aucun résultat dans cette catégorie</h3><p>Essayez un autre filtre ou relancez l’analyse.</p></div>}
        </div>
        <p className="admin-note">Les suspensions sont appliquées par Supabase Auth côté serveur. Les décisions de rôle et de statut sont historisées. Un administrateur ne peut pas suspendre son propre compte ni suspendre un autre administrateur depuis cet écran.</p>
      </>}
    </section>
    <footer className="shell footer">CongoLingua Community · Administration sécurisée.</footer>
  </main>;
}
