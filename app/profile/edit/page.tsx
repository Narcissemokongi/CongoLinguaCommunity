"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import BrandLogo from "@/components/brand-logo";
import { createClient } from "@/lib/supabase/client";

export default function EditProfilePage() {
  const router = useRouter();
  const [supabase] = useState(() => createClient());
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const { data: authData } = await supabase.auth.getUser();
      if (!active) return;
      if (!authData.user) { router.replace("/login"); return; }
      setUser(authData.user);
      const { data, error } = await supabase.from("profiles").select("display_name, username, bio, avatar_url").eq("id", authData.user.id).maybeSingle();
      if (!active) return;
      if (error) { setMessage("Impossible de charger votre profil : " + error.message); setIsError(true); }
      setDisplayName(data?.display_name ?? authData.user.user_metadata?.display_name ?? "");
      setUsername(data?.username ?? "");
      setBio(data?.bio ?? "");
      setAvatarUrl(data?.avatar_url ?? "");
      setLoading(false);
    }
    load();
    return () => { active = false; };
  }, [router, supabase]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) return;
    setSaving(true); setMessage(""); setIsError(false);
    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername && !/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      setMessage("Le nom d’utilisateur doit contenir 3 à 30 caractères : lettres, chiffres ou underscore."); setIsError(true); setSaving(false); return;
    }
    const { error } = await supabase.from("profiles").update({
      display_name: displayName.trim(),
      username: cleanUsername || null,
      bio: bio.trim() || null,
      avatar_url: avatarUrl.trim() || null,
    }).eq("id", user.id);
    if (error) {
      setMessage(error.code === "23505" ? "Ce nom d’utilisateur est déjà utilisé." : "Enregistrement impossible : " + error.message);
      setIsError(true);
    } else {
      setMessage("Votre profil a été mis à jour.");
      setIsError(false);
    }
    setSaving(false);
  }

  return (
    <main className="form-wrap">
      <section className="form-card profile-edit-card">
        <BrandLogo priority />
        <span className="eyebrow">VOTRE IDENTITÉ</span>
        <h1>Modifier mon profil</h1>
        <p>Présentez-vous aux autres membres de CongoLingua Community.</p>
        {loading ? <p role="status">Chargement...</p> : (
          <form onSubmit={handleSubmit}>
            <div className="field"><label htmlFor="display-name">Nom affiché</label><input id="display-name" required maxLength={80} value={displayName} onChange={(event) => setDisplayName(event.target.value)} /></div>
            <div className="field"><label htmlFor="username">Nom d’utilisateur</label><input id="username" maxLength={30} value={username} onChange={(event) => setUsername(event.target.value)} placeholder="ex. narcisse_ia" /><small>3 à 30 caractères, lettres, chiffres et underscore.</small></div>
            <div className="field"><label htmlFor="bio">Présentation</label><textarea id="bio" rows={4} maxLength={500} value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Quelques mots sur vos langues et vos intérêts..." /></div>
            <div className="field"><label htmlFor="avatar-url">Adresse de votre photo (URL)</label><input id="avatar-url" type="url" value={avatarUrl} onChange={(event) => setAvatarUrl(event.target.value)} placeholder="https://..." /><small>L’ajout direct de photos sera intégré dans une prochaine étape.</small></div>
            {message && <div className={`notice${isError ? " error" : ""}`} role={isError ? "alert" : "status"}>{message}</div>}
            <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Enregistrement..." : "Enregistrer mon profil"}</button>
          </form>
        )}
        <div className="form-foot"><Link href="/dashboard">Retour à mon espace</Link></div>
      </section>
    </main>
  );
}
