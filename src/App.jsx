import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, Vote, Users, Mail, LogOut, LayoutDashboard, Settings, CalendarDays, UserRound, LockKeyhole, Plus, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from './supabase';

const emptyElection = { title: '', description: '', starts_at: '', ends_at: '' };
const emptyPosition = { election_id: '', title: '', seats: 1 };
const emptyCandidate = { election_id: '', position_id: '', full_name: '', bio: '', photo_url: '' };

function toIso(value) {
  return value ? new Date(value).toISOString() : null;
}
function formatDate(value) {
  if (!value) return 'Non définie';
  return new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}

export default function App() {
  const [session, setSession] = useState(null);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [elections, setElections] = useState([]);
  const [positions, setPositions] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [activeTab, setActiveTab] = useState('elections');
  const [electionForm, setElectionForm] = useState(emptyElection);
  const [positionForm, setPositionForm] = useState(emptyPosition);
  const [candidateForm, setCandidateForm] = useState(emptyCandidate);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      setIsAdmin(false);
      setAdminError('');
      if (!session?.user || !supabase) return;
      setAdminLoading(true);
      const { data, error } = await supabase.rpc('is_arms_admin');
      if (!active) return;
      if (error) setAdminError("Impossible de vérifier les droits administrateur. Vérifiez la fonction is_arms_admin dans Supabase.");
      else setIsAdmin(data === true);
      setAdminLoading(false);
    }
    verifyAdmin();
    return () => { active = false; };
  }, [session]);

  async function loadAdminData() {
    if (!supabase) return;
    setDataLoading(true);
    setDataError('');
    const [e, p, c] = await Promise.all([
      supabase.from('elections').select('id,title,description,status,starts_at,ends_at,results_published,created_at').order('created_at', { ascending: false }),
      supabase.from('positions').select('id,election_id,title,seats,sort_order').order('sort_order', { ascending: true }),
      supabase.from('candidates').select('id,election_id,position_id,full_name,bio,photo_url,created_at').order('created_at', { ascending: false })
    ]);
    const firstError = e.error || p.error || c.error;
    if (firstError) setDataError(firstError.message);
    else {
      setElections(e.data || []);
      setPositions(p.data || []);
      setCandidates(c.data || []);
    }
    setDataLoading(false);
  }

  useEffect(() => {
    if (session && isAdmin) loadAdminData();
  }, [session, isAdmin]);

  async function signIn(event) {
    event.preventDefault();
    if (!supabase) { setNotice('La connexion à Supabase sera activée lors du déploiement.'); return; }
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
    setActionNotice('');
  }

  async function createElection(event) {
    event.preventDefault();
    setSaving(true); setActionNotice('');
    const { error } = await supabase.from('elections').insert({
      title: electionForm.title.trim(),
      description: electionForm.description.trim() || null,
      starts_at: toIso(electionForm.starts_at),
      ends_at: toIso(electionForm.ends_at),
      status: 'draft',
      created_by: session.user.id
    });
    if (error) setActionNotice('Erreur : ' + error.message);
    else { setElectionForm(emptyElection); setActionNotice('Élection créée en brouillon.'); await loadAdminData(); }
    setSaving(false);
  }

  async function createPosition(event) {
    event.preventDefault();
    setSaving(true); setActionNotice('');
    const { error } = await supabase.from('positions').insert({
      election_id: positionForm.election_id,
      title: positionForm.title.trim(),
      seats: Number(positionForm.seats),
      sort_order: positions.filter(p => p.election_id === positionForm.election_id).length
    });
    if (error) setActionNotice('Erreur : ' + error.message);
    else { setPositionForm(emptyPosition); setActionNotice('Poste ajouté à l’élection.'); await loadAdminData(); }
    setSaving(false);
  }

  async function createCandidate(event) {
    event.preventDefault();
    setSaving(true); setActionNotice('');
    const { error } = await supabase.from('candidates').insert({
      election_id: candidateForm.election_id,
      position_id: candidateForm.position_id,
      full_name: candidateForm.full_name.trim(),
      bio: candidateForm.bio.trim() || null,
      photo_url: candidateForm.photo_url.trim() || null
    });
    if (error) setActionNotice('Erreur : ' + error.message);
    else { setCandidateForm(emptyCandidate); setActionNotice('Candidat ajouté.'); await loadAdminData(); }
    setSaving(false);
  }

  async function changeElectionStatus(election, status) {
    setActionNotice('');
    const { error } = await supabase.from('elections').update({ status }).eq('id', election.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else { setActionNotice('Statut du scrutin mis à jour.'); await loadAdminData(); }
  }

  const filteredPositions = positions.filter(p => p.election_id === candidateForm.election_id);
  const selectedPosition = positions.find(p => p.id === candidateForm.position_id);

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
              {adminLoading ? <div className="info-box">Vérification des droits d'administration…</div> :
                isAdmin ? <div className="admin-status"><ShieldCheck size={17} /> Accès administrateur confirmé</div> :
                <div className="info-box">{adminError || "Votre compte est connecté, mais il ne dispose pas des droits administrateur. L'espace électeur sera disponible lorsqu'un scrutin sera ouvert."}</div>}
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
            <div><span className="card-kicker">ESPACE PRIVÉ</span><h2><LayoutDashboard size={25} /> Tableau de bord administrateur</h2><p>Gérez les élections, les postes et les candidatures de l'ARMS.</p></div>
            <div className="admin-actions"><span className="admin-status"><LockKeyhole size={16} /> Accès sécurisé</span><button className="icon-button" onClick={loadAdminData} title="Actualiser"><RefreshCw size={16} /></button></div>
          </div>

          <div className="admin-tabs" role="tablist" aria-label="Gestion">
            <button className={activeTab === 'elections' ? 'active' : ''} onClick={() => setActiveTab('elections')}><CalendarDays size={16} /> Élections ({elections.length})</button>
            <button className={activeTab === 'positions' ? 'active' : ''} onClick={() => setActiveTab('positions')}><Settings size={16} /> Postes ({positions.length})</button>
            <button className={activeTab === 'candidates' ? 'active' : ''} onClick={() => setActiveTab('candidates')}><UserRound size={16} /> Candidats ({candidates.length})</button>
          </div>

          {actionNotice && <div className={actionNotice.startsWith('Erreur') ? 'action-message error' : 'action-message'}><CheckCircle2 size={16} />{actionNotice}</div>}
          {dataError && <div className="action-message error"><AlertCircle size={16} />Erreur de chargement : {dataError}</div>}
          {dataLoading && <div className="info-box">Chargement des données…</div>}

          {activeTab === 'elections' && <div className="management-layout">
            <form className="management-form" onSubmit={createElection}>
              <h3><Plus size={18} /> Créer une élection</h3>
              <label htmlFor="e-title">Intitulé de l'élection *</label><input id="e-title" value={electionForm.title} onChange={e => setElectionForm({...electionForm,title:e.target.value})} placeholder="Ex. Élection du bureau exécutif" required />
              <label htmlFor="e-desc">Description</label><textarea id="e-desc" rows="3" value={electionForm.description} onChange={e => setElectionForm({...electionForm,description:e.target.value})} placeholder="Informations sur le scrutin" />
              <label htmlFor="e-start">Date et heure de début</label><input id="e-start" type="datetime-local" value={electionForm.starts_at} onChange={e => setElectionForm({...electionForm,starts_at:e.target.value})} />
              <label htmlFor="e-end">Date et heure de fin</label><input id="e-end" type="datetime-local" value={electionForm.ends_at} onChange={e => setElectionForm({...electionForm,ends_at:e.target.value})} />
              <button className="primary-button" disabled={saving}>{saving ? 'Enregistrement…' : 'Créer en brouillon'} <Plus size={16} /></button>
            </form>
            <div className="management-list">
              <h3>Élections enregistrées</h3>
              {!elections.length && <p className="empty-state">Aucune élection pour le moment. Créez votre premier scrutin.</p>}
              {elections.map(e => <article className="record-card" key={e.id}>
                <div className="record-top"><strong>{e.title}</strong><span className={'status-pill ' + e.status}>{e.status === 'open' ? 'Ouverte' : e.status === 'closed' ? 'Clôturée' : 'Brouillon'}</span></div>
                {e.description && <p>{e.description}</p>}
                <small>Début : {formatDate(e.starts_at)} · Fin : {formatDate(e.ends_at)}</small>
                <div className="record-actions">{e.status !== 'open' && <button onClick={() => changeElectionStatus(e,'open')}>Ouvrir</button>}{e.status !== 'closed' && <button className="secondary-action" onClick={() => changeElectionStatus(e,'closed')}>Clôturer</button>}{e.status === 'open' && <button className="secondary-action" onClick={() => changeElectionStatus(e,'draft')}>Remettre en brouillon</button>}</div>
              </article>)}
            </div>
          </div>}

          {activeTab === 'positions' && <div className="management-layout">
            <form className="management-form" onSubmit={createPosition}>
              <h3><Plus size={18} /> Ajouter un poste</h3>
              <label htmlFor="p-election">Élection concernée *</label><select id="p-election" value={positionForm.election_id} onChange={e => setPositionForm({...positionForm,election_id:e.target.value})} required><option value="">Choisir une élection</option>{elections.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select>
              <label htmlFor="p-title">Intitulé du poste *</label><input id="p-title" value={positionForm.title} onChange={e => setPositionForm({...positionForm,title:e.target.value})} placeholder="Ex. Président" required />
              <label htmlFor="p-seats">Nombre de sièges</label><input id="p-seats" type="number" min="1" max="20" value={positionForm.seats} onChange={e => setPositionForm({...positionForm,seats:e.target.value})} required />
              <button className="primary-button" disabled={saving || !elections.length}>{saving ? 'Enregistrement…' : 'Ajouter le poste'} <Plus size={16} /></button>
            </form>
            <div className="management-list"><h3>Postes enregistrés</h3>{!positions.length && <p className="empty-state">Aucun poste enregistré.</p>}
              {positions.map(p => <article className="record-card" key={p.id}><strong>{p.title}</strong><p>{elections.find(e => e.id === p.election_id)?.title || 'Élection'}</p><small>{p.seats} siège(s)</small></article>)}
            </div>
          </div>}

          {activeTab === 'candidates' && <div className="management-layout">
            <form className="management-form" onSubmit={createCandidate}>
              <h3><Plus size={18} /> Ajouter un candidat</h3>
              <label htmlFor="c-election">Élection concernée *</label><select id="c-election" value={candidateForm.election_id} onChange={e => setCandidateForm({...candidateForm,election_id:e.target.value,position_id:''})} required><option value="">Choisir une élection</option>{elections.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select>
              <label htmlFor="c-position">Poste visé *</label><select id="c-position" value={candidateForm.position_id} onChange={e => setCandidateForm({...candidateForm,position_id:e.target.value})} required disabled={!filteredPositions.length}><option value="">Choisir un poste</option>{filteredPositions.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
              <label htmlFor="c-name">Nom complet *</label><input id="c-name" value={candidateForm.full_name} onChange={e => setCandidateForm({...candidateForm,full_name:e.target.value})} placeholder="Prénom et nom" required />
              <label htmlFor="c-bio">Présentation</label><textarea id="c-bio" rows="3" value={candidateForm.bio} onChange={e => setCandidateForm({...candidateForm,bio:e.target.value})} placeholder="Courte biographie ou profession de foi" />
              <label htmlFor="c-photo">Lien de la photo (facultatif)</label><input id="c-photo" type="url" value={candidateForm.photo_url} onChange={e => setCandidateForm({...candidateForm,photo_url:e.target.value})} placeholder="https://..." />
              <button className="primary-button" disabled={saving || !filteredPositions.length}>{saving ? 'Enregistrement…' : 'Ajouter le candidat'} <Plus size={16} /></button>
            </form>
            <div className="management-list"><h3>Candidats enregistrés</h3>{!candidates.length && <p className="empty-state">Aucun candidat enregistré.</p>}
              {candidates.map(c => <article className="record-card" key={c.id}><div className="record-top"><strong>{c.full_name}</strong><span className="candidate-position">{positions.find(p => p.id === c.position_id)?.title || 'Poste'}</span></div>{c.bio && <p>{c.bio}</p>}<small>{elections.find(e => e.id === c.election_id)?.title || 'Élection'}</small></article>)}
            </div>
          </div>}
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
