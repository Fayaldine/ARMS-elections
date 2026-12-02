import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, Vote, Users, Mail, LogOut, LayoutDashboard, Settings, CalendarDays, UserRound, LockKeyhole } from 'lucide-react';
import { supabase, supabaseConfigured } from './supabase';

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      setIsAdmin(false);
      setAdminError('');
      if (!session?.user) return;
      setAdminLoading(true);
      const { data, error } = await supabase.rpc('is_arms_admin');
      if (!active) return;
      if (error) {
        setAdminError("Impossible de vérifier les droits administrateur. Vérifiez la fonction is_arms_admin dans Supabase.");
      } else {
        setIsAdmin(data === true);
      }
      setAdminLoading(false);
    }
    verifyAdmin();
    return () => { active = false; };
  }, [session]);

  async function signIn(event) {
    event.preventDefault();
    if (!supabase) {
      setNotice('La connexion à Supabase sera activée lors du déploiement.');
      return;
    }
    setBusy(true);
    setNotice('');
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin }
    });
    setNotice(error ? error.message : 'Un lien de connexion vient de vous être envoyé. Vérifiez votre boîte e-mail.');
    setBusy(false);
  }

  async function signOut() {
    if (supabase) await supabase.auth.signOut();
    setIsAdmin(false);
    setNotice('');
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Accueil ARMS">
          <span className="brand-mark">A</span>
          <span><strong>ARMS</strong><small>ÉLECTIONS EN LIGNE</small></span>
        </a>
        <span className="secure-label"><ShieldCheck size={16} /> Vote sécurisé</span>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">ASSOCIATION DES RESSORTISSANTS MIRONTSIENS AU SÉNÉGAL</span>
          <h1>Votre voix compte.<br /><em>Faites-la entendre.</em></h1>
          <p>Bienvenue sur la plateforme officielle de participation aux élections de l'ARMS. Connectez-vous avec votre adresse e-mail vérifiée pour accéder aux scrutins ouverts.</p>
          <div className="trust-row">
            <span><ShieldCheck size={17} /> Une participation par élection</span>
            <span><Vote size={17} /> Bulletin confidentiel</span>
          </div>
        </div>

        <section className="login-card" aria-labelledby="login-title">
          <div className="card-icon"><Vote size={24} /></div>
          {session ? (
            <>
              <span className="card-kicker">SESSION ACTIVE</span>
              <h2 id="login-title">Vous êtes connecté.</h2>
              <p className="muted">{session.user.email}</p>
              {adminLoading ? (
                <div className="info-box">Vérification des droits d'administration…</div>
              ) : isAdmin ? (
                <div className="admin-status"><ShieldCheck size={17} /> Accès administrateur confirmé</div>
              ) : (
                <div className="info-box">{adminError || "Votre compte est connecté, mais il ne dispose pas des droits administrateur. Vous pourrez accéder à l'espace électeur lorsque des élections seront publiées."}</div>
              )}
              <button className="primary-button" onClick={signOut}>Se déconnecter <LogOut size={17} /></button>
            </>
          ) : (
            <>
              <span className="card-kicker">ESPACE ÉLECTEUR / ADMINISTRATION</span>
              <h2 id="login-title">Se connecter</h2>
              <p className="muted">Saisissez votre adresse e-mail. Nous vous enverrons un lien de connexion sécurisé.</p>
              <form onSubmit={signIn}>
                <label htmlFor="email">Adresse e-mail</label>
                <div className="input-wrap"><Mail size={18} /><input id="email" type="email" placeholder="exemple@email.com" value={email} onChange={e => setEmail(e.target.value)} required /></div>
                <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Envoi en cours…' : 'Recevoir mon lien de connexion'} <ArrowRight size={17} /></button>
              </form>
              {notice && <p className="notice" role="status">{notice}</p>}
              <p className="fine-print"><ShieldCheck size={14} /> Votre adresse doit être vérifiée pour voter.</p>
            </>
          )}
        </section>
      </section>

      {session && isAdmin && (
        <section className="admin-panel">
          <div className="admin-heading">
            <div>
              <span className="card-kicker">ESPACE PRIVÉ</span>
              <h2><LayoutDashboard size={25} /> Tableau de bord administrateur</h2>
              <p>Bienvenue dans l'administration de la plateforme électorale ARMS.</p>
            </div>
            <span className="admin-status"><LockKeyhole size={16} /> Accès sécurisé</span>
          </div>
          <div className="admin-grid">
            <article className="admin-tile">
              <span className="admin-tile-icon"><CalendarDays size={21} /></span>
              <h3>Élections</h3>
              <p>Créer un scrutin, définir ses dates et gérer son état.</p>
              <span className="coming-soon">Configuration à construire</span>
            </article>
            <article className="admin-tile">
              <span className="admin-tile-icon"><Settings size={21} /></span>
              <h3>Postes à pourvoir</h3>
              <p>Définir les fonctions concernées par chaque élection.</p>
              <span className="coming-soon">Configuration à construire</span>
            </article>
            <article className="admin-tile">
              <span className="admin-tile-icon"><UserRound size={21} /></span>
              <h3>Candidats</h3>
              <p>Enregistrer les candidats et les associer aux postes.</p>
              <span className="coming-soon">Configuration à construire</span>
            </article>
          </div>
          <p className="admin-note">Cette première version vérifie réellement ton rôle d'administrateur dans Supabase. Les formulaires de gestion seront activés après validation de cette étape.</p>
        </section>
      )}

      <section className="feature-grid">
        <article><span className="feature-icon"><Users size={20} /></span><h3>Accessible aux membres</h3><p>Participez à distance depuis votre téléphone ou votre ordinateur.</p></article>
        <article><span className="feature-icon"><ShieldCheck size={20} /></span><h3>Participation contrôlée</h3><p>Un compte vérifié ne peut enregistrer qu'un seul vote par élection.</p></article>
        <article><span className="feature-icon"><Vote size={20} /></span><h3>Bulletin confidentiel</h3><p>Les données de participation sont séparées des bulletins de vote.</p></article>
      </section>

      <footer><span>© {new Date().getFullYear()} ARMS — Association des Ressortissants Mirontsiens au Sénégal</span><span>Plateforme électorale</span></footer>
    </main>
  );
}
