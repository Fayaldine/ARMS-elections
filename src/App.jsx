import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, Vote, Users, Mail, LogOut, LayoutDashboard, Settings, CalendarDays, UserRound, LockKeyhole, Plus, RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from './supabase';

const emptyElection = { title: '', description: '', starts_at: '', ends_at: '' };
const emptyPosition = { election_id: '', title: '', seats: 1 };
const emptyCandidate = { election_id: '', position_id: '', full_name: '', bio: '', photo_url: '' };
function toLocalInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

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
  const [ballotRows, setBallotRows] = useState([]);
  const [participationRows, setParticipationRows] = useState([]);
  const [resultsError, setResultsError] = useState('');
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const [activeTab, setActiveTab] = useState('elections');
  const [electionForm, setElectionForm] = useState(emptyElection);
  const [positionForm, setPositionForm] = useState(emptyPosition);
  const [candidateForm, setCandidateForm] = useState(emptyCandidate);
  const [saving, setSaving] = useState(false);
  const [editingElectionId, setEditingElectionId] = useState('');
  const [editElectionForm, setEditElectionForm] = useState(emptyElection);
  const [editingPositionId, setEditingPositionId] = useState('');
  const [editPositionForm, setEditPositionForm] = useState({ title: '', seats: 1 });
  const [editingCandidateId, setEditingCandidateId] = useState('');
  const [editCandidateForm, setEditCandidateForm] = useState({ full_name: '', bio: '', photo_url: '' });
  const [voterElections, setVoterElections] = useState([]);
  const [voterPositions, setVoterPositions] = useState([]);
  const [voterCandidates, setVoterCandidates] = useState([]);
  const [selectedElectionId, setSelectedElectionId] = useState('');
  const [voteSelections, setVoteSelections] = useState({});
  const [voterLoading, setVoterLoading] = useState(false);
  const [voterError, setVoterError] = useState('');
  const [voteBusy, setVoteBusy] = useState(false);
  const [voteNotice, setVoteNotice] = useState('');
  const [locallyVoted, setLocallyVoted] = useState([]);
  const [publishedResults, setPublishedResults] = useState([]);
  const [publishedResultsLoading, setPublishedResultsLoading] = useState(false);
  const [publishedResultsError, setPublishedResultsError] = useState('');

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
    const [e, p, c, ballotRowsResult, participationRowsResult] = await Promise.all([
      supabase.from('elections').select('id,title,description,status,starts_at,ends_at,results_published,created_at').order('created_at', { ascending: false }),
      supabase.from('positions').select('id,election_id,title,seats,sort_order').order('sort_order', { ascending: true }),
      supabase.from('candidates').select('id,election_id,position_id,full_name,bio,photo_url,created_at').order('created_at', { ascending: false }),
      supabase.from('ballots').select('election_id,position_id,candidate_id,cast_at'),
      supabase.from('election_participation').select('election_id,user_id,voted_at')
    ]);
    const firstError = e.error || p.error || c.error;
    if (firstError) setDataError(firstError.message);
    else {
      setElections(e.data || []);
      setPositions(p.data || []);
      setCandidates(c.data || []);
    }
    if (ballotRowsResult.error || participationRowsResult.error) {
      setResultsError((ballotRowsResult.error || participationRowsResult.error).message);
      setBallotRows([]);
      setParticipationRows([]);
    } else {
      setResultsError('');
      setBallotRows(ballotRowsResult.data || []);
      setParticipationRows(participationRowsResult.data || []);
    }
    setDataLoading(false);
  }

  useEffect(() => {
    if (session && isAdmin) loadAdminData();
  }, [session, isAdmin]);

  async function loadVoterData() {
    if (!supabase) return;
    setVoterLoading(true);
    setVoterError('');
    const { data: openElections, error: electionError } = await supabase
      .from('elections')
      .select('id,title,description,status,starts_at,ends_at,results_published')
      .eq('status', 'open')
      .order('starts_at', { ascending: true });
    if (electionError) {
      setVoterError(electionError.message);
      setVoterLoading(false);
      return;
    }
    const { data: votedElectionIds, error: participationError } = await supabase.rpc('get_my_arms_voted_elections');
    if (participationError) {
      setVoterError('Impossible de vérifier votre participation : ' + participationError.message);
      setVoterLoading(false);
      return;
    }
    setLocallyVoted(Array.isArray(votedElectionIds) ? votedElectionIds : []);

    const now = Date.now();
    const available = (openElections || []).filter(e =>
      (!e.starts_at || new Date(e.starts_at).getTime() <= now) &&
      (!e.ends_at || new Date(e.ends_at).getTime() > now)
    );
    setVoterElections(available);
    if (!available.some(e => e.id === selectedElectionId)) {
      setSelectedElectionId(available[0]?.id || '');
      setVoteSelections({});
    }
    if (!available.length) {
      setVoterPositions([]);
      setVoterCandidates([]);
      setVoterLoading(false);
      return;
    }
    const ids = available.map(e => e.id);
    const [p, c] = await Promise.all([
      supabase.from('positions').select('id,election_id,title,seats,sort_order').in('election_id', ids).order('sort_order', { ascending: true }),
      supabase.from('candidates').select('id,election_id,position_id,full_name,bio,photo_url').in('election_id', ids).order('full_name', { ascending: true })
    ]);
    if (p.error || c.error) setVoterError((p.error || c.error).message);
    else {
      setVoterPositions(p.data || []);
      setVoterCandidates(c.data || []);
    }
    setVoterLoading(false);
  }

  useEffect(() => {
    if (session && !isAdmin && !adminLoading) loadVoterData();
  }, [session, isAdmin, adminLoading]);

  async function loadPublishedResults() {
    if (!supabase) return;
    setPublishedResultsLoading(true);
    setPublishedResultsError('');
    const { data, error } = await supabase.rpc('get_arms_published_results');
    if (error) {
      setPublishedResultsError(error.message);
      setPublishedResults([]);
    } else {
      setPublishedResults(Array.isArray(data) ? data : []);
    }
    setPublishedResultsLoading(false);
  }

  useEffect(() => {
    if (session && !isAdmin && !adminLoading) loadPublishedResults();
    else setPublishedResults([]);
  }, [session, isAdmin, adminLoading]);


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
    setLocallyVoted([]);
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
    const targetElection = elections.find(item => item.id === positionForm.election_id);
    const electionHasVotes = ballotRows.some(row => row.election_id === positionForm.election_id) ||
      participationRows.some(row => row.election_id === positionForm.election_id);
    if (!targetElection || targetElection.status === 'open' || electionHasVotes) {
      setActionNotice('Impossible d’ajouter un poste : le scrutin est ouvert ou des votes ont déjà été enregistrés.');
      return;
    }
    if (!positionForm.title.trim() || !Number.isInteger(Number(positionForm.seats)) || Number(positionForm.seats) < 1 || Number(positionForm.seats) > 20) {
      setActionNotice('Vérifiez l’intitulé du poste et le nombre de sièges (de 1 à 20).');
      return;
    }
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

  function startEditPosition(position) {
    setEditingPositionId(position.id);
    setEditPositionForm({ title: position.title || '', seats: position.seats || 1 });
    setActionNotice('');
  }

  async function savePositionEdits(event, position) {
    event.preventDefault();
    const hasVotes = ballotRows.some(row => row.election_id === position.election_id) ||
      participationRows.some(row => row.election_id === position.election_id);
    const election = elections.find(item => item.id === position.election_id);
    if (election?.status === 'open' || hasVotes) {
      setActionNotice('Modification impossible : le scrutin est ouvert ou des votes ont déjà été enregistrés.');
      return;
    }
    const seatsLocked = false;
    if (!editPositionForm.title.trim()) {
      setActionNotice('Erreur : l’intitulé du poste est obligatoire.');
      return;
    }
    const seats = Number(editPositionForm.seats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 20) {
      setActionNotice('Erreur : le nombre de sièges doit être compris entre 1 et 20.');
      return;
    }
    setSaving(true);
    setActionNotice('');
    const changes = { title: editPositionForm.title.trim() };
    if (!seatsLocked) changes.seats = seats;
    const { error } = await supabase.from('positions').update(changes).eq('id', position.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Poste mis à jour.');
      setEditingPositionId('');
      setEditPositionForm({ title: '', seats: 1 });
      await loadAdminData();
    }
    setSaving(false);
  }

  async function createCandidate(event) {
    event.preventDefault();
    const targetElection = elections.find(item => item.id === candidateForm.election_id);
    const electionHasVotes = ballotRows.some(row => row.election_id === candidateForm.election_id) ||
      participationRows.some(row => row.election_id === candidateForm.election_id);
    if (!targetElection || targetElection.status === 'open' || electionHasVotes) {
      setActionNotice('Impossible d’ajouter un candidat : le scrutin est ouvert ou des votes ont déjà été enregistrés.');
      return;
    }
    if (!candidateForm.full_name.trim() || !candidateForm.position_id) {
      setActionNotice('Le nom du candidat et le poste sont obligatoires.');
      return;
    }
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

  function startEditCandidate(candidate) {
    setEditingCandidateId(candidate.id);
    setEditCandidateForm({
      full_name: candidate.full_name || '',
      bio: candidate.bio || '',
      photo_url: candidate.photo_url || ''
    });
    setActionNotice('');
  }

  async function saveCandidateEdits(event, candidate) {
    event.preventDefault();
    const election = elections.find(item => item.id === candidate.election_id);
    const hasVotes = ballotRows.some(row => row.candidate_id === candidate.id);
    if (election?.status === 'open' || hasVotes) {
      setActionNotice('Erreur : ce candidat ne peut plus être modifié pendant un scrutin ouvert ou après enregistrement de votes.');
      return;
    }
    if (!editCandidateForm.full_name.trim()) {
      setActionNotice('Erreur : le nom complet du candidat est obligatoire.');
      return;
    }
    setSaving(true);
    setActionNotice('');
    const { error } = await supabase.from('candidates').update({
      full_name: editCandidateForm.full_name.trim(),
      bio: editCandidateForm.bio.trim() || null,
      photo_url: editCandidateForm.photo_url.trim() || null
    }).eq('id', candidate.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Candidat mis à jour.');
      setEditingCandidateId('');
      setEditCandidateForm({ full_name: '', bio: '', photo_url: '' });
      await loadAdminData();
    }
    setSaving(false);
  }

  async function deleteElection(election) {
    const hasPositions = positions.some(item => item.election_id === election.id);
    const hasCandidates = candidates.some(item => item.election_id === election.id);
    const hasVotes = ballotRows.some(row => row.election_id === election.id);
    const hasParticipation = participationRows.some(row => row.election_id === election.id);
    if (resultsError || dataLoading) {
      setActionNotice('Suppression impossible : vérifiez d’abord que les données des votes sont correctement chargées.');
      return;
    }
    if (election.status === 'open' || hasPositions || hasCandidates || hasVotes || hasParticipation) {
      setActionNotice('Suppression refusée : clôturez le scrutin et supprimez d’abord ses candidats et ses postes. Une élection ayant reçu des votes ne peut pas être supprimée.');
      return;
    }
    if (!window.confirm('Supprimer définitivement l’élection « ' + election.title + ' » ? Cette action est irréversible.')) return;
    setSaving(true);
    setActionNotice('');
    const { error } = await supabase.from('elections').delete().eq('id', election.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Élection supprimée.');
      if (editingElectionId === election.id) setEditingElectionId('');
      await loadAdminData();
    }
    setSaving(false);
  }

  async function deletePosition(position) {
    const election = elections.find(item => item.id === position.election_id);
    const hasCandidates = candidates.some(item => item.position_id === position.id);
    const hasVotes = ballotRows.some(row => row.position_id === position.id);
    const hasParticipation = participationRows.some(row => row.election_id === position.election_id);
    if (resultsError || dataLoading) {
      setActionNotice('Suppression impossible : vérifiez d’abord que les données des votes sont correctement chargées.');
      return;
    }
    if (election?.status === 'open' || hasCandidates || hasVotes || hasParticipation) {
      setActionNotice('Suppression refusée : clôturez le scrutin et retirez d’abord les candidats. Aucun poste lié à des votes ne peut être supprimé.');
      return;
    }
    if (!window.confirm('Supprimer définitivement le poste « ' + position.title + ' » ?')) return;
    setSaving(true);
    setActionNotice('');
    const { error } = await supabase.from('positions').delete().eq('id', position.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Poste supprimé.');
      if (editingPositionId === position.id) setEditingPositionId('');
      await loadAdminData();
    }
    setSaving(false);
  }

  async function deleteCandidate(candidate) {
    const election = elections.find(item => item.id === candidate.election_id);
    const hasVotes = ballotRows.some(row => row.candidate_id === candidate.id);
    const hasParticipation = participationRows.some(row => row.election_id === candidate.election_id);
    if (resultsError || dataLoading) {
      setActionNotice('Suppression impossible : vérifiez d’abord que les données des votes sont correctement chargées.');
      return;
    }
    if (election?.status === 'open' || hasVotes || hasParticipation) {
      setActionNotice('Suppression refusée : le scrutin est ouvert ou des votes ont déjà été enregistrés pour cette élection.');
      return;
    }
    const confirmed = window.confirm('Supprimer définitivement le candidat « ' + candidate.full_name + ' » ? Cette action est irréversible.');
    if (!confirmed) return;
    setSaving(true);
    setActionNotice('');
    const { error } = await supabase.from('candidates').delete().eq('id', candidate.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Candidat supprimé.');
      if (editingCandidateId === candidate.id) setEditingCandidateId('');
      await loadAdminData();
    }
    setSaving(false);
  }

  function exportResultsCsv() {
    if (resultsError) {
      setActionNotice('Export impossible : les résultats ne sont pas chargés correctement.');
      return;
    }
    const rows = [['Élection', 'Poste', 'Candidat', 'Voix', 'Pourcentage des votants', 'Total des sélections du poste', 'Nombre de votants']];
    elections.forEach(election => {
      const totalVoters = participationRows.filter(row => row.election_id === election.id).length;
      positions.filter(position => position.election_id === election.id).forEach(position => {
        const positionBallots = ballotRows.filter(row => row.position_id === position.id && row.election_id === election.id);
        const totalVotes = positionBallots.length;
        candidates.filter(candidate => candidate.position_id === position.id && candidate.election_id === election.id).forEach(candidate => {
          const votes = positionBallots.filter(ballot => ballot.candidate_id === candidate.id).length;
          const percentage = totalVoters ? ((votes / totalVoters) * 100).toFixed(1).replace('.', ',') : '0,0';
          rows.push([election.title, position.title, candidate.full_name, votes, percentage + '%', totalVotes, totalVoters]);
        });
      });
    });
    const csv = '\\uFEFF' + rows.map(row => row.map(value => '"' + String(value ?? '').replace(/"/g, '""') + '"').join(';')).join('\\r\\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'resultats-elections-arms.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setActionNotice('Export CSV des résultats téléchargé.');
  }

  async function toggleResultsPublication(election) {
    const nextValue = !election.results_published;
    if (nextValue && election.status !== 'closed') {
      setActionNotice('Les résultats ne peuvent être publiés qu’après la clôture du scrutin.');
      return;
    }
    const confirmed = window.confirm(nextValue
      ? 'Publier les résultats de cette élection ? Ils pourront être consultés par les personnes autorisées par la plateforme.'
      : 'Retirer la publication des résultats de cette élection ?');
    if (!confirmed) return;
    setActionNotice('');
    const { error } = await supabase.from('elections')
      .update({ results_published: nextValue })
      .eq('id', election.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice(nextValue ? 'Publication des résultats activée.' : 'Publication des résultats désactivée.');
      await loadAdminData();
    }
  }

  function startEditElection(election) {
    setEditingElectionId(election.id);
    setEditElectionForm({
      title: election.title || '',
      description: election.description || '',
      starts_at: toLocalInput(election.starts_at),
      ends_at: toLocalInput(election.ends_at)
    });
    setActionNotice('');
  }

  async function saveElectionEdits(event, election) {
    event.preventDefault();
    const hasVotes = ballotRows.some(row => row.election_id === election.id) ||
      participationRows.some(row => row.election_id === election.id);
    const datesLocked = election.status === 'open' || hasVotes;
    if (!editElectionForm.title.trim()) {
      setActionNotice('Erreur : le titre de l’élection est obligatoire.');
      return;
    }
    if (!datesLocked && editElectionForm.starts_at && editElectionForm.ends_at &&
        new Date(editElectionForm.ends_at) <= new Date(editElectionForm.starts_at)) {
      setActionNotice('Erreur : la date de fin doit être postérieure à la date de début.');
      return;
    }
    setSaving(true);
    setActionNotice('');
    const changes = {
      title: editElectionForm.title.trim(),
      description: editElectionForm.description.trim() || null
    };
    if (!datesLocked) {
      changes.starts_at = toIso(editElectionForm.starts_at);
      changes.ends_at = toIso(editElectionForm.ends_at);
    }
    const { error } = await supabase.from('elections').update(changes).eq('id', election.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else {
      setActionNotice('Informations de l’élection mises à jour.');
      setEditingElectionId('');
      setEditElectionForm(emptyElection);
      await loadAdminData();
    }
    setSaving(false);
  }

  async function changeElectionStatus(election, status) {
    setActionNotice('');
    if (status === 'open') {
      const electionPositions = positions.filter(position => position.election_id === election.id);
      if (!electionPositions.length) {
        setActionNotice('Impossible d’ouvrir ce scrutin : ajoutez au moins un poste.');
        return;
      }
      const positionsWithoutCandidates = electionPositions.filter(position =>
        !candidates.some(candidate => candidate.position_id === position.id && candidate.election_id === election.id)
      );
      if (positionsWithoutCandidates.length) {
        setActionNotice('Impossible d’ouvrir ce scrutin : chaque poste doit avoir au moins un candidat.');
        return;
      }
      if (election.starts_at && election.ends_at && new Date(election.ends_at) <= new Date(election.starts_at)) {
        setActionNotice('Impossible d’ouvrir ce scrutin : la date de fin doit être postérieure à la date de début.');
        return;
      }
    }
    if (status === 'open' && election.status === 'closed') {
      setActionNotice('Un scrutin clôturé ne peut pas être rouvert.');
      return;
    }
    const { error } = await supabase.from('elections').update({ status }).eq('id', election.id);
    if (error) setActionNotice('Erreur : ' + error.message);
    else { setActionNotice('Statut du scrutin mis à jour.'); await loadAdminData(); }
  }

  async function submitVote(event) {
    event.preventDefault();
    const election = voterElections.find(e => e.id === selectedElectionId);
    if (!election) return;
    const electionPositions = voterPositions.filter(p => p.election_id === election.id);
    if (!electionPositions.length || electionPositions.some(p => {
      const selected = voteSelections[p.id] || [];
      return selected.length < 1 || selected.length > Number(p.seats || 1);
    })) {
      setVoteNotice('Sélectionnez au moins un candidat pour chaque poste, sans dépasser le nombre de sièges indiqué.');
      return;
    }
    const selections = electionPositions.flatMap(p =>
      (voteSelections[p.id] || []).map(candidateId => ({
        position_id: p.id,
        candidate_id: candidateId
      }))
    );
    const confirmed = window.confirm('Confirmez-vous votre vote ? Après validation, vous ne pourrez plus voter une deuxième fois pour cette élection.');
    if (!confirmed) return;
    setVoteBusy(true);
    setVoteNotice('');
    const { data, error } = await supabase.rpc('submit_arms_vote', {
      p_election_id: election.id,
      p_selections: selections
    });
    if (error) {
      setVoteNotice(error.message || 'Le vote n’a pas pu être enregistré.');
    } else if (data?.success) {
      setVoteNotice(data.message || 'Votre vote a été enregistré.');
      setLocallyVoted(previous => previous.includes(election.id) ? previous : [...previous, election.id]);
      setVoteSelections({});
    } else {
      setVoteNotice('Le serveur n’a pas confirmé l’enregistrement du vote. Contactez le bureau de l’association avant de réessayer.');
    }
    setVoteBusy(false);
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
            <button className={activeTab === 'results' ? 'active' : ''} onClick={() => setActiveTab('results')}><Vote size={16} /> Résultats</button>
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
              {elections.map(e => {
                const hasVotes = ballotRows.some(row => row.election_id === e.id) ||
                  participationRows.some(row => row.election_id === e.id);
                const datesLocked = e.status === 'open' || hasVotes;
                const hasPositions = positions.some(item => item.election_id === e.id);
                const hasCandidates = candidates.some(item => item.election_id === e.id);
                const deleteLocked = e.status === 'open' || hasPositions || hasCandidates || hasVotes ||
                  participationRows.some(row => row.election_id === e.id) || !!resultsError || dataLoading;
                return <article className="record-card" key={e.id}>
                  <div className="record-top"><strong>{e.title}</strong><span className={'status-pill ' + e.status}>{e.status === 'open' ? 'Ouverte' : e.status === 'closed' ? 'Clôturée' : 'Brouillon'}</span></div>
                  {e.description && <p>{e.description}</p>}
                  <small>Début : {formatDate(e.starts_at)} · Fin : {formatDate(e.ends_at)}</small>
                  <div className="record-actions">
                    <button className="secondary-action" type="button" onClick={() => editingElectionId === e.id ? setEditingElectionId('') : startEditElection(e)}>{editingElectionId === e.id ? 'Annuler la modification' : 'Modifier'}</button>
                    <button className="secondary-action" type="button" disabled={deleteLocked || saving} onClick={() => deleteElection(e)}>Supprimer</button>
                    {e.status !== 'open' && <button onClick={() => changeElectionStatus(e,'open')}>Ouvrir</button>}
                    {e.status !== 'closed' && <button className="secondary-action" onClick={() => changeElectionStatus(e,'closed')}>Clôturer</button>}
                    {e.status === 'open' && <button className="secondary-action" onClick={() => changeElectionStatus(e,'draft')}>Remettre en brouillon</button>}
                  </div>
                  {deleteLocked && <p className="muted">Suppression possible uniquement pour une élection clôturée ou en brouillon, sans poste, candidat, vote ni participation.</p>}
                  {editingElectionId === e.id && <form className="management-form edit-election-form" onSubmit={event => saveElectionEdits(event, e)}>
                    <h3>Modifier l’élection</h3>
                    <label>Intitulé *</label>
                    <input value={editElectionForm.title} onChange={event => setEditElectionForm({...editElectionForm, title: event.target.value})} required />
                    <label>Description</label>
                    <textarea rows="3" value={editElectionForm.description} onChange={event => setEditElectionForm({...editElectionForm, description: event.target.value})} />
                    <label>Date et heure de début</label>
                    <input type="datetime-local" value={editElectionForm.starts_at} disabled={datesLocked} onChange={event => setEditElectionForm({...editElectionForm, starts_at: event.target.value})} />
                    <label>Date et heure de fin</label>
                    <input type="datetime-local" value={editElectionForm.ends_at} disabled={datesLocked} onChange={event => setEditElectionForm({...editElectionForm, ends_at: event.target.value})} />
                    {datesLocked && <p className="muted">Les dates sont verrouillées car le scrutin est ouvert ou des votes ont déjà été enregistrés. Vous pouvez toujours corriger le titre et la description.</p>}
                    <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
                  </form>}
                </article>;
              })}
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
              {positions.map(p => {
                const hasVotes = ballotRows.some(row => row.position_id === p.id);
                const election = elections.find(item => item.id === p.election_id);
                const seatsLocked = hasVotes || election?.status === 'open';
                const deleteLocked = seatsLocked || !!election && election.status === 'open' ||
                  candidates.some(item => item.position_id === p.id) ||
                  participationRows.some(row => row.election_id === p.election_id) ||
                  !!resultsError || dataLoading;
                return <article className="record-card" key={p.id}>
                  <strong>{p.title}</strong>
                  <p>{election?.title || 'Élection'}</p>
                  <small>{p.seats} siège(s)</small>
                  <div className="record-actions">
                    <button className="secondary-action" type="button" onClick={() => editingPositionId === p.id ? setEditingPositionId('') : startEditPosition(p)}>{editingPositionId === p.id ? 'Annuler' : 'Modifier'}</button>
                    <button className="secondary-action" type="button" disabled={deleteLocked || saving} onClick={() => deletePosition(p)}>Supprimer</button>
                  </div>
                  {deleteLocked && <p className="muted">Suppression possible uniquement si le scrutin est clôturé ou en brouillon, sans candidat, vote ni participation.</p>}
                  {editingPositionId === p.id && <form className="management-form edit-election-form" onSubmit={event => savePositionEdits(event, p)}>
                    <h3>Modifier le poste</h3>
                    <label>Intitulé du poste *</label>
                    <input value={editPositionForm.title} onChange={event => setEditPositionForm({...editPositionForm, title: event.target.value})} required />
                    <label>Nombre de sièges *</label>
                    <input type="number" min="1" max="20" value={editPositionForm.seats} disabled={seatsLocked} onChange={event => setEditPositionForm({...editPositionForm, seats: event.target.value})} required />
                    {seatsLocked && <p className="muted">Le nombre de sièges est verrouillé car le scrutin est ouvert ou des votes ont été enregistrés. L’intitulé reste modifiable.</p>}
                    <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
                  </form>}
                </article>;
              })}
            </div>
          </div>}


          {activeTab === 'results' && <div className="results-area">
            <div className="results-intro"><h3>Résultats des scrutins</h3><p>Consultation réservée à l’administrateur. Les bulletins sont comptabilisés sans afficher l’identité des votants.</p><button className="secondary-action" type="button" onClick={exportResultsCsv} disabled={dataLoading || !!resultsError || !elections.length}>Exporter les résultats (CSV)</button></div>
            {resultsError && <div className="action-message error"><AlertCircle size={16} />Impossible de charger les résultats : {resultsError}. Vérifiez les droits de lecture administrateur sur les tables ballots et election_participation.</div>}
            {!resultsError && elections.length === 0 && <div className="empty-state">Aucune élection enregistrée.</div>}
            {!resultsError && elections.map(election => {
              const electionPositions = positions.filter(p => p.election_id === election.id);
              const totalVoters = participationRows.filter(row => row.election_id === election.id).length;
              const electionBallots = ballotRows.filter(row => row.election_id === election.id);
              return <article className="results-election" key={election.id}>
                <div className="results-election-head"><div><strong>{election.title}</strong><small>{election.status === 'open' ? 'Scrutin ouvert' : election.status === 'closed' ? 'Scrutin clôturé' : 'Brouillon'}</small></div><span className="results-total">{totalVoters} votant(s)</span></div>
                {electionPositions.length === 0 && <p className="empty-state">Aucun poste configuré.</p>}
                {electionPositions.map(position => {
                  const positionBallots = electionBallots.filter(row => row.position_id === position.id);
                  const totalVotes = positionBallots.length;
                  const positionCandidates = candidates.filter(candidate => candidate.position_id === position.id && candidate.election_id === election.id);
                  return <div className="result-position" key={position.id}>
                    <div className="result-position-head"><strong>{position.title}</strong><span>{totalVotes} voix</span></div>
                    {positionCandidates.length === 0 && <p className="empty-state">Aucun candidat.</p>}
                    {positionCandidates.map(candidate => {
                      const votes = positionBallots.filter(row => row.candidate_id === candidate.id).length;
                      const percentage = totalVoters ? Math.round((votes / totalVoters) * 100) : 0;
                      return <div className="result-candidate" key={candidate.id}>
                        <div className="result-candidate-line"><span>{candidate.full_name}</span><strong>{votes} voix · {percentage}% des votants</strong></div>
                        <div className="result-track"><span style={{width: percentage + '%'}} /></div>
                      </div>;
                    })}
                  </div>;
                })}
                <div className="results-footnote">État de publication : <strong>{election.results_published ? 'publiés' : 'non publiés'}</strong> · Les résultats affichés ici sont réservés à l’administration.</div>
                <div className="record-actions">
                  <button onClick={() => toggleResultsPublication(election)}>{election.results_published ? 'Retirer la publication' : 'Publier les résultats'}</button>
                </div>
              </article>;
            })}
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
              {candidates.map(c => {
                const election = elections.find(e => e.id === c.election_id);
                const hasVotes = ballotRows.some(row => row.candidate_id === c.id);
                const editLocked = election?.status === 'open' || hasVotes;
                const deleteLocked = editLocked || !!resultsError || dataLoading ||
                  participationRows.some(row => row.election_id === c.election_id);
                return <article className="record-card" key={c.id}>
                  <div className="record-top"><strong>{c.full_name}</strong><span className="candidate-position">{positions.find(p => p.id === c.position_id)?.title || 'Poste'}</span></div>
                  {c.bio && <p>{c.bio}</p>}
                  <small>{election?.title || 'Élection'}</small>
                  <div className="record-actions">
                    <button className="secondary-action" type="button" disabled={editLocked} onClick={() => editingCandidateId === c.id ? setEditingCandidateId('') : startEditCandidate(c)}>{editingCandidateId === c.id ? 'Annuler' : 'Modifier'}</button>
                    <button className="secondary-action" type="button" disabled={deleteLocked || saving} onClick={() => deleteCandidate(c)}>Supprimer</button>
                  </div>
                  {editLocked && <p className="muted">Modification verrouillée pendant un scrutin ouvert ou après l’enregistrement d’un vote.</p>}
                  {deleteLocked && <p className="muted">Suppression verrouillée si le scrutin est ouvert, si des votes/participations existent ou si les résultats ne sont pas disponibles.</p>}
                  {editingCandidateId === c.id && <form className="management-form edit-election-form" onSubmit={event => saveCandidateEdits(event, c)}>
                    <h3>Modifier le candidat</h3>
                    <label>Nom complet *</label>
                    <input value={editCandidateForm.full_name} onChange={event => setEditCandidateForm({...editCandidateForm, full_name: event.target.value})} required />
                    <label>Présentation</label>
                    <textarea rows="3" value={editCandidateForm.bio} onChange={event => setEditCandidateForm({...editCandidateForm, bio: event.target.value})} />
                    <label>Lien de la photo</label>
                    <input type="url" value={editCandidateForm.photo_url} onChange={event => setEditCandidateForm({...editCandidateForm, photo_url: event.target.value})} placeholder="https://..." />
                    <button className="primary-button" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
                  </form>}
                </article>;
              })}
            </div>
          </div>}
        </section>
      )}


      {session && !isAdmin && !adminLoading && (
        <section className="voter-panel">
          <div className="voter-heading">
            <span className="card-kicker">ESPACE ÉLECTEUR</span>
            <h2><Vote size={24} /> Participer aux élections</h2>
            <p>Choisissez une élection ouverte, consultez les candidatures et exprimez votre voix.</p>
          </div>
          {voterLoading && <div className="info-box">Chargement des élections ouvertes…</div>}
          {voterError && <div className="action-message error"><AlertCircle size={16} />Impossible de charger les élections : {voterError}</div>}
          {!voterLoading && !voterError && voterElections.length === 0 && (
            <div className="empty-state">Aucune élection n’est ouverte actuellement. Revenez consulter cette page lorsque le bureau de l’ARMS aura lancé un scrutin.</div>
          )}
          {voterElections.length > 0 && (
            <>
              <label htmlFor="v-election">Élection ouverte</label>
              <select id="v-election" value={selectedElectionId} onChange={e => { setSelectedElectionId(e.target.value); setVoteSelections({}); setVoteNotice(''); }}>
                {voterElections.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}
              </select>
              {(() => {
                const election = voterElections.find(e => e.id === selectedElectionId);
                const electionPositions = voterPositions.filter(p => p.election_id === selectedElectionId);
                const alreadyVoted = locallyVoted.includes(selectedElectionId);
                if (!election) return null;
                if (alreadyVoted) return <div className="action-message"><CheckCircle2 size={17} />Votre participation à cette élection est déjà enregistrée. Vous ne pouvez pas voter une deuxième fois avec ce compte.</div>;
                return (
                  <form className="ballot-form" onSubmit={submitVote}>
                    {election.description && <p className="ballot-description">{election.description}</p>}
                    <div className="ballot-dates">Fin du scrutin : {formatDate(election.ends_at)}</div>
                    {!electionPositions.length && <div className="empty-state">Les postes de cette élection ne sont pas encore configurés.</div>}
                    {electionPositions.map(position => {
                      const options = voterCandidates.filter(c => c.position_id === position.id && c.election_id === selectedElectionId);
                      const selectedIds = voteSelections[position.id] || [];
                      const maxChoices = Number(position.seats || 1);
                      const limitReached = selectedIds.length >= maxChoices;
                      return (
                        <fieldset className="position-vote" key={position.id}>
                          <legend>{position.title}</legend>
                          <p className="position-hint">Choisissez de 1 à {maxChoices} candidat(s) pour {maxChoices} siège(s). Sélectionnés : {selectedIds.length}/{maxChoices}.</p>
                          {!options.length && <p className="empty-state">Aucun candidat n’est enregistré pour ce poste.</p>}
                          <div className="candidate-options">
                            {options.map(candidate => {
                              const checked = selectedIds.includes(candidate.id);
                              return (
                                <label className={'candidate-option ' + (checked ? 'selected' : '')} key={candidate.id}>
                                  <input
                                    type="checkbox"
                                    name={'position-' + position.id}
                                    value={candidate.id}
                                    checked={checked}
                                    disabled={!checked && limitReached}
                                    onChange={() => setVoteSelections(previous => {
                                      const current = previous[position.id] || [];
                                      const next = current.includes(candidate.id)
                                        ? current.filter(id => id !== candidate.id)
                                        : current.length < maxChoices ? [...current, candidate.id] : current;
                                      return {...previous, [position.id]: next};
                                    })}
                                  />
                                  {candidate.photo_url ? <img src={candidate.photo_url} alt="" /> : <span className="candidate-avatar"><UserRound size={22} /></span>}
                                  <span className="candidate-details"><strong>{candidate.full_name}</strong>{candidate.bio && <small>{candidate.bio}</small>}</span>
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                      );
                    })}
                    {voteNotice && <div className="action-message">{voteNotice}</div>}
                    <p className="vote-warning"><LockKeyhole size={15} /> Après confirmation, votre vote ne pourra pas être modifié et vous ne pourrez pas voter une deuxième fois pour cette élection.</p>
                    <button className="primary-button" type="submit" disabled={voteBusy || !electionPositions.length || electionPositions.some(p => !voterCandidates.some(c => c.position_id === p.id && c.election_id === selectedElectionId))}>{voteBusy ? 'Enregistrement du vote…' : 'Confirmer mon vote'} <ArrowRight size={17} /></button>
                  </form>
                );
              })()}
            </>
          )}
        </section>
      )}

      {session && !isAdmin && !adminLoading && (
        <section className="voter-panel published-results-panel">
          <div className="voter-heading">
            <span className="card-kicker">RÉSULTATS OFFICIELS</span>
            <h2><Vote size={24} /> Résultats publiés</h2>
            <p>Les résultats sont accessibles après la clôture du scrutin et leur publication par l’administrateur.</p>
          </div>
          <div className="record-actions">
            <button className="secondary-action" type="button" onClick={loadPublishedResults} disabled={publishedResultsLoading}>
              {publishedResultsLoading ? 'Actualisation…' : 'Actualiser les résultats'}
            </button>
          </div>
          {publishedResultsLoading && <div className="info-box">Chargement des résultats publiés…</div>}
          {publishedResultsError && <div className="action-message error"><AlertCircle size={16} />Impossible de charger les résultats publiés : {publishedResultsError}</div>}
          {!publishedResultsLoading && !publishedResultsError && publishedResults.length === 0 && (
            <div className="empty-state">Aucun résultat n’a encore été publié. Revenez consulter cette rubrique après la clôture d’une élection.</div>
          )}
          {!publishedResultsLoading && !publishedResultsError && publishedResults.map(election => (
            <article className="results-election" key={election.id}>
              <div className="results-election-head">
                <div><strong>{election.title}</strong><small>Scrutin clôturé · Résultats officiels</small></div>
                <span className="results-total">{election.total_voters || 0} votant(s)</span>
              </div>
              {election.description && <p>{election.description}</p>}
              {(election.positions || []).map(position => {
                const totalVotes = (position.candidates || []).reduce((sum, candidate) => sum + Number(candidate.votes || 0), 0);
                return (
                  <div className="result-position" key={position.id}>
                    <div className="result-position-head"><strong>{position.title}</strong><span>{totalVotes} voix</span></div>
                    {(position.candidates || []).map(candidate => {
                      const votes = Number(candidate.votes || 0);
                      const percentage = Number(election.total_voters || 0) ? Math.round((votes / Number(election.total_voters || 0)) * 100) : 0;
                      return (
                        <div className="result-candidate" key={candidate.id}>
                          <div className="result-candidate-line"><span>{candidate.full_name}</span><strong>{votes} voix · {percentage}%</strong></div>
                          <div className="result-track"><span style={{width: percentage + '%'}} /></div>
                        </div>
                      );
                    })}
                    {!(position.candidates || []).length && <p className="empty-state">Aucun candidat pour ce poste.</p>}
                  </div>
                );
              })}
            </article>
          ))}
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
