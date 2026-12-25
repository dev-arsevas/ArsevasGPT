// --- Menu latéral ---
const boutonMenu = document.querySelector('.menu');
const interfaceMenu = document.querySelector('.interface');
const boutonFermer = document.querySelector('.fermer');

boutonMenu?.addEventListener('click', () => {
  interfaceMenu?.classList.add('ouvert');
});

boutonFermer?.addEventListener('click', () => {
  interfaceMenu?.classList.remove('ouvert');
});

// --- Configuration Supabase ---
const SUPABASE_URL = "https://mgoeefppxlysaszswryd.supabase.co";
const SUPABASE_KEY = "sb_publishable_JKylOndtx03t57xnuq68Tg_qFfnd-4C";

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Identifiant unique de session conservé dans le navigateur
let sessionId = localStorage.getItem('arsevas_session');
if (!sessionId) {
  sessionId = `session_${Date.now()}`;
  localStorage.setItem('arsevas_session', sessionId);
}

const messagesAffiches = new Set();
const reponsesAffichees = new Set();

function activerVueChat() {
  document.getElementById('accueil')?.classList.add('cache');
  document.querySelector('.politique')?.classList.add('cache');

  const chat = document.getElementById('chat');
  if (chat) {
    chat.classList.add('actif');
  }
  document.querySelector('.barre-de-recherche')?.classList.add('en-bas');
}

function ajouterBulleUtilisateur(texte, avecReflexion = false) {
  const chat = document.getElementById('chat');
  if (!chat) return;

  activerVueChat();

  const bulleUser = document.createElement('div');
  bulleUser.classList.add('message-user');
  bulleUser.textContent = texte;
  chat.appendChild(bulleUser);

  document.getElementById('bulle-reflexion')?.remove();

  if (avecReflexion) {
    const bulleGrise = document.createElement('div');
    bulleGrise.id = 'bulle-reflexion';
    bulleGrise.classList.add('en-reflexion');
    bulleGrise.textContent = 'en cours de réflexion...';
    chat.appendChild(bulleGrise);
  }

  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
}

function afficherReponse(texte, idMessage = null) {
  if (!texte || String(texte).trim() === '') return;
  if (idMessage !== null && reponsesAffichees.has(idMessage)) return;
  if (idMessage !== null) reponsesAffichees.add(idMessage);

  document.getElementById('bulle-reflexion')?.remove();

  const chat = document.getElementById('chat');
  if (!chat) return;

  activerVueChat();

  const bulleReponse = document.createElement('div');
  bulleReponse.classList.add('message-reponse');
  bulleReponse.textContent = texte;
  chat.appendChild(bulleReponse);

  window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
}

// --- Charger l'historique de la session au démarrage ---
async function chargerHistorique() {
  const { data, error } = await supabaseClient
    .from('messages')
    .select('id, session_id, message, reponse, statut, created_at')
    .eq('session_id', sessionId)
    .order('id', { ascending: true });

  if (error) {
    console.error("Erreur chargement historique :", error);
    return;
  }

  if (!data || data.length === 0) return;

  activerVueChat();

  for (const ligne of data) {
    if (!messagesAffiches.has(ligne.id) && ligne.message) {
      messagesAffiches.add(ligne.id);
      const attendReponse = !ligne.reponse || String(ligne.reponse).trim() === '';
      ajouterBulleUtilisateur(ligne.message, attendReponse);
    }

    if (ligne.reponse && String(ligne.reponse).trim() !== '') {
      afficherReponse(ligne.reponse, ligne.id);
    }
  }
}

// --- Envoi du message vers Supabase ---
async function envoyerMessageSupabase(texte) {
  const { data, error } = await supabaseClient
    .from('messages')
    .insert([
      {
        session_id: sessionId,
        message: texte,
        statut: 'en_attente'
      }
    ])
    .select('id');

  if (error) {
    console.error("Erreur envoi message :", error);
    alert(`Erreur Supabase : ${error.message}`);
    return;
  }

  if (data && data[0]?.id) {
    messagesAffiches.add(data[0].id);
  }
}

// --- Envoi depuis l'interface ---
function envoyer() {
  const input = document.querySelector('.barre');
  if (!input) return;

  const texte = input.value.trim();
  if (texte === '') return;

  ajouterBulleUtilisateur(texte, true);
  envoyerMessageSupabase(texte);

  input.value = '';
}

document.querySelector('.barre')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    envoyer();
  }
});

// --- Écoute temps réel Supabase (INSERT et UPDATE) ---
supabaseClient
  .channel(`public:messages:${sessionId}`)
  .on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'messages'
    },
    (payload) => {
      const msg = payload.new;
      if (!msg || msg.session_id !== sessionId) return;

      if (!messagesAffiches.has(msg.id) && msg.message) {
        messagesAffiches.add(msg.id);
        const attendReponse = !msg.reponse || String(msg.reponse).trim() === '';
        ajouterBulleUtilisateur(msg.message, attendReponse);
      }

      if (msg.reponse && String(msg.reponse).trim() !== '') {
        afficherReponse(msg.reponse, msg.id);
      }
    }
  )
  .subscribe((status, err) => {
    console.log("Realtime status :", status);
    if (err) console.error("Realtime error :", err);
  });

chargerHistorique();

// --- Vérification de secours tant qu'une réponse est attendue ---
setInterval(async () => {
  if (!document.getElementById('bulle-reflexion')) return;

  const { data, error } = await supabaseClient
    .from('messages')
    .select('id, message, reponse')
    .eq('session_id', sessionId)
    .order('id', { ascending: true });
console.log("Poll session:", sessionId, "lignes:", data);
  if (error || !data) return;

  for (const ligne of data) {
    if (!messagesAffiches.has(ligne.id) && ligne.message) {
      messagesAffiches.add(ligne.id);
      ajouterBulleUtilisateur(ligne.message, !ligne.reponse);
    }
    if (ligne.reponse && String(ligne.reponse).trim() !== '') {
      afficherReponse(ligne.reponse, ligne.id);
    }
  }
}, 3000);