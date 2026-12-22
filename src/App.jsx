import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

/* ============================================================
   CONFIG SUPABASE
   Renseigne ces 2 variables dans Vercel (Settings → Environment Variables) :
     REACT_APP_SUPABASE_URL
     REACT_APP_SUPABASE_ANON_KEY
   (les mêmes que ton projet Noisy en Fête)
============================================================ */
// Marqueur de version — affiché en bas de la boutique.
// Sert à vérifier d'un coup d'œil quelle version est réellement déployée.
const VERSION = '2026-12-22a · poids sur la note, email modifiable';

const SB_URL = process.env.REACT_APP_SUPABASE_URL;
const SB_KEY = process.env.REACT_APP_SUPABASE_ANON_KEY;
const supabase = SB_URL && SB_KEY ? createClient(SB_URL, SB_KEY) : null;

/* ============================================================
   MODES DE VENTE
============================================================ */
const MODES = {
  // prixUnite : pour les libellés de champs (« Prix Patrice (€/kg) »)
  // suffixe   : à coller après un montant déjà formaté par eur() → « 13,99 €/kg »
  piece_fixe:  { label: 'À la pièce',         court: 'pièce', prixUnite: '€/pièce', suffixe: '/pièce', pese: false, decimal: false },
  kg:          { label: 'Au kilo',            court: 'kg',    prixUnite: '€/kg',    suffixe: '/kg',    pese: true,  decimal: true  },
  piece_pesee: { label: 'À la pièce (pesé)',  court: 'pièce', prixUnite: '€/kg',    suffixe: '/kg',    pese: true,  decimal: false },
};
const CATEGORIES = ['Bœuf', 'Poulet', 'Porc', 'Viande', 'Charcuterie', 'Crèmerie', 'Épicerie', 'Autre'];
// « Viande » reste pour tout ce qui n'entre pas dans les trois premières
// (veau, canard, agneau…) — d'où un libellé différent à l'affichage.
// Libellés d'affichage : la valeur stockée en base ne change pas,
// seul le mot vu par le client est adapté.
const LIBELLES_CAT = { Viande: 'Autres viandes', Autre: 'Divers' };
const libelleCat = (c) => LIBELLES_CAT[c] || c;
// Une icône par catégorie : on repère la bonne pastille à la forme
// avant même d'avoir lu le mot.
const ICONES_CAT = {
  'Bœuf': '🐄', 'Poulet': '🐔', 'Porc': '🐖', 'Viande': '🥩',
  'Charcuterie': '🌭', 'Crèmerie': '🧀', 'Épicerie': '🫒', 'Autre': '🧺',
};
const iconeCat = (c) => ICONES_CAT[c] || '';

/* Vignette de remplacement pour un produit sans photo.
   Pas de photo piochée sur internet : sur ce catalogue, « merlan de
   bœuf » ramènerait un poisson et « araignée de bœuf » un insecte.
   On dessine donc une tuile, teintée selon la catégorie. */
const TEINTES_CAT = {
  'Bœuf':        ['#8A2E2E', '#C25A4A'],
  'Poulet':      ['#C98A2B', '#E8BB68'],
  'Porc':        ['#B85C6B', '#E0A0A8'],
  'Viande':      ['#7A3A2E', '#B8705A'],
  'Charcuterie': ['#7B2D3C', '#B85C6B'],
  'Crèmerie':    ['#C9A227', '#EBD68A'],
  'Épicerie':    ['#4E6B34', '#9BB06A'],
  'Autre':       ['#6B5B4E', '#A89685'],
};
function teintesDe(p) {
  return TEINTES_CAT[catDe(p)] || TEINTES_CAT.Autre;
}
// un produit ajouté depuis moins de 5 jours porte le badge « Nouveau »
function estNouveau(p) {
  if (!p || !p.created_at) return false;
  const t = new Date(p.created_at).getTime();
  if (isNaN(t)) return false;
  return (Date.now() - t) < 5 * 86400000;
}
// Filet de sécurité : un produit rangé dans une catégorie inconnue
// (ancienne valeur, faute de frappe) reste visible dans « Autre »
// au lieu de disparaître silencieusement de la boutique.
const catDe = (p) => (CATEGORIES.includes(p.categorie) ? p.categorie : 'Autre');
// Emojis proposés dans l'admin, classés par famille.
// Tu peux aussi coller n'importe quel autre emoji dans le champ libre.
const EMOJIS = [
  { groupe: 'Viande & volaille', liste: ['🥩', '🍖', '🍗', '🥩', '🐄', '🐖', '🐑', '🐓', '🐔', '🦆', '🦃', '🐇'] },
  { groupe: 'Charcuterie',       liste: ['🥓', '🌭', '🥪', '🍕', '🧆', '🫓'] },
  { groupe: 'Poisson & mer',     liste: ['🐟', '🐠', '🍣', '🍤', '🦐', '🦀', '🦞', '🦑', '🐙', '🐚'] },
  { groupe: 'Crèmerie & œufs',   liste: ['🧀', '🥚', '🍳', '🥛', '🧈', '🍮'] },
  { groupe: 'Épicerie',          liste: ['🫒', '🧴', '🫗', '🍯', '🧂', '🌶️', '🥫', '🫙', '🍝', '🍚', '🥖', '🥐', '🍞', '🥜'] },
  { groupe: 'Fruits & légumes',  liste: ['🍅', '🥔', '🧅', '🧄', '🥕', '🥬', '🫑', '🍋', '🍎', '🍇', '🍓', '🍄'] },
  { groupe: 'Boissons',          liste: ['🍷', '🍺', '🥂', '🍾', '🧃', '☕'] },
  { groupe: 'Divers',            liste: ['🧺', '🛒', '📦', '🎁', '🏷️', '⭐', '🔥', '💰', '🥘', '🍽️', '❄️', '🧊'] },
];
const TOUS_EMOJIS = EMOJIS.flatMap((g) => g.liste);

/* ============================================================
   HELPERS
============================================================ */
// Convertit une saisie en nombre. Accepte la virgule française, les espaces
// et un éventuel € ou kg collé — parseFloat('12,94') renvoyait 12 et perdait
// les centimes sans le moindre message.
function nombre(v) {
  if (v === null || v === undefined) return NaN;
  const s = String(v)
    .replace(/[\s\u00A0\u202F]/g, '')
    .replace(/[€]/g, '')
    .replace(/kg$/i, '')
    .replace(',', '.');
  if (s === '' || s === '.' || s === '-') return NaN;
  return parseFloat(s);
}
// arrondi monétaire au centime
const cts = (n) => Math.round((Number(n) || 0) * 100) / 100;

const eur = (n) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(n) || 0);
const num = (n) => (Number(n) || 0).toLocaleString('fr-FR', { maximumFractionDigits: 3 });

function poidsEstime(mode, quantite, poidsMoyen) {
  if (mode === 'kg') return Number(quantite) || 0;
  if (mode === 'piece_pesee') return (Number(quantite) || 0) * (Number(poidsMoyen) || 0);
  return 0;
}
function sousTotal(mode, quantite, prixUnite, poidsMoyen) {
  if (mode === 'piece_fixe') return (Number(quantite) || 0) * (Number(prixUnite) || 0);
  return poidsEstime(mode, quantite, poidsMoyen) * (Number(prixUnite) || 0);
}
/* Recalcule les totaux d'une commande à partir des lignes réellement
   en base. On ne tient pas les totaux à la main : après un ajout, un
   retrait et deux changements de quantité, une addition entretenue au
   fil de l'eau finit toujours par mentir — et c'est la marge affichée
   qui s'en trouve fausse. */
async function recalculerTotauxCommande(commandeId) {
  const [{ data: lignes, error }, { data: cmd }] = await Promise.all([
    supabase.from('viande_commande_lignes').select('*').eq('commande_id', commandeId),
    supabase.from('viande_commandes').select('remise_pct').eq('id', commandeId).maybeSingle(),
  ]);
  if (error) throw error;
  let est = 0;
  let pat = 0;
  (lignes || []).forEach((l) => {
    est += Number(l.sous_total_estime) || 0;
    const q = l.mode_vente === 'piece_fixe'
      ? (Number(l.quantite) || 0)
      : (l.poids_reel != null
        ? (Number(l.poids_reel) || 0)
        : poidsEstime(l.mode_vente, l.quantite, l.poids_moyen));
    pat += (Number(l.prix_patrice) || 0) * q;
  });
  // la remise d'anniversaire porte sur le total client, jamais sur le
  // coût Patrice : elle se prend intégralement sur la marge
  const { error: e2 } = await supabase.from('viande_commandes').update({
    total_estime: apresRemise(est, cmd || {}),
    total_patrice: cts(pat),
    total_final: null,   // sera refait à la pesée
    statut: 'en_cours',
  }).eq('id', commandeId);
  if (e2) throw e2;
}

/* ---- export CSV ----
   Point de vigilance franco-français : Excel attend le point-virgule
   comme séparateur, et refuse les accents sans marque d'encodage en
   tête de fichier (le « BOM »). Sans ces deux précautions, le fichier
   s'ouvre en une seule colonne illisible pleine de « Ã© ». */
function cellCsv(v) {
  const t = v === null || v === undefined ? '' : String(v);
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}
function telecharger(nomFichier, contenu, type) {
  try {
    const blob = new Blob(['\uFEFF', contenu], { type: type || 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nomFichier;
    document.body.appendChild(a); a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return true;
  } catch (e) { return false; }
}
function versCsv(entetes, lignes) {
  return [entetes, ...lignes].map((r) => r.map(cellCsv).join(';')).join('\r\n');
}

/* ---- détail d'une ligne, côté client ----
   Ce que le voisin doit lire sur sa facture : le poids réellement
   pesé quand il existe, la quantité sinon, et TON prix unitaire.
   Jamais le prix Patrice — cette fonction ne le lit même pas.
   Écrite une seule fois pour que l'écran « Mon compte » et la
   facture imprimée disent exactement la même chose. */
function detailLigneClient(l) {
  if (!l) return '';
  if (l.rupture) return 'non fourni';
  if (l.demande && !(Number(l.sous_total_final) > 0)) return 'prix à confirmer';

  const pu = Number(l.prix_william) || 0;

  /* Un poids enregistré fait foi, quel que soit le mode de vente :
     c'est la même règle que celle du calcul côté pesée. Sans ce
     test en premier, une ligne vendue à la pièce mais pesée
     afficherait « 1 × 12,50 € » pour un montant calculé au kilo —
     le client verrait deux chiffres qui ne se recoupent pas. */
  if (l.poids_reel != null) return `${num(l.poids_reel)} kg × ${eur(pu)}/kg`;

  if (l.mode_vente === 'piece_fixe') {
    const cmd = Number(l.quantite) || 0;
    const livree = l.quantite_livree != null ? Number(l.quantite_livree) : cmd;
    const q = livree !== cmd ? `${num(livree)} sur ${num(cmd)}` : num(cmd);
    return `${q} × ${eur(pu)}`;
  }

  const unite = l.mode_vente === 'kg' ? 'kg' : 'pièce(s)';
  return `${num(l.quantite)} ${unite} × ${eur(pu)}/kg · poids à confirmer`;
}

/* ---- remise portée par une commande ----
   Une seule fonction pour toute l'application : le panier, la note du
   client, la feuille de pesée et la liste d'encaissement doivent
   impérativement donner le même chiffre. Une remise recalculée à
   plusieurs endroits finit toujours par diverger d'un centime, et
   c'est le client qui le remarque. */
function pctRemise(c) {
  const p = Number(c && c.remise_pct) || 0;
  return p > 0 && p < 100 ? p : 0;
}
function montantRemise(brut, c) {
  return cts((Number(brut) || 0) * pctRemise(c) / 100);
}
function geste(c) {
  const g = Number(c && c.remise_geste) || 0;
  return g > 0 ? cts(g) : 0;
}
/* L'ordre compte : le pourcentage d'anniversaire s'applique au
   panier, puis le geste commercial se retranche du résultat. Jamais
   en dessous de zéro — une commande ne rapporte pas d'argent au
   client. */
function apresRemise(brut, c) {
  const net = (Number(brut) || 0) - montantRemise(brut, c);
  return Math.max(0, cts(net - geste(c)));
}

/* ---- anniversaires ----
   Seuls le jour et le mois comptent. L'année est enregistrée mais
   jamais affichée : personne n'a envie de voir son âge s'afficher
   dans une boutique de viande. */
function jourMois(d) {
  if (!d) return null;
  const x = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (isNaN(x.getTime())) return null;
  return { j: x.getDate(), m: x.getMonth() + 1 };
}
function estAnniversaire(d, ref) {
  const a = jourMois(d);
  if (!a) return false;
  const r = ref || new Date();
  return a.j === r.getDate() && a.m === r.getMonth() + 1;
}
/* Jours restants avant le prochain anniversaire : 0 aujourd'hui,
   1 demain, etc. Gère le passage d'une année à l'autre. */
function joursAvantAnniv(d, ref) {
  const a = jourMois(d);
  if (!a) return null;
  const r = ref || new Date();
  const auj = new Date(r.getFullYear(), r.getMonth(), r.getDate());
  let cible = new Date(r.getFullYear(), a.m - 1, a.j);
  if (cible < auj) cible = new Date(r.getFullYear() + 1, a.m - 1, a.j);
  return Math.round((cible - auj) / 86400000);
}
function annivLisible(d) {
  const a = jourMois(d);
  if (!a) return '';
  return `${String(a.j).padStart(2, '0')}/${String(a.m).padStart(2, '0')}`;
}

/* ---- tes repères sur les voisins ----
   Quatre Vincent, six Christophe, trois Amélie : le nom du compte ne
   suffit pas pour envoyer la bonne note à la bonne personne. Ces
   repères sont les tiens, pas les leurs — ils vivent donc dans ta
   propre table (viande_reperes) et non dans la fiche du membre, qui
   est verrouillée par construction et que tu ne peux pas modifier.
   Table absente = aucun repère, et l'application fonctionne comme
   avant : rien ne casse tant que la migration n'est pas lancée. */
async function chargerReperes() {
  const { data, error } = await supabase.from('viande_reperes')
    .select('user_id, repere, telephone, note');
  if (error) return {};
  const m = {};
  (data || []).forEach((r) => { m[String(r.user_id)] = r; });
  return m;
}

async function enregistrerRepere(userId, champs) {
  const { data, error } = await supabase.from('viande_reperes')
    .upsert({ user_id: userId, ...champs, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' })
    .select('user_id');
  if (error) {
    const m = messageErreur(error);
    return {
      ok: false,
      message: /viande_reperes|relation|schema/i.test(String(m))
        ? 'Table absente — lance migration-reperes.sql dans Supabase.'
        : m,
    };
  }
  if (!data || data.length === 0) {
    return { ok: false, message: 'Refusé par la base — lance migration-reperes.sql dans Supabase.' };
  }
  return { ok: true };
}

/* ---- écriture dans une fiche membre ----
   Piège de Supabase : quand une règle de sécurité refuse une
   modification, il ne renvoie AUCUNE erreur. Il met simplement zéro
   ligne à jour et répond que tout va bien. L'application annonçait
   donc « enregistré » alors que rien n'était écrit.
   En demandant les lignes modifiées (.select()), on sait si quelque
   chose a réellement changé, et on peut le dire. */
async function majFicheClient(userId, champs) {
  const { data, error } = await supabase.from('viande_clients')
    .update(champs).eq('id', userId).select('id');
  if (error) return { ok: false, message: messageErreur(error) };
  if (!data || data.length === 0) {
    return {
      ok: false,
      message: 'Refusé par la base : ton compte n\'a pas le droit de modifier '
        + 'cette fiche. Lance migration-admin-clients.sql dans Supabase.',
    };
  }
  return { ok: true };
}

/* Petite vibration à l'ajout au panier. Silencieuse là où elle
   n'existe pas (iPhone), et jamais plus de quelques millisecondes :
   un retour tactile, pas une alarme. */
function vibrer(ms) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(ms || 8);
  } catch (e) { /* rien : un téléphone qui refuse n'est pas une erreur */ }
}

/* ---- où en est une commande ----
   Les quatre étapes sont DÉDUITES de ce qui existe déjà : l'heure de
   création, l'heure de fermeture de la journée, la présence d'un poids
   réel, le statut posé à la finalisation. Aucune étape inventée, aucune
   colonne de plus à tenir à jour. */
function etapesCommande(c, settings, maintenant) {
  if (!c) return [];
  const t = maintenant || Date.now();
  const jour = dateDepuis(c.date_vente);
  const hFerm = (settings && settings.heure_fermeture) || '19:30';
  const fermeture = jour ? horodatage(jour, hFerm) : null;
  const pesee = c.total_final != null
    || (c.lignes || []).some((l) => l.poids_reel != null);
  const prete = c.statut === 'finalisee';
  const retrait = jour ? joursPlusTard(jour, 1) : null;
  return [
    {
      cle: 'cmd', nom: 'Commande enregistrée', fait: true,
      detail: new Date(c.created_at)
        .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
    },
    {
      cle: 'pat', nom: 'Transmise à Patrice', fait: !!fermeture && t >= fermeture,
      detail: `à la fermeture, ${String(hFerm).replace(':', 'h')}`,
    },
    {
      cle: 'pes', nom: 'Pesée et chiffrée', fait: pesee,
      detail: pesee && c.total_final != null
        ? `${eur(c.total_final)} à régler`
        : 'les produits au kilo sont ajustés au poids réel',
    },
    {
      cle: 'ret', nom: 'Prête à retirer', fait: prete,
      detail: retrait ? enLettres(retrait) : '',
    },
  ];
}

/* ---- fichier d'agenda pour le retrait ----
   Événement « journée entière » : on ne connaît pas l'heure exacte du
   retrait et il vaut mieux ne pas l'inventer. Le rappel se déclenche
   la veille au matin. */
function fichierAgenda(nomBoutique, dateRetrait) {
  const d = dateDepuis(dateRetrait);
  if (!d) return null;
  const jj = (x) => `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, '0')}${String(x.getDate()).padStart(2, '0')}`;
  const tampon = new Date().toISOString().replace(/[-:]/g, '').split('.')[0];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Viande Noisy//FR', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:retrait-${jj(d)}-${Math.random().toString(36).slice(2, 8)}@viande-noisy`,
    `DTSTAMP:${tampon}Z`,
    `DTSTART;VALUE=DATE:${jj(d)}`,
    `DTEND;VALUE=DATE:${jj(joursPlusTard(d, 1))}`,
    `SUMMARY:Retrait ${String(nomBoutique || 'Viande Noisy').replace(/[,;\\]/g, ' ')}`,
    'DESCRIPTION:Pense a recuperer ta commande.',
    'BEGIN:VALARM', 'TRIGGER:-PT15H', 'ACTION:DISPLAY', 'DESCRIPTION:Retrait demain', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

function telechargerAgenda(texte, nomFichier) {
  try {
    const blob = new Blob([texte], { type: 'text/calendar;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nomFichier;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  } catch (e) { return false; }
}

/* Partage natif quand le téléphone le propose, copie du lien sinon.
   Une annulation de l'utilisateur n'est pas une erreur : on se tait. */
async function partagerLien(titre, url, showToast) {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try { await navigator.share({ title: titre, url }); return; }
    catch (e) { return; }
  }
  if (await copier(url)) showToast('Lien copié — colle-le dans WhatsApp');
  else showToast('Impossible de copier le lien');
}

/* Numéro au format international sans « + », tel que l'attend wa.me. */
function numeroWa(tel) {
  const d = String(tel || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.startsWith('33')) return d;
  if (d.startsWith('0')) return `33${d.slice(1)}`;
  return d;
}

function lienProduit(p) {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}#p=${encodeURIComponent(p.id)}`;
}

function sousTotalFinal(l) {
  if (l.mode_vente === 'piece_fixe') return (Number(l.quantite) || 0) * (Number(l.prix_william) || 0);
  const poids = l.poids_reel != null ? Number(l.poids_reel) : poidsEstime(l.mode_vente, l.quantite, l.poids_moyen);
  return poids * (Number(l.prix_william) || 0);
}
/* ---- messages d'erreur d'enregistrement ----
   Supabase renvoie une erreur explicite quand une colonne manque.
   Sans ce contrôle, l'application affichait « enregistré » alors que
   rien n'était écrit. */
function messageErreur(error) {
  if (!error) return null;
  const m = String(error.message || error.details || '');
  // Une fonction manquante et une colonne manquante donnent des
  // messages voisins : on les distingue pour savoir quoi relancer.
  if (/function .* does not exist|could not find the function/i.test(m)) {
    const fn = m.match(/function (?:public\.)?([a-z_]+)/i);
    return fn
      ? `Fonction « ${fn[1]} » absente en base — lance le fichier SQL de migration.`
      : 'Fonction absente en base — lance le fichier SQL de migration.';
  }
  if (/schema cache|column .* does not exist|could not find/i.test(m)) {
    const col = m.match(/'([a-z_]+)'/i);
    return col
      ? `Colonne « ${col[1]} » absente en base — lance le fichier SQL de migration.`
      : 'Colonne absente en base — lance le fichier SQL de migration.';
  }
  if (/row-level security|permission/i.test(m)) return 'Écriture refusée par la base (droits).';
  return m.slice(0, 140) || 'Erreur inconnue';
}

// « Bonsoir » à partir de 17h30, « Bonjour » avant.
function salutation(t) {
  const d = t ? new Date(t) : new Date();
  return (d.getHours() * 60 + d.getMinutes()) >= 1050 ? 'Bonsoir' : 'Bonjour';
}

/* ---- thème clair / sombre ---- */
const CLE_THEME = 'viande-noisy:theme';
function lireTheme() {
  try {
    const t = window.localStorage.getItem(CLE_THEME);
    if (t === 'sombre' || t === 'clair') return t;
  } catch (e) { /* stockage indisponible */ }
  // à défaut, on suit le réglage du téléphone
  try {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'sombre';
  } catch (e) { /* rien */ }
  return 'clair';
}
function ecrireTheme(t) {
  try { window.localStorage.setItem(CLE_THEME, t); } catch (e) { /* rien */ }
}

/* ---- sondage : on ne resollicite pas quelqu'un qui a déjà répondu ---- */
const CLE_SONDAGE = 'viande-noisy:sondage-v1';
function aDejaRepondu(dateVente) {
  try { return window.localStorage.getItem(CLE_SONDAGE) === String(dateVente); }
  catch (e) { return false; }
}
function marquerRepondu(dateVente) {
  try { window.localStorage.setItem(CLE_SONDAGE, String(dateVente)); }
  catch (e) { /* stockage indisponible */ }
}

/* ---- commande envoyée, conservée côté client ----
   Permet au client de revenir modifier ou annuler sa commande
   tant que la boutique est ouverte. */
const CLE_COMMANDE = 'viande-noisy:commande-v1';
function lireCommandeStockee(dateVente) {
  try {
    const c = JSON.parse(window.localStorage.getItem(CLE_COMMANDE) || 'null');
    if (c && c.date === dateVente && c.id) return c;
  } catch (e) { /* stockage indisponible */ }
  return null;
}
function ecrireCommandeStockee(v) {
  try { window.localStorage.setItem(CLE_COMMANDE, JSON.stringify(v)); }
  catch (e) { /* on continue sans */ }
}
function viderCommandeStockee() {
  try { window.localStorage.removeItem(CLE_COMMANDE); }
  catch (e) { /* rien à faire */ }
}

/* ---- alerte WhatsApp à chaque commande ----
   Passe par CallMeBot, un service gratuit qui n'envoie des messages
   qu'au numéro ayant donné son accord. La clé ne permet donc d'écrire
   qu'à toi : rien de sensible n'est exposé.
   Envoi « au mieux » : si ça échoue, la commande passe quand même. */
function envoyerAlerteWhatsApp(settings, texte) {
  const tel = (settings.alerte_wa_numero || '').replace(/[^\d+]/g, '');
  const cle = (settings.alerte_wa_cle || '').trim();
  if (!tel || !cle) return;
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(tel)}`
    + `&apikey=${encodeURIComponent(cle)}&text=${encodeURIComponent(texteSortant(texte))}`;
  try {
    fetch(url, { mode: 'no-cors', cache: 'no-store' }).catch(() => {});
  } catch (e) { /* alerte non bloquante */ }
}

/* ---- photos : réduction avant envoi ----
   Une photo de téléphone pèse 2 à 5 Mo. Affichée dans une vignette de
   300 px, c'est du gâchis pur : le visiteur télécharge 5 Mo pour voir
   un timbre-poste, et le quota Supabase part en fumée.
   On redimensionne donc dans le navigateur avant l'envoi : largeur
   maximale LARGEUR_PHOTO, JPEG qualité QUALITE_PHOTO. Résultat typique :
   60 à 90 Ko, soit 30 à 50 fois moins, sans différence visible à l'écran.
   Tout se passe côté client — aucun outil à installer. */
const LARGEUR_PHOTO = 900;
const QUALITE_PHOTO = 0.78;

function chargerImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image illisible'));
    img.src = src;
  });
}

/* Prend un Blob/File image, rend un Blob JPEG réduit.
   Si quoi que ce soit échoue, on rend le fichier d'origine : mieux vaut
   une photo lourde qu'aucune photo. */
async function reduireImage(fichier, largeurMax = LARGEUR_PHOTO, qualite = QUALITE_PHOTO) {
  const url = URL.createObjectURL(fichier);
  try {
    const img = await chargerImage(url);
    const l = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!l || !h) return fichier;
    const ratio = Math.min(1, largeurMax / l);
    const nl = Math.max(1, Math.round(l * ratio));
    const nh = Math.max(1, Math.round(h * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = nl; canvas.height = nh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return fichier;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, nl, nh); // les PNG transparents deviennent blancs, pas noirs
    ctx.drawImage(img, 0, 0, nl, nh);
    const blob = await new Promise((res) => {
      if (canvas.toBlob) canvas.toBlob((b) => res(b), 'image/jpeg', qualite);
      else res(null);
    });
    if (!blob) return fichier;
    // Une image déjà légère et déjà petite n'a rien à gagner.
    if (blob.size >= fichier.size && ratio === 1) return fichier;
    return blob;
  } catch (e) {
    return fichier;
  } finally {
    URL.revokeObjectURL(url);
  }
}

const poidsLisible = (o) => {
  const n = Number(o) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
  return `${Math.max(1, Math.round(n / 1024))} Ko`;
};

/* ---- panier conservé entre deux visites ----
   Un rafraîchissement accidentel ne doit pas vider le panier.
   Le contenu est rangé sous la date de vente : il expire de lui-même
   au démarrage de la vente suivante. */
const CLE_PANIER = 'viande-noisy:panier-v1';
/* « Ne plus afficher » : le refus du bandeau vit sur l'appareil, pas
   en base. C'est un réglage d'affichage, pas une donnée du voisin. */
const CLE_BANDEAU_PUSH = 'viande-noisy:bandeau-push-v1';
function lirePanierStocke(dateVente) {
  try {
    const b = JSON.parse(window.localStorage.getItem(CLE_PANIER) || 'null');
    if (b && b.date === dateVente) return b;
  } catch (e) { /* stockage indisponible */ }
  return null;
}
function ecrirePanierStocke(v) {
  try { window.localStorage.setItem(CLE_PANIER, JSON.stringify(v)); }
  catch (e) { /* navigation privée ou quota : on continue sans sauvegarde */ }
}
function viderPanierStocke() {
  try { window.localStorage.removeItem(CLE_PANIER); }
  catch (e) { /* rien à faire */ }
}

/* ---- variantes (parfums, contenances…) ----
   Stockées en jsonb sur le produit :
   [{ id, nom, prix_patrice, prix_william, poids_moyen }]
   Un champ prix vide = on hérite du prix du produit. */
function variantesDe(p) {
  const v = p && p.variantes;
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') {
    try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; }
  }
  return [];
}
const vide0 = (x) => x === null || x === undefined || x === '';
function prixVariante(p, v, champ) {
  return vide0(v && v[champ]) ? (Number(p[champ]) || 0) : (Number(v[champ]) || 0);
}
function poidsVariante(p, v) {
  return vide0(v && v.poids_moyen) ? (Number(p.poids_moyen) || 0) : (Number(v.poids_moyen) || 0);
}
function sousTotalLigne(p, v, q, champ) {
  return sousTotal(p.mode_vente, q, prixVariante(p, v, champ || 'prix_william'), poidsVariante(p, v));
}
// Retire le poids indicatif en fin de nom — « Ribs de Bœuf (≈2.8kg) »
// devient « Ribs de Bœuf ». Inutile sur la feuille que Patrice remplit,
// puisque c'est justement lui qui pèse.
function sansPoids(nom) {
  return String(nom || '')
    .replace(/\s*\(\s*[≈~]?\s*[\d]+[.,]?[\d]*\s*(kg|g)\s*\)\s*$/i, '')
    .trim();
}

// nom affiché d'une ligne de commande, variante comprise
function nomLigne(l) {
  return l.variante_nom ? `${l.produit_nom} — ${l.variante_nom}` : l.produit_nom;
}

/* ============================================================
   FERMETURE EXCEPTIONNELLE (congés, absence)
   Deux dates suffisent : le premier jour de fermeture et le jour de
   réouverture. Tout le reste s'en déduit, et se déduit AU MÊME
   ENDROIT — l'annonce, le blocage et le texte affiché lisent la
   même fonction, sinon ils finiraient par se contredire d'un jour.

   Le retrait ayant lieu le lendemain de la commande :
     fermeture le 21  ->  dernier retrait le 20  ->  dernière
     commande le 19, et blocage à partir du 20.
============================================================ */
const PREAVIS_JOURS = 7;

function dateDepuis(s2) {
  if (!s2) return null;
  const x = new Date(`${String(s2).slice(0, 10)}T00:00:00`);
  return isNaN(x.getTime()) ? null : x;
}
function enLettres(d) {
  // accepte aussi bien « 2026-12-19 » qu'un objet date
  const x = d instanceof Date ? d : dateDepuis(d);
  return x && !isNaN(x.getTime())
    ? x.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    : '';
}

/* Rend null s'il n'y a pas de congés programmés, sinon un objet
   décrivant où l'on en est par rapport à eux.

   On part du DERNIER JOUR DE PRÉSENCE et on recule :
     - d'abord la marge de sécurité (1 jour par défaut),
     - puis jusqu'au dernier jour réellement commandable, en
       s'appuyant sur jourCommandable() — c'est lui qui sait déjà
       que le vendredi et le samedi ne donnent pas de retrait, et
       qu'un jour férié n'en donne pas non plus. Pas de second
       calendrier à maintenir. */
function infoFermeture(settings, maintenant) {
  if (!settings) return null;
  const dernierJour = dateDepuis(settings.conges_dernier_jour);
  const retour = dateDepuis(settings.conges_retour);
  if (!dernierJour || !retour || retour <= dernierJour) return null;

  const ref = maintenant ? new Date(maintenant) : new Date();
  const auj = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  if (auj >= retour) return null;        // congés passés : plus rien à dire

  const marge = Math.max(0, Number(settings.conges_marge));
  const retraitVise = joursPlusTard(dernierJour, -(isNaN(marge) ? 1 : marge));

  // dernier jour où l'on peut encore commander : on remonte depuis la
  // veille du retrait visé jusqu'à tomber sur un jour commandable
  let derniereCommande = joursPlusTard(retraitVise, -1);
  let garde = 0;
  while (!jourCommandable(derniereCommande) && garde < 21) {
    derniereCommande = joursPlusTard(derniereCommande, -1);
    garde += 1;
  }
  const dernierRetrait = joursPlusTard(derniereCommande, 1);
  const debutBlocage = joursPlusTard(derniereCommande, 1);
  const debutAnnonce = joursPlusTard(derniereCommande, -PREAVIS_JOURS);

  const bloque = auj >= debutBlocage;
  const pendant = auj > dernierRetrait;
  const annonce = auj >= debutAnnonce;
  const joursRestants = Math.round((derniereCommande - auj) / 86400000);

  return {
    dernierJour, retour, derniereCommande, dernierRetrait, debutBlocage,
    marge: isNaN(marge) ? 1 : marge,
    bloque, pendant, annonce, joursRestants,
    motif: (settings.conges_motif || '').trim(),
    txtDernierJour: enLettres(dernierJour),
    txtRetour: enLettres(retour),
    txtDerniereCommande: enLettres(derniereCommande),
    txtDernierRetrait: enLettres(dernierRetrait),
    txtBlocage: enLettres(debutBlocage),
    txtAnnonce: enLettres(debutAnnonce),
  };
}

/* ---- regroupement des journées de vente par mois ----
   La liste s'allonge d'une entrée par journée. Au bout d'un an elle
   devient impraticable. On la coupe donc en mois, et on ne déplie
   par défaut que les deux derniers : le reste est là, à un clic,
   mais ne gêne plus la vue. */
function moisDe(d) {
  const x = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  if (isNaN(x.getTime())) return { cle: 'autre', nom: 'Autres' };
  return {
    cle: `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`,
    nom: x.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
  };
}
function grouperParMois(journees) {
  const groupes = [];
  const index = {};
  (journees || []).forEach((d) => {
    const m = moisDe(d);
    if (!index[m.cle]) { index[m.cle] = { ...m, jours: [] }; groupes.push(index[m.cle]); }
    index[m.cle].jours.push(d);
  });
  return groupes;  // déjà du plus récent au plus ancien : journees l'est
}

function fmtDateCourt(d) {
  if (!d) return '';
  try { return new Date(d + 'T00:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }); }
  catch { return d; }
}

// échappement pour injecter du texte dans le HTML d'impression
function esc(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ---- impression / PDF ----
   Ouvre une fenêtre propre et déclenche l'impression.
   Le navigateur propose « Enregistrer au format PDF » dans la liste
   des imprimantes — c'est ce qui sert de téléchargement PDF. */
function imprimerDocument(titre, corpsHTML) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const style = `
    @page{size:A4;margin:12mm 13mm}
    *{box-sizing:border-box}
    body{font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;
      color:#241E1B;margin:0;font-size:12px;line-height:1.45}

    /* en-tête du document */
    .tete{display:flex;align-items:flex-start;gap:12px;padding-bottom:12px;
      border-bottom:2.5px solid #8A2E2E;margin-bottom:18px}
    .tete .barre{width:5px;align-self:stretch;min-height:38px;background:#8A2E2E;border-radius:3px}
    h1{font-size:20px;margin:0 0 3px;letter-spacing:-.01em}
    .meta{color:#6b625c;font-size:11.5px}
    .meta b{color:#241E1B}

    /* bloc client */
    .bloc{margin-bottom:15px;padding:11px 12px 9px;border:1px solid #E6DED4;
      border-left:4px solid #8A2E2E;border-radius:7px;page-break-inside:avoid;
      background:#FFFDFB}
    .bloc h2{font-size:14.5px;margin:0;color:#8A2E2E;letter-spacing:-.01em}
    .bloc h2.maj{text-transform:uppercase;letter-spacing:.04em;font-size:14px;margin-bottom:8px}
    .bloc .tel{color:#6b625c;font-size:11px;margin:2px 0 8px}

    table{width:100%;border-collapse:collapse}
    /* largeurs déclarées : sans ça, chaque bloc client dimensionne
       ses colonnes d'après son propre contenu et rien ne s'aligne */
    table.pesee,table.totaux,table.liste{table-layout:fixed}
    .l-nom{width:40%}
    .l-tel{width:26%}
    .l-tot{width:20%}
    .l-paye{width:14%}
    .s-nom{width:22%}
    .s-date{width:14%}
    .s-rep{width:64%}
    table.liste td{word-break:break-word}
    table.liste td{padding:8px 7px}
    table.liste .prod{font-size:13px}
    .c-prod{width:47%}
    .c-qte{width:11%}
    .c-poids{width:24%}
    .c-prix{width:18%}
    .n-prod{width:44%}
    .n-det{width:33%}
    .n-tot{width:23%}
    table.notecl{table-layout:fixed}
    .note-client{page-break-inside:avoid;border-left-color:#8A2E2E}
    .t-prod{width:38%}
    .t-det{width:28%}
    .t-moi{width:17%}
    .t-pat{width:17%}
    .prod{word-break:break-word;hyphens:auto}
    .gris{color:#6b625c}
    .ligne-tot td{border-top:1.5px solid #241E1B;border-bottom:none;padding-top:7px}

    /* bilan de tête, première page uniquement */
    .tete.mince{padding-bottom:8px;margin-bottom:12px}
    .tete.mince h1{font-size:16px}
    .tete.mince .barre{min-height:26px;width:4px}
    .tete.mince .meta{font-size:11px}
    .bilan{display:flex;gap:10px;margin-bottom:20px}
    .bilan.final{margin:16px 0 0;page-break-inside:avoid;break-inside:avoid}

    /* Une tournée par jeu de pages : une feuille où NOISY se termine
       au milieu de la page et FACULTÉ commence en dessous est
       inutilisable sur le terrain. */
    .tournee.suite{page-break-before:always;break-before:page}
    .grand.total2{margin-top:14px;page-break-inside:avoid;break-inside:avoid}
    .bilan-c{flex:1;padding:11px 13px;border:1px solid #E6DED4;border-radius:8px;background:#FBF7F2}
    .bilan-c.vert{background:#EAF3EC;border-color:#CFE3D5}
    .bilan-l{display:block;font-size:9.5px;text-transform:uppercase;letter-spacing:.07em;
      color:#8A7E76;font-weight:700;margin-bottom:3px}
    .bilan-v{display:block;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums}
    .bilan-c.vert .bilan-v{color:#3F8A52}
    th{text-align:left;font-size:9.5px;text-transform:uppercase;letter-spacing:.07em;
      color:#8A7E76;font-weight:700;border-bottom:1.5px solid #241E1B;padding:0 7px 4px}
    td{padding:6px 7px;border-bottom:1px solid #EDE5DB;vertical-align:middle}
    tbody tr:nth-child(even) td{background:#FBF7F2}
    tbody tr:last-child td{border-bottom:none}
    td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
    td.c,th.c{text-align:center}
    .prod{font-weight:600}
    .qte{color:#6b625c;white-space:nowrap}
    /* quantité commandée : c'est le chiffre que Patrice lit en premier,
       il ne doit pas être en gris clair comme un détail secondaire */
    .qtec{color:#241E1B;font-weight:800;font-size:14px;white-space:nowrap;
      font-variant-numeric:tabular-nums}
    /* prix unitaire rappelé sous un montant */
    .pu{font-size:9.5px;color:#8A7E76;font-weight:400;margin-top:1px;white-space:nowrap}

    /* case à remplir à la main */
    .saisie{display:block;width:100%;max-width:120px;margin:0 auto;height:20px;
      border:1px dashed #B9AB9C;border-radius:4px;background:#fff}

    .tot{font-weight:700}
    .grand{margin-top:14px;padding:10px 12px;border-radius:7px;background:#F6EFE7;
      border:1px solid #E6DED4;display:flex;justify-content:space-between;
      font-size:15px;font-weight:700}
    .rupture td{color:#B3261E}
    .rupture .nom{text-decoration:line-through}
    .note{margin-top:7px;font-style:italic;color:#6b625c;font-size:11px;
      padding-left:9px;border-left:2px solid #E6DED4}
    .pied{margin-top:18px;padding-top:9px;border-top:1px solid #E6DED4;
      color:#8A7E76;font-size:10px;text-align:center}
  `;
  w.document.write(
    `<!doctype html><html lang="fr"><head><meta charset="utf-8">
     <title>${esc(titre)}</title><style>${style}</style></head>
     <body>${corpsHTML}</body></html>`
  );
  w.document.close();
  // laisse le navigateur peindre la page avant d'ouvrir la boîte d'impression
  setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* onglet fermé */ } }, 350);
  return true;
}
/* ---- jours fériés français ----
   Calcul local : les fêtes mobiles découlent de Pâques (algorithme de Meeus),
   inutile d'appeler un service extérieur pour ça. */
function paques(annee) {
  const a = annee % 19, b = Math.floor(annee / 100), c = annee % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(annee, mois - 1, jour);
}
function joursFeries(annee) {
  const p = paques(annee);
  const dec = (n) => { const d = new Date(p); d.setDate(p.getDate() + n); return d; };
  const cle = (d) => `${d.getMonth() + 1}-${d.getDate()}`;
  return {
    '1-1': 'Jour de l\'an',
    '5-1': 'Fête du Travail',
    '5-8': 'Victoire 1945',
    '7-14': 'Fête nationale',
    '8-15': 'Assomption',
    '11-1': 'Toussaint',
    '11-11': 'Armistice',
    '12-25': 'Noël',
    [cle(dec(1))]: 'Lundi de Pâques',
    [cle(dec(39))]: 'Ascension',
    [cle(dec(50))]: 'Lundi de Pentecôte',
  };
}
// nom du jour férié, ou null
function nomJourFerie(date) {
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return null;
  return joursFeries(d.getFullYear())[`${d.getMonth() + 1}-${d.getDate()}`] || null;
}

/* ---- calendrier d'ouverture ----
   Retrait le lendemain de la commande. On n'ouvre donc que les jours
   dont le lendemain est ouvrable : dimanche (retrait lundi) à jeudi
   (retrait vendredi). Vendredi et samedi restent fermés. */
const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const HEURE_DIMANCHE = '12:00';   // valeur de repli si le réglage est vide

function joursPlusTard(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  x.setHours(0, 0, 0, 0);
  return x;
}
// heure d'ouverture applicable à ce jour-là
function heureOuvertureDu(date, heureDefaut, heureDimanche) {
  return date.getDay() === 0
    ? (heureDimanche || HEURE_DIMANCHE)
    : (heureDefaut || '09:00');
}
// peut-on prendre des commandes ce jour-là ?
function jourCommandable(date) {
  const j = date.getDay();
  if (j === 5 || j === 6) return false;              // vendredi, samedi
  if (nomJourFerie(date)) return false;              // férié
  if (nomJourFerie(joursPlusTard(date, 1))) return false; // retrait impossible demain
  return true;
}
/* Les prochaines journées de vente après une date donnée. Sert à
   proposer « demain », « lundi »… quand on déplace une commande,
   plutôt que de laisser chercher dans un calendrier. */
function prochainsJoursVente(depuis, n) {
  const base = dateDepuis(depuis);
  if (!base) return [];
  const out = [];
  for (let i = 1; i <= 30 && out.length < (n || 4); i += 1) {
    const d = joursPlusTard(base, i);
    if (jourCommandable(d)) out.push(dateStr(d));
  }
  return out;
}
// « mar. 03/11 » — assez court pour tenir sur un bouton de téléphone
/* ---- quand la commande est arrivée ----
   Une commande passée boutique fermée est rattachée à la journée
   d'ouverture suivante : elle peut donc dater de la veille. Afficher
   « 19h49 » tout seul fait croire à ce soir. Dès que le jour de
   création diffère de la journée de vente, on l'écrit. */
function quandArrivee(c) {
  if (!c || !c.created_at) return '';
  const d = new Date(c.created_at);
  if (isNaN(d.getTime())) return '';
  const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (dateStr(d) === String(c.date_vente || '').slice(0, 10)) return h;
  return `${d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${h}`;
}

function fmtJourBref(d) {
  const x = dateDepuis(d);
  return x
    ? x.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })
    : String(d || '');
}
function horodatage(date, heure) {
  const a = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const j = String(date.getDate()).padStart(2, '0');
  return new Date(`${a}-${m}-${j}T${heure}:00`).getTime();
}
// prochaine ouverture à partir de maintenant
function prochaineOuverture(now, heureDefaut, heureFermeture, heureDimanche) {
  for (let i = 0; i < 14; i += 1) {
    const d = joursPlusTard(new Date(now), i);
    if (!jourCommandable(d)) continue;
    const debut = horodatage(d, heureOuvertureDu(d, heureDefaut, heureDimanche));
    const fin = horodatage(d, heureFermeture || '19:30');
    if (i === 0 && now >= fin) continue;   // journée déjà terminée
    if (now < debut) return debut;
    if (now < fin) return now;             // déjà ouvert
  }
  return null;
}
// Une commande passée boutique fermée est rattachée à la prochaine
// journée d'ouverture, jamais à aujourd'hui : sinon elle tomberait dans
// une journée déjà close, voire déjà pesée.
function dateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function infoPrecommande(prochaineAt) {
  if (!prochaineAt) return null;
  const ouv = new Date(prochaineAt);
  const ret = joursPlusTard(ouv, 1); // le retrait suit toujours le jour d'ouverture
  const jour = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const heure = ouv.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  return {
    dateVente: dateStr(ouv),
    ouverture: `${jour(ouv)} à ${heure}`,
    retrait: jour(ret),
  };
}

// « dimanche à 12h00 pour vos commandes du lendemain, lundi »
function texteReouverture(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const lendemain = JOURS_FR[(d.getDay() + 1) % 7];
  return `Réouverture ${JOURS_FR[d.getDay()]} à ${heure} pour vos commandes du lendemain, ${lendemain}.`;
}

/* ---- DLC ---- */
/* ---- quelle journée de vente sommes-nous ? ----
   Avant l'heure de bascule : aujourd'hui. Après : la prochaine
   journée de vente, pour qu'une commande tardive ne vienne pas se
   poser sur la liste qu'on vient d'imprimer. Avec 00:00 (le défaut)
   cette fonction rend exactement la date du jour : le comportement
   d'avant, à l'identique. */
function jourVenteCourant(heureBascule) {
  const auj = aujourdhuiStr();
  const hb = String(heureBascule || '00:00');
  if (!/^\d{2}:\d{2}$/.test(hb) || hb === '00:00') return auj;
  const d = new Date();
  const maintenant = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (maintenant < hb) return auj;
  const suivants = prochainsJoursVente(auj, 1);
  if (suivants.length) return suivants[0];
  return dateStr(joursPlusTard(dateDepuis(auj), 1));   // filet : demain
}

/* ---- lieux de livraison ----
   Deux tournées : NOISY et FACULTÉ. La liste vit dans les réglages,
   le premier est le lieu par défaut. Une commande dont le lieu a été
   renommé depuis n'est jamais perdue : on l'affiche telle quelle. */
const LIEUX_DEFAUT = ['NOISY', 'FACULTÉ'];

/* ---- plusieurs commandes pour la même personne ----
   Ce n'est pas toujours une erreur : certains en passent trois pour
   pouvoir partager les notes ensuite. On les numérote donc au lieu
   de crier au doublon — « Alex 1 », « Alex 2 », « Alex 3 ».
   Le même calcul sert partout (commandes, pesées, notes imprimées,
   liste d'encaissement), sinon la note nº2 de l'un serait la nº3
   de l'autre. L'ordre est celui d'arrivée, le plus stable. */
function cleIdentite(c) {
  return String((c && (c.user_id || c.telephone || c.nom_client)) || '');
}
function rangCommande(c, toutes) {
  const memes = (toutes || []).filter((x) => cleIdentite(x) === cleIdentite(c));
  if (memes.length < 2) return { rang: 1, total: 1 };
  const ordonnees = [...memes].sort((a, b) => {
    const ta = String(a.created_at || ''), tb = String(b.created_at || '');
    if (ta !== tb) return ta < tb ? -1 : 1;
    return String(a.id) < String(b.id) ? -1 : 1;
  });
  return {
    rang: ordonnees.findIndex((x) => String(x.id) === String(c.id)) + 1,
    total: ordonnees.length,
  };
}
/* Le nom tel qu'il doit apparaître sur un écran ou sur du papier. */
function nomAffiche(c, toutes) {
  const { rang, total } = rangCommande(c, toutes);
  return total > 1 ? `${c.nom_client} ${rang}` : String(c.nom_client || '');
}
function lieuxDe(settings) {
  const l = settings && settings.lieux;
  if (Array.isArray(l) && l.length) return l.filter((x) => String(x || '').trim() !== '');
  return LIEUX_DEFAUT;
}
function lieuDe(c, settings) {
  return (c && String(c.lieu || '').trim()) || lieuxDe(settings)[0];
}

function aujourdhuiStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// nombre de jours entre aujourd'hui et la DLC (0 = aujourd'hui, négatif = dépassée)
function joursAvantDlc(dlc) {
  if (!dlc) return null;
  const a = new Date(aujourdhuiStr() + 'T00:00:00').getTime();
  const b = new Date(dlc + 'T00:00:00').getTime();
  if (isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}
// Le retrait a lieu le lendemain : un produit doit être encore bon
// ce jour-là. Une DLC d'aujourd'hui ne convient donc déjà plus.
function dlcDepassee(p) {
  if (!p || !p.dlc) return false;
  const j = joursAvantDlc(p.dlc);
  return j !== null && j < 1;
}

/* ---- stock disponible ----
   « commandes » est le total déjà commandé, produit par produit, tel
   que la base le renvoie. Stock vide = illimité : les produits que
   tu ne gères pas en quantité se comportent exactement comme avant. */
function stockRestant(p, commandes) {
  if (!p || p.stock === null || p.stock === undefined || p.stock === '') return null;
  const total = Number(p.stock);
  if (isNaN(total)) return null;
  const pris = Number((commandes || {})[String(p.id)] || 0);
  return Math.max(0, cts(total - pris));
}
function estEpuise(p, commandes) {
  const r = stockRestant(p, commandes);
  return r !== null && r <= 0;
}

// Nombre maximum de diapositives. Une seule source de vérité : la
// boutique et le compteur de l'admin lisent la même valeur, donc le
// rang affiché dans l'admin correspond toujours à la réalité.
const MAX_CARROUSEL = 40;

// Un produit n'entre dans le carrousel que s'il est en promo, visible
// en boutique ET pourvu d'une photo — sans image, la diapositive serait
// un rectangle vide. Même règle que côté boutique.
function auCarrousel(p, commandes) {
  return !!(p && !p.brouillon && p.promo && p.disponible && !p.rupture
    && !dlcDepassee(p) && !estEpuise(p, commandes) && p.photo_url);
}
// remise affichée, pour l'ordre d'apparition
function remiseDe(p) {
  return p && p.prix_barre > 0 ? (1 - p.prix_william / p.prix_barre) : 0;
}

// { classe, texte } pour la pastille DLC, ou null
/* ---- DLC et jour de retrait ----
   Un produit peut être bon aujourd'hui et périmé le jour où le voisin
   vient le chercher : une commande passée le samedi soir n'est retirée
   que le lundi. On compare donc la DLC au RETRAIT, jamais à
   aujourd'hui. Vrai = ce produit ne tiendra pas jusque-là. */
function dlcApresRetrait(p, dateRetrait) {
  if (!p || !p.dlc || !dateRetrait) return false;
  const d = dateDepuis(p.dlc);
  const r = dateDepuis(dateRetrait);
  if (!d || !r) return false;
  return d.getTime() < r.getTime();
}

function infoDlc(dlc) {
  const j = joursAvantDlc(dlc);
  if (j === null) return null;
  if (j < 0) return { classe: 'passe', texte: `DLC dépassée (${fmtDateCourt(dlc)})` };
  if (j === 0) return { classe: 'urgent', texte: `DLC aujourd'hui` };
  if (j === 1) return { classe: 'urgent', texte: `DLC demain (${fmtDateCourt(dlc)})` };
  return { classe: '', texte: `DLC ${fmtDateCourt(dlc)}` };
}
// minuscules sans accents — pour que « boeuf » trouve « bœuf » et « saute » trouve « sauté »
/* ---- ce qui manque à une fiche membre ----
   Même définition des deux côtés : ce que le voisin voit dans son
   compte et ce que tu comptes dans l'onglet Membres. Sans ça, l'un
   dirait « complet » pendant que l'autre dirait « incomplet ». */
function manquesProfil(p) {
  if (!p) return [];
  return [
    !p.telephone && 'téléphone',
    !p.ville && 'commune',
    !p.date_naissance && 'date d\u2019anniversaire',
  ].filter(Boolean);
}

function normaliser(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/* ---- texte qui quitte l'application ----
   Les emoji « modernes » (🥩, 😊, 🎂…) s'écrivent sur quatre octets,
   là où •, ≈, € et les accents en occupent deux ou trois. Certains
   maillons de la chaîne — presse-papier d'un vieux navigateur, passage
   par wa.me, passerelle d'alerte — tronquent ces quatre octets et
   laissent un « ◆ » noir à la place.
   Plutôt que de chercher lequel est fautif, on n'envoie plus que des
   caractères sûrs : les emoji utiles sont remplacés par un équivalent
   ancien qui s'affiche partout, les autres sont simplement retirés.
   L'affichage DANS l'application n'est pas touché — seuls les textes
   copiés ou envoyés passent par ici. */
/* Remplacements pour le texte qui SORT de l'application (WhatsApp,
   passerelle d'alerte). Tout arrive en texte simple : les pictogrammes
   qui portent du sens deviennent des mots, les autres disparaissent.
   On ne remplace plus un emoji par un autre symbole — c'est l'erreur
   qui restait : ☺ et ❌ tiennent sur trois octets au lieu de quatre,
   mais ils se font casser exactement pareil en chemin. */
const EMOJI_SURS = {
  '🥩': '', '🍖': '', '🍗': '', '🥓': '', '🌭': '',
  '😊': '', '🙂': '', '🙏': '', '👍': '',
  '🎂': '', '🎁': '', '🎉': '', '🥂': '',
  '🌙': '', '🔥': '', '⚡': '', '⭐': '', '🌟': '',
  '📝': '', '📋': '', '📄': '', '📣': '', '💬': '', '🧾': '',
  '🤝': '', '🏷': '', '🛒': '', '💰': '', '📦': '', '🔑': '',
  '🥇': '1.', '🥈': '2.', '🥉': '3.',
  '👉': '-', '🔁': '', '🕑': '', '🕒': '', '⏳': '',
  '🟢': '', '🔴': '', '🟠': '', '📷': '', '🇫': '', '🇷': '',
  '✅': '', '☑': '', '✔': '', '✓': '',
  '❌': '', '⚠️': '', '⚠': '', '❗': '!', '❓': '?',
  '☺': '', '☾': '', '✎': '', '→': '-', '↻': '',
  '−': '-',   // vrai signe moins : on reste sur le trait d'union
};
function texteSortant(t) {
  let x = String(t === null || t === undefined ? '' : t);
  Object.keys(EMOJI_SURS).forEach((k) => { x = x.split(k).join(EMOJI_SURS[k]); });
  /* Puis on retire tout ce qui reste de pictographique, par blocs :
       D800-DFFF  emoji sur quatre octets
       2190-21FF  flèches            2300-23FF  symboles techniques
       2460-24FF  nombres encerclés  25A0-27BF  formes, symboles, dingbats
       2900-297F  flèches suppl.     2B00-2BFF  symboles et flèches
       FE0E/FE0F  sélecteurs de variante, 20E3 touches
     Volontairement épargnés, parce qu'ils passent sans problème et
     qu'ils servent : • — ’ (2000-206F), € (20A0-20CF), ≈ (2200-22FF),
     × (00D7) et toutes les lettres accentuées. */
  x = x
    .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, '')
    .replace(/[\u2190-\u21FF\u2300-\u23FF\u2460-\u24FF\u25A0-\u27BF\u2900-\u297F\u2B00-\u2BFF\u3030\u303D\u3297\u3299]/g, '')
    .replace(/[\uFE0E\uFE0F\u20E3]/g, '');
  // les retraits laissent des espaces en trop
  return x.replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+/gm, '').trim();
}

async function copier(texte) {
  const t = texteSortant(texte);
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = t; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); document.body.removeChild(ta);
      return true;
    } catch { return false; }
  }
}

/* ============================================================
   STYLES
============================================================ */
const CSS = `
/* Les polices sont chargées par public/index.html. */
:root{
  --paper:#FBF7F2; --card:#FFFFFF; --ink:#241E1B; --muted:#8A7E76;
  --line:#EBE2D7; --wine:#8A2E2E; --wine-d:#6E2222; --amber:#E0A23C;
  --green:#3F8A52; --green-s:#EAF3EC; --red-s:#FBEDED;
  /* une seule échelle de rayons : 4 valeurs au lieu de 14 */
  --r-xs:6px; --r-sm:10px; --r-md:14px; --radius:16px; --r-xl:24px; --shadow:0 1px 2px rgba(36,30,27,.06),0 6px 18px rgba(36,30,27,.06);
  --blanc:#FFFFFF; --voile:rgba(251,247,242,.92);
}
/* Mode sombre : on ne repeint pas la charte, on retourne ses valeurs.
   Le bordeaux est éclairci pour rester lisible sur fond foncé. */
[data-theme="sombre"]{
  --paper:#16130F; --card:#221D18; --ink:#F2EBE3; --muted:#A2958A;
  --line:#352D25; --wine:#D96A6A; --wine-d:#C25A5A; --amber:#E8B45C;
  --green:#6FBF83; --green-s:#1D2A20; --red-s:#2E1D1D;
  --blanc:#221D18; --voile:rgba(22,19,15,.92);
  --shadow:0 1px 2px rgba(0,0,0,.4),0 6px 18px rgba(0,0,0,.34);
}
[data-theme="sombre"] .vp-app{background:var(--paper)}
[data-theme="sombre"] .vp-photo,[data-theme="sombre"] .vp-hero img{filter:brightness(.94)}
[data-theme="sombre"] .vp-add,[data-theme="sombre"] .vp-cta,
[data-theme="sombre"] .vp-btn:not(.ghost),[data-theme="sombre"] .vp-bar{color:#1A1512}
[data-theme="sombre"] .vp-initiale,[data-theme="sombre"] .vp-photo-loupe{color:#1A1512}
[data-theme="sombre"] .vp-note,[data-theme="sombre"] .vp-avert{
  background:#2A2115;border-color:#4A3A22;color:#E8CFA0}
[data-theme="sombre"] .vp-toast{background:#3A322A}
*{box-sizing:border-box}
/* clip et non hidden : « overflow-x:hidden » sur html/body neutralise
   le position:sticky de tous les descendants. */
html,body{overflow-x:clip;max-width:100%}
body{margin:0;background:var(--paper);color:var(--ink);transition:background .2s ease;
  font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;
  -webkit-font-smoothing:antialiased;}
.vp-app{max-width:600px;margin:0 auto;padding:0 14px 120px;position:relative;
  background:radial-gradient(1200px 400px at 50% -80px,#FFF6E9 0%,var(--paper) 62%)}
.vp-app.vp-avec-panier{padding-bottom:140px}
/* la pastille WhatsApp flotte au-dessus du contenu : on réserve
   de quoi faire défiler le dernier produit au-dessus d'elle */
.vp-app.vp-avec-wa{padding-bottom:150px}
.vp-app.vp-avec-panier.vp-avec-wa{padding-bottom:172px}
.vp-admin-icon{position:absolute;top:56px;right:14px;width:38px;height:38px;border-radius:var(--r-sm);
  background:#fff;border:1px solid var(--line);color:var(--muted);display:grid;place-items:center;
  box-shadow:var(--shadow);z-index:10}
.vp-admin-icon:active{transform:scale(.94);color:var(--wine)}
.vp-admin{max-width:760px;}
h1,h2,h3{font-family:'Bricolage Grotesque','Inter',sans-serif;margin:0;letter-spacing:-.01em;}
button{font-family:inherit;cursor:pointer;border:none}
input,select,textarea{font-family:inherit;font-size:16px}

/* header */
/* mini en-tête collant : le compte à rebours ne quitte jamais l'écran */
.vp-mini{position:sticky;top:0;z-index:20;display:flex;align-items:center;
  justify-content:space-between;gap:12px;margin:0 -14px;padding:11px 16px;
  background:var(--voile);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);
  border-bottom:1px solid var(--line)}
.vp-mini-m{font-family:'Bricolage Grotesque','Inter',sans-serif;font-weight:800;font-size:15px;
  min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vp-mini-c{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;
  font-size:12px;font-weight:700;white-space:nowrap}
.vp-mini-c.ouv{color:var(--green)}
.vp-mini-c.fer{color:var(--wine)}

/* align-items:center fait rétrécir chaque enfant à la largeur de son
   contenu : un bloc pleine largeur doit le réclamer lui-même. Et plus
   de retrait latéral ici, sinon ces blocs ne s'alignent pas avec les
   encadrés qui suivent, hors de l'en-tête. */
.vp-head{padding:60px 0 14px;text-align:center;display:flex;flex-direction:column;align-items:center}
.vp-logo{width:84px;height:auto;margin-bottom:10px}
.vp-title{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:31px;
  font-weight:800;line-height:1.02;letter-spacing:-.035em;margin-top:4px}
.vp-status{display:inline-flex;align-items:center;gap:7px;margin-top:14px;padding:8px 14px;
  border-radius:999px;font-size:13px;font-weight:600}
.vp-open{background:var(--green-s);color:var(--green)}
.vp-closed{background:var(--red-s);color:var(--wine)}
.vp-dot{width:8px;height:8px;border-radius:50%;background:currentColor}
.vp-note{margin-top:14px;background:#FFF8EC;border:1px solid #F1DFBC;color:#7A5A20;
  padding:11px 14px;border-radius:var(--r-md);font-size:13.5px;line-height:1.5;text-align:center;width:100%}

/* catégorie + produit */
.vp-cat{display:flex;align-items:center;gap:12px;font-size:13px;font-weight:800;
  letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:24px 4px 10px}
.vp-cat::after{content:'';flex:1;height:1px;
  background:linear-gradient(to right,var(--line),transparent)}
.vp-prod{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
  padding:14px;display:flex;gap:13px;align-items:center;margin-bottom:10px;box-shadow:var(--shadow)}
.vp-emoji{font-size:36px;line-height:1;width:72px;height:72px;display:grid;place-items:center;
  background:var(--paper);border-radius:var(--r-md);flex:0 0 auto}
.vp-photo-wrap{position:relative;flex:0 0 auto;padding:0;background:none;border:none;
  border-radius:var(--r-md);line-height:0;cursor:zoom-in}
.vp-photo{width:72px;height:72px;border-radius:var(--r-md);object-fit:cover;display:block;border:1px solid var(--line)}
.vp-photo-loupe{position:absolute;right:-4px;bottom:-4px;width:21px;height:21px;border-radius:50%;
  background:var(--wine);color:#fff;display:grid;place-items:center;
  border:2px solid var(--card);box-shadow:0 1px 4px rgba(36,30,27,.28)}
.vp-photo-wrap:active .vp-photo{transform:scale(.95);transition:transform .1s ease}
@media (hover:hover) and (pointer:fine){
  .vp-photo-wrap:hover .vp-photo{transform:scale(1.06);transition:transform .15s ease}
}

/* visionneuse plein écran, mobile et ordinateur */
.vp-visionneuse{position:fixed;inset:0;z-index:60;background:rgba(20,16,14,.93);
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;
  padding:22px;cursor:zoom-out;animation:vpfade .16s ease}
.vp-visionneuse img{max-width:min(94vw,720px);max-height:78vh;width:auto;height:auto;
  border-radius:var(--r-md);object-fit:contain;box-shadow:0 18px 50px rgba(0,0,0,.5);cursor:default}
.vp-visionneuse-nom{color:#fff;font-size:15px;font-weight:700;text-align:center;
  max-width:90vw;text-shadow:0 1px 3px rgba(0,0,0,.5)}
.vp-visionneuse-x{position:absolute;top:16px;right:16px;width:42px;height:42px;border-radius:50%;
  background:rgba(255,255,255,.16);color:#fff;font-size:26px;line-height:1;
  display:grid;place-items:center;backdrop-filter:blur(4px)}
.vp-visionneuse-x:active{background:rgba(255,255,255,.3)}
@media (prefers-reduced-motion:reduce){.vp-visionneuse{animation:none}}

/* ===== ALERTE DOUBLON DE COMMANDE ===== */
.vp-cmddbl{position:fixed;inset:0;z-index:70;background:rgba(36,30,27,.55);
  display:flex;align-items:center;justify-content:center;padding:18px;
  animation:vpfade .16s ease;overflow-y:auto}
.vp-cmddbl-boite{background:var(--card);border-radius:var(--radius);max-width:430px;width:100%;
  padding:22px;box-shadow:0 22px 60px rgba(36,30,27,.4);border:1px solid var(--line);
  max-height:calc(100vh - 36px);overflow-y:auto}
.vp-cmddbl-tete{display:flex;gap:12px;align-items:flex-start}
.vp-cmddbl-ico{font-size:30px;line-height:1;flex:0 0 auto}
.vp-cmddbl-boite h3{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:19px;
  line-height:1.25;margin:0}
.vp-cmddbl-txt{color:var(--muted);font-size:14px;line-height:1.6;margin-top:10px}
.vp-cmddbl-cmd{margin-top:14px;padding:12px 14px;border-radius:var(--r-md);
  background:var(--bg);border:1px solid var(--line);font-size:13.5px;line-height:1.65}
.vp-cmddbl-cmd b{font-size:14px}
.vp-cmddbl-cmd ul{margin:6px 0 0;padding-left:18px}
.vp-cmddbl-cmd .tot{margin-top:7px;font-weight:700}
.vp-cmddbl-b{display:flex;flex-direction:column;gap:9px;margin-top:18px}
.vp-cmddbl-b button{width:100%}
@media (prefers-reduced-motion:reduce){.vp-cmddbl{animation:none}}
.vp-pinfo{flex:1;min-width:0}
.vp-pname{font-weight:700;font-size:16px}
.vp-pmeta{color:var(--muted);font-size:13px;margin-top:3px;display:flex;gap:8px;flex-wrap:wrap}
.vp-tag{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-xs);padding:1px 7px;font-size:11.5px}
.vp-price{font-weight:800;color:var(--wine);white-space:nowrap}

/* stepper */
.vp-step{display:flex;align-items:center;gap:0;flex:0 0 auto}
.vp-step button:not(.vp-add){width:34px;height:34px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);font-size:19px;font-weight:700;color:var(--wine);
  display:grid;place-items:center}
.vp-step button:not(.vp-add):active{transform:scale(.94)}
.vp-qty{min-width:46px;text-align:center;font-weight:800;font-variant-numeric:tabular-nums}
.vp-add{background:var(--wine);color:#fff;border-radius:var(--r-sm);padding:9px 14px;font-weight:700;font-size:14px;white-space:nowrap}
.vp-add:active{background:var(--wine-d)}
.vp-unavail{color:var(--muted);font-size:13px;font-style:italic}

/* ticket / panier */
.vp-ticket{position:relative;background:#fffdfa;border:1px solid var(--line);border-radius:var(--radius);
  padding:18px;margin-top:24px;box-shadow:var(--shadow)}
.vp-ticket:before{content:'';position:absolute;left:14px;right:14px;top:0;height:0;
  border-top:2px dashed var(--line)}
.vp-th{font-weight:800;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-bottom:12px}
.vp-line{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px dotted var(--line);font-size:14.5px}
.vp-line .l{color:var(--ink)}
.vp-line .l small{color:var(--muted);display:block;font-size:12px}
.vp-line .r{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap}
.vp-tot{display:flex;justify-content:space-between;margin-top:14px;font-size:18px;font-weight:800}
.vp-tot .r{color:var(--wine);font-variant-numeric:tabular-nums}
/* Petite note sous un total. S'appelait « vp-mini » comme le bandeau
   collant plus haut : les deux règles se mélangeaient et la note
   héritait du fond, du flou et du positionnement de la barre. */
.vp-mininote{color:var(--muted);font-size:12px;margin-top:6px;line-height:1.5}
.vp-trash{background:none;color:var(--muted);font-size:13px;text-decoration:underline;padding:0;margin-top:2px}

/* form */
.vp-field{margin-top:12px}
.vp-label{font-size:13px;font-weight:600;color:var(--muted);margin-bottom:5px;display:block}
.vp-input{width:100%;padding:12px 13px;border:1px solid var(--line);border-radius:var(--r-sm);background:var(--blanc);color:var(--ink)}
.vp-input:focus{outline:none;border-color:var(--wine)}
textarea.vp-input{resize:vertical;min-height:64px}
.vp-cta{width:100%;background:var(--wine);color:#fff;font-weight:800;font-size:16px;
  padding:15px;border-radius:var(--r-md);margin-top:18px}
.vp-cta:disabled{opacity:.45}
.vp-cta:active:not(:disabled){background:var(--wine-d)}

/* confirmation */
.vp-confirm{text-align:center;padding:50px 16px}
.vp-check{width:66px;height:66px;border-radius:50%;background:var(--green-s);color:var(--green);
  display:grid;place-items:center;font-size:34px;margin:0 auto 18px}

/* footer admin link */
.vp-foot{text-align:center;margin-top:36px}
.vp-foot button{background:none;color:var(--muted);font-size:12px;text-decoration:underline}

/* ===== ADMIN ===== */
/* navigation catégorie — desktop : pills, mobile : select */
.vp-cat-nav{position:sticky;top:44px;background:var(--paper);z-index:5;
  padding:2px 0 0;border-bottom:1px solid var(--line)}
.vp-cat-select{width:100%;padding:11px 14px;border:1px solid var(--line);border-radius:var(--r-md);
  background:var(--blanc);color:var(--ink);font-size:15px;font-weight:600;font-family:inherit;
  appearance:none;-webkit-appearance:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%238A7E76' stroke-width='2.5'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 14px center}
.vp-cat-select:focus{outline:none;border-color:var(--wine)}
/* pills — jamais de défilement horizontal : une pastille hors écran
   est introuvable, elles passent donc simplement à la ligne. */
.vp-tabs{display:flex;flex-wrap:wrap;gap:7px;row-gap:7px;
  padding:14px 0 10px;justify-content:flex-start}
/* barre de catégories de la boutique : centrée, les lignes s'équilibrent */
.vp-cat-nav .vp-tabs{justify-content:center;padding:12px 0 11px}
.vp-tab-ico{margin-right:6px;font-size:15px;line-height:1;vertical-align:-0.06em}
.vp-cat-ico{margin-right:7px;font-size:15px;vertical-align:-0.06em}
.vp-tab.tout{font-weight:700}
/* …sauf le sélecteur de catégorie client, remplacé par un menu natif sur mobile */
.vp-cat-nav .vp-tabs{display:none}
@media (min-width:520px){
  .vp-cat-nav .vp-cat-select{display:none}
  .vp-cat-nav .vp-tabs{display:flex}
}
/* navigation principale de l'admin : toujours à portée de pouce */
.vp-nav{position:sticky;top:0;z-index:6;background:var(--paper);
  padding-top:12px;margin-bottom:4px;box-shadow:0 6px 10px -8px rgba(36,30,27,.25)}

/* Sur écran étroit, les onglets s'étirent pour remplir chaque ligne. */
@media (max-width:620px){
  .vp-tabs .vp-tab{flex:1 1 auto;text-align:center;padding:9px 11px;font-size:13.5px}
  .vp-nav{padding-bottom:10px}
}
.vp-tab{white-space:nowrap;padding:8px 14px;border-radius:999px;font-weight:600;font-size:13.5px;
  background:var(--blanc);border:1px solid var(--line);color:#6F635B;
  transition:background .14s ease,color .14s ease,border-color .14s ease}
.vp-tab:hover{border-color:#DCCFC0;color:var(--ink)}
.vp-tab.on{background:var(--wine);color:#fff;border-color:var(--wine);
  box-shadow:0 2px 8px rgba(138,46,46,.22)}
.vp-tab.on .vp-tab-ico{filter:brightness(1.12)}
@media (prefers-reduced-motion:reduce){.vp-tab{transition:none}}
.vp-section{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
  padding:16px;margin-bottom:14px;box-shadow:var(--shadow)}
.vp-srow{display:flex;justify-content:space-between;align-items:center;gap:12px}
.vp-h2{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:19px;
  font-weight:700;letter-spacing:-.02em}
.vp-sub{color:var(--muted);font-size:13px;margin-top:2px}
.vp-btn{background:var(--wine);color:#fff;border-radius:var(--r-sm);padding:10px 14px;font-weight:700;font-size:14px}
.vp-btn.ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}
.vp-btn.green{background:var(--green)}
.vp-btn.sm{padding:7px 11px;font-size:13px}
.vp-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.vp-pill{display:inline-block;background:var(--paper);border:1px solid var(--line);
  border-radius:var(--r-xs);padding:2px 8px;font-size:12px;color:var(--muted)}
.vp-marge{font-size:13px;color:var(--green);font-weight:700}
.vp-cmd{border:1px solid var(--line);border-radius:var(--r-md);padding:13px;margin-bottom:10px;background:var(--blanc)}
.vp-cmd-head{display:flex;justify-content:space-between;align-items:baseline}
.vp-cmd-name{font-weight:800;font-size:15px}
.vp-cmd-time{color:var(--muted);font-size:12px}
.vp-cmd-l{display:flex;justify-content:space-between;font-size:13.5px;padding:4px 0;color:var(--ink)}
.vp-toggle{position:relative;width:48px;height:28px;border-radius:999px;background:var(--line);transition:.2s}
.vp-toggle.on{background:var(--green)}
.vp-toggle:after{content:'';position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;
  background:#fff;transition:.2s;box-shadow:0 1px 3px rgba(0,0,0,.2)}
.vp-toggle.on:after{left:23px}
.vp-empty{text-align:center;color:var(--muted);padding:32px 12px;font-size:14px}

/* ---- bandeau des notifications ----
   Posé par-dessus, jamais dans le flux : il ne doit pas faire
   sauter la page au moment où quelqu'un fait défiler. */
.vp-bp{position:fixed;top:10px;left:10px;right:10px;z-index:60;display:flex;
  align-items:center;gap:8px;padding:10px 12px;border-radius:var(--r-md);
  background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);
  animation:vpbp .36s cubic-bezier(.2,.9,.3,1)}
@keyframes vpbp{from{transform:translateY(-120%);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.vp-bp{animation:none}}
.vp-bp-c{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:0;
  border:none;background:none;text-align:left;cursor:pointer;color:inherit;font:inherit}
.vp-bp-i{flex:0 0 auto;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;
  background:var(--paper);color:var(--wine)}
.vp-bp-t{min-width:0}
.vp-bp-t b{display:block;font-size:13.5px}
.vp-bp-t small{display:block;color:var(--muted);font-size:11.5px;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vp-bp-x{flex:0 0 auto;padding:5px 9px;border:none;border-radius:999px;cursor:pointer;
  background:none;color:var(--muted);font:inherit;font-size:11.5px;text-decoration:underline}

/* ---- feuille des notifications ---- */
.vp-push-l{display:flex;gap:11px;align-items:flex-start;width:100%;text-align:left;
  padding:11px 2px;border:none;border-bottom:1px solid var(--line);background:none;
  cursor:pointer;color:inherit;font:inherit}
.vp-push-l:last-of-type{border-bottom:none}
.vp-push-t b{display:block;font-size:14px;margin-bottom:2px}
.vp-push-t small{display:block;color:var(--muted);font-size:12px;line-height:1.45}
.vp-coche{flex:0 0 auto;width:22px;height:22px;margin-top:1px;border-radius:7px;
  border:2px solid var(--line);display:grid;place-items:center;color:#fff;
  transition:background .14s,border-color .14s}
.vp-coche.on{background:var(--green);border-color:var(--green)}
.vp-reglage-l{display:flex;align-items:center;gap:11px;width:100%;text-align:left;
  cursor:pointer;color:inherit;font:inherit;margin-bottom:14px}
.vp-pastille{flex:0 0 auto;width:9px;height:9px;border-radius:50%;background:var(--line)}
.vp-pastille.on{background:var(--green)}
.vp-push-ios p{color:var(--muted);font-size:13.5px;line-height:1.55;margin:8px 0 14px}

/* ---- écrans vides ---- */
/* ---- résultats de recherche ----
   À plat et classés par pertinence, pas rangés par rubrique : quand
   on cherche, on veut le bon produit, pas une arborescence. */
/* La croix de suppression : rouge, mais discrète tant qu'on ne la
   survole pas. Elle est à côté de « Rupture », pas à sa place. */
.vp-pl-x{flex:0 0 auto;width:28px;height:28px;margin-left:6px;padding:0;
  display:grid;place-items:center;border-radius:50%;cursor:pointer;
  border:1px solid rgba(179,38,30,.3);background:none;color:#B3261E;
  opacity:.75;transition:opacity .14s,background .14s}
.vp-pl-x:hover{opacity:1;background:rgba(179,38,30,.1)}

.vp-resultats{margin-top:4px}
.vp-res-t{font-size:12.5px;color:var(--muted);letter-spacing:.01em;
  padding:2px 2px 10px}
.vp-res-e{opacity:.8}
.vp-tag.cat{background:var(--paper);color:var(--wine);font-weight:700}

.vp-vide{text-align:center;padding:46px 20px 40px;max-width:360px;margin:0 auto}
.vp-vide-img{color:var(--wine);opacity:.32;display:flex;justify-content:center;margin-bottom:16px}
.vp-vide-t{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:19px;font-weight:700;
  letter-spacing:-.015em;margin-bottom:6px}
.vp-vide-s{color:var(--muted);font-size:14px;line-height:1.5}

/* ---- squelettes de la boutique ----
   Même gabarit que les cartes produit : l'œil voit la page se
   remplir au lieu de la voir apparaître d'un coup. */
.vp-skel-carte{display:flex;gap:12px;align-items:center;padding:12px;margin-bottom:10px;
  border:1px solid var(--line);border-radius:var(--radius);background:var(--card)}
.vp-skel-vig{width:62px;height:62px;border-radius:var(--r-md);flex:0 0 auto}
.vp-skel-txt{flex:1;min-width:0}
.vp-skel-l1{height:13px;width:62%;margin-bottom:9px;border-radius:var(--r-xs)}
.vp-skel-l2{height:11px;width:38%;border-radius:var(--r-xs)}
.vp-pre{background:var(--paper);border:1px solid var(--line);border-radius:var(--r-sm);padding:13px;
  font-size:13px;white-space:pre-wrap;font-family:ui-monospace,Menlo,monospace;line-height:1.55;max-height:340px;overflow:auto}
.vp-wline{display:grid;grid-template-columns:1fr 92px;gap:10px;align-items:center;
  padding:9px 0;border-bottom:1px dotted var(--line)}
.vp-wline .nm{font-size:14px}
.vp-wline .nm small{display:block;color:var(--muted);font-size:12px}
.vp-winput{width:100%;padding:9px;border:1px solid var(--line);border-radius:var(--r-sm);text-align:right;font-variant-numeric:tabular-nums}
.vp-gate{max-width:340px;margin:80px auto;text-align:center}
.vp-toast{position:fixed;left:50%;bottom:calc(96px + env(safe-area-inset-bottom,0px));
  transform:translateX(-50%);background:var(--ink);color:#fff;max-width:calc(100% - 28px);
  padding:12px 18px;border-radius:var(--r-md);font-size:14px;z-index:50;text-align:center;
  box-shadow:0 8px 24px rgba(0,0,0,.25);animation:vptoast .2s ease-out}
@keyframes vptoast{from{opacity:0;transform:translate(-50%,8px)}to{opacity:1;transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){.vp-toast{animation:none}}

.vp-col.attente{background:#FFF8EC;border-color:#F0DCBB}
[data-theme="sombre"] .vp-col.attente{background:#2A2318;border-color:#4A3A22}
.vp-col.attente .vp-col-dot{background:var(--amber)}
.vp-col-aide{font-size:12px;color:var(--muted);line-height:1.5;margin:-4px 0 10px}
.vp-attente-pied{display:flex;align-items:center;justify-content:space-between;gap:10px;
  margin:-6px 0 12px;padding:7px 11px;border-radius:0 0 11px 11px;
  background:rgba(224,162,60,.12);font-size:12px;color:var(--muted)}
.vp-attente-pied .pret{color:var(--green);font-weight:700}

/* deux colonnes produits : en vente / désactivés */
.vp-cols{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.vp-col-head{display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:800;
  letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:6px 2px 10px}
.vp-col-count{background:var(--paper);border:1px solid var(--line);border-radius:999px;
  padding:1px 8px;font-size:11.5px;letter-spacing:0;font-weight:700}
.vp-col-dot{width:8px;height:8px;border-radius:50%;background:var(--green);flex:0 0 auto}
.vp-col.off .vp-col-dot{background:var(--line)}
.vp-col.off .vp-cmd{background:#FCFAF7;opacity:.72}
.vp-col.off .vp-cmd:hover{opacity:1}
.vp-col-empty{text-align:center;color:var(--muted);font-size:13px;padding:18px 10px;
  border:1px dashed var(--line);border-radius:var(--r-md)}
@media (max-width:600px){.vp-cols{grid-template-columns:1fr;gap:6px}}

/* champ masqué avec œil d'affichage */
.vp-mdp{position:relative}
.vp-mdp .vp-input{padding-right:46px}
.vp-oeil{position:absolute;right:6px;top:50%;transform:translateY(-50%);
  width:36px;height:36px;border-radius:var(--r-sm);background:none;color:var(--muted);
  display:grid;place-items:center}
.vp-oeil:active{color:var(--wine);background:var(--paper)}

/* pied de page */
.vp-pied{margin-top:34px;padding-top:16px;border-top:1px solid var(--line);text-align:center}
.vp-credit{color:var(--muted);font-size:12.5px}
.vp-credit a{color:var(--wine);font-weight:700;text-decoration:none;
  border-bottom:1px solid rgba(138,46,46,.3);padding-bottom:1px}
.vp-credit a:hover{border-bottom-color:var(--wine)}
.vp-ver{text-align:center;color:var(--muted);font-size:11px;opacity:.55;margin-top:7px}

/* ===== PANIER FLOTTANT (client) ===== */
.vp-backdrop{position:fixed;inset:0;background:rgba(36,30,27,.38);z-index:39;
  animation:vpfade .18s ease}
@keyframes vpfade{from{opacity:0}to{opacity:1}}

.vp-dock{position:fixed;left:50%;transform:translateX(-50%);bottom:0;z-index:40;
  width:100%;max-width:600px;padding:0 14px;
  padding-bottom:calc(12px + env(safe-area-inset-bottom,0px));pointer-events:none}
.vp-dock > *{pointer-events:auto}

.vp-bar{width:100%;background:var(--wine);color:#fff;border-radius:var(--r-md);
  padding:13px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;
  box-shadow:0 10px 30px rgba(36,30,27,.3);
  animation:vppulse .42s cubic-bezier(.34,1.56,.64,1)}
@keyframes vppulse{
  0%{transform:scale(1)}
  38%{transform:scale(1.05);box-shadow:0 14px 36px rgba(138,46,46,.45)}
  100%{transform:scale(1)}
}
@media (prefers-reduced-motion:reduce){.vp-bar{animation:none}}
.vp-bar:active{background:var(--wine-d)}
.vp-bar-l{display:flex;align-items:center;gap:11px;min-width:0}
.vp-bar-ico{position:relative;font-size:23px;line-height:1;flex:0 0 auto}
.vp-bar-badge{position:absolute;top:-7px;right:-11px;min-width:22px;height:22px;padding:0 6px;
  border-radius:999px;background:#fff;color:var(--wine);font-size:12.5px;font-weight:800;
  display:grid;place-items:center;font-family:'Inter',sans-serif;
  box-shadow:0 1px 4px rgba(36,30,27,.3)}
.vp-bar-txt{display:flex;flex-direction:column;line-height:1.25;text-align:left;min-width:0}
.vp-bar-txt b{font-size:15px;font-weight:800}
.vp-bar-txt small{font-size:12px;opacity:.82}
.vp-bar-r{display:flex;align-items:center;gap:7px;font-size:18px;font-weight:800;
  font-family:'Bricolage Grotesque','Inter',sans-serif;letter-spacing:-.02em;
  font-variant-numeric:tabular-nums;white-space:nowrap}
.vp-bar-chev{transition:transform .2s ease;transform:rotate(180deg)}
.vp-bar-chev.on{transform:rotate(0deg)}

.vp-sheet{background:var(--card);border:1px solid var(--line);border-radius:var(--radius);
  padding:16px;margin-bottom:10px;max-height:72vh;overflow-y:auto;
  -webkit-overflow-scrolling:touch;box-shadow:0 -4px 40px rgba(36,30,27,.22);
  animation:vpup .22s cubic-bezier(.22,1,.36,1)}
@keyframes vpup{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:translateY(0)}}
.vp-sheet-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}
.vp-sheet-x{width:32px;height:32px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);color:var(--muted);font-size:19px;line-height:1;
  display:grid;place-items:center;flex:0 0 auto}
.vp-sheet-x:active{background:var(--line)}
.vp-sline{display:grid;grid-template-columns:1fr auto auto;gap:10px;align-items:center;
  padding:9px 0;border-bottom:1px dotted var(--line);font-size:14.5px}
.vp-sline .l{min-width:0}
.vp-sline .l small{color:var(--muted);display:block;font-size:12px}
.vp-sline .r{font-weight:700;font-variant-numeric:tabular-nums;white-space:nowrap;min-width:64px;text-align:right}
.vp-sline .vp-step button{width:30px;height:30px;font-size:17px}
.vp-sline .vp-qty{min-width:34px;font-size:14px}
@media (max-width:380px){
  .vp-sline{grid-template-columns:1fr auto;row-gap:6px}
  .vp-sline .r{grid-column:2;text-align:right}
  .vp-sline .vp-step{grid-column:1/-1;justify-content:flex-start}
}
@media (prefers-reduced-motion:reduce){
  .vp-sheet,.vp-backdrop{animation:none}
  .vp-bar-chev{transition:none}
}

/* avertissement estimation (panier client) */
.vp-avert{margin-top:12px;background:#FFF8EC;border:1px solid #F1DFBC;color:#7A5A20;
  border-radius:var(--r-md);padding:12px 14px;font-size:13px;line-height:1.55}
.vp-avert b{display:inline}
.vp-avert b:first-child{display:block;margin-bottom:4px;font-size:13.5px}

/* liste d'étapes numérotées (réglages) */
.vp-etapes{margin:12px 0 0;padding-left:20px;font-size:13.5px;line-height:1.6;color:var(--ink)}
.vp-etapes li{margin-bottom:9px}
.vp-etapes li::marker{color:var(--wine);font-weight:800}

/* menu déroulant rapide sur la carte produit (catégorie) */
.vp-quick-select{flex:1;min-width:0;padding:7px 28px 7px 9px;border:1px solid var(--line);
  border-radius:var(--r-sm);background:#fff;color:var(--ink);font-family:inherit;font-size:14px;
  appearance:none;-webkit-appearance:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238A7E76' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 9px center}
.vp-quick-select:focus{outline:none;border-color:var(--wine)}

/* bandeau « ta commande est enregistrée » */
.vp-macmd{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;
  margin-top:16px;background:var(--green-s);border:1px solid #CFE3D5;border-radius:var(--r-md);padding:13px 15px}
.vp-macmd.fermee{background:var(--paper);border-color:var(--line)}
.vp-macmd b{display:block;font-size:14.5px;color:var(--ink)}
.vp-macmd small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;line-height:1.45}
.vp-macmd-b{display:flex;gap:8px;flex:0 0 auto}

/* pastille WhatsApp flottante */
.vp-fab-zone{position:fixed;left:50%;transform:translateX(-50%);bottom:0;z-index:38;
  width:100%;max-width:600px;padding:0 14px;
  padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));
  display:flex;justify-content:flex-end;pointer-events:none;
  transition:padding-bottom .22s ease}
.vp-fab-zone.haut{padding-bottom:calc(92px + env(safe-area-inset-bottom,0px))}
.vp-wa-fab{pointer-events:auto;width:52px;height:52px;border-radius:50%;background:#25D366;
  color:#fff;display:grid;place-items:center;text-decoration:none;
  box-shadow:0 6px 18px rgba(37,211,102,.4),0 2px 6px rgba(36,30,27,.2)}
.vp-wa-fab:active{background:#1EBE5B;transform:scale(.93)}
@media (prefers-reduced-motion:reduce){.vp-fab-zone{transition:none}}

/* bouton WhatsApp */
.vp-wa{display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:14px;
  background:#25D366;color:#fff;border-radius:var(--r-md);padding:11px 16px;font-weight:700;
  font-size:14.5px;text-decoration:none;box-shadow:0 2px 8px rgba(37,211,102,.28)}
.vp-wa:active{background:#1EBE5B}
.vp-wa svg{flex:0 0 auto}

/* origine française */
.vp-flag{margin-right:5px;vertical-align:-0.12em;flex:0 0 auto;
  border-radius:var(--r-xs);display:inline-block}
.vp-fr-btn{flex:0 0 auto;width:36px;height:30px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);display:grid;place-items:center;
  filter:grayscale(1);opacity:.45}
.vp-fr-btn .vp-flag{margin:0}
.vp-fr-btn.on{filter:none;opacity:1;background:#fff;border-color:var(--wine)}
.vp-fr-btn:active{transform:scale(.94)}
.vp-fr-case{display:flex;gap:11px;align-items:flex-start;margin-top:12px;padding:12px;
  border:1px solid var(--line);border-radius:var(--r-md);background:#fff;cursor:pointer}
.vp-fr-case.on{background:#F4F7FC;border-color:#CBD8EC}
.vp-fr-case input{width:20px;height:20px;flex:0 0 auto;margin:1px 0 0;accent-color:var(--wine)}
.vp-fr-case small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;line-height:1.45}

/* rupture */
.vp-rupt-pill{background:#FBEDED;border:1px solid #F0CFCF;color:#B3261E;border-radius:var(--r-xs);
  padding:1px 7px;font-size:11px;font-weight:800;letter-spacing:.04em}
.vp-rupt-btn{flex:0 0 auto;padding:6px 10px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);color:var(--muted);font-size:12px;font-weight:700}
.vp-rupt-btn.on{background:#FBEDED;border-color:#F0CFCF;color:#B3261E}
.vp-rupt-case{display:flex;gap:11px;align-items:flex-start;margin-top:12px;padding:12px;
  border:1px solid var(--line);border-radius:var(--r-md);background:#fff;cursor:pointer}
.vp-rupt-case.on{background:#FBEDED;border-color:#F0CFCF}
.vp-rupt-case input{width:20px;height:20px;flex:0 0 auto;margin:1px 0 0;accent-color:#B3261E}
.vp-rupt-case small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;line-height:1.45}
.vp-rupt-note{margin-top:10px;background:#FBEDED;border:1px solid #F0CFCF;color:#B3261E;
  border-radius:var(--r-sm);padding:9px 12px;font-size:13px;font-weight:600}
.vp-wline.rupt{opacity:.75}
.vp-wline.rupt .nm small{color:#B3261E;font-weight:700}
.vp-barre{text-decoration:line-through}

/* doublons */
.vp-doublon{margin-top:10px;background:#FFF8EC;border:1px solid #F1DFBC;color:#7A5A20;
  border-radius:var(--r-md);padding:11px 13px;font-size:13px}
.vp-doublon-l{display:flex;justify-content:space-between;align-items:center;gap:10px;
  margin-top:8px;padding-top:8px;border-top:1px dotted #F1DFBC}
.vp-doublon-l > span{min-width:0}

/* bouton « copier ≈ » */
.vp-approx{flex:0 0 auto;padding:4px 10px;border-radius:var(--r-xs);background:var(--paper);
  border:1px solid var(--line);color:var(--muted);font-size:12px;font-weight:700}
.vp-approx:active{background:var(--line);color:var(--wine)}

/* bascule de vue (pesées) */
.vp-vue{display:flex;gap:6px;margin-top:12px}

/* pastille DLC */
.vp-dlc{display:inline-flex;align-items:center;gap:4px;background:#FFF8EC;border:1px solid #F1DFBC;
  color:#7A5A20;border-radius:var(--r-xs);padding:1px 7px;font-size:11.5px;font-weight:700;white-space:nowrap}
.vp-dlc.urgent{background:var(--red-s);border-color:#F0CFCF;color:var(--wine)}
.vp-dlc.passe{background:var(--paper);border-color:var(--line);color:var(--muted);text-decoration:line-through}
.vp-dlc-edit{display:flex;align-items:center;gap:8px;margin-top:9px;
  padding-top:9px;border-top:1px dotted var(--line)}
.vp-dlc-edit label{font-size:12px;font-weight:700;color:var(--muted);flex:0 0 auto}
.vp-dlc-input{flex:1;min-width:0;padding:7px 9px;border:1px solid var(--line);border-radius:var(--r-sm);
  background:#fff;color:var(--ink);font-family:inherit;font-size:14px}
.vp-dlc-input:focus{outline:none;border-color:var(--wine)}
.vp-dlc-x{width:28px;height:28px;flex:0 0 auto;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);color:var(--muted);font-size:14px;display:grid;place-items:center}

/* sélecteur d'icône */
.vp-emoji-bar{display:flex;gap:10px;align-items:center;margin-bottom:10px}
.vp-emoji-cur{width:46px;height:46px;flex:0 0 auto;border-radius:var(--r-md);background:var(--paper);
  border:1px solid var(--line);display:grid;place-items:center;font-size:26px;line-height:1}
.vp-emoji-box{max-height:230px;overflow-y:auto;border:1px solid var(--line);border-radius:var(--r-md);
  padding:10px;background:#fff;-webkit-overflow-scrolling:touch}
.vp-emoji-grp{font-size:11px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;
  color:var(--muted);margin:8px 2px 6px}
.vp-emoji-box > div:first-child .vp-emoji-grp{margin-top:0}
.vp-emoji-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:6px}
.vp-emoji-btn{height:42px;border-radius:var(--r-sm);background:var(--paper);border:1px solid var(--line);
  font-size:22px;line-height:1;display:grid;place-items:center}
.vp-emoji-btn:active{transform:scale(.92)}
.vp-emoji-btn.on{background:#fff;border-color:var(--wine);box-shadow:0 0 0 2px rgba(138,46,46,.25)}

/* variantes — sélecteur client */
.vp-variante{margin-top:6px;width:100%;max-width:230px;padding:7px 30px 7px 10px;
  border:1px solid var(--line);border-radius:var(--r-sm);background:#fff;color:var(--ink);
  font-family:inherit;font-size:14px;font-weight:600;appearance:none;-webkit-appearance:none;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238A2E2E' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat:no-repeat;background-position:right 10px center}
.vp-variante:focus{outline:none;border-color:var(--wine)}

/* variantes — éditeur admin */
.vp-varbox{margin-top:18px;padding:14px;border:1px dashed var(--line);border-radius:var(--r-md);background:var(--paper)}
.vp-var{background:#fff;border:1px solid var(--line);border-radius:var(--r-sm);padding:11px;margin-top:10px}
.vp-var-tools{display:flex;gap:5px;flex:0 0 auto}
.vp-var-btn{width:32px;height:32px;border-radius:var(--r-sm);background:var(--paper);border:1px solid var(--line);
  color:var(--muted);font-size:15px;font-weight:700;display:grid;place-items:center}
.vp-var-btn:disabled{opacity:.35}
.vp-var-btn.del{color:var(--wine)}
.vp-var-btn:active:not(:disabled){transform:scale(.94)}

/* réponses au questionnaire (admin) */
.vp-rep{border:1px solid var(--line);border-radius:var(--r-md);padding:12px 13px;margin-bottom:9px;background:#fff}
.vp-rep-t{margin:6px 0 4px;font-size:14px;line-height:1.55;white-space:pre-wrap}

/* saisie d'une commande par l'organisateur */
.vp-saisie-ouvrir{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;
  margin-bottom:14px;padding:13px;border-radius:var(--r-md);background:var(--blanc);
  border:1.5px dashed var(--wine);color:var(--wine);font-weight:800;font-size:14.5px}
.vp-saisie-ouvrir span{font-size:18px;line-height:1}
.vp-saisie-ouvrir:active{background:var(--paper)}
.vp-saisie{border-color:var(--wine);box-shadow:0 0 0 1px var(--wine),var(--shadow)}
.vp-saisie-choix{padding:11px 12px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);display:flex;flex-direction:column;gap:8px}
.vp-saisie-q{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.vp-saisie-q .vp-input{width:84px;padding:9px 10px}
.vp-seg button:disabled{opacity:.4}

/* ajout d'une ligne depuis les pesées */
.vp-ajout-b{width:100%;margin-top:10px;padding:11px;border-radius:var(--r-sm);background:var(--blanc);
  border:1.5px dashed var(--wine);color:var(--wine);font-weight:800;font-size:14px}
.vp-ajout-b:active{background:var(--paper)}
.vp-ajout{margin-top:12px;padding:13px;border-radius:var(--r-md);background:var(--paper);
  border:1px solid var(--wine)}
.vp-ajout .vp-pl-g{margin-top:10px}
.vp-ajout .vp-pl-g label span{display:block;font-size:11px;font-weight:700;
  letter-spacing:.03em;text-transform:uppercase;color:var(--muted);margin-bottom:4px}

/* carrousel : filtre et rang */
.vp-tab-car{border-style:dashed;border-color:#E0A23C;color:#B07318}
.vp-tab-car.on{background:linear-gradient(135deg,#E0852C,#C2521A);border-color:#A8440F;
  color:#fff;border-style:solid}
/* ---- pastilles ----
   Même gabarit pour toutes : seule la couleur distingue une pastille
   d'une autre. Neuf variantes avec chacune sa géométrie, c'est ce
   genre d'écart d'un pixel qui donne l'impression de bricolage. */
.vp-badge-car{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:#FFF4E0;border:1px solid #E8C98A;color:#8A5A12;font-size:10px;font-weight:800;
  letter-spacing:.04em;vertical-align:0.08em}
.vp-badge-hors{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:var(--paper);border:1px dashed var(--line);color:var(--muted);font-size:10px;
  font-weight:800;letter-spacing:.04em;vertical-align:0.08em}
[data-theme="sombre"] .vp-badge-car{background:#2A2115;border-color:#4A3A22;color:#E8CFA0}

/* filtre des DLC échues */
.vp-tab-dlc{border-style:dashed;border-color:#F0CFCF;color:#B3261E}
.vp-tab-dlc.on{background:#B3261E;border-color:#B3261E;color:#fff;border-style:solid}

/* quantité partiellement livrée */
.vp-partiel{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;
  background:#FFF4E0;border:1px solid #F0D9AE;color:#8A5A12;font-size:11.5px;font-weight:800}
[data-theme="sombre"] .vp-partiel{background:#2A2115;border-color:#4A3A22;color:#E8CFA0}

/* champs quantité / poids de la saisie */
.vp-saisie-c{display:flex;flex-direction:column;gap:3px}
.vp-saisie-c span{font-size:11px;font-weight:700;letter-spacing:.03em;text-transform:uppercase;color:var(--muted)}
.vp-saisie-c em{font-style:normal;font-size:12px;color:var(--muted)}
.vp-saisie-c .vp-input{width:96px}

/* nom WhatsApp (admin) */
.vp-alias{display:inline-flex;align-items:center;gap:5px;margin:3px 0 1px;padding:1px 8px;
  border-radius:var(--r-xs);background:#E7F7EE;color:#1E7A45;font-size:12px;font-weight:700}
[data-theme="sombre"] .vp-alias{background:#18301F;color:#7FD39C}

/* alerte messages (admin) */
.vp-alerte-msg{width:100%;display:flex;align-items:center;gap:12px;text-align:left;
  margin-bottom:14px;padding:13px 15px;border-radius:var(--r-md);
  background:#F2F6FB;border:1px solid #C9D8EC;color:var(--ink);
  box-shadow:0 2px 10px rgba(60,100,160,.12)}
.vp-alerte-msg b{display:block;font-size:14.5px}
.vp-alerte-msg small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.vp-alerte-ico{font-size:21px;line-height:1;flex:0 0 auto}
[data-theme="sombre"] .vp-alerte-msg{background:#1B2330;border-color:#2C3A50}

/* réponse de l'organisateur (admin) */
.vp-rep.attente{border-left:3px solid #E0A23C}
.vp-rep-admin{margin:8px 0 4px;padding:9px 11px;border-radius:var(--r-sm);
  background:var(--green-s);border:1px solid #CFE3D5}
.vp-rep-admin-l{display:block;font-size:11.5px;font-weight:700;color:var(--green);margin-bottom:3px}
.vp-rep-admin p{margin:0 0 4px;font-size:14px;line-height:1.5;white-space:pre-wrap}
.vp-rep-form{display:flex;flex-direction:column;gap:7px;margin:8px 0 4px}
.vp-rep-form .vp-btn{align-self:flex-end}

/* fil d'échanges (profil client) */
.vp-fil{margin-top:12px;display:flex;flex-direction:column;gap:6px}
.vp-fil-moi,.vp-fil-lui{max-width:88%;padding:9px 12px;border-radius:var(--r-md);font-size:14px;
  line-height:1.5;white-space:pre-wrap}
.vp-fil-moi{align-self:flex-end;background:var(--paper);border:1px solid var(--line);
  border-bottom-right-radius:4px}
.vp-fil-lui{align-self:flex-start;background:var(--green-s);border:1px solid #CFE3D5;
  border-bottom-left-radius:4px}
.vp-fil-d{display:block;font-size:11px;font-weight:700;color:var(--muted);margin-bottom:2px}
.vp-fil-neuf{margin-left:6px;padding:1px 7px;border-radius:999px;background:var(--wine);
  color:#fff;font-size:10px;letter-spacing:.03em}
.vp-fil-attente{align-self:flex-start;font-size:12.5px;color:var(--muted);font-style:italic}

/* pastille de nouvelle réponse sur le bouton de compte */
.vp-initiale{position:relative}
.vp-pastille-neuf{position:absolute;top:-6px;right:-7px;min-width:17px;height:17px;padding:0 4px;
  border-radius:999px;background:#E0852C;color:#fff;font-size:10.5px;font-weight:800;
  display:grid;place-items:center;border:2px solid var(--green-s)}

/* questionnaire client */
.vp-sondage{width:100%;display:flex;align-items:center;gap:12px;text-align:left;
  margin-top:14px;padding:13px 15px;border-radius:var(--r-md);
  background:#F2F6FB;border:1px solid #D4E0EF;color:var(--ink)}
.vp-sondage b{display:block;font-size:14.5px}
.vp-sondage small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.vp-sondage-ico{flex:0 0 auto;font-size:20px;line-height:1}
.vp-sondage-fl{margin-left:auto;color:var(--muted);font-size:22px;line-height:1}
.vp-sondage.fait{background:var(--green-s);border-color:#CFE3D5;font-size:13.5px;line-height:1.5}
.vp-sondage.fait .vp-sondage-ico{color:var(--green);font-weight:800}
.vp-sondage.ouvert{display:block;background:#fff;border-color:var(--line);box-shadow:var(--shadow)}
.vp-sondage-q{margin:10px 0;font-size:14px;line-height:1.55;color:var(--ink)}

/* sélecteur de journée de vente (admin) */
.vp-journee{display:flex;align-items:center;gap:10px;margin-bottom:14px;padding:10px 13px;
  border:1px solid var(--line);border-radius:var(--r-md);background:#fff}
.vp-journee label{font-size:12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;
  color:var(--muted);flex:0 0 auto}
.vp-journee.passee{background:#FFF8EC;border-color:#F1DFBC}
.vp-journee.passee label{color:#7A5A20}

/* promo — commandes admin */
.vp-promo-btn{flex:0 0 auto;width:34px;height:30px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);font-size:14px;line-height:1;display:grid;place-items:center;
  filter:grayscale(1);opacity:.45}
.vp-promo-btn.on{filter:none;opacity:1;background:#FFF4E0;border-color:#E0A23C}
.vp-promo-btn:active{transform:scale(.94)}
.vp-promo-case{display:flex;gap:11px;align-items:flex-start;margin-top:12px;padding:12px;
  border:1px solid var(--line);border-radius:var(--r-md);background:#fff;cursor:pointer}
.vp-promo-case.on{background:#FFF4E0;border-color:#F0D9AE}
.vp-promo-case input{width:20px;height:20px;flex:0 0 auto;margin:1px 0 0;accent-color:#E0852C}
.vp-promo-case small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px;line-height:1.45}

/* liens connexion / inscription */
.vp-auth-liens{position:absolute;top:56px;left:14px;display:flex;gap:7px;z-index:10}
.vp-lien-auth{padding:9px 13px;border-radius:999px;font-size:13px;font-weight:700;
  background:#fff;border:1px solid var(--line);color:var(--ink);box-shadow:var(--shadow);
  white-space:nowrap}
.vp-lien-auth.plein{background:var(--wine);border-color:var(--wine);color:#fff}
.vp-lien-auth:active{transform:scale(.95)}
@media (max-width:380px){.vp-lien-auth{padding:9px 11px;font-size:12.5px}}

/* bascule connexion / inscription */
.vp-seg{display:flex;gap:4px;padding:4px;margin-bottom:6px;border-radius:var(--r-md);
  background:var(--paper);border:1px solid var(--line)}
.vp-seg button{flex:1;padding:9px 8px;border-radius:var(--r-sm);background:transparent;
  color:var(--muted);font-size:13.5px;font-weight:700}
.vp-seg button.on{background:#fff;color:var(--wine);box-shadow:0 1px 3px rgba(36,30,27,.12)}

/* compte client */
.vp-compte-pill{position:absolute;top:56px;left:14px;height:38px;max-width:46%;
  display:flex;align-items:center;gap:8px;padding:0 13px 0 6px;border-radius:999px;
  background:#fff;border:1px solid var(--line);color:var(--muted);
  box-shadow:var(--shadow);z-index:10;font-size:13.5px;font-weight:700}
.vp-compte-pill svg{margin-left:6px;flex:0 0 auto}
.vp-compte-pill.on{border-color:#CFE3D5;background:var(--green-s);color:var(--ink)}
.vp-compte-pill:active{transform:scale(.96)}
.vp-compte-nom{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.vp-initiale{width:28px;height:28px;flex:0 0 auto;border-radius:50%;background:var(--wine);color:#fff;
  display:grid;place-items:center;font-size:13.5px;font-weight:800}
.vp-compte-tete{display:flex;justify-content:space-between;gap:10px;padding:18px 0 14px}
.vp-auth{max-height:82vh}
.vp-identite{display:flex;align-items:center;justify-content:space-between;gap:12px;
  margin-top:14px;padding:11px 13px;border-radius:var(--r-md);background:var(--paper);border:1px solid var(--line)}
.vp-identite b{display:block;font-size:14.5px}
.vp-identite small{display:block;color:var(--muted);font-size:12.5px;margin-top:1px}

/* vignette générée, pour les produits sans photo */
.vp-tuile-sm{width:36px;height:36px;border-radius:var(--r-sm)}
.vp-tuile-sm .vp-tuile-e{font-size:18px}
.vp-tab-photo{border-style:dashed}
.vp-tab-photo.on{background:var(--ink);color:#fff;border-color:var(--ink);border-style:solid}
.vp-tuile{position:relative;width:72px;height:72px;flex:0 0 auto;border-radius:var(--r-md);
  overflow:hidden;display:grid;place-items:center;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}
.vp-tuile-f{position:absolute;inset:0;
  background:repeating-linear-gradient(115deg,rgba(255,255,255,.14) 0 9px,transparent 9px 20px)}
.vp-tuile-e{position:relative;font-size:34px;line-height:1;
  filter:drop-shadow(0 1px 3px rgba(0,0,0,.28))}

/* bascule clair / sombre — l'icône seule ne se comprenait pas,
   le mot visé accompagne donc toujours le pictogramme */
.vp-theme{flex:0 0 auto;display:inline-flex;align-items:center;gap:5px;height:30px;
  padding:0 11px 0 9px;border-radius:999px;background:var(--blanc);
  border:1px solid var(--line);color:var(--muted)}
.vp-theme-ico{font-size:13px;line-height:1}
.vp-theme-txt{font-size:11.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase}
.vp-theme:active{transform:scale(.94)}
@media (max-width:340px){.vp-theme-txt{display:none}.vp-theme{padding:0 9px}}

/* boutique fermée */
.vp-ferme{text-align:center;margin-top:22px;padding:30px 20px;border-radius:var(--radius);
  background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow)}
.vp-ferme-ico{font-size:32px;line-height:1}
.vp-ferme b{display:block;margin-top:10px;font-size:17px}
.vp-ferme small{display:block;margin-top:7px;color:var(--muted);font-size:13.5px;line-height:1.7}
.vp-reouv{display:inline-block;margin-top:8px;color:var(--wine);font-size:14px}
.vp-masque{display:none}

/* dernière ligne droite */
.vp-urgence{display:flex;align-items:center;gap:10px;margin-top:14px;padding:11px 14px;
  border-radius:var(--r-md);background:var(--red-s);border:1px solid #F0CFCF;color:var(--wine);
  font-size:14px}
.vp-urgence b{font-weight:800}
.vp-urgence-ico{font-size:18px;line-height:1;animation:vpbat 1.6s ease-in-out infinite}
.vp-mini-c.presse{color:var(--wine)}
@media (prefers-reduced-motion:reduce){.vp-urgence-ico{animation:none}}

/* ajout direct depuis le carrousel */
.vp-car-bas{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:6px}
.vp-car-bas .lp{margin-top:0}
.vp-car-ajout{flex:0 0 auto;padding:10px 16px;border-radius:var(--r-sm);background:#fff;color:#8A2E2E;
  font-weight:800;font-size:14px;white-space:nowrap;box-shadow:0 3px 12px rgba(0,0,0,.28)}
.vp-car-ajout:active{transform:scale(.95)}
.vp-car-diapo{cursor:pointer}
.vp-car-diapo:focus-visible{outline:3px solid #E0A23C;outline-offset:-3px}

/* fiche désignée depuis le carrousel */
.vp-prod.vp-repere{animation:vprepere 1.8s ease-out}
@keyframes vprepere{
  0%{box-shadow:0 0 0 3px #E0A23C,var(--shadow);border-color:#E0A23C}
  100%{box-shadow:0 0 0 0 rgba(224,162,60,0),var(--shadow);border-color:var(--line)}
}
@media (prefers-reduced-motion:reduce){.vp-prod.vp-repere{animation:none;border-color:#E0A23C}}

/* au-delà de dix promos, un compteur remplace les points */
.vp-car-cpt{margin-top:10px;text-align:center;font-size:12.5px;font-weight:800;
  color:var(--muted);font-variant-numeric:tabular-nums}

/* titre du carrousel */
.vp-car-titre{display:flex;align-items:center;gap:7px;margin:4px 2px 10px;
  font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:22px;font-weight:800;
  letter-spacing:-.02em;line-height:1}
.vp-car-eclair{font-size:20px;animation:vpeclair 2.4s ease-in-out infinite}
.vp-car-mot{background:linear-gradient(135deg,#E0852C 0%,#C2521A 100%);
  -webkit-background-clip:text;background-clip:text;color:transparent}
[data-theme="sombre"] .vp-car-mot{background:linear-gradient(135deg,#F0B429 0%,#E0852C 100%);
  -webkit-background-clip:text;background-clip:text}
@keyframes vpeclair{0%,86%,100%{opacity:1;transform:scale(1)}90%{opacity:.35;transform:scale(1.18)}}
@media (prefers-reduced-motion:reduce){.vp-car-eclair{animation:none}}

/* carrousel des promos — flèches et points rendent visible ce qui est hors écran */
/* ===== PRODUIT ÉPUISÉ ===== */
.vp-prod.epuise{opacity:.62}
.vp-prod.epuise .vp-pname{text-decoration:line-through;text-decoration-thickness:1.5px}
.vp-prod.epuise .vp-photo,.vp-prod.epuise .vp-tuile{filter:grayscale(1)}
.vp-badge-epuise{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:#EFE9E3;border:1px solid #DCD2C7;color:#6B625B;font-size:10px;font-weight:800;
  letter-spacing:.04em;vertical-align:.08em}
[data-theme="sombre"] .vp-badge-epuise{background:#332C27;border-color:#4A413A;color:#B9ADA3}
.vp-reste{margin-top:5px;font-size:12px;font-weight:800;color:#9A4A12}
[data-theme="sombre"] .vp-reste{color:#F0B183}

/* ===== FERMETURE EXCEPTIONNELLE ===== */
.vp-conges{display:flex;gap:13px;align-items:flex-start;margin-top:14px;padding:14px 16px;
  border-radius:var(--r-md);background:#FFF4E2;border:1px solid #F0D7AC;color:#6E4A14}
.vp-conges.ferme{background:#F6EEF6;border-color:#DDC9DD;color:#5A3A5A}
[data-theme="sombre"] .vp-conges{background:#2E2415;border-color:#4F3D1E;color:#F0CE97}
[data-theme="sombre"] .vp-conges.ferme{background:#2B1F2B;border-color:#4A354A;color:#E2BDE2}
.vp-conges-ico{font-size:25px;line-height:1.1;flex:0 0 auto}
.vp-conges b{display:block;font-size:15px;line-height:1.35}
.vp-conges small{display:block;margin-top:5px;font-size:12.5px;line-height:1.55;opacity:.9}
.vp-conges-motif{margin-top:3px;font-size:13px;font-style:italic}

/* ===== RAYONS PAR CATÉGORIE =====
   Un défilement horizontal de petites cartes, un par catégorie.
   Donne un aperçu de chaque rayon sans noyer la page : avec 500
   produits, une liste verticale complète est inutilisable. */
.vp-rayon{margin-top:26px}
.vp-rayon-sep{margin:30px 2px 4px;padding-top:16px;border-top:1px solid var(--line);
  font-size:12.5px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;
  color:var(--muted);text-align:center}
.vp-rayon-t{display:flex;align-items:center;gap:9px;margin:0 2px 11px}
.vp-rayon-ico{font-size:22px;line-height:1;flex:0 0 auto}
.vp-rayon-nom{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:18px;
  font-weight:700;letter-spacing:-.01em;min-width:0;overflow:hidden;
  text-overflow:ellipsis;white-space:nowrap}
.vp-rayon-nb{font-size:12px;font-weight:800;color:var(--muted);flex:0 0 auto}
.vp-rayon-voir{margin-left:auto;flex:0 0 auto;padding:6px 12px;border-radius:999px;
  background:var(--blanc);border:1px solid var(--line);color:var(--wine);
  font-size:12.5px;font-weight:800;white-space:nowrap}
.vp-rayon-voir:active{background:var(--paper);transform:scale(.96)}

.vp-rail{display:flex;gap:11px;overflow-x:auto;scroll-snap-type:x proximity;
  -webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 2px 6px}
.vp-rail::-webkit-scrollbar{display:none}

.vp-rail-c{flex:0 0 150px;scroll-snap-align:start;background:var(--card);
  border:1px solid var(--line);border-radius:var(--r-md);overflow:hidden;
  display:flex;flex-direction:column;text-align:left;position:relative}
.vp-rail-c:active{transform:scale(.98)}
.vp-rail-img{width:100%;aspect-ratio:1/1;object-fit:cover;background:var(--paper);
  display:block}
.vp-rail-vide{width:100%;aspect-ratio:1/1;display:grid;place-items:center;
  position:relative;overflow:hidden}
.vp-rail-emoji{font-size:40px;line-height:1;position:relative;z-index:1;
  filter:drop-shadow(0 2px 4px rgba(36,30,27,.18))}
.vp-rail-b{padding:9px 10px 10px;display:flex;flex-direction:column;gap:5px;flex:1}
.vp-rail-nom{font-size:13px;font-weight:700;line-height:1.3;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vp-rail-prix{font-size:14px;font-weight:800;color:var(--wine);margin-top:auto}
.vp-rail-unite{font-size:11px;font-weight:600;color:var(--muted)}
.vp-rail-plus{position:absolute;top:7px;right:7px;width:31px;height:31px;border-radius:50%;
  background:var(--wine);color:#fff;font-size:19px;line-height:1;display:grid;
  place-items:center;box-shadow:0 2px 8px rgba(36,30,27,.28)}
.vp-rail-plus:active{transform:scale(.9)}
.vp-rail-eti{position:absolute;top:7px;left:7px;padding:2px 7px;border-radius:999px;
  background:var(--wine);color:#fff;font-size:10px;font-weight:800;letter-spacing:.03em}
.vp-rail-eti.neuf{background:var(--green)}

.vp-car{position:relative;margin-top:20px}
.vp-car-piste{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;
  border-radius:var(--radius);box-shadow:0 10px 30px rgba(36,30,27,.16);
  scrollbar-width:none;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}
.vp-car-piste::-webkit-scrollbar{display:none}
.vp-car-diapo{flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always;
  border-radius:0;box-shadow:none}
.vp-car-fl{position:absolute;top:calc(50% + 2px);transform:translateY(-50%);
  width:38px;height:38px;border-radius:50%;z-index:3;
  background:rgba(255,255,255,.9);color:#241E1B;display:grid;place-items:center;
  box-shadow:0 2px 10px rgba(0,0,0,.22);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
.vp-car-fl.g{left:10px}
.vp-car-fl.d{right:10px}
.vp-car-fl:active{transform:translateY(-50%) scale(.9)}
/* au-delà d'une dizaine de promos, les points ne suffisent plus à
   se repérer : on affiche aussi le rang en clair */
.vp-car-rang{position:absolute;top:10px;right:10px;z-index:3;padding:3px 10px;
  border-radius:999px;background:rgba(20,16,14,.55);color:#fff;
  font-size:11.5px;font-weight:800;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
.vp-car-pts{display:flex;justify-content:center;gap:6px;margin-top:10px;flex-wrap:wrap}
.vp-car-pts button{width:7px;height:7px;padding:0;border-radius:999px;background:var(--line);
  transition:width .2s ease,background .2s ease}
.vp-car-pts button.on{width:20px;background:var(--wine)}
@media (prefers-reduced-motion:reduce){.vp-car-pts button{transition:none}}

/* vitrine des promos : une grande en tête, les suivantes côte à côte */
.vp-vitrine{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px}
.vp-vitrine .grand{grid-column:1 / -1}
.vp-vitrine.n2 .petit{grid-column:1 / -1}

.vp-hero{position:relative;display:block;width:100%;padding:0;margin:0;
  border:none;border-radius:var(--radius);overflow:hidden;aspect-ratio:2.15/1;
  box-shadow:0 10px 30px rgba(36,30,27,.16);cursor:pointer}
.vp-hero.petit{aspect-ratio:1.15/1;border-radius:var(--radius);box-shadow:0 6px 18px rgba(36,30,27,.14)}
.vp-vitrine.n2 .vp-hero.petit{aspect-ratio:2.15/1}
.vp-hero.petit .txt{padding:11px 12px}
.vp-hero.petit .eti{font-size:9.5px;padding:3px 8px}
.vp-hero.petit h2{font-size:14.5px;margin-top:6px;
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.vp-hero.petit .lp{gap:6px;margin-top:4px;flex-wrap:wrap}
.vp-hero.petit .lp .ba{font-size:11.5px}
.vp-hero.petit .lp .ac{font-size:15px}
.vp-hero:active{transform:scale(.99)}
.vp-hero img{width:100%;height:100%;object-fit:cover;display:block}
.vp-hero .voile{position:absolute;inset:0;
  background:linear-gradient(to top,rgba(20,14,12,.88) 0%,rgba(20,14,12,.25) 52%,transparent 78%)}
.vp-hero .txt{position:absolute;left:0;right:0;bottom:0;padding:15px 18px;color:#fff;text-align:left}
.vp-hero .eti{display:inline-flex;align-items:center;gap:5px;padding:4px 11px;border-radius:999px;
  background:linear-gradient(135deg,#F0B429,#E0852C);font-size:11px;font-weight:800;letter-spacing:.06em}
.vp-hero h2{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:23px;margin-top:9px;
  text-shadow:0 2px 12px rgba(0,0,0,.4);line-height:1.15}
.vp-hero .lp{display:flex;align-items:baseline;gap:9px;margin-top:6px}
.vp-hero .lp .ba{text-decoration:line-through;opacity:.7;font-size:15px}
.vp-hero .lp .ac{font-size:21px;font-weight:800}
@media (max-width:380px){.vp-hero h2{font-size:20px}}

/* prix barré */
.vp-prix-barre{margin-right:7px;color:var(--muted);text-decoration:line-through;
  font-size:13.5px;font-weight:600}
.vp-remise{display:inline-block;margin-right:7px;padding:1px 7px;border-radius:var(--r-xs);
  background:var(--red-s);color:var(--wine);font-size:11.5px;font-weight:800}

/* demandes de produits hors catalogue */
.vp-demande-lien{width:100%;display:flex;align-items:center;gap:12px;text-align:left;
  margin-top:20px;padding:13px 15px;border-radius:var(--r-md);background:var(--card);
  border:1px dashed var(--line);color:var(--ink)}
.vp-demande-lien b{display:block;font-size:14.5px}
.vp-demande-lien small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.vp-badge-dem{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:#3B5B8C;color:#fff;font-size:10px;font-weight:800;letter-spacing:.05em;
  vertical-align:0.08em}
.vp-demandes{margin-top:14px;padding:12px 13px;border-radius:var(--r-md);
  background:#F2F6FB;border:1px dashed #C9D8EC}
[data-theme="sombre"] .vp-demandes{background:#1B2330;border-color:#2C3A50}
.vp-demandes > b{display:block;font-size:13.5px}
.vp-demandes > small{display:block;color:var(--muted);font-size:12px;margin-top:2px;line-height:1.45}
.vp-demande-l{display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:8px 0;border-bottom:1px dotted var(--line);font-size:14px}
.vp-demande-l .l{min-width:0}
.vp-demande-l .l small{display:block;color:var(--muted);font-size:12px;margin-top:1px}
.vp-demande-x{width:28px;height:28px;flex:0 0 auto;border-radius:var(--r-sm);background:var(--blanc);
  border:1px solid var(--line);color:var(--muted);font-size:16px;display:grid;place-items:center}
.vp-demande-f{margin-top:10px;display:flex;flex-direction:column;gap:8px}
.vp-demande-q{display:grid;grid-template-columns:72px 1fr auto;gap:8px;align-items:center}
.vp-demande-q .vp-input{padding:9px 10px;font-size:15px}

/* suggestions de produits déjà proposés */
.vp-sugg{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.vp-sugg-t{width:100%;font-size:11.5px;font-weight:700;color:var(--muted)}
.vp-sugg-b{padding:6px 11px;border-radius:999px;background:var(--blanc);
  border:1px solid var(--line);color:var(--ink);font-size:13px;font-weight:600}
.vp-sugg-b:active{background:var(--paper);transform:scale(.96)}

/* reformulation d'une demande (pesées) */
.vp-reform{margin-top:10px;padding:10px 11px;border-radius:var(--r-sm);
  background:#F2F6FB;border:1px solid #C9D8EC}
[data-theme="sombre"] .vp-reform{background:#1B2330;border-color:#2C3A50}
.vp-reform-o{display:block;font-size:12.5px;color:var(--muted);margin-bottom:8px;line-height:1.45}
.vp-reform-o i{color:var(--ink);font-style:italic}
.vp-reform label{display:block}
.vp-reform label span{display:block;font-size:11px;font-weight:700;letter-spacing:.03em;
  text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.vp-reform .vp-input{padding:9px 11px;font-size:15px}

/* rappel des produits habituels */
.vp-oublis{margin-top:14px;padding:12px 13px;border-radius:var(--r-md);
  background:var(--paper);border:1px dashed var(--line)}
.vp-oublis > b{display:block;font-size:13px;margin-bottom:8px;color:var(--ink)}
.vp-oubli-l{display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:7px 0;border-top:1px dotted var(--line);font-size:14px}
.vp-oubli-l .l{min-width:0}
.vp-oubli-l .l small{display:block;color:var(--muted);font-size:12px;margin-top:1px}
.vp-oubli-l .vp-add{padding:7px 12px;font-size:13px}

/* étoile favori */
.vp-etoile{position:absolute;top:8px;right:9px;width:30px;height:30px;border-radius:50%;
  background:rgba(255,255,255,.92);border:1px solid var(--line);color:#C9BCAE;
  font-size:17px;line-height:1;display:grid;place-items:center;z-index:4}
.vp-etoile.on{color:#E0A23C;border-color:#F0D9AE;background:#FFF8EC}
.vp-etoile:active{transform:scale(.9)}
.vp-prod{position:relative}
.vp-prod .vp-pinfo{padding-right:26px}

/* badge nouveauté */
.vp-badge-neuf{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  font-size:10.5px;font-weight:800;letter-spacing:.05em;color:#fff;background:var(--green);
  vertical-align:0.08em}

/* commandes hors horaires */
.vp-badge-pre{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:#EEEBFA;border:1px solid #D7D1EE;color:#4F3F8F;font-size:10px;font-weight:800;
  letter-spacing:.04em;vertical-align:0.08em}
[data-theme="sombre"] .vp-badge-pre{background:#241F38;border-color:#3B3356;color:#B9AEE8}

.vp-badge-dbl{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  background:#FFF1E6;border:1px solid #FBD4B4;color:#9A4A12;font-size:10px;font-weight:800;
  letter-spacing:.04em;vertical-align:0.08em}
[data-theme="sombre"] .vp-badge-dbl{background:#36220F;border-color:#5A3A19;color:#F0B183}

.vp-prec{display:flex;align-items:flex-start;gap:12px;margin-top:14px;padding:13px 15px;
  border-radius:var(--r-md);background:#F2F0FB;border:1px solid #D7D1EE;color:var(--ink)}
.vp-prec b{display:block;font-size:14.5px}
.vp-prec small{display:block;color:var(--muted);font-size:13px;margin-top:3px;line-height:1.55}
.vp-prec small b{display:inline;color:var(--ink)}
.vp-prec-ico{font-size:21px;line-height:1;flex:0 0 auto}
[data-theme="sombre"] .vp-prec{background:#1E1B2B;border-color:#342E48}
.vp-prec-panier{margin-top:12px;padding:12px 14px;border-radius:var(--r-md);
  background:#F2F0FB;border:1px solid #D7D1EE;font-size:13px;line-height:1.6;color:var(--muted)}
.vp-prec-panier > b{display:block;margin-bottom:3px;font-size:13.5px;color:var(--ink)}
.vp-prec-panier b{color:var(--ink)}
[data-theme="sombre"] .vp-prec-panier{background:#1E1B2B;border-color:#342E48}

/* rubriques dépliables */
.vp-rub{margin-top:8px}
.vp-rub-t{width:100%;display:flex;align-items:center;gap:11px;padding:14px 4px;
  background:none;color:var(--muted);text-align:left}
.vp-rub-ico{font-size:23px;line-height:1;flex:0 0 auto}
.vp-rub-nom{font-size:13.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;
  white-space:nowrap}
.vp-rub-nb{flex:0 0 auto;min-width:22px;padding:1px 8px;border-radius:999px;
  background:var(--paper);border:1px solid var(--line);color:var(--muted);
  font-size:11.5px;font-weight:700;letter-spacing:0}
.vp-rub-trait{flex:1;height:1px;background:linear-gradient(to right,var(--line),transparent)}
.vp-rub-ch{flex:0 0 auto;transition:transform .2s ease}
.vp-rub-t.on{color:var(--ink)}
.vp-rub-t.on .vp-rub-nb{background:var(--wine);border-color:var(--wine);color:#fff}
.vp-rub-t.on .vp-rub-ch{transform:rotate(180deg)}
.vp-rub-t:active{opacity:.6}
.vp-rub-c{animation:vpdeplie .18s ease-out}
@keyframes vpdeplie{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}
.vp-rub-tout{text-align:right;margin-top:14px}
@media (prefers-reduced-motion:reduce){
  .vp-rub-ch{transition:none}
  .vp-rub-c{animation:none}
}

/* compteur de visiteurs (admin) */
/* ---- bandeau de la commande groupée ----
   Vert profond pour trancher avec le papier, doré pour le temps
   qui reste. Le chiffre est en Bricolage, comme les titres. */
.vp-coll{width:100%;margin:14px 0 0;padding:17px 16px 15px;border-radius:var(--radius);
  background:#0C2F23;color:#F1EDE6;text-align:left}
.vp-coll.presse{background:#481A1A}
.vp-coll.presse .vp-coll-t{color:#FFD4A3}
.vp-coll.presse .vp-coll-j i{background:#EFA059}
.vp-coll.presse .vp-coll-s{color:#DCBCA8}
.vp-coll-h{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.vp-coll-t{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:42px;
  font-weight:800;letter-spacing:-.045em;line-height:.95}
.vp-coll-s{font-size:13px;color:#A8BDB2;font-weight:500}
.vp-coll-j{height:7px;border-radius:999px;background:rgba(241,237,230,.16);
  margin-top:15px;overflow:hidden}
.vp-coll-j i{display:block;height:100%;border-radius:999px;background:#C8A24A;
  transition:width .6s ease}
.vp-coll-b{display:flex;justify-content:space-between;gap:10px;font-size:10.5px;
  color:#A8BDB2;margin-top:6px}
.vp-coll-v{display:flex;align-items:center;gap:10px;margin-top:16px;padding-top:14px;
  border-top:1px solid rgba(241,237,230,.14)}
.vp-coll-pi{display:flex;flex:0 0 auto}
.vp-coll-pi span{width:32px;height:32px;border-radius:50%;display:flex;
  align-items:center;justify-content:center;font-size:11.5px;font-weight:800;
  border:2px solid #0C2F23;margin-left:-10px;color:#10281E}
.vp-coll-pi span:first-child{margin-left:0}
.vp-coll-pi .plus{background:rgba(241,237,230,.16);color:#F1EDE6;font-weight:700}
.vp-coll-n{font-size:12.5px;color:#CFE0D6;line-height:1.35;flex:1 1 auto}
.vp-coll-n b{color:#F1EDE6}
/* La pastille d'ouverture vit DANS le bandeau. Sur le bandeau vert
   d'origine elle doit s'éclaircir ; sur les habillages clairs, où le
   bandeau est blanc, du texte crème serait invisible — elle garde donc
   ses couleurs normales. */
.vp-coll .vp-status{margin-top:0;border-color:transparent}
:root:not([data-style]) .vp-coll .vp-status{background:rgba(241,237,230,.1);color:#F1EDE6}
@media (prefers-reduced-motion:reduce){.vp-coll-j i{transition:none}}

/* ---- le mot de l'organisateur ----
   Il vit dans le bandeau, sous le décompte : c'est le même sujet,
   ça ne mérite pas un deuxième encadré. */
.vp-coll-mot{display:flex;gap:11px;align-items:flex-start;margin-top:14px;
  padding-top:13px;border-top:1px solid rgba(241,237,230,.14);text-align:left}
.vp-coll-mot .a{width:26px;height:26px;border-radius:50%;background:#C8A24A;color:#10281E;
  font-size:11.5px;font-weight:800;display:flex;align-items:center;justify-content:center;
  flex:0 0 auto}
.vp-coll-mot .t{font-size:12.5px;line-height:1.45;color:#CFE0D6}

/* ============================================================
   DEUX HABILLAGES D'ESSAI
   On ne redessine pas la boutique : on pose un attribut sur la page
   et on surcharge ce qui donne son caractère — fonds, bordures,
   ombres, arrondis. Le balisage, lui, ne bouge pas d'une ligne, donc
   revenir en arrière est instantané.
   Les couleurs sont écartées quand le mode sombre est actif : les
   deux attributs vivent sur le même élément, et sans ce garde-fou
   l'habillage repeindrait la nuit en blanc.
============================================================ */

/* ---- 1. ÉPURE — aucune boîte, des filets, du blanc ---- */
:root:not([data-theme="sombre"])[data-style="epure"]{
  --paper:#FCFBF9; --card:#FFFFFF; --ink:#1A1917; --muted:#8C8780;
  --line:#E7E3DC; --radius:10px; --shadow:none;
}
[data-style="epure"] .vp-prod{border:none;border-bottom:1px solid var(--line);
  border-radius:0;box-shadow:none;background:transparent;margin-bottom:0;padding:15px 2px}
[data-style="epure"] .vp-section{background:transparent;border:none;box-shadow:none;
  border-top:1px solid var(--line);border-radius:0;padding:16px 2px}
[data-style="epure"] .vp-photo,[data-style="epure"] .vp-tuile{border-radius:var(--r-sm)}
[data-style="epure"] .vp-tag{border-radius:var(--r-xs)}
[data-style="epure"] .vp-add{background:transparent;color:var(--ink);
  border:1px solid #DCD6CD;font-weight:600;border-radius:var(--r-sm)}
[data-style="epure"] .vp-cta,[data-style="epure"] .vp-btn{border-radius:var(--r-sm)}
[data-style="epure"] .vp-title{font-family:'Inter',sans-serif;font-weight:700;letter-spacing:-.03em}
[data-style="epure"] .vp-h2{font-family:'Inter',sans-serif;font-weight:600;letter-spacing:-.02em}
/* le bandeau perd sa boîte : il devient le haut de la page */
[data-style="epure"] .vp-coll{background:transparent;color:var(--ink);
  border-radius:0;padding:16px 2px 0}
[data-style="epure"] .vp-coll.presse{background:transparent}
[data-style="epure"] .vp-coll.presse .vp-coll-t,
[data-style="epure"] .vp-coll.presse .vp-coll-s{color:var(--wine)}
[data-style="epure"] .vp-coll-t{font-family:'Inter',sans-serif;font-weight:600;
  font-size:44px;letter-spacing:-.045em}
[data-style="epure"] .vp-coll-s{color:var(--muted)}
[data-style="epure"] .vp-coll-j{height:2px;border-radius:0;background:#EEEAE3}
[data-style="epure"] .vp-coll-j i{border-radius:0;background:var(--wine)}
[data-style="epure"] .vp-coll-b{color:#A09A92}
[data-style="epure"] .vp-coll-v,[data-style="epure"] .vp-coll-mot{border-top-color:#EEEAE3}
[data-style="epure"] .vp-coll-n{color:var(--muted)}
[data-style="epure"] .vp-coll-n b{color:var(--ink)}
[data-style="epure"] .vp-coll-mot .t{color:#55504A}
[data-style="epure"] .vp-coll-mot .a{background:transparent;color:var(--muted);
  border:1px solid var(--line)}
[data-style="epure"] .vp-coll-pi span{border-color:#FCFBF9;color:#2A2622}
[data-style="epure"] .vp-bar{background:#FFFFFF;color:var(--ink);border:1px solid var(--line);
  border-radius:var(--r-sm);box-shadow:0 4px 18px rgba(36,30,27,.09);animation:none}
[data-style="epure"] .vp-bar-r{color:var(--wine);font-family:'Inter',sans-serif;font-weight:700}
[data-style="epure"] .vp-bar-badge{background:var(--wine);color:#fff}

/* ---- 2. FLOTTANT — des surfaces qui lévitent ---- */
:root:not([data-theme="sombre"])[data-style="flottant"]{
  --paper:#F2F0EC; --card:#FFFFFF; --ink:#1F1D1A; --muted:#8B857D;
  --line:#E9E5DE; --radius:22px;
  --shadow:0 1px 2px rgba(31,29,26,.04),0 8px 22px rgba(31,29,26,.06);
}
[data-style="flottant"] .vp-prod{border:none;border-radius:var(--radius);box-shadow:var(--shadow);padding:12px}
[data-style="flottant"] .vp-section{border:none;border-radius:var(--r-xl);box-shadow:var(--shadow)}
[data-style="flottant"] .vp-photo,[data-style="flottant"] .vp-tuile{border-radius:var(--radius)}
[data-style="flottant"] .vp-tag{border-radius:999px}
[data-style="flottant"] .vp-add{border-radius:999px;padding:10px 18px}
[data-style="flottant"] .vp-cta{border-radius:999px;padding:16px}
[data-style="flottant"] .vp-btn{border-radius:999px}
[data-style="flottant"] .vp-input,[data-style="flottant"] .vp-quick-select{border-radius:var(--r-md)}
[data-style="flottant"] .vp-coll{background:var(--card);color:var(--ink);
  border-radius:var(--r-xl);box-shadow:var(--shadow)}
[data-style="flottant"] .vp-coll.presse{background:var(--card)}
[data-style="flottant"] .vp-coll.presse .vp-coll-t{color:var(--wine)}
[data-style="flottant"] .vp-coll-s{color:var(--muted)}
[data-style="flottant"] .vp-coll-j{background:#EFEBE4}
[data-style="flottant"] .vp-coll-j i{background:var(--wine)}
[data-style="flottant"] .vp-coll-b{color:#A39C93}
[data-style="flottant"] .vp-coll-v,[data-style="flottant"] .vp-coll-mot{border-top-color:#EFEBE4}
[data-style="flottant"] .vp-coll-n{color:#6E6860}
[data-style="flottant"] .vp-coll-n b{color:var(--ink)}
[data-style="flottant"] .vp-coll-mot .t{color:#57524B}
[data-style="flottant"] .vp-coll-mot .a{background:#C8A24A;color:#2A2015}
[data-style="flottant"] .vp-coll-pi span{border-color:#FFFFFF;color:#2A2622}
[data-style="flottant"] .vp-bar{border-radius:999px;box-shadow:0 6px 22px rgba(138,46,46,.3)}

/* ---- fiche produit en feuille ----
   Le geste qui distingue le plus une application d'une page web :
   le contenu monte par-dessus, on le repousse pour revenir. */
.vp-fiche{position:fixed;left:50%;bottom:0;z-index:41;width:100%;max-width:600px;
  max-height:88vh;overflow-y:auto;overscroll-behavior:contain;background:var(--card);
  border-radius:var(--r-xl) var(--r-xl) 0 0;box-shadow:0 -8px 40px rgba(36,30,27,.26);
  transform:translateX(-50%);animation:vpmonte .26s cubic-bezier(.2,.9,.3,1);
  padding-bottom:calc(18px + env(safe-area-inset-bottom,0px))}
@keyframes vpmonte{from{transform:translate(-50%,100%)}to{transform:translate(-50%,0)}}
@media (prefers-reduced-motion:reduce){.vp-fiche{animation:none}}
.vp-fiche-g{display:block;width:42px;height:4px;border-radius:999px;background:var(--line);
  margin:10px auto 12px;border:none;padding:0}
.vp-fiche-img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;background:var(--paper)}
.vp-fiche-tuile{width:100%;aspect-ratio:4/3;display:grid;place-items:center;font-size:72px}
.vp-fiche-c{padding:16px 18px 0}
.vp-fiche-n{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:22px;
  font-weight:700;letter-spacing:-.02em;line-height:1.2}
.vp-fiche-p{display:flex;align-items:baseline;gap:9px;margin-top:9px;flex-wrap:wrap}
.vp-fiche-p .ac{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:27px;
  font-weight:800;letter-spacing:-.03em;color:var(--wine)}
.vp-fiche-l{display:flex;gap:7px;flex-wrap:wrap;margin-top:11px}
.vp-fiche-d{font-size:13px;color:var(--muted);line-height:1.5;margin-top:12px}
.vp-fiche-q{display:flex;align-items:center;gap:14px;margin-top:16px}
.vp-fiche-q button{width:46px;height:46px;border-radius:var(--r-md);border:1px solid var(--line);
  background:var(--paper);color:var(--ink);font-size:22px;line-height:1}
.vp-fiche-q button:disabled{opacity:.35}
.vp-fiche-q .n{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:21px;
  font-weight:800;min-width:46px;text-align:center}
.vp-fiche-b{display:flex;gap:9px;margin-top:16px}
.vp-fiche-b .vp-cta{margin-top:0}
/* le nom du produit ouvre sa fiche */
.vp-pname-b{background:none;border:none;padding:0;margin:0;font:inherit;color:inherit;
  text-align:left;cursor:pointer}
.vp-pname-b:active{color:var(--wine)}

/* ---- frise de suivi d'une commande ---- */
.vp-frise{margin-top:14px}
.vp-frise-e{display:flex;gap:13px;align-items:flex-start;position:relative;padding-bottom:17px}
.vp-frise-e:last-child{padding-bottom:0}
.vp-frise-e:not(:last-child)::before{content:'';position:absolute;left:8px;top:21px;bottom:3px;
  width:2px;background:var(--line);border-radius:var(--r-xs)}
.vp-frise-e.ok:not(:last-child)::before{background:var(--green)}
.vp-frise-p{width:18px;height:18px;border-radius:50%;flex:0 0 auto;margin-top:2px;
  border:2px solid var(--line);background:var(--card);display:grid;place-items:center;
  font-size:10px;line-height:1;color:#fff}
.vp-frise-e.ok .vp-frise-p{background:var(--green);border-color:var(--green)}
.vp-frise-e.en .vp-frise-p{border-color:var(--wine);box-shadow:0 0 0 3px rgba(138,46,46,.14)}
.vp-frise-t{font-size:13.5px;font-weight:700;line-height:1.25}
.vp-frise-e:not(.ok) .vp-frise-t{color:var(--muted);font-weight:600}
.vp-frise-d{font-size:11.5px;color:var(--muted);margin-top:2px;line-height:1.35}

/* ---- squelettes de chargement ----
   Un bloc gris qui a la forme de ce qui arrive se lit comme « ça
   charge » ; le mot « Chargement… » se lit comme « ça rame ». */
.vp-skel{border-radius:var(--radius);background:var(--line);opacity:.55;
  animation:vpskel 1.3s ease-in-out infinite}
@keyframes vpskel{0%,100%{opacity:.35}50%{opacity:.7}}
@media (prefers-reduced-motion:reduce){.vp-skel{animation:none}}
.vp-skel-logo{width:84px;height:84px;border-radius:50%;margin:60px auto 12px}
.vp-skel-titre{width:62%;height:30px;margin:0 auto 16px;border-radius:var(--r-sm)}
.vp-skel-band{height:168px;margin-bottom:22px}
.vp-skel-prod{height:100px;margin-bottom:10px}

/* la pastille du panier tressaute quand elle change */
.vp-bar-badge{animation:vppop .34s cubic-bezier(.34,1.56,.64,1)}
@keyframes vppop{0%{transform:scale(.6)}60%{transform:scale(1.22)}100%{transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.vp-bar-badge{animation:none}}

/* combien de voisins ont pris ce produit — jamais lesquels */
.vp-voisins{margin-top:5px;font-size:12px;font-weight:700;color:var(--green)}

/* ---- produit phare ----
   Un seul produit, en tête de boutique, pour une grosse promo. Tout
   ce qui est gros ici doit rester lisible sur un écran de téléphone :
   l'image occupe la largeur, le prix est le deuxième élément lu. */
.vp-phare{position:relative;margin:16px 0 2px;border-radius:var(--radius);overflow:hidden;
  background:var(--card);border:1px solid var(--line);box-shadow:var(--shadow);text-align:left}
.vp-phare-haut{position:relative;display:block;width:100%;padding:0;border:none;
  background:none;cursor:pointer}
.vp-phare-img{width:100%;aspect-ratio:16/10;object-fit:cover;display:block}
.vp-phare-tuile{width:100%;aspect-ratio:16/10;display:grid;place-items:center;font-size:74px}
.vp-phare-remise{position:absolute;top:12px;right:12px;padding:7px 12px;border-radius:999px;
  background:var(--wine);color:#fff;font-family:'Bricolage Grotesque','Inter',sans-serif;
  font-size:16px;font-weight:800;letter-spacing:-.02em;box-shadow:0 4px 14px rgba(0,0,0,.22)}
.vp-phare-c{padding:14px 16px 16px}
.vp-phare-e{display:inline-block;padding:4px 11px;border-radius:999px;background:var(--wine);
  color:#fff;font-size:10px;font-weight:800;letter-spacing:.09em;text-transform:uppercase}
.vp-phare-n{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:21px;font-weight:700;
  letter-spacing:-.02em;line-height:1.2;margin-top:9px}
.vp-phare-p{display:flex;align-items:baseline;gap:10px;margin-top:8px;flex-wrap:wrap}
.vp-phare-p .ac{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:30px;
  font-weight:800;letter-spacing:-.03em;color:var(--wine)}
.vp-phare-b{display:flex;gap:9px;margin-top:13px}
.vp-phare-b .vp-cta{margin-top:0;flex:1}

/* ---- page d'accueil, boutique réservée aux membres ----
   Elle doit donner envie d'entrer, pas ressembler à une porte close.
   Le dégradé chaud et le grand titre font le travail ; tout le reste
   tient en deux boutons. */
.vp-porte{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;
  align-items:center;justify-content:center;padding:40px 22px calc(28px + env(safe-area-inset-bottom,0px));
  text-align:center;background:
    radial-gradient(120% 90% at 50% -10%, #FFF3E2 0%, rgba(255,243,226,0) 62%),
    radial-gradient(90% 70% at 110% 108%, #F6E3E3 0%, rgba(246,227,227,0) 60%),
    var(--paper)}
[data-theme="sombre"] .vp-porte{background:
  radial-gradient(120% 90% at 50% -10%, #2A2016 0%, rgba(42,32,22,0) 62%),
  radial-gradient(90% 70% at 110% 108%, #2A1A1A 0%, rgba(42,26,26,0) 60%),
  var(--paper)}
.vp-porte-in{width:100%;max-width:380px}
.vp-porte-logo{width:92px;height:auto;margin:0 auto 14px;display:block}
.vp-porte-t{font-family:'Bricolage Grotesque','Inter',sans-serif;font-size:38px;
  font-weight:800;letter-spacing:-.04em;line-height:1}
.vp-porte-s{font-size:14.5px;color:var(--muted);line-height:1.5;margin-top:12px}
.vp-porte-chip{display:inline-flex;align-items:center;gap:8px;margin-top:18px;
  padding:9px 15px;border-radius:999px;background:var(--card);border:1px solid var(--line);
  font-size:12.5px;font-weight:600;box-shadow:var(--shadow)}
.vp-porte-chip i{width:8px;height:8px;border-radius:50%;background:var(--green);
  flex:0 0 auto;font-style:normal}
.vp-porte-chip.off i{background:var(--muted)}
.vp-porte-b{display:flex;flex-direction:column;gap:10px;margin-top:26px}
.vp-porte-lien{background:none;border:none;color:var(--muted);font-size:13px;
  text-decoration:underline;padding:10px;cursor:pointer}
.vp-porte-p{font-size:12px;color:var(--muted);line-height:1.5;margin-top:22px}
.vp-badge-rang{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;
  font-size:11.5px;font-weight:700;letter-spacing:.02em;vertical-align:middle;
  background:rgba(0,0,0,.06);color:var(--muted)}
.vp-lieu-tabs{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.vp-lieu-r{display:flex;align-items:center;gap:8px;margin:8px 0 2px}
.vp-lieu-e{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}
.vp-lieu-s{flex:0 0 auto;font:inherit;font-weight:700;font-size:13px;padding:4px 10px;
  border:1px solid var(--line);border-radius:999px;background:var(--card);color:inherit;
  cursor:pointer}
.vp-lieu-s:disabled{opacity:.5;cursor:default}
.vp-panier-d{flex-basis:100%;margin-top:8px;padding:10px 12px;
  border-radius:var(--r-md);background:rgba(0,0,0,.04)}
.vp-panier-l{display:flex;gap:8px;align-items:baseline;padding:3px 0;font-size:14px}
.vp-panier-l b{flex:0 0 auto;min-width:46px}
.vp-porte-srv{background:none;border:0;padding:0;font:inherit;color:inherit;
  opacity:.7;cursor:pointer;text-decoration:underline}
.vp-porte-f{font-size:11.5px;color:var(--muted);margin-top:26px}
.vp-porte-f a{color:inherit}

/* ---- rappel de la commande déjà passée ----
   Visible pendant qu'on fait ses courses, pas seulement au moment de
   valider : c'est là qu'on se demande « est-ce que j'avais pris du
   poulet ? ». */
.vp-deja{margin-top:14px;padding:13px 15px;border-radius:var(--radius);
  background:#F1F6F1;border:1px solid #D7E5D7;color:#2F4A33;text-align:left}
[data-theme="sombre"] .vp-deja{background:#1C2820;border-color:#2F4535;color:#CFE3D3}
.vp-deja-t{font-size:13.5px;font-weight:700;line-height:1.3}
.vp-deja-l{display:flex;justify-content:space-between;gap:10px;font-size:12.5px;
  padding:5px 0;border-top:1px solid rgba(47,74,51,.12)}
[data-theme="sombre"] .vp-deja-l{border-top-color:rgba(207,227,211,.14)}
.vp-deja-l:first-of-type{border-top:none}
.vp-deja-l b{white-space:nowrap}
.vp-deja-x{background:none;border:none;color:inherit;font-size:12.5px;font-weight:700;
  text-decoration:underline;padding:4px 0;cursor:pointer}

/* avertissement DLC : le produit ne tiendra pas jusqu'au retrait */
.vp-dlcav{margin-top:6px;padding:7px 10px;border-radius:var(--r-sm);background:#FFF4E2;
  border:1px solid #F0DCB6;color:#7A5518;font-size:12px;line-height:1.4}
[data-theme="sombre"] .vp-dlcav{background:#2C2214;border-color:#4C3A1E;color:#E8C98F}

.vp-live{display:flex;align-items:center;gap:8px;margin-bottom:14px;padding:9px 13px;
  border-radius:var(--r-sm);background:var(--blanc);border:1px solid var(--line);
  color:var(--muted);font-size:13px;font-weight:600}
.vp-live.on{background:var(--green-s);border-color:#CFE3D5;color:var(--green)}
.vp-live-pt{width:8px;height:8px;border-radius:50%;background:var(--line);flex:0 0 auto}
.vp-live.on .vp-live-pt{background:var(--green);animation:vpbat 2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.vp-live.on .vp-live-pt{animation:none}}
.vp-social-sep{opacity:.5}

/* preuve sociale */
.vp-social{display:flex;align-items:center;gap:7px;flex-wrap:wrap;margin-top:14px;padding:9px 13px;
  border-radius:var(--r-sm);background:var(--green-s);border:1px solid #CFE3D5;
  color:var(--green);font-size:13px;font-weight:600}
.vp-social-pt{width:8px;height:8px;border-radius:50%;background:var(--green);
  animation:vpbat 2s ease-in-out infinite}
@keyframes vpbat{0%,100%{opacity:1}50%{opacity:.35}}
@media (prefers-reduced-motion:reduce){.vp-social-pt{animation:none}}

/* rappel de la dernière commande */
.vp-rappel{width:100%;display:flex;align-items:center;gap:12px;text-align:left;
  margin-top:14px;padding:13px 15px;border-radius:var(--r-md);background:#fff;
  border:1px solid var(--line);box-shadow:var(--shadow);color:var(--ink)}
.vp-rappel b{display:block;font-size:14.5px}
.vp-rappel small{display:block;color:var(--muted);font-size:12.5px;margin-top:2px}
.vp-rappel-ico{flex:0 0 auto;font-size:21px;line-height:1}
.vp-rappel:active{transform:scale(.99);background:var(--paper)}

/* rubrique promos vide */
.vp-promo-vide{text-align:center;margin-top:20px;padding:26px 18px;border-radius:var(--r-md);
  background:#FFF8EC;border:1px dashed #F0D9AE}
.vp-promo-vide b{display:block;margin-top:8px;font-size:15px;color:#7A5A20}
.vp-promo-vide small{display:block;margin-top:4px;color:var(--muted);font-size:13px}

/* onglet et badge PROMOS */
.vp-tab-promo{background:linear-gradient(135deg,#F0B429,#E0852C);border-color:#D3791F;
  color:#fff;font-weight:800;letter-spacing:.02em;
  box-shadow:0 2px 8px rgba(224,133,44,.32)}
.vp-tab-promo:hover{border-color:#C26C18;color:#fff}
.vp-tab-promo.on{background:linear-gradient(135deg,#E0852C,#C2521A);border-color:#A8440F;
  box-shadow:0 3px 12px rgba(194,82,26,.45)}
.vp-tab-nb{margin-left:6px;background:rgba(255,255,255,.28);border-radius:999px;
  padding:1px 7px;font-size:11.5px;font-weight:800}
.vp-eclair{margin-right:5px;font-size:13px;vertical-align:-0.05em}
.vp-badge-promo{display:inline-flex;align-items:center;margin-left:6px;padding:1px 8px;
  border-radius:999px;font-size:10.5px;font-weight:800;letter-spacing:.05em;color:#fff;
  background:linear-gradient(135deg,#F0B429,#E0852C);vertical-align:0.08em}
.vp-badge-promo .vp-eclair{margin-right:3px;font-size:11px}

/* ligne de saisie des pesées */
.vp-pl{border:1px solid var(--line);border-radius:var(--r-md);padding:11px 12px;margin-bottom:10px;background:#fff}
.vp-pl.rupt{background:#FDF6F6;border-color:#F0CFCF}
.vp-pl-h{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
.vp-pl-h .nm{min-width:0;font-size:14.5px;font-weight:600}
.vp-pl-h .nm small{display:block;color:var(--muted);font-size:12px;font-weight:400;margin-top:2px}
.vp-pl-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:8px;margin-top:10px}
.vp-pl-g label{display:block;min-width:0}
.vp-pl-g label span{display:block;font-size:11px;font-weight:700;letter-spacing:.03em;
  text-transform:uppercase;color:var(--muted);margin-bottom:4px}
.vp-pl-g input:disabled{background:var(--paper);color:var(--muted)}
.vp-pl-f{display:flex;align-items:baseline;justify-content:space-between;gap:10px;
  margin-top:9px;padding-top:8px;border-top:1px dotted var(--line);font-size:13px;color:var(--muted)}
.vp-pl-f b{font-size:15.5px;color:var(--wine);font-variant-numeric:tabular-nums}
.vp-groupe-prix{display:grid;grid-template-columns:1fr 92px 92px;gap:8px;align-items:center;
  margin:10px 0 12px;padding:9px 11px;border-radius:var(--r-sm);background:var(--paper);
  border:1px solid var(--line);font-size:12.5px;font-weight:600;color:var(--muted)}
@media (max-width:430px){
  .vp-groupe-prix{grid-template-columns:1fr 1fr;row-gap:6px}
  .vp-groupe-prix > span{grid-column:1/-1}
}

/* liste d'encaissement (pesées) */
.vp-liste{margin-top:12px;border:1px solid var(--line);border-radius:var(--r-md);overflow:hidden}
.vp-liste-l{display:flex;justify-content:space-between;align-items:center;gap:12px;
  padding:10px 13px;font-size:14.5px;border-bottom:1px solid var(--line);background:#fff}
.vp-liste-l:nth-child(even){background:var(--paper)}
.vp-liste-l b{font-variant-numeric:tabular-nums;white-space:nowrap}
.vp-liste-l.tot{border-bottom:none;border-top:2px solid var(--ink);background:#fff;font-weight:800}
.vp-liste-l.tot b{color:var(--wine)}

/* ligne de résultats de recherche (boutique) */
.vp-resultats{display:flex;align-items:center;flex-wrap:wrap;gap:2px;
  margin-top:14px;color:var(--muted);font-size:13.5px}

/* barre de recherche produits */
.vp-search{position:relative;margin-bottom:12px}
.vp-cat-nav .vp-search{margin:10px 0 0}
.vp-cat-nav .vp-search + .vp-cat-select{margin-top:10px}
.vp-search .vp-input{padding-left:40px;padding-right:38px}
.vp-search-ico{position:absolute;left:13px;top:50%;transform:translateY(-50%);
  color:var(--muted);pointer-events:none;display:grid;place-items:center}
.vp-search-clear{position:absolute;right:8px;top:50%;transform:translateY(-50%);
  width:26px;height:26px;border-radius:50%;background:var(--paper);border:1px solid var(--line);
  color:var(--muted);font-size:15px;line-height:1;display:grid;place-items:center}
.vp-search-clear:active{background:var(--line)}

/* repérage du produit qu'on vient de modifier */
.vp-cmd.vp-flash{animation:vpflash 1.5s ease-out}
@keyframes vpflash{
  0%{box-shadow:0 0 0 3px rgba(138,46,46,.4);border-color:var(--wine)}
  100%{box-shadow:0 0 0 0 rgba(138,46,46,0);border-color:var(--line)}
}
@media (prefers-reduced-motion:reduce){
  .vp-cmd.vp-flash{animation:none;border-color:var(--wine)}
}

@media (max-width:430px){.vp-grid2{grid-template-columns:1fr}}
`;

/* ============================================================
   APP
============================================================ */
export default function App() {
  const [view, setView] = useState(
    typeof window === 'undefined' ? 'client'
      : window.location.hash.includes('admin') ? 'admin'
      : window.location.hash.includes('patrice') ? 'fournisseur'
      : 'client'
  );
  const [settings, setSettings] = useState(null);
  const [produits, setProduits] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [toast, setToast] = useState('');
  // Visiteurs connectés, via Realtime Presence : rien n'est écrit en base,
  // chaque navigateur s'annonce et disparaît de lui-même à la fermeture.
  const [enLigne, setEnLigne] = useState(0);
  const [session, setSession] = useState(null);
  const [recuperation, setRecuperation] = useState(false);
  const [profil, setProfil] = useState(null);
  const [profilCharge, setProfilCharge] = useState(false);

  const showToast = (t) => { setToast(t); setTimeout(() => setToast(''), 2200); };

  // session du client + sa fiche
  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((evenement, s) => {
      sessionRef.current = s || null;
      setSession(s || null);
      /* Le lien de récupération reçu par mail ouvre l'app avec une
         session spéciale. Sans ce branchement, il ne se passait rien :
         la personne atterrissait sur la boutique sans comprendre. */
      if (evenement === 'PASSWORD_RECOVERY') setRecuperation(true);
    });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const chargerProfil = async () => {
    const uid = session && session.user && session.user.id;
    if (!uid) { setProfil(null); setProfilCharge(true); return; }
    setProfilCharge(false);
    // maybeSingle : l'absence de fiche est un cas normal (inscription
    // interrompue), pas une erreur à remonter
    const { data } = await supabase.from('viande_clients').select('*').eq('id', uid).maybeSingle();
    setProfil(data || null);
    setProfilCharge(true);
  };
  useEffect(() => { chargerProfil();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // compteur de présence — l'organisateur ne se compte pas comme visiteur
  useEffect(() => {
    if (!supabase) return;
    const moi = `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const ch = supabase.channel('viande_presence', { config: { presence: { key: moi } } });
    const compter = () => {
      try {
        const etat = ch.presenceState();
        const n = Object.values(etat)
          .flat()
          .filter((p) => p && p.role === 'client').length;
        setEnLigne(n);
      } catch (e) { /* canal fermé */ }
    };
    ch.on('presence', { event: 'sync' }, compter)
      .on('presence', { event: 'join' }, compter)
      .on('presence', { event: 'leave' }, compter)
      .subscribe((statut) => {
        if (statut === 'SUBSCRIBED') {
          ch.track({ role: view === 'admin' ? 'admin' : 'client', depuis: Date.now() });
        }
      });
    return () => { supabase.removeChannel(ch); };
  }, [view]);

  // horloge (countdown)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // routing par hash
  useEffect(() => {
    const onHash = () => setView(
      window.location.hash.includes('admin') ? 'admin'
        : window.location.hash.includes('patrice') ? 'fournisseur'
        : 'client'
    );
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // chargement initial + realtime produits/settings
  /* La boutique ne télécharge QUE les produits publiés. Sans ce
     filtre, chaque visiteur recevrait aussi les centaines de produits
     en attente de préparation — à chaque visite et à chaque
     rafraîchissement — pour un catalogue qu'il ne verra jamais.
     L'admin, lui, a besoin de tout voir. */
  const vueRef = useRef(view);
  const sessionRef = useRef(null);
  /* Tant que le catalogue n'est pas revenu, la boutique ne doit pas
     annoncer « aucun produit » : c'est faux, et ça se lit comme une
     panne. On distingue donc « vide » de « pas encore là ». */
  const [catalogueCharge, setCatalogueCharge] = useState(false);
  const loadBase = async () => {
    if (!supabase) return;
    const { data: s } = await supabase.from('viande_settings').select('*').eq('id', 1).single();
    if (s) setSettings(s);
    /* Dans l'espace de Patrice, le catalogue n'est PAS chargé. Son écran
       ne l'affiche pas, mais le charger suffirait à envoyer tes prix de
       vente dans son navigateur : il suffit d'ouvrir les outils de
       développement pour les y lire. On ne les envoie donc pas. */
    if (vueRef.current === 'fournisseur') { setProduits([]); setCatalogueCharge(true); return; }
    /* Même raisonnement derrière la porte : inutile d'envoyer le
       catalogue au navigateur de quelqu'un qui ne doit pas le voir. */
    if (vueRef.current === 'client' && s && s.acces_membres && !sessionRef.current) {
      setProduits([]); setCatalogueCharge(true); return;
    }
    const pourAdmin = vueRef.current === 'admin';
    let req = supabase.from('viande_produits').select('*').order('ordre');
    if (!pourAdmin) req = req.eq('brouillon', false);
    let { data: p, error } = await req;
    // colonne absente (migration pas encore passée) : on reprend tout
    // plutôt que de laisser la boutique vide
    if (error && !pourAdmin) {
      const retour = await supabase.from('viande_produits').select('*').order('ordre');
      p = retour.data;
    }
    if (p) setProduits(p);
    setCatalogueCharge(true);
  };
  /* ---- quantités déjà commandées ----
     Calculées par la base, qui seule peut additionner les commandes
     de tout le monde. On ne reçoit qu'un total par produit : aucun
     nom, aucun montant, rien qui trahisse qui a commandé quoi. */
  const [commandees, setCommandees] = useState({});
  // combien de voisins ont pris ce produit — jamais QUI
  const [voisinsProduit, setVoisinsProduit] = useState({});
  const chargerCommandees = async () => {
    if (!supabase || !settings || !settings.date_vente) return;
    const { data, error } = await supabase.rpc('quantites_commandees', { p_date: settings.date_vente });
    if (error) return;                       // migration pas encore passée : stock ignoré
    const m = {};
    const v = {};
    (data || []).forEach((r) => {
      m[String(r.produit_id)] = Number(r.commande) || 0;
      v[String(r.produit_id)] = Number(r.voisins) || 0;   // absent avant la migration : 0
    });
    setCommandees(m);
    setVoisinsProduit(v);
  };
  useEffect(() => {
    chargerCommandees();
    if (!supabase) return;
    // le stock doit bouger dès qu'une commande part, chez tout le monde
    const ch = supabase.channel('viande_stock')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_commande_lignes' }, chargerCommandees)
      .subscribe();
    const t = setInterval(chargerCommandees, 60000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings && settings.date_vente]);

  // changer de vue change ce qu'il faut charger
  useEffect(() => {
    vueRef.current = view;
    loadBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  // se connecter ouvre la porte : le catalogue doit alors être chargé
  useEffect(() => {
    sessionRef.current = session;
    loadBase();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session && session.user.id]);
  useEffect(() => {
    loadBase();
    if (!supabase) return;
    const ch = supabase
      .channel('viande_base')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_produits' }, loadBase)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_settings' }, loadBase)
      .subscribe();
    // Le temps réel (postgres_changes) fait déjà le travail. Ce rechargement
    // n'est qu'un filet de sécurité pour les mobiles qui coupent la
    // connexion en arrière-plan : une fois par minute suffit largement,
    // et ça divise par cinq la bande passante consommée par visiteur.
    const poll = setInterval(loadBase, 60000);
    return () => { supabase.removeChannel(ch); clearInterval(poll); };
  }, []);

  /* La journée de vente suit l'horloge. Jusqu'ici elle changeait à
     minuit ; avec heure_bascule réglée, elle passe à la prochaine
     journée de vente dès l'heure choisie, pour qu'une commande
     tardive n'atterrisse pas sur la liste déjà imprimée.
     On recalcule à chaque minute (now), sinon un onglet resté
     ouvert toute la soirée ne verrait jamais l'heure tourner. */
  useEffect(() => {
    if (!supabase || !settings) return;
    const cible = jourVenteCourant(settings.heure_bascule);
    if (settings.date_vente === cible) return;
    supabase.from('viande_settings').update({ date_vente: cible }).eq('id', 1)
      .then(() => loadBase());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings && settings.date_vente, settings && settings.heure_bascule, now]);

  // Jour de la semaine en temps réel (0=dim, 6=sam)
  const jourSemaine = useMemo(() => new Date(now).getDay(), [now]);
  const estSemaine = jourSemaine >= 1 && jourSemaine <= 5;
  const ferie = useMemo(() => nomJourFerie(new Date(now)), [now]);

  // Horaires calculés sur AUJOURD'HUI (pas sur date_vente stockée)
  const { ouvertureAt, fermetureAt } = useMemo(() => {
    if (!settings) return { ouvertureAt: null, fermetureAt: null };
    try {
      const d = new Date(now);
      return {
        // le dimanche, l'ouverture est fixée à midi
        ouvertureAt: horodatage(d, heureOuvertureDu(d, settings.heure_ouverture, settings.heure_dimanche)),
        fermetureAt: horodatage(d, settings.heure_fermeture || '19:30'),
      };
    } catch (e) { return { ouvertureAt: null, fermetureAt: null }; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, now]);

  // jour ouvrable au sens du retrait du lendemain
  const jourOuvert = useMemo(() => jourCommandable(new Date(now)), [now]);
  // ouverture exceptionnelle, valable pour la seule journée choisie
  const forcee = !!settings
    && settings.ouverture_forcee_le === aujourdhuiStr();
  const prochaineAt = useMemo(
    () => (settings
      ? prochaineOuverture(now, settings.heure_ouverture, settings.heure_fermeture, settings.heure_dimanche)
      : null),
    [now, settings],
  );

  // Ouvert si :
  //   - semaine : vente_active=true ET dans les horaires (auto)
  //   - weekend : vente_active=true ET dans les horaires (manuel requis)
  // fermeture exceptionnelle : elle prime sur tout le reste, y
  // compris sur une ouverture forcée — si tu es en congés, tu l'es.
  const conges = useMemo(() => infoFermeture(settings, now), [settings, now]);

  /* Pendant une fermeture programmée, la « prochaine ouverture » n'est
     pas celle du calendrier habituel : c'est la reprise. Sans ça l'app
     annonçait deux dates contradictoires — la reprise dans le bandeau,
     et le calendrier ordinaire juste en dessous. */
  /* Boutique réservée aux membres : la porte remplace la boutique.
     L'admin et l'espace de Patrice ne sont pas concernés, ils ont
     leur propre clé. */
  const porteFermee = view === 'client'
    && !!settings && !!settings.acces_membres && !session;

  const prochaineReelle = useMemo(() => {
    if (!settings) return null;
    if (!(conges && conges.bloque)) return prochaineAt;
    const depart = Math.max(now, conges.retour.getTime());
    return prochaineOuverture(depart, settings.heure_ouverture, settings.heure_fermeture, settings.heure_dimanche)
      || horodatage(conges.retour,
        heureOuvertureDu(conges.retour, settings.heure_ouverture, settings.heure_dimanche));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings, conges, prochaineAt, now]);

  const ouvert = !!settings?.vente_active
    && !(conges && conges.bloque)
    && (forcee || (
      jourOuvert
      && (!ouvertureAt || now >= ouvertureAt)
      && (!fermetureAt || now < fermetureAt)
    ));

  if (!supabase) return <SetupScreen />;
  if (!settings) {
    return (
      <div className="vp-app" aria-busy="true" aria-label="Chargement de la boutique">
        <div className="vp-skel vp-skel-logo" />
        <div className="vp-skel vp-skel-titre" />
        <div className="vp-skel vp-skel-band" />
        <div className="vp-skel vp-skel-prod" />
        <div className="vp-skel vp-skel-prod" />
        <div className="vp-skel vp-skel-prod" />
      </div>
    );
  }

  return (
    <>
      <style>{CSS}</style>
      {toast && <div className="vp-toast">{toast}</div>}
      {recuperation && (
        <EcranNouveauMdp showToast={showToast} onFini={() => setRecuperation(false)} />
      )}

      {view === 'fournisseur' ? (
        <Fournisseur settings={settings} showToast={showToast} />
      ) : porteFermee ? (
        <PageAccueil settings={settings} ouvert={ouvert}
          prochaineAt={prochaineReelle} showToast={showToast} />
      ) : view === 'admin' ? (
        <Admin
          settings={settings} produits={produits} ouvert={ouvert}
          estSemaine={estSemaine} enLigne={enLigne} commandees={commandees}
          reload={loadBase} showToast={showToast}
        />
      ) : (
        <Client
          settings={settings} produits={produits} now={now} catalogueCharge={catalogueCharge}
          fermetureAt={fermetureAt} ouvertureAt={ouvertureAt} ouvert={ouvert}
          estSemaine={estSemaine} ferie={ferie} jourOuvert={jourOuvert} prochaineAt={prochaineReelle}
          forcee={forcee} conges={conges} commandees={commandees}
          voisinsProduit={voisinsProduit}
          rechargerStock={chargerCommandees} showToast={showToast}
          enLigne={enLigne}
          session={session} profil={profil} profilCharge={profilCharge} chargerProfil={chargerProfil}
        />
      )}
    </>
  );
}

/* ============================================================
   QUESTIONNAIRE CLIENT
   Affiché sur la boutique quand il est activé dans l'admin.
============================================================ */
function Sondage({ settings, showToast, session, profil, onConnexion }) {
  const [ouvert, setOuvert] = useState(false);
  const [reponse, setReponse] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState(() => aDejaRepondu(settings.date_vente));

  if (!settings.sondage_actif) return null;
  const connecte = !!(session && session.user && profil);

  const envoyer = async () => {
    if (!connecte) { onConnexion(); return; }
    if (reponse.trim().length < 2) { showToast('Écris ton message avant d\'envoyer'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.from('viande_sondage_reponses').insert({
        user_id: session.user.id,
        nom: profil.nom,
        reponse: reponse.trim(),
        date_vente: settings.date_vente,
      });
      if (error) throw error;
      marquerRepondu(settings.date_vente);
      setFait(true);
      setOuvert(false);
      setReponse('');
    } catch (e) {
      showToast(messageErreur(e) || 'Envoi impossible — réessaie');
    } finally { setEnvoi(false); }
  };

  if (fait) {
    return (
      <div className="vp-sondage fait">
        <span className="vp-sondage-ico">✓</span>
        <div>
          {settings.sondage_merci || 'Merci de ta réponse !'}
          <small style={{ marginTop: 4 }}>
            Tu retrouveras la réponse de l'organisateur dans ton profil.{' '}
            <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setFait(false)}>
              Écrire autre chose
            </button>
          </small>
        </div>
      </div>
    );
  }

  if (!ouvert) {
    return (
      <button className="vp-sondage" onClick={() => (connecte ? setOuvert(true) : onConnexion())}>
        <span className="vp-sondage-ico">💬</span>
        <div>
          <b>{settings.sondage_titre || 'Ton avis nous intéresse'}</b>
          <small>
            {connecte ? 'Tu cherches un produit en particulier ?'
              : 'Connecte-toi pour nous écrire — on te répond dans ton profil'}
          </small>
        </div>
        <span className="vp-sondage-fl">›</span>
      </button>
    );
  }

  return (
    <div className="vp-sondage ouvert">
      <div className="vp-srow" style={{ alignItems: 'flex-start' }}>
        <b style={{ fontSize: 15 }}>{settings.sondage_titre || 'Ton avis nous intéresse'}</b>
        <button className="vp-sheet-x" onClick={() => setOuvert(false)} aria-label="Fermer">×</button>
      </div>
      <p className="vp-sondage-q">{settings.sondage_question}</p>
      <textarea className="vp-input" value={reponse} rows={4}
        onChange={(e) => setReponse(e.target.value)} placeholder="Écris ici…" />
      <div className="vp-sub" style={{ marginTop: 6 }}>
        Envoyé au nom de <b>{profil.nom}</b>. La réponse apparaîtra dans ton profil.
      </div>
      <button className="vp-cta" disabled={envoi} onClick={envoyer}>
        {envoi ? 'Envoi…' : 'Envoyer'}
      </button>
    </div>
  );
}

/* ============================================================
   BOUTON WHATSAPP
   Affiché seulement si un lien de groupe est renseigné
   dans l'onglet Réglages.
============================================================ */
const CHEMIN_WA = 'M12.04 2c-5.46 0-9.9 4.44-9.9 9.9 0 1.75.46 3.45 1.32 4.95L2 22l5.3-1.39a9.86 9.86 0 0 0 4.74 1.21h.01c5.46 0 9.9-4.44 9.9-9.9 0-2.64-1.03-5.13-2.9-7A9.82 9.82 0 0 0 12.04 2zm0 18.15h-.01a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-3.11.82.83-3.04-.2-.31a8.17 8.17 0 0 1-1.25-4.38c0-4.54 3.69-8.23 8.23-8.23 2.2 0 4.26.86 5.82 2.41a8.18 8.18 0 0 1 2.41 5.82c0 4.54-3.7 8.24-8.24 8.24zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.79.97-.14.16-.29.18-.54.06-.25-.13-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.01-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.87.85-.87 2.07s.89 2.4 1.02 2.56c.12.17 1.75 2.67 4.24 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.08.15-1.18-.06-.11-.22-.17-.47-.29z';

// Pastille flottante en bas de l'écran, icône seule.
// « haut » la remonte au-dessus de la barre du panier.
function PastilleWhatsApp({ url, haut }) {
  if (!url) return null;
  return (
    <div className={`vp-fab-zone ${haut ? 'haut' : ''}`}>
      <a className="vp-wa-fab" href={url} target="_blank" rel="noreferrer noopener"
        aria-label="Rejoindre le groupe WhatsApp" title="Rejoindre le groupe WhatsApp">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d={CHEMIN_WA} />
        </svg>
      </a>
    </div>
  );
}

function BoutonWhatsApp({ url, libelle }) {
  if (!url) return null;
  return (
    <a className="vp-wa" href={url} target="_blank" rel="noreferrer noopener">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d={CHEMIN_WA} />
      </svg>
      {libelle}
    </a>
  );
}

/* ============================================================
   ŒIL D'AFFICHAGE
   Rend lisible un champ masqué. Défini ici et non dans un
   composant : un composant créé à chaque rendu ferait perdre
   le focus du champ à chaque caractère tapé.
============================================================ */
function BoutonOeil({ visible, onClick }) {
  return (
    <button className="vp-oeil" onClick={onClick} tabIndex={-1}
      aria-label={visible ? 'Masquer' : 'Afficher'}
      title={visible ? 'Masquer' : 'Afficher'}>
      {visible ? (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      ) : (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-7 10-7c1.6 0 3 .44 4.2 1.1M22 12s-3.6 7-10 7c-1.6 0-3-.44-4.2-1.1" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
          <path d="M3 3l18 18" />
        </svg>
      )}
    </button>
  );
}

/* ============================================================
   DRAPEAU FRANÇAIS
   Dessiné en SVG : l'emoji 🇫🇷 s'affiche « FR » sur Windows,
   qui ne rend pas les indicateurs régionaux.
============================================================ */
function DrapeauFR({ taille = 13 }) {
  const w = Math.round(taille * 1.45);
  return (
    <svg className="vp-flag" width={w} height={taille} viewBox="0 0 18 12"
      role="img" aria-label="Produit français">
      <title>Produit français</title>
      <rect width="18" height="12" rx="1.6" fill="#FFFFFF" />
      <path d="M1.6 0H6v12H1.6A1.6 1.6 0 0 1 0 10.4V1.6A1.6 1.6 0 0 1 1.6 0z" fill="#0055A4" />
      <path d="M12 0h4.4A1.6 1.6 0 0 1 18 1.6v8.8a1.6 1.6 0 0 1-1.6 1.6H12z" fill="#EF4135" />
      <rect x=".4" y=".4" width="17.2" height="11.2" rx="1.3" fill="none"
        stroke="rgba(36,30,27,.22)" strokeWidth=".8" />
    </svg>
  );
}

/* ============================================================
   ÉCRAN CONFIG (si env manquantes)
============================================================ */
function SetupScreen() {
  return (
    <div style={{ maxWidth: 460, margin: '80px auto', padding: 24, fontFamily: 'system-ui' }}>
      <h2>Configuration requise</h2>
      <p style={{ color: '#666', lineHeight: 1.6 }}>
        Ajoute les variables <code>REACT_APP_SUPABASE_URL</code> et{' '}
        <code>REACT_APP_SUPABASE_ANON_KEY</code> dans Vercel (Settings → Environment Variables),
        puis redéploie.
      </p>
    </div>
  );
}

/* ============================================================
   COUNTDOWN
============================================================ */
function Countdown({ fermetureAt, now, ouvert, venteActive, prochaineAt, forcee }) {
  if (forcee && ouvert) {
    return (
      <span className="vp-status vp-open">
        <span className="vp-dot" />Ouvert exceptionnellement aujourd'hui
      </span>
    );
  }
  if (!venteActive) {
    return (
      <span className="vp-status vp-closed">
        <span className="vp-dot" />Fermé
      </span>
    );
  }

  if (!ouvert) {
    if (!prochaineAt) {
      return <span className="vp-status vp-closed"><span className="vp-dot" />Fermé</span>;
    }
    const d = new Date(prochaineAt);
    const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
    const memeJour = d.toDateString() === new Date(now).toDateString();
    const txt = memeJour
      ? `Ouverture à ${heure}`
      : `Ouverture ${JOURS_FR[d.getDay()]} à ${heure}`;
    return <span className="vp-status vp-closed"><span className="vp-dot" />{txt}</span>;
  }

  const reste = fermetureAt - now;
  const h = Math.floor(reste / 3600000);
  const m = Math.floor((reste % 3600000) / 60000);
  const txt = h > 0 ? `Fermeture dans ${h}h${String(m).padStart(2, '0')}` : `Fermeture dans ${m} min`;
  return <span className="vp-status vp-open"><span className="vp-dot" />{txt}</span>;
}

/* ---- bandeau de la commande groupée ----
   C'est ce qu'aucune boutique en ligne ne peut afficher : on est
   plusieurs, en ce moment, et la liste part à une heure précise.
   Il passe donc devant le catalogue.

   Les prénoms ne sortent JAMAIS. Au mieux une initiale, et seulement
   pour les membres connectés ; un visiteur de passage ne voit que des
   pastilles vides et un nombre. */
const TEINTES_VOISINS = ['#C8A24A', '#D98E5A', '#8FB89F', '#C96F6F', '#B9A6D1'];

function BandeauCollectif({ ouvert, ouvertureAt, fermetureAt, now, heureFermeture,
  nbVoisins, initiales, dejaCommande, statut, mot }) {
  const reste = fermetureAt ? fermetureAt - now : 0;
  const h = Math.floor(reste / 3600000);
  const m = Math.floor((reste % 3600000) / 60000);
  const gros = h > 0 ? `${h}h${String(m).padStart(2, '0')}` : `${Math.max(m, 0)} min`;
  // En début de journée, 1 % de barre ressemble à un bug d'affichage :
  // on garde un minimum visible qui se lit comme « ça vient d'ouvrir ».
  const brut = (ouvertureAt && fermetureAt && fermetureAt > ouvertureAt)
    ? ((now - ouvertureAt) / (fermetureAt - ouvertureAt)) * 100
    : 0;
  const avance = Math.min(100, Math.max(3, brut));
  const hhmm = (ts) => new Date(ts)
    .toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const hFerm = String(heureFermeture || '19:30').replace(':', 'h');
  // dernière heure : le bandeau change de ton, sans crier
  const presse = ouvert && reste > 0 && reste <= 3600000;

  // Sans initiales (visiteur non connecté), pas de pastilles du tout :
  // des ronds vides ressemblent à un défaut, pas à une intention.
  const vues = initiales.slice(0, 4);
  const reliquat = Math.max(0, nbVoisins - vues.length);

  return (
    <div className={`vp-coll ${presse ? 'presse' : ''}`}>
      {ouvert ? (
        <>
          <div className="vp-coll-h">
            <span className="vp-coll-t">{gros}</span>
            <span className="vp-coll-s">
              {presse ? 'dernière ligne droite' : 'avant la fermeture'}
            </span>
          </div>
          <div className="vp-coll-j">
            <i style={{ width: `${avance}%` }} />
          </div>
          <div className="vp-coll-b">
            <span>{ouvertureAt ? `Ouvert à ${hhmm(ouvertureAt)}` : 'Ouvert'}</span>
            <span>Fin des commandes à {hFerm}</span>
          </div>
        </>
      ) : (
        <div>{statut}</div>
      )}

      {nbVoisins > 0 && (
        <div className="vp-coll-v">
          {vues.length > 0 && (
            <div className="vp-coll-pi" aria-hidden="true">
              {vues.map((x, i) => (
                <span key={`v${i}`} style={{ background: TEINTES_VOISINS[i % TEINTES_VOISINS.length] }}>{x}</span>
              ))}
              {reliquat > 0 && <span className="plus">+{reliquat}</span>}
            </div>
          )}
          <div className="vp-coll-n">
            <b>{nbVoisins} personne{nbVoisins > 1 ? 's' : ''}</b> {nbVoisins > 1 ? 'ont' : 'a'} commandé
            {ouvert && !dejaCommande && (
              <> · tu serais le {nbVoisins + 1}<sup>e</sup></>
            )}
          </div>
        </div>
      )}

      {mot && (
        <div className="vp-coll-mot">
          <span className="a">W</span>
          <span className="t">{mot}</span>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   COMPTE CLIENT — inscription, connexion, espace personnel
============================================================ */
function messageAuth(e) {
  const m = String((e && e.message) || '').toLowerCase();
  if (m.includes('invalid login')) return 'E-mail ou mot de passe incorrect.';
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'Cette adresse a déjà un compte — utilise « J\'ai déjà un compte ».';
  }
  if (m.includes('password')) return 'Mot de passe trop court (6 caractères minimum).';
  if (m.includes('email')) return 'Adresse e-mail invalide.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Trop de tentatives — réessaie dans un moment.';
  if (m.includes('token') || m.includes('otp') || m.includes('expired')) return 'Code incorrect ou expiré — demande un nouveau code.';
  return 'Impossible pour le moment — réessaie.';
}

function EcranAuth({ onFait, onFermer, showToast, modeInitial }) {
  const [mode, setMode] = useState(modeInitial || 'inscription');
  const [nom, setNom] = useState('');
  const [tel, setTel] = useState('');
  const [alias, setAlias] = useState('');
  const [parrain, setParrain] = useState('');
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [code, setCode] = useState('');
  const [mdp2, setMdp2] = useState('');
  const [mdpVisible, setMdpVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  // Mot de passe oublié : Supabase envoie un code, on le vérifie,
  // puis on change le mot de passe de la session ainsi ouverte.
  const demanderCode = async () => {
    if (!email.includes('@')) { showToast('Saisis ton adresse e-mail'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) throw error;
      setMode('oubli-code');
      showToast('Code envoyé par mail');
    } catch (e) {
      showToast(messageAuth(e));
    } finally { setEnvoi(false); }
  };

  const changerMdp = async () => {
    if (code.trim().length < 6) { showToast('Saisis le code à 6 chiffres'); return; }
    if (mdp2.length < 6) { showToast('Nouveau mot de passe : 6 caractères minimum'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(), token: code.trim(), type: 'recovery',
      });
      if (error) throw error;
      const { error: e2 } = await supabase.auth.updateUser({ password: mdp2 });
      if (e2) throw e2;
      showToast('Mot de passe modifié');
      onFait();
    } catch (e) {
      showToast(messageAuth(e));
    } finally { setEnvoi(false); }
  };

  // Crée la fiche client une fois la session ouverte (les règles d'accès
  // exigent d'être authentifié pour écrire sa propre fiche).
  const creerFiche = async (uid) => {
    const { error } = await supabase.from('viande_clients').upsert({
      id: uid, nom: nom.trim(), telephone: tel.trim(), email: email.trim(),
      alias_whatsapp: alias.trim() || null,
      parrain: parrain.trim() || null,
    });
    if (error) showToast(messageErreur(error));
  };

  const verifierCode = async () => {
    if (code.trim().length < 6) { showToast('Saisis le code à 6 chiffres reçu par mail'); return; }
    setEnvoi(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(), token: code.trim(), type: 'signup',
      });
      if (error) throw error;
      const uid = data.user && data.user.id;
      if (uid) await creerFiche(uid);
      showToast('Compte confirmé — bienvenue !');
      onFait();
    } catch (e) {
      showToast(messageAuth(e));
    } finally { setEnvoi(false); }
  };

  const renvoyerCode = async () => {
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (error) throw error;
      showToast('Nouveau code envoyé');
    } catch (e) { showToast(messageAuth(e)); }
  };

  const inscrire = async () => {
    if (!nom.trim()) { showToast('Indique ton prénom'); return; }
    if (tel.replace(/\D/g, '').length < 10) { showToast('Numéro de téléphone obligatoire'); return; }
    if (parrain.trim().length < 2) {
      showToast('Indique qui t\'a donné le lien'); return;
    }
    if (!email.includes('@')) { showToast('Adresse e-mail invalide'); return; }
    if (mdp.length < 6) { showToast('Mot de passe : 6 caractères minimum'); return; }
    setEnvoi(true);
    try {
      const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: mdp });
      if (error) throw error;
      // Si la confirmation par mail est activée dans Supabase, aucune session
      // n'est ouverte : on demande le code reçu. Sinon, on entre directement.
      if (!data.session) {
        setMode('code');
        showToast('Code envoyé par mail');
        return;
      }
      const uid = data.user && data.user.id;
      if (uid) await creerFiche(uid);
      showToast('Compte créé — bienvenue !');
      onFait();
    } catch (e) {
      showToast(messageAuth(e));
    } finally { setEnvoi(false); }
  };

  const connecter = async () => {
    if (!email.includes('@') || !mdp) { showToast('Renseigne ton e-mail et ton mot de passe'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: mdp });
      if (error) throw error;
      showToast('Te voilà connecté');
      onFait();
    } catch (e) {
      showToast(messageAuth(e));
    } finally { setEnvoi(false); }
  };

  return (
    <div className="vp-sheet vp-auth">
      <div className="vp-sheet-head">
        <span className="vp-th" style={{ marginBottom: 0 }}>
          {mode === 'code' ? 'Confirmer mon adresse'
            : mode === 'oubli' ? 'Mot de passe oublié'
            : mode === 'oubli-code' ? 'Nouveau mot de passe'
            : mode === 'inscription' ? 'Créer mon compte' : 'Me connecter'}
        </span>
        <button className="vp-sheet-x" onClick={onFermer} aria-label="Fermer">×</button>
      </div>

      {(mode === 'inscription' || mode === 'connexion') && (
        <div className="vp-seg">
          <button className={mode === 'connexion' ? 'on' : ''} onClick={() => setMode('connexion')}>
            Se connecter
          </button>
          <button className={mode === 'inscription' ? 'on' : ''} onClick={() => setMode('inscription')}>
            Créer un compte
          </button>
        </div>
      )}

      {mode === 'oubli' ? (
        <>
          <p className="vp-sondage-q">
            Saisis l'adresse de ton compte. Tu recevras un code à 6 chiffres
            pour choisir un nouveau mot de passe.
          </p>
          <div className="vp-field">
            <label className="vp-label">E-mail</label>
            <input className="vp-input" value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="ton.adresse@exemple.fr" inputMode="email" type="email"
              onKeyDown={(e) => e.key === 'Enter' && demanderCode()} />
          </div>
          <button className="vp-cta" disabled={envoi} onClick={demanderCode}>
            {envoi ? 'Envoi…' : 'Recevoir un code'}
          </button>
          <button className="vp-trash" style={{ display: 'block', margin: '14px auto 0' }}
            onClick={() => setMode('connexion')}>Retour à la connexion</button>
        </>
      ) : mode === 'oubli-code' ? (
        <>
          <p className="vp-sondage-q">
            Code envoyé à <b>{email.trim()}</b>. Saisis-le puis choisis ton nouveau
            mot de passe. Pense à regarder tes indésirables.
          </p>
          <div className="vp-field">
            <label className="vp-label">Code reçu</label>
            <input className="vp-input" value={code} inputMode="numeric" maxLength={6}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              placeholder="123456" style={{ textAlign: 'center', letterSpacing: 6, fontSize: 20 }} />
          </div>
          <div className="vp-field">
            <label className="vp-label">Nouveau mot de passe</label>
            <div className="vp-mdp">
              <input className="vp-input" value={mdp2} onChange={(e) => setMdp2(e.target.value)}
                type={mdpVisible ? 'text' : 'password'} placeholder="6 caractères minimum"
                autoComplete="new-password"
                onKeyDown={(e) => e.key === 'Enter' && changerMdp()} />
              <BoutonOeil visible={mdpVisible} onClick={() => setMdpVisible(!mdpVisible)} />
            </div>
          </div>
          <button className="vp-cta" disabled={envoi} onClick={changerMdp}>
            {envoi ? 'Un instant…' : 'Changer mon mot de passe'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
            <button className="vp-trash" style={{ marginTop: 0 }} onClick={demanderCode}>Renvoyer le code</button>
            <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setMode('connexion')}>Annuler</button>
          </div>
        </>
      ) : mode === 'code' ? (
        <>
          <p className="vp-sondage-q">
            Un code à 6 chiffres vient d'être envoyé à <b>{email.trim()}</b>.
            Saisis-le pour activer ton compte. Pense à regarder tes indésirables.
          </p>
          <input className="vp-input" value={code} inputMode="numeric" maxLength={6}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            placeholder="123456" style={{ textAlign: 'center', letterSpacing: 6, fontSize: 20 }}
            onKeyDown={(e) => e.key === 'Enter' && verifierCode()} />
          <button className="vp-cta" disabled={envoi} onClick={verifierCode}>
            {envoi ? 'Vérification…' : 'Activer mon compte'}
          </button>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14 }}>
            <button className="vp-trash" style={{ marginTop: 0 }} onClick={renvoyerCode}>Renvoyer le code</button>
            <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setMode('inscription')}>Corriger mon adresse</button>
          </div>
        </>
      ) : (
      <>
      {mode === 'inscription' && (
        <>
          <div className="vp-field">
            <label className="vp-label">Ton prénom *</label>
            <input className="vp-input" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Marie" />
          </div>
          <div className="vp-field">
            <label className="vp-label">Téléphone *</label>
            <input className="vp-input" value={tel} onChange={(e) => setTel(e.target.value)}
              placeholder="06 12 34 56 78" inputMode="tel" />
            <div className="vp-sub" style={{ marginTop: 4 }}>
              Indispensable pour te joindre en cas de rupture ou d'ajustement de poids.
            </div>
          </div>
          <div className="vp-field">
            <label className="vp-label">Ton nom sur WhatsApp (facultatif)</label>
            <input className="vp-input" value={alias} onChange={(e) => setAlias(e.target.value)}
              placeholder="Ex : Marie D., Mimi 🌸…" />
            <div className="vp-sub" style={{ marginTop: 4 }}>
              Celui qui s'affiche dans le groupe, pour qu'on te reconnaisse.
            </div>
          </div>
          <div className="vp-field">
            <label className="vp-label">Qui t'a donné le lien ? *</label>
            <input className="vp-input" value={parrain}
              onChange={(e) => setParrain(e.target.value)}
              placeholder="Prénom et nom de la personne" />
            <div className="vp-sub" style={{ marginTop: 4 }}>
              On aime savoir qui fait vivre le groupe — et le remercier à l'occasion.
            </div>
          </div>
        </>
      )}

      <div className="vp-field">
        <label className="vp-label">E-mail *</label>
        <input className="vp-input" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="ton.adresse@exemple.fr" inputMode="email" type="email" autoComplete="email" />
      </div>
      <div className="vp-field">
        <label className="vp-label">Mot de passe *</label>
        <div className="vp-mdp">
          <input className="vp-input" value={mdp} onChange={(e) => setMdp(e.target.value)}
            type={mdpVisible ? 'text' : 'password'} placeholder="6 caractères minimum"
            autoComplete={mode === 'inscription' ? 'new-password' : 'current-password'}
            onKeyDown={(e) => e.key === 'Enter' && (mode === 'inscription' ? inscrire() : connecter())} />
          <BoutonOeil visible={mdpVisible} onClick={() => setMdpVisible(!mdpVisible)} />
        </div>
      </div>

      {mode === 'connexion' && (
        <button className="vp-trash" style={{ display: 'block', marginTop: 2 }}
          onClick={() => setMode('oubli')}>Mot de passe oublié ?</button>
      )}

      <button className="vp-cta" disabled={envoi} onClick={mode === 'inscription' ? inscrire : connecter}>
        {envoi ? 'Un instant…' : (mode === 'inscription' ? 'Créer mon compte' : 'Me connecter')}
      </button>

      <div className="vp-sub" style={{ textAlign: 'center', marginTop: 14 }}>
        {mode === 'inscription'
          ? <>Déjà inscrit ? <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setMode('connexion')}>Se connecter</button></>
          : <>Pas encore de compte ? <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setMode('inscription')}>En créer un</button></>}
      </div>
      </>
      )}
    </div>
  );
}

/* Session ouverte mais aucune fiche client : cas d'une inscription
   interrompue (confirmation par mail, fermeture de l'onglet…).
   On récupère prénom et téléphone plutôt que de traiter la personne
   comme un visiteur non connecté. */
function EcranProfilManquant({ session, chargerProfil, showToast }) {
  const [nom, setNom] = useState('');
  const [tel, setTel] = useState('');
  const [alias, setAlias] = useState('');
  const [envoi, setEnvoi] = useState(false);

  const valider = async () => {
    if (!nom.trim()) { showToast('Indique ton prénom'); return; }
    if (tel.replace(/\D/g, '').length < 10) { showToast('Numéro de téléphone obligatoire'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.from('viande_clients').upsert({
        id: session.user.id,
        nom: nom.trim(),
        telephone: tel.trim(),
        email: session.user.email || null,
        alias_whatsapp: alias.trim() || null,
      });
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      await chargerProfil();
      showToast('Compte finalisé — bienvenue !');
    } finally { setEnvoi(false); }
  };

  return (
    <div className="vp-sheet">
      <div className="vp-sheet-head">
        <span className="vp-th" style={{ marginBottom: 0 }}>Terminer mon inscription</span>
      </div>
      <p className="vp-sondage-q">
        Ton compte <b>{session.user.email}</b> est bien actif. Il manque juste
        deux informations pour pouvoir commander.
      </p>
      <div className="vp-field">
        <label className="vp-label">Ton prénom *</label>
        <input className="vp-input" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Marie" />
      </div>
      <div className="vp-field">
        <label className="vp-label">Téléphone *</label>
        <input className="vp-input" value={tel} onChange={(e) => setTel(e.target.value)}
          placeholder="06 12 34 56 78" inputMode="tel"
          onKeyDown={(e) => e.key === 'Enter' && valider()} />
      </div>
      <div className="vp-field">
        <label className="vp-label">Ton nom sur WhatsApp (facultatif)</label>
        <input className="vp-input" value={alias} onChange={(e) => setAlias(e.target.value)}
          placeholder="Ex : Marie D., Mimi 🌸…" />
      </div>
      <button className="vp-cta" disabled={envoi} onClick={valider}>
        {envoi ? 'Un instant…' : 'Valider'}
      </button>
      <button className="vp-trash" style={{ display: 'block', margin: '14px auto 0' }}
        onClick={() => supabase.auth.signOut()}>
        Me déconnecter
      </button>
    </div>
  );
}

function MonCompte({ settings, profil, chargerProfil, onFermer, showToast }) {
  /* Les notifications se règlent ici, en permanence. Le bandeau de
     la boutique n'est qu'un raccourci : si on l'a manqué ou refusé,
     rien n'est perdu. */
  const [feuillePush, setFeuillePush] = useState(false);
  const [pushActif, setPushActif] = useState(false);
  useEffect(() => {
    if (!pushPossible()) return;
    navigator.serviceWorker.ready
      .then((r) => r.pushManager.getSubscription())
      .then((a) => setPushActif(!!a), () => {});
  }, []);
  const [commandes, setCommandes] = useState([]);
  /* Changement de mot de passe sans e-mail : la personne est déjà
     connectée, donc son identité est établie. C'est la voie la plus
     fiable, puisque l'envoi de mails est le maillon faible. */
  const [nouveauMdp, setNouveauMdp] = useState('');
  const [nouveauVisible, setNouveauVisible] = useState(false);
  const [mdpEnvoi, setMdpEnvoi] = useState(false);
  const changerMonMdp = async () => {
    if (nouveauMdp.length < 8) { showToast('8 caractères minimum'); return; }
    setMdpEnvoi(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: nouveauMdp });
      if (error) { showToast(messageAuth(error)); return; }
      setNouveauMdp('');
      showToast('Mot de passe modifié');
    } finally { setMdpEnvoi(false); }
  };
  const [messages, setMessages] = useState([]);

  // mes messages au questionnaire, et les réponses reçues
  useEffect(() => {
    const charger = async () => {
      if (!profil) return;
      const { data } = await supabase.from('viande_sondage_reponses')
        .select('*').eq('user_id', profil.id)
        .order('created_at', { ascending: false });
      setMessages(data || []);
      // les réponses affichées ici sont considérées comme lues
      const aMarquer = (data || []).filter((m) => m.reponse_admin && !m.reponse_vue).map((m) => m.id);
      if (aMarquer.length) {
        await supabase.from('viande_sondage_reponses').update({ reponse_vue: true }).in('id', aMarquer);
      }
    };
    charger();
  }, [profil]);
  const [chargement, setChargement] = useState(true);
  const [edition, setEdition] = useState(false);
  const [nom, setNom] = useState((profil && profil.nom) || '');
  const [tel, setTel] = useState((profil && profil.telephone) || '');
  const [alias, setAlias] = useState((profil && profil.alias_whatsapp) || '');
  const [anniv, setAnniv] = useState((profil && profil.date_naissance) || '');
  // Le code d'anniversaire, tel que la base le connaît. C'est ici que
  // la personne le découvre : « notification » à l'ouverture du compte.
  const [code, setCode] = useState(null);
  useEffect(() => {
    const lire = async () => {
      const { data, error } = await supabase.rpc('generer_code_anniversaire');
      if (error || !data || !data.length) { setCode(null); return; }
      const c = data[0];
      if (c.refus) { setCode({ refus: c.refus, utilisable: false }); return; }
      if (!c.code) { setCode(null); return; }
      setCode({
        ...c,
        jours: Math.ceil((new Date(c.expire_le) - new Date()) / 86400000),
        utilisable: !c.deja_utilise && new Date(c.expire_le) > new Date(),
      });
    };
    lire();
  }, [profil]);
  const [ville, setVille] = useState((profil && profil.ville) || '');
  const [cp, setCp] = useState((profil && profil.code_postal) || '');
  const [news, setNews] = useState(!profil || profil.newsletter !== false);
  // facture dépliée dans l'historique : seules les lignes de celle-ci
  // sont dessinées, inutile de construire tout l'historique d'un coup
  const [detailOuvert, setDetailOuvert] = useState(null);

  useEffect(() => {
    const charger = async () => {
      if (!profil) { setChargement(false); return; }
      const { data } = await supabase
        .from('viande_commandes')
        .select('*, lignes:viande_commande_lignes(*)')
        .eq('user_id', profil.id)
        .order('created_at', { ascending: false })
        .limit(20);
      setCommandes(data || []);
      setChargement(false);
      /* La facture finalisée vient de s'afficher à l'écran : on le note,
         une seule fois, pour que Wil sache qui a vu son montant. La
         fonction ne peut marquer que les commandes de la personne
         connectée, et seulement celles des quinze derniers jours. */
      if ((data || []).some((c) => c.total_final != null && c.facture_vue_le == null)) {
        await supabase.rpc('factures_vues');
      }
    };
    charger();
  }, [profil]);

  /* L'adresse sert aussi d'identifiant de connexion : on la traite
     à part, par une fonction en base, et seulement si elle a changé. */
  const [mail, setMail] = useState('');
  useEffect(() => { setMail((profil && profil.email) || ''); }, [profil]);

  const enregistrer = async () => {
    if (!nom.trim()) { showToast('Le prénom ne peut pas être vide'); return; }
    if (tel.replace(/\D/g, '').length < 10) { showToast('Numéro de téléphone invalide'); return; }
    if (cp.trim() && !/^\d{5}$/.test(cp.trim())) { showToast('Code postal : 5 chiffres'); return; }
    if (anniv) {
      const d = new Date(`${anniv}T00:00:00`);
      const an = d.getFullYear();
      if (isNaN(d.getTime()) || an < 1900 || d > new Date()) {
        showToast('Date de naissance invalide'); return;
      }
    }
    const { error } = await supabase.from('viande_clients')
      .update({
        nom: nom.trim(), telephone: tel.trim(), alias_whatsapp: alias.trim() || null,
        date_naissance: anniv || null,
        ville: ville.trim() || null,
        code_postal: cp.trim() || null,
        newsletter: news,
        newsletter_maj_le: new Date().toISOString(),
      })
      .eq('id', profil.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }

    const nouveau = mail.trim().toLowerCase();
    const ancien = String((profil && profil.email) || '').toLowerCase();
    if (nouveau && nouveau !== ancien) {
      const { data, error: e2 } = await supabase.rpc('membre_changer_email',
        { p_email: nouveau });
      if (e2) { showToast(messageErreur(e2)); return; }
      if (data === 'invalide') { showToast('Cette adresse ne ressemble pas à une adresse'); return; }
      if (data === 'prise') { showToast('Cette adresse est déjà utilisée par un autre compte'); return; }
      if (data !== 'ok') { showToast('Changement d\u2019adresse refusé'); return; }
      await chargerProfil();
      setEdition(false);
      showToast('Adresse changée — c\u2019est votre nouvel identifiant');
      return;
    }

    await chargerProfil();
    setEdition(false);
    showToast('Coordonnées mises à jour');
  };

  const deconnecter = async () => {
    await supabase.auth.signOut();
    onFermer();
  };

  // produits favoris : les plus souvent commandés
  const favoris = (() => {
    const c = {};
    commandes.forEach((cmd) => (cmd.lignes || []).forEach((l) => {
      const k = nomLigne(l);
      if (!c[k]) c[k] = { nom: k, emoji: l.emoji, fois: 0 };
      c[k].fois += 1;
    }));
    return Object.values(c).sort((a, b) => b.fois - a.fois).slice(0, 5);
  })();

  const derniere = commandes[0];
  /* La frise ne s'affiche que pour une commande encore d'actualité :
     passé trois jours, elle n'apprend plus rien et encombre l'écran. */
  const suivi = (() => {
    const c = commandes[0];
    if (!c || !c.date_vente) return null;
    const j = dateDepuis(c.date_vente);
    if (!j) return null;
    return (Date.now() - j.getTime()) / 86400000 <= 3 ? c : null;
  })();
  const etapesSuivi = etapesCommande(suivi, settings, Date.now());
  const totalDe = (c) => (c.total_final != null ? Number(c.total_final) : Number(c.total_estime || 0));
  // somme des lignes avant remise : sert uniquement à afficher le
  // montant retiré, le total enregistré étant déjà net
  const totalLignes = (c) => (c.lignes || []).reduce((s2, l) =>
    s2 + Number(l.sous_total_final != null ? l.sous_total_final : l.sous_total_estime || 0), 0);

  const imprimerFacture = (c) => {
    const rows = (c.lignes || []).map((l) => {
      const detail = detailLigneClient(l);
      const montant = l.rupture ? '—'
        : l.demande && !(Number(l.sous_total_final) > 0) ? 'à confirmer'
        : l.sous_total_final != null ? eur(l.sous_total_final)
        : (l.mode_vente === 'piece_fixe' ? '' : '≈ ') + eur(l.sous_total_estime);
      return `<tr class="${l.rupture ? 'rupture' : ''}">
        <td class="prod"><span class="nom">${esc(nomLigne(l))}</span></td>
        <td class="qte">${esc(detail)}</td>
        <td class="n">${esc(montant)}</td>
      </tr>`;
    }).join('');
    const corps = `
      <div class="tete mince"><div class="barre"></div><div>
        <h1>Ma commande</h1>
        <div class="meta"><b>${esc(settings.titre)}</b> —
          ${esc(new Date(c.created_at).toLocaleDateString('fr-FR'))} · ${esc(c.nom_client)}</div>
      </div></div>
      <table class="liste">
        <colgroup><col class="s-nom"><col class="s-date"><col class="l-tot"></colgroup>
        <thead><tr><th>Produit</th><th>Détail</th><th class="n">Montant</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${pctRemise(c) > 0 ? `<div class="grand" style="opacity:.75"><span>Remise anniversaire −${esc(num(pctRemise(c)))} %</span><span>−${esc(eur(montantRemise(totalLignes(c), c)))}</span></div>` : ''}
      ${geste(c) > 0 ? `<div class="grand" style="opacity:.75"><span>${esc(c.remise_motif || 'Geste commercial')}</span><span>−${esc(eur(geste(c)))}</span></div>` : ''}
      <div class="grand"><span>Total</span><span>${esc(eur(totalDe(c)))}</span></div>
      ${c.total_final == null ? '<div class="pied">Montant estimé — les produits au kilo seront ajustés après pesée.</div>' : ''}`;
    if (!imprimerDocument('Ma commande', corps)) showToast('Autorise les fenêtres pop-up');
  };

  return (
    <div className="vp-app">
      <div className="vp-compte-tete">
        <button className="vp-btn ghost sm" onClick={onFermer}>← Boutique</button>
        <button className="vp-btn ghost sm" onClick={deconnecter}>Se déconnecter</button>
      </div>

      {pushPossible() && profil && (
        <button className="vp-section vp-reglage-l" onClick={() => setFeuillePush(true)}>
          <span className="vp-bp-i" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
              <path d="M13.7 21a2 2 0 0 1-3.4 0" />
            </svg>
          </span>
          <span className="vp-bp-t" style={{ flex: 1 }}>
            <b>Mes notifications</b>
            <small>{pushActif ? 'Activées sur cet appareil' : 'Désactivées'}</small>
          </span>
          <span className={`vp-pastille ${pushActif ? 'on' : ''}`} aria-hidden="true" />
        </button>
      )}

      <FeuillePush userId={profil && profil.id} ouvert={feuillePush}
        onFermer={() => setFeuillePush(false)} showToast={showToast}
        dejaAbonne={pushActif} surChangement={setPushActif} />

      {profil && estAnniversaire(profil.date_naissance) && (
        <div className="vp-prec-panier" style={{ marginBottom: 14 }}>
          <b>🎂 Joyeux anniversaire {profil.nom} !</b>
          Toute l'équipe de {settings.titre} vous souhaite une très belle journée.
        </div>
      )}

      {code && (
        <div className={code.utilisable ? 'vp-prec-panier' : 'vp-note'} style={{ marginBottom: 14 }}>
          {code.refus ? (
            <>🎂 {code.refus}</>
          ) : code.utilisable ? (
            <>
              <b>🎁 Votre cadeau d'anniversaire : {code.code}</b>
              <b>−{num(code.pct)} %</b> sur une commande, appliqué tout seul au moment
              de valider votre panier : rien à saisir.{' '}
              {code.jours > 0
                ? `Valable encore ${code.jours} jour${code.jours > 1 ? 's' : ''}, puis il disparaît.`
                : "C'est le dernier jour !"}
              {' '}Une seule utilisation.
            </>
          ) : code.deja_utilise ? (
            <>🎁 Votre remise d'anniversaire a bien été utilisée cette année. À l'année prochaine&nbsp;!</>
          ) : (
            <>🎁 Votre remise d'anniversaire a expiré — elle n'était valable que 7 jours. On y repense l'an prochain.</>
          )}
        </div>
      )}

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2">{salutation()} {profil && profil.nom}</div>
            <div className="vp-sub">{profil && profil.email}</div>
          </div>
          {!edition && <button className="vp-btn ghost sm" onClick={() => setEdition(true)}>Modifier</button>}
        </div>

        {edition ? (
          <>
            <div className="vp-field">
              <label className="vp-label">Prénom</label>
              <input className="vp-input" value={nom} onChange={(e) => setNom(e.target.value)} />
            </div>
            <div className="vp-field">
              <label className="vp-label">Téléphone</label>
              <input className="vp-input" value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" />
            </div>
            <div className="vp-field">
              <label className="vp-label">Adresse e-mail</label>
              <input className="vp-input" type="email" value={mail} inputMode="email"
                autoComplete="email" onChange={(e) => setMail(e.target.value)} />
              <div className="vp-sub" style={{ marginTop: 5 }}>
                C'est aussi votre identifiant de connexion. Vérifiez-la bien :
                en cas d'erreur, vous ne pourriez plus récupérer votre mot de
                passe. Vous resteriez connecté, et l'organisateur peut la
                corriger si besoin.
              </div>
            </div>
            <div className="vp-field">
              <label className="vp-label">Nom sur WhatsApp (facultatif)</label>
              <input className="vp-input" value={alias} onChange={(e) => setAlias(e.target.value)}
                placeholder="Ex : Marie D., Mimi 🌸…" />
            </div>
            <div className="vp-field">
              <label className="vp-label">Date d'anniversaire (facultatif)</label>
              <input className="vp-input" type="date" value={anniv ? String(anniv).slice(0, 10) : ''}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setAnniv(e.target.value)} />
              <div className="vp-sub" style={{ marginTop: 5 }}>
                Uniquement pour vous souhaiter un bon anniversaire. Votre âge n'est
                affiché nulle part, et rien n'est transmis à qui que ce soit.
              </div>
            </div>
            <div className="vp-grid2">
              <div className="vp-field">
                <label className="vp-label">Commune (facultatif)</label>
                <input className="vp-input" value={ville} onChange={(e) => setVille(e.target.value)}
                  placeholder="Noisy-sur-École" autoComplete="address-level2" />
              </div>
              <div className="vp-field">
                <label className="vp-label">Code postal</label>
                <input className="vp-input" value={cp} onChange={(e) => setCp(e.target.value)}
                  placeholder="77123" inputMode="numeric" maxLength={5} autoComplete="postal-code" />
              </div>
            </div>
            <div className="vp-srow" style={{ marginTop: 14 }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14.5 }}>Recevoir nos annonces</div>
                <div className="vp-sub">
                  Les arrivages, les promos et les nouveautés, par e-mail. Vous pouvez
                  vous désinscrire ici à tout moment — ça ne change rien à vos commandes.
                </div>
              </div>
              <div className={`vp-toggle ${news ? 'on' : ''}`} onClick={() => setNews(!news)} />
            </div>

            <div className="vp-grid2" style={{ marginTop: 12 }}>
              <button className="vp-btn ghost" onClick={() => {
                setEdition(false); setNom(profil.nom); setTel(profil.telephone);
                setMail(profil.email || '');
                setAlias(profil.alias_whatsapp || '');
                setAnniv(profil.date_naissance || '');
                setVille(profil.ville || ''); setCp(profil.code_postal || '');
                setNews(profil.newsletter !== false);
              }}>Annuler</button>
              <button className="vp-btn" onClick={enregistrer}>Enregistrer</button>
            </div>
          </>
        ) : (
          <>
            <div className="vp-sub" style={{ marginTop: 6 }}>
              {profil && profil.email}
              {profil && profil.telephone && <> · {profil.telephone}</>}
              {profil && profil.alias_whatsapp && <> · WhatsApp : {profil.alias_whatsapp}</>}
              {profil && profil.ville && <> · {profil.ville}{profil.code_postal ? ` (${profil.code_postal})` : ''}</>}
              {profil && profil.date_naissance && <> · 🎂 {annivLisible(profil.date_naissance)}</>}
            </div>
            {profil && manquesProfil(profil).length > 0 && (
              <div className="vp-note" style={{ marginTop: 10 }}>
                <b>Votre profil est incomplet.</b> Il manque : {manquesProfil(profil).join(', ')}.
                {' '}Appuyez sur <b>Modifier</b> pour compléter — rien n'est obligatoire,
                mais ça nous évite de vous relancer au moment des factures.
              </div>
            )}
          </>
        )}
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Mon mot de passe</div>
        <div className="vp-sub">
          Vous êtes connecté, donc pas besoin d'e-mail : remplacez-le directement ici.
        </div>
        <div className="vp-field" style={{ marginTop: 10 }}>
          <div className="vp-mdp">
            <input className="vp-input" value={nouveauMdp} autoComplete="new-password"
              type={nouveauVisible ? 'text' : 'password'}
              placeholder="8 caractères minimum"
              onChange={(e) => setNouveauMdp(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && changerMonMdp()} />
            <BoutonOeil visible={nouveauVisible} onClick={() => setNouveauVisible(!nouveauVisible)} />
          </div>
        </div>
        <button className="vp-btn" style={{ width: '100%' }}
          disabled={mdpEnvoi || nouveauMdp.length < 8} onClick={changerMonMdp}>
          {mdpEnvoi ? 'Un instant…' : 'Remplacer mon mot de passe'}
        </button>
      </div>

      {messages.length > 0 && (
        <div className="vp-section">
          <div className="vp-h2" style={{ fontSize: 16 }}>Mes messages</div>
          <div className="vp-sub">Tes messages et les réponses de l'organisateur.</div>
          {messages.map((m) => (
            <div className="vp-fil" key={m.id}>
              <div className="vp-fil-moi">
                <span className="vp-fil-d">
                  {new Date(m.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                </span>
                {m.reponse}
              </div>
              {m.reponse_admin ? (
                <div className="vp-fil-lui">
                  <span className="vp-fil-d">
                    Réponse{m.reponse_admin_at ? ` · ${new Date(m.reponse_admin_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}` : ''}
                    {!m.reponse_vue && <span className="vp-fil-neuf">nouveau</span>}
                  </span>
                  {m.reponse_admin}
                </div>
              ) : (
                <div className="vp-fil-attente">En attente de réponse…</div>
              )}
            </div>
          ))}
        </div>
      )}

      {chargement ? (
        <div style={{ marginTop: 14 }}>
          {[0, 1, 2].map((i) => (
            <div className="vp-skel-carte" key={`skc-${i}`}>
              <div className="vp-skel vp-skel-vig" />
              <div className="vp-skel-txt">
                <div className="vp-skel vp-skel-l1" />
                <div className="vp-skel vp-skel-l2" />
              </div>
            </div>
          ))}
        </div>
      ) : commandes.length === 0 ? (
        <EtatVide genre="commandes"
          titre="Pas encore de commande"
          texte="Dès que tu auras commandé, tu retrouveras ici le détail, le suivi et ta note." />
      ) : (
        <>
          <div className="vp-section">
            <div className="vp-srow">
              <div className="vp-h2" style={{ fontSize: 16 }}>Ma dernière commande</div>
              <span className="vp-cmd-time">{new Date(derniere.created_at).toLocaleDateString('fr-FR')}</span>
            </div>
            {(derniere.lignes || []).map((l) => (
              <div className="vp-cmd-l" key={l.id}
                style={l.rupture ? { opacity: 0.55 } : undefined}>
                <span style={{ minWidth: 0 }}>
                  {l.emoji} {nomLigne(l)}
                  <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                    {detailLigneClient(l)}
                  </small>
                </span>
                <span style={{ fontWeight: 700, flex: '0 0 auto' }}>
                  {l.rupture ? '—'
                    : l.demande && !(Number(l.sous_total_final) > 0) ? 'à confirmer'
                    : l.sous_total_final != null ? eur(l.sous_total_final)
                    : (l.mode_vente === 'piece_fixe' ? '' : '≈ ') + eur(l.sous_total_estime)}
                </span>
              </div>
            ))}
            <div className="vp-tot" style={{ fontSize: 16 }}>
              <span>Total</span>
              <span className="r">{derniere.total_final == null ? '≈ ' : ''}{eur(totalDe(derniere))}</span>
            </div>
            {derniere.total_final == null && (
              <div className="vp-mininote">Montant estimé — il sera ajusté après la pesée.</div>
            )}
            <button className="vp-btn ghost sm" style={{ marginTop: 10 }} onClick={() => imprimerFacture(derniere)}>
              Imprimer / PDF
            </button>
          </div>

          {favoris.length > 0 && (
            <div className="vp-section">
              <div className="vp-h2" style={{ fontSize: 16 }}>Mes produits préférés</div>
              <div className="vp-sub">Ce que tu commandes le plus souvent.</div>
              <div className="vp-liste" style={{ marginTop: 10 }}>
                {favoris.map((f) => (
                  <div className="vp-liste-l" key={f.nom}>
                    <span>{f.emoji} {f.nom}</span>
                    <b>{f.fois}×</b>
                  </div>
                ))}
              </div>
            </div>
          )}

          {suivi && (
            <div className="vp-section">
              <div className="vp-h2" style={{ fontSize: 16 }}>Où en est ma commande</div>
              <div className="vp-sub">
                Commande du {enLettres(suivi.date_vente)} · {(suivi.lignes || []).length} produit(s)
              </div>
              <button className="vp-btn ghost sm" style={{ marginTop: 10 }}
                onClick={() => {
                  const jour = dateDepuis(suivi.date_vente);
                  const retrait = jour ? dateStr(joursPlusTard(jour, 1)) : null;
                  const ics = retrait ? fichierAgenda(settings.titre, retrait) : null;
                  if (ics && telechargerAgenda(ics, `retrait-${retrait}.ics`)) {
                    showToast('Rappel ajouté à ton agenda');
                  } else {
                    showToast("Impossible d'ouvrir l'agenda sur cet appareil");
                  }
                }}>
                Ajouter le retrait à mon agenda
              </button>
              <div className="vp-frise">
                {etapesSuivi.map((e, i) => {
                  const enCours = !e.fait && etapesSuivi.slice(0, i).every((x) => x.fait);
                  return (
                    <div className={`vp-frise-e ${e.fait ? 'ok' : enCours ? 'en' : ''}`} key={e.cle}>
                      <span className="vp-frise-p" aria-hidden="true">{e.fait ? '✓' : ''}</span>
                      <span>
                        <span className="vp-frise-t">{e.nom}</span>
                        <span className="vp-frise-d">{e.detail}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="vp-section">
            <div className="vp-h2" style={{ fontSize: 16 }}>Mes commandes</div>
            <div className="vp-sub">Appuie sur une ligne pour voir le détail et l'imprimer.</div>
            {commandes.map((c) => (
              <div key={c.id}>
                <button
                  className="vp-liste-l"
                  style={{
                    border: 'none', borderBottom: '1px dotted var(--line)',
                    width: '100%', textAlign: 'left', background: 'none',
                  }}
                  onClick={() => setDetailOuvert(detailOuvert === c.id ? null : c.id)}
                  aria-expanded={detailOuvert === c.id}>
                  <span>
                    {detailOuvert === c.id ? '▾ ' : '▸ '}
                    {new Date(c.created_at).toLocaleDateString('fr-FR')}
                    {' '}<span className="vp-pill">{(c.lignes || []).length} produit(s)</span>
                    {pctRemise(c) > 0 && <span className="vp-pill">−{num(pctRemise(c))} %</span>}
                  </span>
                  <b>{c.total_final == null ? '≈ ' : ''}{eur(totalDe(c))}</b>
                </button>

                {detailOuvert === c.id && (
                  <div style={{ padding: '10px 0 14px' }}>
                    {(c.lignes || []).map((l) => (
                      <div className="vp-cmd-l" key={l.id}
                        style={l.rupture ? { opacity: 0.55 } : undefined}>
                        <span style={{ minWidth: 0 }}>
                          {l.emoji} {nomLigne(l)}
                          <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                            {detailLigneClient(l)}
                          </small>
                        </span>
                        <span style={{ fontWeight: 700, flex: '0 0 auto' }}>
                          {l.rupture ? '—'
                            : l.demande && !(Number(l.sous_total_final) > 0) ? 'à confirmer'
                            : l.sous_total_final != null ? eur(l.sous_total_final)
                            : (l.mode_vente === 'piece_fixe' ? '' : '≈ ') + eur(l.sous_total_estime)}
                        </span>
                      </div>
                    ))}
                    {pctRemise(c) > 0 && (
                      <div className="vp-cmd-l" style={{ color: 'var(--green)' }}>
                        <span>Remise anniversaire −{num(pctRemise(c))} %</span>
                        <span style={{ fontWeight: 700 }}>
                          −{eur(montantRemise(totalLignes(c), c))}
                        </span>
                      </div>
                    )}
                    {geste(c) > 0 && (
                      <div className="vp-cmd-l" style={{ color: 'var(--green)' }}>
                        <span>{c.remise_motif || 'Geste commercial'}</span>
                        <span style={{ fontWeight: 700 }}>−{eur(geste(c))}</span>
                      </div>
                    )}
                    <div className="vp-tot" style={{ fontSize: 15 }}>
                      <span>Total</span>
                      <span className="r">{c.total_final == null ? '≈ ' : ''}{eur(totalDe(c))}</span>
                    </div>
                    {c.total_final == null && (
                      <div className="vp-mininote">Montant estimé — il sera ajusté après la pesée.</div>
                    )}
                    <button className="vp-btn ghost sm" style={{ marginTop: 10 }}
                      onClick={() => imprimerFacture(c)}>Imprimer / PDF</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================
   CLIENT — interface de commande
============================================================ */
function Client({ settings, produits, now, catalogueCharge, fermetureAt, ouvertureAt, ouvert, estSemaine, ferie,
  jourOuvert, prochaineAt, forcee, conges, commandees, voisinsProduit,
  rechargerStock, enLigne, showToast,
  session, profil, profilCharge, chargerProfil }) {
  const repris = useMemo(() => lirePanierStocke(settings.date_vente), [settings.date_vente]);
  const [cart, setCart] = useState(() => (repris && repris.cart) || {});   // "produitId|varianteId" -> quantite
  const [choix, setChoix] = useState(() => (repris && repris.choix) || {}); // produitId -> variante choisie
  // produits demandés hors catalogue : [{ id, nom, quantite, unite, produit_id, emoji }]
  const [demandes, setDemandes] = useState(() => (repris && repris.demandes) || []);
  const [demNom, setDemNom] = useState('');
  const [demQte, setDemQte] = useState('1');
  const [demUnite, setDemUnite] = useState('piece');
  const [nom, setNom] = useState(() => (repris && repris.nom) || '');
  const [tel, setTel] = useState(() => (repris && repris.tel) || '');
  const [note, setNote] = useState(() => (repris && repris.note) || '');
  const [envoi, setEnvoi] = useState(false);
  const [done, setDone] = useState(null);
  const [filtreCat, setFiltreCat] = useState('Tous');
  const [panierOuvert, setPanierOuvert] = useState(false);
  const [authOuvert, setAuthOuvert] = useState(false);
  const [modeAuth, setModeAuth] = useState('inscription');
  const [favoris, setFavoris] = useState([]);      // ids de produits
  const [derniere, setDerniere] = useState(null);  // dernière commande du client
  const [photoZoom, setPhotoZoom] = useState(null); // { url, nom } affiché en grand
  /* Rappel de profil incomplet : masqué pour la visite en cours
     seulement. Il revient à la prochaine ouverture tant que la fiche
     n'est pas remplie — insistant, mais jamais bloquant. */
  const [rappelMasque, setRappelMasque] = useState(false);
  // le détail de la commande déjà passée, replié par défaut
  const [dejaOuvert, setDejaOuvert] = useState(false);

  /* ---- fiche produit en feuille, et son adresse ----
     Chaque produit a son lien : …/#p=<id>. Ouvrir la fiche écrit ce
     lien dans la barre d'adresse, donc le bouton « retour » du
     téléphone referme la feuille au lieu de quitter la boutique. */
  /* ---- « préviens-moi quand il revient » ----
     On ne stocke qu'un lien entre une personne et un produit. Chacun
     ne voit que ses propres attentes : la base s'en charge. */
  const [attentes, setAttentes] = useState([]);
  const chargerAttentes = async () => {
    if (!session) { setAttentes([]); return; }
    const { data, error } = await supabase.from('viande_attentes')
      .select('produit_id').is('prevenu_le', null);
    if (error) { setAttentes([]); return; }   // migration pas encore passée
    setAttentes((data || []).map((r) => String(r.produit_id)));
  };
  useEffect(() => {
    chargerAttentes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session && session.user.id]);
  const enAttente = (p) => attentes.includes(String(p.id));
  const basculerAttente = async (p) => {
    if (!session) {
      showToast('Connecte-toi pour être prévenu');
      setModeAuth('connexion'); setAuthOuvert(true);
      return;
    }
    if (enAttente(p)) {
      const { error } = await supabase.from('viande_attentes').delete()
        .eq('user_id', session.user.id).eq('produit_id', String(p.id)).is('prevenu_le', null);
      if (error) { showToast(messageErreur(error)); return; }
      setAttentes((a) => a.filter((x) => x !== String(p.id)));
      showToast('Tu ne seras plus prévenu');
      return;
    }
    const { error } = await supabase.from('viande_attentes').insert({
      user_id: session.user.id, produit_id: String(p.id), produit_nom: p.nom,
    });
    if (error) { showToast(messageErreur(error)); return; }
    setAttentes((a) => [...a, String(p.id)]);
    vibrer(8);
    showToast(`Tu seras prévenu dès le retour de ${p.nom}`);
  };

  const lireFicheHash = () => {
    if (typeof window === 'undefined') return '';
    const m = window.location.hash.match(/p=([^&]+)/);
    return m ? m[1] : '';
  };
  const [ficheId, setFicheId] = useState(lireFicheHash);
  useEffect(() => {
    const onHash = () => setFicheId(lireFicheHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const ouvrirFiche = (p) => {
    window.location.hash = `p=${encodeURIComponent(p.id)}`;
    setFicheId(String(p.id));
  };
  const fermerFiche = () => {
    if (window.location.hash.includes('p=')) window.location.hash = '';
    setFicheId('');
  };
  const [ouvertes, setOuvertes] = useState([]); // rubriques dépliées
  const basculerRubrique = (cat) => setOuvertes((o) =>
    (o.includes(cat) ? o.filter((x) => x !== cat) : [...o, cat]));
  const [reponsesNonVues, setReponsesNonVues] = useState(0);
  const [theme, setTheme] = useState(lireTheme);
  const sombre = theme === 'sombre';
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    return () => document.documentElement.removeAttribute('data-theme');
  }, [theme]);
  /* L'habillage ne vaut que pour la boutique : l'admin, où tu passes
     tes journées, garde son apparence habituelle. */
  const styleBoutique = settings.style_boutique || '';
  useEffect(() => {
    if (styleBoutique) document.documentElement.setAttribute('data-style', styleBoutique);
    else document.documentElement.removeAttribute('data-style');
    return () => document.documentElement.removeAttribute('data-style');
  }, [styleBoutique]);
  const basculerTheme = () => {
    const t = sombre ? 'clair' : 'sombre';
    setTheme(t);
    ecrireTheme(t);
  };
  /* « Mon compte » répond à l'adresse …/#compte : on peut donc en
     donner le lien direct dans un message WhatsApp. Si la personne
     n'est pas connectée, l'écran de connexion s'ouvre et elle arrive
     sur son compte juste après. */
  const [vueCompte, setVueCompte] = useState(
    typeof window !== 'undefined' && window.location.hash.includes('compte')
  );
  const ouvrirCompte = (v) => {
    setVueCompte(v);
    try {
      if (v) window.location.hash = 'compte';
      else if (window.location.hash.includes('compte')) window.location.hash = '';
    } catch (e) { /* adresse non modifiable : sans effet */ }
  };
  useEffect(() => {
    const onHash = () => setVueCompte(window.location.hash.includes('compte'));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const connecte = !!(session && session.user);
  // boutique fermée mais commandes acceptées pour la prochaine journée
  const infoPre = infoPrecommande(prochaineAt);
  // pendant les congés, même les commandes hors horaires sont closes :
  // elles seraient rattachées à une journée qui n'existe pas
  const precommande = !ouvert && !(conges && conges.bloque)
    && !!settings.precommande_active && !!infoPre;
  const peutCommander = ouvert || precommande;
  // session valide mais fiche client absente : inscription à terminer
  const profilManquant = connecte && profilCharge && !profil;

  // Arrivée sur …/#compte sans être connecté : on ouvre la connexion,
  // et le compte s'affiche juste après.
  useEffect(() => {
    if (vueCompte && !connecte) { setModeAuth('connexion'); setAuthOuvert(true); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vueCompte, connecte]);

  /* ---- code d'anniversaire ----
     C'est la base qui décide s'il y a un code et lequel : la fonction
     le crée au premier passage de la semaine d'anniversaire, et se
     contente de le relire ensuite. Le navigateur ne fait que
     l'afficher — il ne peut pas s'en inventer un. */
  const [codeAnniv, setCodeAnniv] = useState(null);
  const chargerCodeAnniv = async () => {
    if (!connecte) { setCodeAnniv(null); return; }
    const { data, error } = await supabase.rpc('generer_code_anniversaire');
    if (error || !data || !data.length) { setCodeAnniv(null); return; }
    const c = data[0];
    if (c.refus) { setCodeAnniv({ refus: c.refus, utilisable: false }); return; }
    if (!c.code) { setCodeAnniv(null); return; }
    const reste = Math.ceil((new Date(c.expire_le) - new Date()) / 86400000);
    setCodeAnniv({
      ...c,
      jours: reste,
      utilisable: !c.deja_utilise && new Date(c.expire_le) > new Date(),
    });
  };
  useEffect(() => { chargerCodeAnniv();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte, profil && profil.date_naissance]);

  const [maCommande, setMaCommande] = useState(() => lireCommandeStockee(settings.date_vente));

  /* ---- qui est dans la commande groupée ----
     Le nombre est public : c'est lui qui donne envie de rejoindre.
     Les initiales sont réservées aux membres connectés — un visiteur
     de passage n'a pas à savoir qui achète de la viande et quand. */
  const [nbVoisins, setNbVoisins] = useState(0);
  const [initiales, setInitiales] = useState([]);
  const monId = session ? session.user.id : null;
  useEffect(() => {
    if (!supabase || !settings.date_vente) return undefined;
    let vivant = true;
    const charger = async () => {
      const { data: n, error } = await supabase.rpc('nb_voisins_du_jour', { p_date: settings.date_vente });
      if (!vivant) return;
      if (error) { setNbVoisins(0); setInitiales([]); return; }  // migration pas encore passée
      setNbVoisins(Number(n) || 0);
      if (!monId) { setInitiales([]); return; }
      const { data: ini } = await supabase.rpc('voisins_du_jour', { p_date: settings.date_vente });
      if (!vivant) return;
      setInitiales((ini || [])
        .map((r) => String(r.initiale || '').slice(0, 1))
        .filter(Boolean));
    };
    charger();
    const ch = supabase.channel('viande_coll')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_commandes' }, charger)
      .subscribe();
    const t = setInterval(charger, 90000);
    return () => { vivant = false; supabase.removeChannel(ch); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.date_vente, monId]);
  const [reprise, setReprise] = useState(false);

  /* ---- doublons de commande ----
     Le souvenir rangé dans le navigateur ne suffit pas : quelqu'un qui
     commande depuis son téléphone puis depuis son ordinateur, ou qui a
     vidé son cache, ne voit plus sa première commande et la refait en
     croyant qu'elle n'est pas passée. On interroge donc la base, qui
     seule connaît la vérité pour toute la personne et tous ses appareils. */
  const dateCible = precommande && infoPre ? infoPre.dateVente : settings.date_vente;
  // le retrait a toujours lieu le lendemain de la journée de commande
  const dateRetrait = useMemo(() => {
    const d = dateDepuis(dateCible);
    return d ? dateStr(joursPlusTard(d, 1)) : null;
  }, [dateCible]);
  const [dejaCommande, setDejaCommande] = useState([]);
  const [alerteDoublon, setAlerteDoublon] = useState(false);

  const chargerDeja = async () => {
    if (!connecte || !session || !session.user || !dateCible) { setDejaCommande([]); return; }
    const { data } = await supabase.from('viande_commandes')
      .select('id, created_at, total_estime, note, lignes:viande_commande_lignes(produit_nom, variante_nom, quantite, mode_vente, emoji)')
      .eq('user_id', session.user.id)
      .eq('date_vente', dateCible)
      .order('created_at', { ascending: true });
    setDejaCommande(data || []);
  };
  useEffect(() => {
    chargerDeja();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte, session ? session.user && session.user.id : null, dateCible]);

  // un produit en attente de préparation n'existe pas pour les voisins
  /* Un produit épuisé RESTE dans la boutique, barré et non
     commandable : le faire disparaître laisserait croire qu'il
     n'existe pas, alors qu'il reviendra la semaine suivante. */
  const dispo = produits.filter((p) => !p.brouillon && p.disponible && !p.rupture && !dlcDepassee(p));
  const restantDe = (p) => stockRestant(p, commandees);
  const epuise = (p) => estEpuise(p, commandees);

  // recherche : insensible à la casse et aux accents, sur le nom,
  // la catégorie et les options (parfums, contenances)
  const [recherche, setRecherche] = useState('');
  const q = normaliser(recherche.trim());

  /* ---- bandeau des notifications ----
     Il n'apparaît que pour quelqu'un de connecté, qui n'est pas déjà
     abonné et qui ne l'a pas renvoyé. Et pas à la première seconde :
     on laisse la page s'afficher d'abord. */
  const [feuillePush, setFeuillePush] = useState(false);
  const [bandeauPush, setBandeauPush] = useState(false);
  const [pushActif, setPushActif] = useState(true);   // on suppose actif jusqu'à vérification
  useEffect(() => {
    if (!connecte || !pushPossible()) return undefined;
    let vivant = true;
    let t = null;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const abo = await reg.pushManager.getSubscription();
        if (!vivant) return;
        setPushActif(!!abo);
        const refuse = window.localStorage.getItem(CLE_BANDEAU_PUSH) === 'non';
        const dejaRefuseParLeNavigateur = Notification.permission === 'denied';
        if (!abo && !refuse && !dejaRefuseParLeNavigateur) {
          t = setTimeout(() => vivant && setBandeauPush(true), 2500);
        }
      } catch (e) { /* pas de service worker : pas de bandeau */ }
    })();
    return () => { vivant = false; if (t) clearTimeout(t); };
  }, [connecte]);
  /* ---- recherche ----
     Elle ignore volontairement la rubrique choisie : chercher
     « merguez » en étant resté sur Charcuterie ne devait pas
     renvoyer une page vide alors que le produit existe deux
     rubriques plus bas.

     Les résultats sont classés par pertinence, pas par rubrique :
     quand plusieurs produits portent presque le même nom, celui
     qui commence par ce qu'on a tapé doit arriver en premier. */
  const scoreRecherche = (p) => {
    const n = normaliser(p.nom);
    if (n === q) return 0;
    if (n.startsWith(q)) return 1;
    if (n.includes(q)) return 2;
    if (variantesDe(p).some((v) => normaliser(v.nom).includes(q))) return 3;
    return 4;                                    // trouvé par la rubrique
  };
  const visibles = !q ? dispo : dispo
    .filter((p) => normaliser(p.nom).includes(q)
      || normaliser(libelleCat(catDe(p))).includes(q)
      || variantesDe(p).some((v) => normaliser(v.nom).includes(q)))
    .slice()
    .sort((a, b) => {
      const d = scoreRecherche(a) - scoreRecherche(b);
      if (d !== 0) return d;
      return String(a.nom).localeCompare(String(b.nom), 'fr');
    });

  const cats = CATEGORIES.filter((c) => visibles.some((p) => catDe(p) === c));
  const enPromo = visibles.filter((p) => p.promo);
  const source = filtreCat === 'PROMOS' ? enPromo : visibles;
  const favorisDispo = visibles.filter((p) => favoris.includes(String(p.id)));
  // produit mis en avant : une promo avec photo, en privilégiant
  // celle qui affiche une vraie remise
  // carrousel des promos
  const pisteRef = useRef(null);
  const [diapo, setDiapo] = useState(0);
  const mouvementDoux = () => {
    try { return !window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    catch (e) { return true; }
  };
  const allerA = (i) => {
    const el = pisteRef.current;
    if (!el || !vedettes.length) return;
    const n = vedettes.length;
    const cible = ((i % n) + n) % n; // on boucle aux deux extrémités
    el.scrollTo({ left: cible * el.clientWidth, behavior: mouvementDoux() ? 'smooth' : 'auto' });
    setDiapo(cible);
  };
  // Descend jusqu'à la fiche du produit et la fait clignoter, sans
  // changer de rubrique : le carrousel reste en place au-dessus.
  const allerAuProduit = (p) => {
    const el = document.getElementById(`carte-liste-${p.id}`);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: mouvementDoux() ? 'smooth' : 'auto' });
    el.classList.remove('vp-repere');
    // relance l'animation même si on retape sur la même promo
    requestAnimationFrame(() => el.classList.add('vp-repere'));
    setTimeout(() => el.classList.remove('vp-repere'), 1900);
  };
  // Ajout direct depuis le carrousel. Un produit à options exige de choisir
  // l'option : on emmène alors le client sur la fiche plutôt que d'ajouter
  // une option au hasard.
  const ajouterDepuisCarrousel = (e, p) => {
    e.stopPropagation();
    if (variantesDe(p).length > 0) { allerAuProduit(p); showToast('Choisis ton option'); return; }
    ajouter(p, null);
  };

  /* ---- rayons de la page d'accueil ----
     Un défilement horizontal par catégorie. Écrit comme une fonction
     et non comme un composant : un composant déclaré ici serait
     recréé à chaque frappe dans la recherche, et ferait sauter le
     défilement en cours. */
  const MAX_RAYON = 12;

  // Ce qu'on met en avant dans un rayon, dans l'ordre : les promos
  // (remise la plus forte d'abord), puis les nouveautés, puis le
  // reste dans l'ordre du catalogue.
  const produitsDuRayon = (cat) => {
    const liste = dispo.filter((p) => catDe(p) === cat && !epuise(p));
    const score = (p) => (p.promo ? 0 : estNouveau(p) ? 1 : 2);
    return [...liste].sort((a2, b2) => {
      const d = score(a2) - score(b2);
      if (d !== 0) return d;
      if (a2.promo && b2.promo) return remiseDe(b2) - remiseDe(a2);
      return (Number(a2.ordre) || 0) - (Number(b2.ordre) || 0);
    }).slice(0, MAX_RAYON);
  };

  const ouvrirRayon = (cat) => {
    setFiltreCat(cat);
    if (!ouvertes.includes(cat)) basculerRubrique(cat);
    try { window.scrollTo({ top: 0, behavior: mouvementDoux() ? 'smooth' : 'auto' }); }
    catch (e) { /* sans effet */ }
  };

  const carteRail = (p) => {
    const v = varianteActive(p);
    const prix = prixVariante(p, v, 'prix_william');
    const auKilo = p.mode_vente !== 'piece_fixe';
    return (
      <div className="vp-rail-c" key={`rail-${p.id}`} role="button" tabIndex={0}
        onClick={() => allerAuProduit(p)}
        onKeyDown={(e) => { if (e.key === 'Enter') allerAuProduit(p); }}
        aria-label={`${p.nom}, voir la fiche`}>
        {p.photo_url
          ? <img className="vp-rail-img" src={p.photo_url} alt="" loading="lazy" decoding="async" />
          : (
            // même tuile dégradée que dans la liste : un produit sans
            // photo doit avoir l'air voulu, pas inachevé
            <div className="vp-rail-vide" style={{
              background: `linear-gradient(135deg, ${teintesDe(p)[0]} 0%, ${teintesDe(p)[1]} 100%)`,
            }}>
              <span className="vp-tuile-f" />
              <span className="vp-rail-emoji">{p.emoji || '🧺'}</span>
            </div>
          )}
        {p.promo
          ? <span className="vp-rail-eti">PROMO</span>
          : estNouveau(p) ? <span className="vp-rail-eti neuf">NOUVEAU</span> : null}
        <button className="vp-rail-plus" onClick={(e) => ajouterDepuisCarrousel(e, p)}
          aria-label={`Ajouter ${p.nom} au panier`}>+</button>
        <div className="vp-rail-b">
          <span className="vp-rail-nom">{p.nom}</span>
          <span className="vp-rail-prix">
            {eur(prix)}<span className="vp-rail-unite">{auKilo ? ' /kg' : ''}</span>
          </span>
        </div>
      </div>
    );
  };

  const rayon = (cat) => {
    const prods = produitsDuRayon(cat);
    if (prods.length < 3) return null;   // un rayon de deux articles ne vaut pas la place
    const total = dispo.filter((p) => catDe(p) === cat).length;
    return (
      <div className="vp-rayon" key={`rayon-${cat}`}>
        <div className="vp-rayon-t">
          <span className="vp-rayon-ico">{iconeCat(cat)}</span>
          <span className="vp-rayon-nom">{libelleCat(cat)}</span>
          <span className="vp-rayon-nb">{total}</span>
          <button className="vp-rayon-voir" onClick={() => ouvrirRayon(cat)}>
            Tout voir →
          </button>
        </div>
        <div className="vp-rail">{prods.map(carteRail)}</div>
      </div>
    );
  };

  const surDefilement = () => {
    const el = pisteRef.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    if (i !== diapo) setDiapo(i);
  };

  // moins d'une heure avant la fermeture : on le dit clairement
  const resteMin = ouvert && !forcee && fermetureAt ? Math.floor((fermetureAt - now) / 60000) : null;
  const presse = resteMin != null && resteMin <= 60;

  // Vitrine : les promos avec photo, la plus forte remise en tête.
  const vedettes = enPromo.filter((p) => p.photo_url && !epuise(p))
    .sort((a, b) => remiseDe(b) - remiseDe(a))
    .slice(0, MAX_CARROUSEL);

  useEffect(() => {
    if (filtreCat !== 'Tous' && filtreCat !== 'PROMOS' && !cats.includes(filtreCat)) setFiltreCat('Tous');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cats.join(',')]);

  // pendant une recherche ou sur une catégorie choisie, tout reste ouvert :
  // replier masquerait précisément ce qu'on vient de demander
  const toutDeplie = !!q || filtreCat !== 'Tous';

  const catsAffichees = (q || filtreCat === 'Tous' || filtreCat === 'PROMOS')
    ? CATEGORIES.filter((c) => source.some((p) => catDe(p) === c))
    : cats.filter((c) => c === filtreCat);

  // sauvegarde continue : rafraîchir la page ne perd plus rien
  useEffect(() => {
    if (Object.keys(cart).length === 0 && demandes.length === 0) { viderPanierStocke(); return; }
    ecrirePanierStocke({ date: settings.date_vente, cart, choix, nom, tel, note, demandes });
  }, [cart, choix, nom, tel, note, demandes, settings.date_vente]);

  /* ---- le panier d'un membre connecté est aussi gardé en base ----
     Deux raisons : il le retrouve d'un téléphone à l'autre, et Wil
     voit qu'un panier est resté en plan avant la fermeture. On
     n'enregistre que le nombre de lignes et le montant — pas le
     détail : pour relancer quelqu'un, « 3 produits, 42 € » suffit.
     Écriture différée de 2 secondes, sinon chaque appui sur « + »
     déclencherait un aller-retour. */
  useEffect(() => {
    if (!session || !supabase || !settings.date_vente) return undefined;
    const t = setTimeout(async () => {
      try {
        if (lignes.length === 0) {
          await supabase.from('viande_paniers').delete().eq('user_id', session.user.id);
          return;
        }
        await supabase.from('viande_paniers').upsert({
          user_id: session.user.id,
          date_vente: settings.date_vente,
          nb_lignes: lignes.length,
          total: cts(total),
          /* Le détail sert à Wil quand quelqu'un lui demande par SMS
             de valider à sa place. On n'envoie que des identifiants
             et des quantités, jamais de prix : ils sont recalculés
             côté admin depuis le catalogue. */
          lignes: lignes.map(({ p, v, q }) => ({
            p: p.id, v: v ? v.id : null, q,
          })),
          maj: new Date().toISOString(),
        }, { onConflict: 'user_id' });
      } catch (e) { /* la boutique marche sans : on n'embête personne */ }
    }, 2000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, session && session.user.id, settings.date_vente]);

  // prévient une seule fois que le panier a été retrouvé
  const [reprisSignale, setReprisSignale] = useState(false);
  useEffect(() => {
    if (reprisSignale) return;
    if (repris && Object.keys(repris.cart || {}).length > 0) {
      setReprisSignale(true);
      showToast('Panier retrouvé');
    }
  }, [repris, reprisSignale, showToast]);

  // favoris du client
  useEffect(() => {
    const charger = async () => {
      if (!connecte) { setFavoris([]); return; }
      const { data } = await supabase.from('viande_favoris')
        .select('produit_id').eq('user_id', session.user.id);
      setFavoris((data || []).map((r) => String(r.produit_id)));
    };
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte, session]);

  useEffect(() => {
    if (!photoZoom) return;
    const onTouche = (e) => { if (e.key === 'Escape') setPhotoZoom(null); };
    window.addEventListener('keydown', onTouche);
    return () => window.removeEventListener('keydown', onTouche);
  }, [photoZoom]);

  const estFavori = (p) => favoris.includes(String(p.id));
  const basculerFavori = async (p) => {
    if (!connecte) { setModeAuth('connexion'); setAuthOuvert(true); return; }
    const id = String(p.id);
    if (estFavori(p)) {
      setFavoris((f) => f.filter((x) => x !== id));
      await supabase.from('viande_favoris').delete()
        .eq('user_id', session.user.id).eq('produit_id', p.id);
    } else {
      setFavoris((f) => [...f, id]);
      const { error } = await supabase.from('viande_favoris')
        .insert({ user_id: session.user.id, produit_id: p.id });
      if (error) { setFavoris((f) => f.filter((x) => x !== id)); showToast(messageErreur(error)); }
      else showToast('Ajouté à tes favoris');
    }
  };

  // historique du client : dernière commande + habitudes d'achat
  const [habitudes, setHabitudes] = useState([]); // [{produit_id, fois}]
  useEffect(() => {
    const charger = async () => {
      if (!connecte) { setDerniere(null); setHabitudes([]); return; }
      const { data } = await supabase.from('viande_commandes')
        .select('*, lignes:viande_commande_lignes(*)')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false }).limit(10);
      const liste = data || [];
      setDerniere(liste[0] || null);
      const compte = {};
      liste.forEach((c) => (c.lignes || []).forEach((l) => {
        const k = String(l.produit_id);
        compte[k] = (compte[k] || 0) + 1;
      }));
      setHabitudes(Object.entries(compte)
        .map(([produit_id, fois]) => ({ produit_id, fois }))
        .sort((a, b) => b.fois - a.fois));
    };
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte, session, done]);

  // réponses de l'organisateur pas encore vues par ce client
  useEffect(() => {
    const charger = async () => {
      if (!connecte) { setReponsesNonVues(0); return; }
      const { count } = await supabase.from('viande_sondage_reponses')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', session.user.id)
        .not('reponse_admin', 'is', null)
        .eq('reponse_vue', false);
      setReponsesNonVues(count || 0);
    };
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connecte, session, vueCompte]);

  const cle = (p, v) => `${p.id}|${v ? v.id : ''}`;
  // variante actuellement sélectionnée sur la fiche produit (la 1re par défaut)
  const varianteActive = (p) => {
    const vs = variantesDe(p);
    if (!vs.length) return null;
    return vs.find((v) => String(v.id) === String(choix[p.id])) || vs[0];
  };

  // produits commandés au moins deux fois et absents du panier du jour
  const oublis = habitudes
    .filter((h) => h.fois >= 2)
    .map((h) => dispo.find((p) => String(p.id) === h.produit_id))
    .filter((p) => p && !epuise(p) && !Object.keys(cart).some((k) => k.startsWith(`${p.id}|`)))
    .slice(0, 3);

  // remet au panier les produits de la dernière commande encore disponibles
  const reprendreDerniere = () => {
    if (!derniere) return;
    const n = {};
    let ignores = 0;
    (derniere.lignes || []).forEach((l) => {
      const p = dispo.find((x) => String(x.id) === String(l.produit_id));
      if (!p) { ignores += 1; return; }
      const vs = variantesDe(p);
      const v = l.variante_id ? vs.find((x) => String(x.id) === String(l.variante_id)) : null;
      if (vs.length && !v) { ignores += 1; return; }
      n[`${p.id}|${v ? v.id : ''}`] = Math.max(1, Math.round(Number(l.quantite) || 1));
    });
    if (Object.keys(n).length === 0) {
      showToast('Aucun produit de cette commande n\'est disponible');
      return;
    }
    setCart(n);
    setPanierOuvert(true);
    showToast(ignores > 0
      ? `Panier rempli — ${ignores} produit(s) indisponible(s) écarté(s)`
      : 'Ta dernière commande est dans le panier');
  };

  const setQty = (p, v, q) => {
    const k = cle(p, v);
    const val = Math.max(0, Math.round(q));
    setCart((c) => { const n = { ...c }; if (val <= 0) delete n[k]; else n[k] = val; return n; });
  };

  // Chaque ajout doit se voir : au 2e produit et aux suivants, la barre du
  // panier existe déjà et seul un chiffre changeait — trop discret,
  // surtout sur grand écran où la barre est loin du regard.
  const [pulse, setPulse] = useState(0);
  /* Ce qu'il reste vraiment en tenant compte de ce que CE panier a
     déjà réservé : le décompte de la base ne connaît que les
     commandes envoyées, pas celle qu'on est en train de composer.
     Les variantes d'un même produit puisent dans le même stock. */
  const dejaAuPanier = (p) => Object.entries(cart)
    .filter(([k]) => k.slice(0, k.indexOf('|')) === String(p.id))
    .reduce((n, [, q]) => n + (Number(q) || 0), 0);
  const restantReel = (p) => {
    const r = restantDe(p);
    return r === null ? null : Math.max(0, cts(r - dejaAuPanier(p)));
  };

  const ajouter = (p, v) => {
    if (!peutCommander) {
      showToast('Les commandes sont fermées pour le moment');
      return;
    }
    const reste = restantReel(p);
    if (reste !== null && reste <= 0) {
      const total = restantDe(p);
      showToast(total === 0
        ? `${p.nom} : épuisé`
        : `${p.nom} : il n'en reste que ${num(total)}, tout est dans ton panier`);
      return;
    }
    setQty(p, v, (cart[cle(p, v)] || 0) + 1);
    setPulse((x) => x + 1);
    vibrer(8);
    showToast(`${p.nom}${v ? ` — ${v.nom}` : ''} ajouté au panier`);
  };

  const lignes = Object.entries(cart).map(([k, q]) => {
    const sep = k.indexOf('|');
    const pid = k.slice(0, sep), vid = k.slice(sep + 1);
    const p = produits.find((x) => String(x.id) === pid);
    if (!p) return null;
    const vs = variantesDe(p);
    const v = vid ? vs.find((x) => String(x.id) === vid) : null;
    if (vs.length && !v) return null; // variante supprimée entre-temps
    return { k, p, v, q };
  }).filter(Boolean);

  const totalBrut = lignes.reduce((s, { p, v, q }) => s + sousTotalLigne(p, v, q, 'prix_william'), 0);
  // La remise d'anniversaire s'applique d'elle-même : rien à taper,
  // donc rien à mal taper.
  const remise = codeAnniv && codeAnniv.utilisable
    ? cts(totalBrut * Number(codeAnniv.pct) / 100) : 0;
  const total = cts(totalBrut - remise);
  // Nombre d'articles réel : on additionne les quantités.
  // Une ligne « au kilo » compte pour 1 (c'est une demande de poids,
  // pas un nombre de pièces).
  // le panier existe dès qu'il y a un produit ou une demande
  const panierPlein = lignes.length > 0 || demandes.length > 0;

  const nbArticles = lignes.reduce((s, { p, q }) =>
    s + (p.mode_vente === 'kg' ? 1 : Math.round(Number(q) || 0)), 0)
    + demandes.reduce((s, d) => s + (d.unite === 'kg' ? 1 : Math.round(Number(d.quantite) || 0)), 0);
  const aDuPese = lignes.some(({ p }) => MODES[p.mode_vente].pese);

  // Produits qu'on ne vend pas en ce moment : ils servent de suggestions,
  // un voisin qui les a déjà achetés les reconnaîtra.
  const horsVente = produits.filter((p) => !p.brouillon && (!p.disponible || p.rupture));

  const suggestions = (() => {
    const q2 = normaliser(demNom.trim());
    const base = q2
      ? horsVente.filter((p) => normaliser(p.nom).includes(q2) && normaliser(p.nom) !== q2)
      : horsVente;
    return base.slice(0, 6);
  })();

  const ajouterDemande = () => {
    const n = demNom.trim();
    if (n.length < 2) { showToast('Indique le produit souhaité'); return; }
    const qte = nombre(demQte);
    if (isNaN(qte) || qte <= 0) { showToast('Indique une quantité'); return; }
    // si le nom correspond à un produit connu, on le rattache
    const connu = horsVente.find((p) => normaliser(p.nom) === normaliser(n));
    setDemandes((d) => [...d, {
      id: `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      nom: connu ? connu.nom : n,
      quantite: qte,
      unite: demUnite,
      produit_id: connu ? connu.id : null,
      emoji: connu ? connu.emoji : '📝',
    }]);
    setDemNom(''); setDemQte('1'); setDemUnite('piece');
    showToast('Demande ajoutée — le prix te sera confirmé');
  };
  const retirerDemande = (id) => setDemandes((d) => d.filter((x) => x.id !== id));

  /* mode : undefined = envoi normal (on contrôle les doublons),
     'supplement' = commande en plus de la précédente,
     'remplacer'  = la précédente est supprimée puis remplacée. */
  const envoyer = async (mode) => {
    if (!connecte || !profil) { showToast('Connecte-toi pour commander'); setModeAuth('connexion'); setAuthOuvert(true); return; }
    if (profil.bloque) { showToast('Ton compte ne permet pas de commander — contacte-nous'); return; }
    if (lignes.length === 0 && demandes.length === 0) { showToast('Ton panier est vide'); return; }

    /* Dernier contrôle du stock avant d'envoyer : entre le moment où
       la personne a rempli son panier et celui où elle valide,
       quelqu'un d'autre a pu prendre les dernières pièces. */
    if (rechargerStock) await rechargerStock();
    const trop = lignes.filter(({ p, q }) => {
      const r = restantDe(p);
      return r !== null && Number(q) > r;
    });
    if (trop.length > 0) {
      const t = trop[0];
      const r = restantDe(t.p);
      showToast(r <= 0
        ? `${t.p.nom} vient d'être épuisé — retire-le de ton panier`
        : `${t.p.nom} : il n'en reste que ${num(r)}, ajuste ta quantité`);
      setPanierOuvert(true);
      return;
    }

    // une commande existe déjà pour cette journée : on demande ce qu'il faut en faire
    if (!mode && dejaCommande.length > 0) { setAlerteDoublon(true); return; }
    setEnvoi(true);
    try {
      if (mode === 'remplacer') {
        // on efface d'abord : si la suite échoue, la personne garde son
        // panier et peut renvoyer, plutôt que de se retrouver avec deux
        // commandes sans l'avoir voulu.
        for (const c of dejaCommande) {
          const { error: eSup } = await supabase.from('viande_commande_lignes').delete().eq('commande_id', c.id);
          if (eSup) throw eSup;
          const { error: eSup2 } = await supabase.from('viande_commandes').delete().eq('id', c.id);
          if (eSup2) throw eSup2;
        }
        viderCommandeStockee();
        setMaCommande(null);
      }
      const totalPatrice = lignes.reduce(
        (s, { p, v, q }) => s + sousTotalLigne(p, v, q, 'prix_patrice'), 0);

      /* Le code est consommé AVANT la commande, et c'est la base qui
         renvoie le pourcentage réellement accordé — pas le navigateur.
         Si la commande échoue ensuite, on rend le code. */
      let pctAccorde = 0;
      let codeUtilise = null;
      if (codeAnniv && codeAnniv.utilisable && lignes.length > 0) {
        const { data: p } = await supabase.rpc('utiliser_code_promo', { p_code: codeAnniv.code });
        pctAccorde = Number(p) || 0;
        if (pctAccorde > 0) codeUtilise = codeAnniv.code;
      }
      const brut = Math.round(totalBrut * 100) / 100;
      const net = Math.round((brut - brut * pctAccorde / 100) * 100) / 100;

      const { data: cmd, error } = await supabase.from('viande_commandes').insert({
        user_id: session.user.id,
        nom_client: profil.nom, telephone: profil.telephone, note: note.trim() || null,
        precommande,
        total_estime: net,
        total_patrice: Math.round(totalPatrice * 100) / 100,
        code_promo: codeUtilise,
        remise_pct: pctAccorde,
        // hors horaires, la commande rejoint la prochaine journée d'ouverture
        date_vente: precommande ? infoPre.dateVente : settings.date_vente,
      }).select().single();
      if (error) {
        // la commande n'existe pas : le code doit redevenir utilisable
        if (codeUtilise) await supabase.rpc('liberer_code_promo', { p_code: codeUtilise });
        throw error;
      }
      // on fige les valeurs effectives de la variante dans la ligne :
      // l'admin, l'export et les pesées n'ont ensuite rien à recalculer
      const rows = lignes.map(({ p, v, q }) => ({
        commande_id: cmd.id, produit_id: p.id, produit_nom: p.nom, mode_vente: p.mode_vente,
        emoji: p.emoji,
        variante_id: v ? String(v.id) : null,
        variante_nom: v ? v.nom : null,
        prix_patrice: prixVariante(p, v, 'prix_patrice'),
        prix_william: prixVariante(p, v, 'prix_william'),
        poids_moyen: p.mode_vente === 'piece_pesee' ? poidsVariante(p, v) : null,
        quantite: q,
        sous_total_estime: Math.round(sousTotalLigne(p, v, q, 'prix_william') * 100) / 100,
        // Champs des demandes, renseignés ici aussi : dans un envoi groupé,
        // Supabase remplit par du vide ce qu'une ligne ne précise pas, et
        // « demande » refuse le vide. Toutes les lignes doivent être identiques.
        demande: false,
        demande_origine: null,
      }));
      // demandes hors catalogue : lignes sans prix, à fixer dans l'onglet Pesées
      demandes.forEach((d) => rows.push({
        commande_id: cmd.id,
        produit_id: d.produit_id || null,
        produit_nom: d.nom,
        mode_vente: d.unite === 'kg' ? 'kg' : 'piece_fixe',
        emoji: d.emoji || '📝',
        variante_id: null,
        variante_nom: null,
        prix_patrice: 0,
        prix_william: 0,
        poids_moyen: null,
        quantite: d.quantite,
        sous_total_estime: 0,
        demande: true,
        demande_origine: d.nom,
      }));
      const { error: e2 } = await supabase.from('viande_commande_lignes').insert(rows);
      if (e2) {
        // L'en-tête est déjà enregistré : sans ses lignes, il deviendrait une
        // commande vide dans l'admin. On le retire avant de signaler l'erreur.
        await supabase.from('viande_commandes').delete().eq('id', cmd.id);
        if (codeUtilise) await supabase.rpc('liberer_code_promo', { p_code: codeUtilise });
        throw e2;
      }
      // alerte (ne bloque jamais la commande)
      const resume = [
        ...lignes.map(({ p, v, q }) => `• ${p.nom}${v ? ` (${v.nom})` : ''} x${num(q)}`),
        ...demandes.map((d) => `• 📝 DEMANDE : ${d.nom} ${d.unite === 'kg' ? `${num(d.quantite)} kg` : `x${num(d.quantite)}`}`),
      ].join('\n');
      const entete = mode === 'supplement'
        ? `⚠️ COMMANDE EN SUPPLÉMENT (${dejaCommande.length + 1}ᵉ du jour)`
        : mode === 'remplacer'
          ? '♻️ COMMANDE REMPLACÉE (la précédente est supprimée)'
          : (precommande ? '🌙 PRÉCOMMANDE (hors horaires)' : '🥩 Nouvelle commande');
      envoyerAlerteWhatsApp(settings,
        entete
        + `\n${profil.nom} — ${profil.telephone}`
        + `${precommande ? `\nPour le ${infoPre.ouverture}` : ''}\n\n${resume}\n\n`
        + (pctAccorde > 0 ? `Sous-total : ${eur(brut)}\n🎂 Remise anniversaire −${num(pctAccorde)} % : −${eur(brut - net)}\n` : '')
        + `Total estimé : ${eur(net)}`
        + (note.trim() ? `\nNote : ${note.trim()}` : ''));

      // mémorisé pour permettre une modification ultérieure
      const memo = {
        date: precommande ? infoPre.dateVente : settings.date_vente, id: cmd.id, nom: profil.nom,
        heure: Date.now(), cart, choix, tel: profil.telephone, note: note.trim(),
        // total au moment de l'envoi : sert à détecter une retouche faite
        // depuis l'admin avant que la personne ne reprenne sa commande
        total: net,
      };
      ecrireCommandeStockee(memo);
      setMaCommande(memo);

      setDone({
        nom: profil.nom, total: net, aDuPese, pre: precommande ? infoPre : null,
        mode: mode || null, rang: dejaCommande.length + 1,
        remise: pctAccorde > 0 ? { pct: pctAccorde, montant: cts(brut - net) } : null,
      });
      if (codeUtilise) chargerCodeAnniv(); // le code vient d'être consommé
      setAlerteDoublon(false);
      setPanierOuvert(false);
      viderPanierStocke();
      if (session) {
        supabase.from('viande_paniers').delete().eq('user_id', session.user.id)
          .then(() => {}, () => {});
      }
      setCart({}); setChoix({}); setDemandes([]); setNom(''); setTel(''); setNote('');
      chargerDeja(); // la liste des commandes du jour est à relire
      if (rechargerStock) rechargerStock(); // le stock vient de bouger

      /* Confirmation par mail, envoyée par la base elle-même : la clé
         Resend ne passe jamais par le navigateur. Appelée APRÈS les
         lignes, sinon le mail partirait sans les produits. Elle ne
         bloque rien — une commande vaut mieux qu'un mail. */
      supabase.rpc('envoyer_confirmation_commande', { p_commande: cmd.id })
        .then(() => {}, () => {});
    } catch (e) {
      // le détail part dans la console pour le diagnostic ; le client garde
      // son panier intact et peut renvoyer
      console.error('Envoi de commande impossible :', e);
      showToast(`Commande non envoyée — ${messageErreur(e) || 'réessaie dans un instant'}. Ton panier est conservé.`);
      setAlerteDoublon(false);
      chargerDeja(); // l'état réel a peut-être changé entre-temps
    } finally { setEnvoi(false); }
  };

  // supprime la commande en base (lignes puis en-tête)
  const supprimerMaCommande = async (id) => {
    await supabase.from('viande_commande_lignes').delete().eq('commande_id', id);
    const { error } = await supabase.from('viande_commandes').delete().eq('id', id);
    return !error;
  };

  const reprendreCommande = async () => {
    if (!maCommande) return;

    /* La commande a-t-elle été retouchée entre-temps ? Un voisin envoie
       souvent un SMS (« rajoute-moi deux saucissons ») et la commande est
       corrigée côté organisateur. Remettre l'ancien panier effacerait
       cette correction sans que personne ne s'en aperçoive. */
    let retouchee = false;
    if (maCommande.total != null) {
      const { data: actuelle } = await supabase.from('viande_commandes')
        .select('total_estime').eq('id', maCommande.id).maybeSingle();
      if (actuelle && Math.abs((Number(actuelle.total_estime) || 0) - Number(maCommande.total)) > 0.01) {
        retouchee = true;
      }
    }

    if (!window.confirm(retouchee
      ? 'Attention : ta commande a été ajustée depuis que tu l\'as envoyée '
        + '(un ajout ou un retrait demandé par message, par exemple).\n\n'
        + 'Si tu la reprends maintenant, tu repartiras de ce que TU avais commandé '
        + 'au départ, et cet ajustement sera perdu.\n\n'
        + 'Continuer quand même ?'
      : 'Reprendre ta commande pour la modifier ?\n\n'
        + 'Elle est retirée de la liste et remise dans ton panier. '
        + 'Pense à la renvoyer une fois tes changements faits.'
    )) return;
    if (!(await supprimerMaCommande(maCommande.id))) { showToast('Impossible pour le moment'); return; }
    setCart(maCommande.cart || {});
    setChoix(maCommande.choix || {});
    setNom(maCommande.nom || '');
    setTel(maCommande.tel || '');
    setNote(maCommande.note || '');
    viderCommandeStockee();
    setMaCommande(null);
    setDone(null);
    setReprise(true);
    setPanierOuvert(true);
    chargerDeja();
    showToast('Commande remise dans ton panier');
  };

  const annulerCommande = async () => {
    if (!maCommande) return;
    if (!window.confirm('Annuler définitivement ta commande ?')) return;
    if (!(await supprimerMaCommande(maCommande.id))) { showToast('Impossible pour le moment'); return; }
    viderCommandeStockee();
    setMaCommande(null);
    setDone(null);
    chargerDeja();
    showToast('Commande annulée');
  };

  /* Annule une commande connue de la base mais pas du navigateur : le cas
     de celle passée depuis un autre appareil. On ne peut pas la remettre
     dans le panier (son contenu n'est pas mémorisé ici), mais on doit au
     moins permettre de la supprimer. */
  const annulerCommandeDistante = async (c) => {
    if (!window.confirm(
      `Annuler définitivement la commande de ${new Date(c.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} `
      + `(${eur(c.total_estime)}) ?`
    )) return;
    if (!(await supprimerMaCommande(c.id))) { showToast('Impossible pour le moment'); return; }
    if (maCommande && maCommande.id === c.id) { viderCommandeStockee(); setMaCommande(null); }
    chargerDeja();
    showToast('Commande annulée');
  };

  if (done) {
    return (
      <div className="vp-app">
        <div className="vp-confirm">
          <div className="vp-check">✓</div>
          <h1 style={{ fontSize: 26 }}>Commande envoyée !</h1>
          <p style={{ color: 'var(--muted)', marginTop: 10, lineHeight: 1.6 }}>
            Merci {done.nom}. Total estimé : <b>{done.aDuPese ? '≈ ' : ''}{eur(done.total)}</b>.<br />
            {done.aDuPese && (
              <><br /><b>Ce total est une estimation</b> : les produits au kilo seront recalculés
              au poids réel à la livraison. Tu recevras ta note définitive.</>
            )}
          </p>
          {done.remise && (
            <div className="vp-prec-panier" style={{ marginTop: 18, textAlign: 'left' }}>
              <b>🎂 Remise anniversaire appliquée</b>
              −{num(done.remise.pct)} % sur ta commande, soit {eur(done.remise.montant)} en moins.
              Joyeux anniversaire&nbsp;!
            </div>
          )}
          {done.mode === 'remplacer' && (
            <div className="vp-rupt-note" style={{ marginTop: 18, textAlign: 'left' }}>
              ♻️ Ta commande précédente a été <b>supprimée</b> : seule celle-ci compte.
            </div>
          )}
          {done.mode === 'supplement' && (
            <div className="vp-rupt-note" style={{ marginTop: 18, textAlign: 'left' }}>
              ⚠️ Enregistrée <b>en supplément</b> : c'est ta {done.rang}ᵉ commande.
              Tu auras donc tout à récupérer et à régler.
            </div>
          )}
          {done.pre && (
            <div className="vp-prec-panier" style={{ marginTop: 18, textAlign: 'left' }}>
              <b>🌙 Enregistrée pour la réouverture</b>
              Elle sera traitée <b>{done.pre.ouverture}</b>, pour un retrait
              le <b>{done.pre.retrait}</b>.
            </div>
          )}

          <div className="vp-note" style={{ marginTop: 20, textAlign: 'left' }}>
            Besoin de changer quelque chose ? Reviens sur la boutique&nbsp;:
            tu pourras modifier ou annuler ta commande tant qu'elle est ouverte.
          </div>
          <button className="vp-btn ghost" style={{ marginTop: 16 }} onClick={() => setDone(null)}>
            Retour à la boutique
          </button>
          <div><BoutonWhatsApp url={settings.whatsapp_url} libelle="Rejoindre le groupe WhatsApp" /></div>
        </div>
      </div>
    );
  }

  // Carte produit, écrite comme une fonction et non un composant :
  // un composant défini ici serait remonté à chaque frappe et ferait
  // sauter le focus des champs de la page.
  // « ou » distingue les deux endroits où un produit peut apparaître
  // (liste de sa catégorie, rubrique favoris) pour cibler le bon.
  /* ---- produit phare ----
     On n'affiche rien si le produit a disparu, est en brouillon, hors
     vente, en rupture ou épuisé : une méga promo sur un article qu'on
     ne peut pas acheter fait plus de mal que pas de promo du tout. */
  const phare = (() => {
    if (!settings.phare_actif || !settings.phare_produit_id) return null;
    const p = (produits || []).find((x) => String(x.id) === String(settings.phare_produit_id));
    if (!p) return null;
    if (p.brouillon || !p.disponible || p.rupture) return null;
    const r = restantDe(p);
    if (r !== null && r <= 0) return null;
    return p;
  })();
  const prixPhare = phare ? prixVariante(phare, varianteActive(phare), 'prix_william') : 0;
  const remisePhare = (phare && phare.prix_barre > 0 && phare.prix_barre > prixPhare)
    ? Math.round(((phare.prix_barre - prixPhare) / phare.prix_barre) * 100)
    : 0;

  const fiche = ficheId
    ? (produits || []).find((x) => String(x.id) === decodeURIComponent(ficheId))
    : null;

  const ficheProduit = () => {
    const p = fiche;
    if (!p) return null;
    const m = MODES[p.mode_vente];
    const vs = variantesDe(p);
    const v = varianteActive(p);
    const q = cart[cle(p, v)] || 0;
    const prix = prixVariante(p, v, 'prix_william');
    const pm = poidsVariante(p, v);
    const reste = restantDe(p);
    const fini = reste !== null && reste <= 0;
    return (
      <>
        <div className="vp-backdrop" onClick={fermerFiche} />
        <div className="vp-fiche" role="dialog" aria-modal="true" aria-label={p.nom}>
          <button className="vp-fiche-g" onClick={fermerFiche} aria-label="Fermer la fiche" />
          {p.photo_url ? (
            <button onClick={() => setPhotoZoom({ url: p.photo_url, nom: p.nom })}
              style={{ display: 'block', width: '100%', padding: 0, border: 'none', background: 'none' }}
              aria-label={`Agrandir la photo de ${p.nom}`}>
              <img src={p.photo_url} alt={p.nom} className="vp-fiche-img" />
            </button>
          ) : (
            <div className="vp-fiche-tuile" style={{
              background: `linear-gradient(135deg, ${teintesDe(p)[0]} 0%, ${teintesDe(p)[1]} 100%)`,
            }}>
              <span>{p.emoji}</span>
            </div>
          )}
          <div className="vp-fiche-c">
            <div className="vp-fiche-n">
              {p.origine_fr && <DrapeauFR taille={16} />} {p.nom}
            </div>
            <div className="vp-fiche-p">
              {p.prix_barre > 0 && p.prix_barre > prix && (
                <span className="vp-prix-barre">{eur(p.prix_barre)}</span>
              )}
              <span className="ac">{eur(prix)}{m.suffixe}</span>
            </div>
            <div className="vp-fiche-l">
              <span className="vp-tag">{m.label}</span>
              {fini && <span className="vp-badge-epuise">ÉPUISÉ</span>}
              {!fini && p.promo && <span className="vp-badge-promo"><span className="vp-eclair">⚡</span>PROMO</span>}
              {!fini && estNouveau(p) && <span className="vp-badge-neuf">NOUVEAU</span>}
              {infoDlc(p.dlc) && (
                <span className={`vp-dlc ${infoDlc(p.dlc).classe}`}>{infoDlc(p.dlc).texte}</span>
              )}
              {reste !== null && reste > 0 && reste <= 5 && (
                <span className="vp-reste" style={{ marginTop: 0 }}>
                  Plus que {num(reste)}
                </span>
              )}
            </div>
            {dlcApresRetrait(p, dateRetrait) && (
              <div className="vp-dlcav" style={{ marginTop: 12 }}>
                <b>⚠️ Ce lot ne tiendra pas jusqu'à ton retrait.</b><br />
                Sa date limite est le {fmtDateCourt(p.dlc)}, et tu viendras le chercher
                le {fmtDateCourt(dateRetrait)}. Patrice le remplacera par un lot plus
                frais s'il en a — auquel cas le prix peut être différent. S'il n'en a
                pas, le produit ne sera pas dans ta commande et ne te sera pas facturé.
              </div>
            )}
            <div className="vp-fiche-d">
              {p.mode_vente === 'kg'
                ? 'Vendu au kilo. Patrice pèse le lendemain matin et le prix suit le poids réel.'
                : p.mode_vente === 'piece_pesee'
                  ? `Vendu à la pièce, mais pesé.${pm ? ` Une pièce fait environ ${num(pm)} kg.` : ''} Le prix définitif suit le poids réel.`
                  : 'Vendu à la pièce, prix ferme.'}
            </div>
            {vs.length > 0 && (
              <select className="vp-input" style={{ marginTop: 14 }} value={v ? v.id : ''}
                onChange={(e) => setChoix((c) => ({ ...c, [p.id]: e.target.value }))}
                aria-label={p.variante_label || 'Option'}>
                {vs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nom}{vide0(o.prix_william) ? '' : ` · ${eur(o.prix_william)}${m.suffixe}`}
                  </option>
                ))}
              </select>
            )}
            {!fini && (
              <div className="vp-fiche-q">
                <button onClick={() => setQty(p, v, Math.max(0, q - 1))}
                  disabled={q <= 0} aria-label="Retirer un">−</button>
                <span className="n">{num(q)}</span>
                <button onClick={() => ajouter(p, v)} aria-label="Ajouter un">+</button>
              </div>
            )}
            {fini && (
              <>
                <button className={`vp-btn ${enAttente(p) ? 'green' : ''}`}
                  style={{ width: '100%', marginTop: 16 }}
                  onClick={() => basculerAttente(p)}>
                  {enAttente(p) ? '✓ Tu seras prévenu' : 'Préviens-moi quand il revient'}
                </button>
                <div className="vp-sub" style={{ marginTop: 6 }}>
                  {enAttente(p)
                    ? 'Wil voit que tu attends ce produit. Appuie à nouveau pour te retirer.'
                    : 'Wil verra combien de personnes attendent ce produit, et pourra le recommander à Patrice.'}
                </div>
              </>
            )}
            <div className="vp-fiche-b">
              <button className="vp-cta" style={{ flex: 1 }} disabled={fini}
                onClick={() => { if (!fini) { ajouter(p, v); fermerFiche(); } }}>
                {fini ? 'Épuisé' : q > 0 ? 'Ajouter encore' : 'Ajouter au panier'}
              </button>
              <button className="vp-btn ghost" style={{ flex: '0 0 auto' }}
                onClick={() => partagerLien(p.nom, lienProduit(p), showToast)}>
                Partager
              </button>
            </div>
            <button className="vp-btn ghost sm" style={{ width: '100%', marginTop: 10 }}
              onClick={fermerFiche}>
              Fermer
            </button>
          </div>
        </div>
      </>
    );
  };

  const carteProduit = (p, ou = 'liste') => {
              const m = MODES[p.mode_vente];
              const vs = variantesDe(p);
              const v = varianteActive(p);
              const q = cart[cle(p, v)] || 0;
              const prix = prixVariante(p, v, 'prix_william');
              const pm = poidsVariante(p, v);
              const reste = restantDe(p);
              const fini = reste !== null && reste <= 0;
              return (
                <div className={`vp-prod ${fini ? 'epuise' : ''}`} key={p.id} id={`carte-${ou}-${p.id}`}>
                  <button className={`vp-etoile ${estFavori(p) ? 'on' : ''}`}
                    onClick={() => basculerFavori(p)}
                    aria-label={estFavori(p) ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                    title={estFavori(p) ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
                    {estFavori(p) ? '★' : '☆'}
                  </button>
                  {p.photo_url
                    ? <button className="vp-photo-wrap"
                        onClick={() => ouvrirFiche(p)}
                        aria-label={`Voir la fiche de ${p.nom}`}>
                        <img src={p.photo_url} alt={p.nom} className="vp-photo"
                          loading="lazy" decoding="async" />
                        <span className="vp-photo-loupe">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                            <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
                          </svg>
                        </span>
                      </button>
                    : <button className="vp-tuile" style={{
                        background: `linear-gradient(135deg, ${teintesDe(p)[0]} 0%, ${teintesDe(p)[1]} 100%)`,
                        border: 'none', padding: 0,
                      }} onClick={() => ouvrirFiche(p)}
                        aria-label={`Voir la fiche de ${p.nom}`}>
                        <span className="vp-tuile-f" />
                        <span className="vp-tuile-e">{p.emoji}</span>
                      </button>}
                  <div className="vp-pinfo">
                    <div className="vp-pname">
                      {p.origine_fr && <DrapeauFR taille={14} />}
                      <button className="vp-pname-b" onClick={() => ouvrirFiche(p)}>{p.nom}</button>
                      {fini && <span className="vp-badge-epuise">ÉPUISÉ</span>}
                      {!fini && p.promo && <span className="vp-badge-promo"><span className="vp-eclair">⚡</span>PROMO</span>}
                      {!fini && estNouveau(p) && <span className="vp-badge-neuf">NOUVEAU</span>}
                    </div>
                    {reste !== null && reste > 0 && reste <= 5 && (
                      <div className="vp-reste">
                        Plus que {num(reste)} {p.mode_vente === 'kg' ? 'kg' : reste > 1 ? 'pièces' : 'pièce'}
                      </div>
                    )}
                    {dlcApresRetrait(p, dateRetrait) && (
                      <div className="vp-dlcav">
                        ⚠️ À consommer jusqu'au {fmtDateCourt(p.dlc)}, donc avant ton
                        retrait du {fmtDateCourt(dateRetrait)}.
                      </div>
                    )}
                    {/* à partir de deux : en dessous, le chiffre
                        désignerait une seule personne */}
                    {!fini && ((voisinsProduit || {})[String(p.id)] || 0) >= 2 && (
                      <div className="vp-voisins">
                        {voisinsProduit[String(p.id)]} voisins l'ont pris aujourd'hui
                      </div>
                    )}
                    <div className="vp-pmeta">
                      {/* Hors recherche, la rubrique est déjà le titre du
                          rayon au-dessus. Dans une liste de résultats à
                          plat, c'est ce qui sépare deux produits qui
                          portent presque le même nom. */}
                      {ou === 'recherche' && (
                        <span className="vp-tag cat">
                          {iconeCat(catDe(p))} {libelleCat(catDe(p))}
                        </span>
                      )}
                      <span className="vp-tag">{m.label}</span>
                      {p.mode_vente === 'piece_pesee' && pm
                        ? <span>≈ {num(pm)} kg/pièce</span> : null}
                      {infoDlc(p.dlc) && (
                        <span className={`vp-dlc ${infoDlc(p.dlc).classe}`}>{infoDlc(p.dlc).texte}</span>
                      )}
                    </div>
                    {vs.length > 0 && (
                      <select
                        className="vp-variante"
                        value={v ? v.id : ''}
                        onChange={(e) => setChoix((c) => ({ ...c, [p.id]: e.target.value }))}
                        aria-label={p.variante_label || 'Option'}
                      >
                        {vs.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.nom}
                            {vide0(o.prix_william) ? '' : ` · ${eur(o.prix_william)}${m.suffixe}`}
                          </option>
                        ))}
                      </select>
                    )}
                    <div style={{ marginTop: 4 }}>
                      {p.prix_barre > 0 && p.prix_barre > prix && (
                        <>
                          <span className="vp-prix-barre">{eur(p.prix_barre)}</span>
                          <span className="vp-remise">
                            −{Math.round((1 - prix / Number(p.prix_barre)) * 100)}%
                          </span>
                        </>
                      )}
                      <span className="vp-price">{eur(prix)}{m.suffixe}</span>
                    </div>
                  </div>
                  <div className="vp-step">
                    {peutCommander && q > 0 && <button onClick={() => setQty(p, v, q - 1)}>−</button>}
                    {peutCommander && q > 0 && <span className="vp-qty">{num(q)}</span>}
                    {peutCommander && q > 0 && (
                      <button disabled={fini || restantReel(p) === 0}
                        onClick={() => ajouter(p, v)}>+</button>
                    )}
                    {peutCommander && q <= 0 && (
                      <button className="vp-add" disabled={fini}
                        onClick={() => ajouter(p, v)}>
                        {fini ? 'Épuisé' : 'Ajouter'}
                      </button>
                    )}
                    {!peutCommander && (
                      <span className="vp-unavail">fermé</span>
                    )}
                  </div>
                </div>
              );  };

  if (vueCompte && connecte && profil) {
    return (
      <MonCompte settings={settings} profil={profil} chargerProfil={chargerProfil}
        onFermer={() => ouvrirCompte(false)} showToast={showToast} />
    );
  }

  return (
    <div className={`vp-app ${peutCommander && (panierPlein || panierOuvert) ? 'vp-avec-panier' : ''} ${settings.whatsapp_url ? 'vp-avec-wa' : ''}`}>
      <div className="vp-mini">
        <span className="vp-mini-m">{settings.titre}</span>
        <button className="vp-theme" onClick={basculerTheme}
          aria-label={sombre ? 'Passer en mode jour' : 'Passer en mode nuit'}
          title={sombre ? 'Passer en mode jour' : 'Passer en mode nuit'}>
          <span className="vp-theme-ico">{sombre ? '☀️' : '🌙'}</span>
          <span className="vp-theme-txt">{sombre ? 'Jour' : 'Nuit'}</span>
        </button>
        <span className={`vp-mini-c ${!ouvert ? 'fer' : presse ? 'presse' : 'ouv'}`}>
          <span className="vp-dot" />
          {ouvert
            ? (fermetureAt && fermetureAt > now
                ? (() => {
                    const r = fermetureAt - now;
                    const hh = Math.floor(r / 3600000);
                    const mm = Math.floor((r % 3600000) / 60000);
                    return hh > 0 ? `Encore ${hh}h${String(mm).padStart(2, '0')}` : `Encore ${mm} min`;
                  })()
                : 'Ouvert')
            : 'Fermé'}
        </span>
      </div>

      {connecte && profil ? (
        <button className="vp-compte-pill on" onClick={() => ouvrirCompte(true)}
          aria-label={reponsesNonVues > 0 ? `Mon compte — ${reponsesNonVues} nouvelle(s) réponse(s)` : 'Mon compte'}>
          <span className="vp-initiale">
            {(profil.nom || '?').trim().charAt(0).toUpperCase()}
            {reponsesNonVues > 0 && <span className="vp-pastille-neuf">{reponsesNonVues}</span>}
          </span>
          <span className="vp-compte-nom">{profil.nom}</span>
        </button>
      ) : (
        <div className="vp-auth-liens">
          <button className="vp-lien-auth" onClick={() => { setModeAuth('connexion'); setAuthOuvert(true); }}>
            Se connecter
          </button>
          <button className="vp-lien-auth plein" onClick={() => { setModeAuth('inscription'); setAuthOuvert(true); }}>
            S'inscrire
          </button>
        </div>
      )}
      <button className="vp-admin-icon" onClick={() => { window.location.hash = 'admin'; }} aria-label="Espace organisateur" title="Espace organisateur">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>
      <div className="vp-head">
        <img src="/logo-mouton.png" alt="" className="vp-logo" />
        <h1 className="vp-title">{settings.titre}</h1>
        <BandeauCollectif
          ouvert={ouvert} ouvertureAt={ouvertureAt} fermetureAt={fermetureAt} now={now}
          heureFermeture={settings.heure_fermeture}
          nbVoisins={nbVoisins} initiales={initiales}
          dejaCommande={!!maCommande}
          mot={settings.message_accueil}
          statut={(
            <Countdown fermetureAt={fermetureAt} now={now} ouvert={ouvert}
              venteActive={settings.vente_active} prochaineAt={prochaineAt} forcee={forcee} />
          )} />
        <Sondage settings={settings} showToast={showToast} session={session} profil={profil}
          onConnexion={() => { setModeAuth('connexion'); setAuthOuvert(true); }} />
      </div>

      {profilManquant && (
        <>
          <div className="vp-backdrop" />
          <div className="vp-dock">
            <EcranProfilManquant session={session} chargerProfil={chargerProfil} showToast={showToast} />
          </div>
        </>
      )}

      {authOuvert && !profilManquant && (
        <>
          <div className="vp-backdrop" onClick={() => setAuthOuvert(false)} />
          <div className="vp-dock">
            <EcranAuth showToast={showToast} modeInitial={modeAuth}
              onFermer={() => setAuthOuvert(false)}
              onFait={() => { setAuthOuvert(false); setPanierOuvert(true); }} />
          </div>
        </>
      )}

      {codeAnniv && codeAnniv.refus && (
        <div className="vp-rupt-note" style={{ marginTop: 14 }}>🎂 {codeAnniv.refus}</div>
      )}

      {codeAnniv && codeAnniv.utilisable && (
        <div className="vp-prec-panier" style={{ marginTop: 14 }}>
          <b>🎂 Joyeux anniversaire {profil ? profil.nom : ''} !</b>
          Ton code <b>{codeAnniv.code}</b> t'offre <b>−{num(codeAnniv.pct)} %</b> sur
          une commande. Il s'applique tout seul au moment de valider — rien à saisir.
          {codeAnniv.jours > 0
            ? ` Valable encore ${codeAnniv.jours} jour${codeAnniv.jours > 1 ? 's' : ''}.`
            : " Dernier jour !"}
        </div>
      )}

      {maCommande && (
        <div className={`vp-macmd ${ouvert ? '' : 'fermee'}`}>
          <div>
            <b>Ta commande est enregistrée</b>
            <small>
              Envoyée à {new Date(maCommande.heure).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
              {ouvert
                ? ' · modifiable tant que la boutique est ouverte'
                : ' · les commandes sont closes, contacte-nous sur WhatsApp pour un changement'}
            </small>
          </div>
          {ouvert && (
            <div className="vp-macmd-b">
              <button className="vp-btn sm" onClick={reprendreCommande}>Modifier</button>
              <button className="vp-btn ghost sm" onClick={annulerCommande}>Annuler</button>
            </div>
          )}
        </div>
      )}

      {/* Commandes connues de la base mais pas de ce navigateur : passées
          depuis un autre appareil, ou après un vidage du cache. Sans ce
          rappel, la personne les croit perdues et recommande. */}
      {dejaCommande
        .filter((c) => !maCommande || maCommande.id !== c.id)
        .map((c) => (
          <div className={`vp-macmd ${ouvert ? '' : 'fermee'}`} key={c.id}>
            <div>
              <b>Commande enregistrée de {new Date(c.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</b>
              <small>
                {(c.lignes || []).length} article(s) · {eur(c.total_estime)}
                {ouvert ? ' · passée depuis un autre appareil' : ' · les commandes sont closes'}
              </small>
            </div>
            {ouvert && (
              <div className="vp-macmd-b">
                <button className="vp-btn ghost sm" onClick={() => annulerCommandeDistante(c)}>Annuler</button>
              </div>
            )}
          </div>
        ))}

      {reprise && !maCommande && lignes.length > 0 && (
        <div className="vp-rupt-note" style={{ marginTop: 12 }}>
          Ta commande a été retirée de la liste. Modifie ton panier puis <b>renvoie-la</b>,
          sinon elle ne sera pas prise en compte.
        </div>
      )}

      {conges && conges.annonce && (
        <div className={`vp-conges ${conges.bloque ? 'ferme' : ''}`}>
          <span className="vp-conges-ico">{conges.bloque ? '🔒' : '📅'}</span>
          <div>
            <b>
              {conges.bloque
                ? `Commandes closes — reprise ${conges.txtRetour}`
                : conges.joursRestants === 0
                  ? 'Dernier jour pour commander avant la fermeture !'
                  : `Plus que ${conges.joursRestants} jour${conges.joursRestants > 1 ? 's' : ''} pour commander`}
            </b>
            {conges.motif && <div className="vp-conges-motif">{conges.motif}</div>}
            <small>
              {conges.bloque
                ? `La boutique rouvre ${conges.txtRetour}. À très vite !`
                : `Dernière commande ${conges.txtDerniereCommande}, retrait ${conges.txtDernierRetrait}. Ensuite, pause jusqu'au ${conges.txtRetour.replace(/^\w+ /, '')}.`}
            </small>
          </div>
        </div>
      )}

      {session && profilCharge && profil && manquesProfil(profil).length > 0 && !rappelMasque && (
        <div className="vp-note" style={{ marginTop: 14, textAlign: 'left' }}>
          <b>Il manque {manquesProfil(profil).length === 1 ? 'une information' : 'quelques informations'} dans ton profil</b>
          <div style={{ marginTop: 4 }}>
            Il manque : {manquesProfil(profil).join(', ')}. Ça nous aide à préparer
            tes factures
            {manquesProfil(profil).includes('date d\u2019anniversaire')
              && ', et à penser à toi le jour venu'}.
          </div>
          <div className="vp-grid2" style={{ marginTop: 10 }}>
            <button className="vp-btn sm" onClick={() => ouvrirCompte(true)}>Compléter</button>
            <button className="vp-btn ghost sm" onClick={() => setRappelMasque(true)}>
              Plus tard
            </button>
          </div>
        </div>
      )}

      {dejaCommande.length > 0 && (
        <div className="vp-deja">
          <div className="vp-srow">
            <span className="vp-deja-t">
              {dejaCommande.length > 1
                ? `Tes ${dejaCommande.length} commandes déjà enregistrées`
                : 'Ta commande déjà enregistrée'}
              {precommande ? ' pour la réouverture' : " aujourd'hui"}
            </span>
            <button className="vp-deja-x" onClick={() => setDejaOuvert((o) => !o)}>
              {dejaOuvert ? 'Masquer' : 'Voir'}
            </button>
          </div>

          {dejaOuvert && dejaCommande.map((c) => (
            <div key={`dj-${c.id}`} style={{ marginTop: 8 }}>
              {(c.lignes || []).map((l, i) => (
                <div className="vp-deja-l" key={`dj-${c.id}-${i}`}>
                  <span>
                    {l.emoji} {sansPoids(l.produit_nom)}
                    {l.variante_nom ? ` — ${l.variante_nom}` : ''}
                  </span>
                  <b>{num(l.quantite)} {l.mode_vente === 'kg' ? 'kg' : 'pc'}</b>
                </div>
              ))}
            </div>
          ))}

          <div className="vp-sub" style={{ marginTop: 8 }}>
            Ce que tu ajoutes maintenant viendra <b>s'ajouter</b> à
            {dejaCommande.length > 1 ? ' ces commandes' : ' cette commande'}, pas la
            remplacer. Tu pourras choisir au moment de valider.
          </div>
        </div>
      )}

      {phare && (
        <div className="vp-phare">
          <button className="vp-phare-haut" onClick={() => ouvrirFiche(phare)}
            aria-label={`Voir la fiche de ${phare.nom}`}>
            {phare.photo_url ? (
              <img src={phare.photo_url} alt={phare.nom} className="vp-phare-img" />
            ) : (
              <div className="vp-phare-tuile" style={{
                background: `linear-gradient(135deg, ${teintesDe(phare)[0]} 0%, ${teintesDe(phare)[1]} 100%)`,
              }}>
                <span>{phare.emoji}</span>
              </div>
            )}
            {remisePhare > 0 && <span className="vp-phare-remise">−{remisePhare} %</span>}
          </button>
          <div className="vp-phare-c">
            <span className="vp-phare-e">
              {settings.phare_accroche || 'Le coup de cœur'}
            </span>
            <div className="vp-phare-n">
              {phare.origine_fr && <DrapeauFR taille={15} />} {phare.nom}
            </div>
            <div className="vp-phare-p">
              {phare.prix_barre > 0 && phare.prix_barre > prixPhare && (
                <span className="vp-prix-barre">{eur(phare.prix_barre)}</span>
              )}
              <span className="ac">{eur(prixPhare)}{MODES[phare.mode_vente].suffixe}</span>
            </div>
            {restantDe(phare) !== null && restantDe(phare) <= 5 && (
              <div className="vp-reste">Plus que {num(restantDe(phare))}</div>
            )}
            <div className="vp-phare-b">
              {peutCommander ? (
                <button className="vp-cta" onClick={() => ajouter(phare, varianteActive(phare))}>
                  Ajouter au panier
                </button>
              ) : (
                <button className="vp-btn ghost" style={{ flex: 1 }}
                  onClick={() => ouvrirFiche(phare)}>
                  Voir le produit
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Boutique fermée : on affiche l'avis, PUIS le catalogue.
          Masquer les produits n'empêche personne de commander — c'est
          déjà impossible — ça empêche seulement de regarder, et de
          revenir. Le sauf-conduit est dans ajouter(), pas dans l'écran. */}
      {!peutCommander && (
        <div className="vp-ferme">
          <span className="vp-ferme-ico">🕑</span>
          <b>
            {conges && conges.bloque ? 'Commandes closes — fermeture exceptionnelle'
              : ferie ? `Fermé — ${ferie}`
              : !jourOuvert ? 'Fermé ce jour'
              : 'Commandes fermées pour le moment'}
          </b>
          <small>
            {conges && conges.bloque
              ? (conges.motif || 'La boutique est fermée pour quelques jours.')
              : 'Pas de livraisons ni de retrait les week-ends et jours fériés.'}
            {prochaineAt && <><br /><b className="vp-reouv">{texteReouverture(prochaineAt)}</b></>}
          </small>
          <span className="vp-masque">
            {' '}Tu peux déjà regarder les produits ci-dessous.
          </span>
        </div>
      )}

      {dispo.length === 0 ? (
        !catalogueCharge ? (
          <div style={{ marginTop: 18 }}>
            {[0, 1, 2, 3, 4].map((i) => (
              <div className="vp-skel-carte" key={`sk-${i}`}>
                <div className="vp-skel vp-skel-vig" />
                <div className="vp-skel-txt">
                  <div className="vp-skel vp-skel-l1" />
                  <div className="vp-skel vp-skel-l2" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EtatVide genre="boutique"
            titre="L'étal est encore vide"
            texte={`Les produits du jour ne sont pas encore en ligne. Reviens d'ici peu — `
              + `ou demande à ${settings.titre || 'l\u2019organisateur'} dans le groupe.`} />
        )
      ) : (
        <>
          <div className="vp-cat-nav">
            <div className="vp-search">
              <span className="vp-search-ico">
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                  <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
                </svg>
              </span>
              <input
                className="vp-input"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher un produit…"
                type="search"
                autoComplete="off"
                aria-label="Rechercher un produit"
              />
              {recherche && (
                <button className="vp-search-clear" onClick={() => setRecherche('')} aria-label="Effacer la recherche">×</button>
              )}
            </div>

            {/* Mobile : menu déroulant natif.
                PROMOS y figure toujours, même vide — c'est une rubrique
                de la boutique, pas un filtre qui va et vient. */}
            <select
              className="vp-cat-select"
              value={filtreCat}
              onChange={(e) => setFiltreCat(e.target.value)}
            >
              <option value="Tous">Tous les produits</option>
              <option value="PROMOS">⚡ PROMOS{enPromo.length > 0 ? ` (${enPromo.length})` : ''}</option>
              {cats.map((cat) => (
                <option key={cat} value={cat}>{iconeCat(cat)} {libelleCat(cat)}</option>
              ))}
            </select>

            {/* Ordinateur : pastilles */}
            <div className="vp-tabs">
              <button className={`vp-tab tout ${filtreCat === 'Tous' ? 'on' : ''}`}
                onClick={() => setFiltreCat('Tous')}>Tout</button>
              <button className={`vp-tab vp-tab-promo ${filtreCat === 'PROMOS' ? 'on' : ''}`}
                onClick={() => setFiltreCat('PROMOS')}>
                <span className="vp-eclair">⚡</span>PROMOS
                {enPromo.length > 0 && <span className="vp-tab-nb">{enPromo.length}</span>}
              </button>
              {cats.map((cat) => (
                <button key={cat} className={`vp-tab ${filtreCat === cat ? 'on' : ''}`} onClick={() => setFiltreCat(cat)}>
                  <span className="vp-tab-ico">{iconeCat(cat)}</span>{libelleCat(cat)}
                </button>
              ))}
            </div>
          </div>

          {q && (
            <div className="vp-resultats">
              {visibles.length === 0
                ? <>Aucun produit ne correspond à « {recherche.trim()} ».</>
                : <>{visibles.length} produit{visibles.length > 1 ? 's' : ''} trouvé{visibles.length > 1 ? 's' : ''}</>}
              <button className="vp-trash" style={{ marginTop: 0, marginLeft: 8 }}
                onClick={() => { setRecherche(''); setFiltreCat('Tous'); }}>
                Tout afficher
              </button>
            </div>
          )}

          {q && visibles.length === 0 && (
            <EtatVide genre="recherche"
              titre={`Rien pour « ${recherche.trim()} »`}
              texte="Essaie un mot plus court, ou sans la marque. Le catalogue change d'une semaine à l'autre."
              action="Voir tout le catalogue"
              onAction={() => { setRecherche(''); setFiltreCat('Tous'); }} />
          )}

          {vedettes.length > 0 && !q && filtreCat === 'Tous' && (
            <div className="vp-car" aria-roledescription="carrousel" aria-label="Promos du moment">
              <h2 className="vp-car-titre">
                <span className="vp-car-eclair">⚡</span>
                <span className="vp-car-mot">Promo{vedettes.length > 1 ? 's' : ''} flash</span>
              </h2>
              <div className="vp-car-piste" ref={pisteRef} onScroll={surDefilement}>
                {vedettes.map((p, i) => {
                  const dejaQte = Object.keys(cart)
                    .filter((k) => k.startsWith(`${p.id}|`))
                    .reduce((t, k) => t + (cart[k] || 0), 0);
                  return (
                    <div key={p.id} className="vp-hero vp-car-diapo" role="button" tabIndex={0}
                      onClick={() => allerAuProduit(p)}
                      onKeyDown={(e) => { if (e.key === 'Enter') allerAuProduit(p); }}
                      aria-label={`Promo ${i + 1} sur ${vedettes.length} — ${p.nom}, voir la fiche`}>
                      <img src={p.photo_url} alt=""
                        loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
                      <span className="voile" />
                      <span className="txt">
                        <span className="eti">
                          <span className="vp-eclair">⚡</span>{i === 0 ? 'LA PROMO DU JOUR' : 'PROMO'}
                        </span>
                        <h2>{p.nom}</h2>
                        <span className="vp-car-bas">
                          <span className="lp">
                            {p.prix_barre > 0 && p.prix_barre > p.prix_william && (
                              <span className="ba">{eur(p.prix_barre)}</span>
                            )}
                            <span className="ac">{eur(p.prix_william)}{MODES[p.mode_vente].suffixe}</span>
                          </span>
                          <button className="vp-car-ajout" onClick={(e) => ajouterDepuisCarrousel(e, p)}>
                            {dejaQte > 0 ? `+1 · ${num(dejaQte)} au panier` : 'Ajouter'}
                          </button>
                        </span>
                      </span>
                    </div>
                  );
                })}
              </div>

              {vedettes.length > 1 && (
                <>
                  <button className="vp-car-fl g" onClick={() => allerA(Math.min(diapo, vedettes.length - 1) - 1)} aria-label="Promo précédente">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
                  </button>
                  <button className="vp-car-fl d" onClick={() => allerA(Math.min(diapo, vedettes.length - 1) + 1)} aria-label="Promo suivante">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                  </button>
                  <div className="vp-car-rang">
                    {Math.min(diapo, vedettes.length - 1) + 1} / {vedettes.length}
                  </div>
                  {vedettes.length <= 10 ? (
                    <div className="vp-car-pts">
                      {vedettes.map((p, i) => (
                        <button key={p.id} className={i === Math.min(diapo, vedettes.length - 1) ? 'on' : ''}
                          onClick={() => allerA(i)} aria-label={`Aller à la promo ${i + 1}`} />
                      ))}
                    </div>
                  ) : (
                    <div className="vp-car-cpt">
                      {Math.min(diapo, vedettes.length - 1) + 1} / {vedettes.length}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {precommande && (
            <div className="vp-prec">
              <span className="vp-prec-ico">🌙</span>
              <div>
                <b>La boutique est fermée, mais tu peux commander</b>
                <small>
                  Ta commande sera prise en compte <b>{infoPre.ouverture}</b>,
                  à la réouverture, pour un retrait le <b>{infoPre.retrait}</b>.
                </small>
              </div>
            </div>
          )}

          {presse && (
            <div className="vp-urgence">
              <span className="vp-urgence-ico">⏳</span>
              <b>
                {resteMin <= 1 ? 'Dernière minute pour commander'
                  : `Plus que ${resteMin} minutes pour commander`}
              </b>
            </div>
          )}

          {/* le nombre de commandes est désormais dans le bandeau du haut :
              inutile de le répéter ici */}
          {enLigne >= 2 && !q && (
            <div className="vp-social">
              <span className="vp-social-pt" />
              <span>{enLigne} personnes regardent la boutique en ce moment</span>
            </div>
          )}

          {derniere && !q && filtreCat === 'Tous' && lignes.length === 0 && (
            <button className="vp-rappel" onClick={reprendreDerniere}>
              <span className="vp-rappel-ico">🔁</span>
              <span>
                <b>Reprendre ma dernière commande</b>
                <small>
                  {(derniere.lignes || []).length} produit(s) ·
                  {' '}{new Date(derniere.created_at).toLocaleDateString('fr-FR')}
                </small>
              </span>
              <span className="vp-sondage-fl">›</span>
            </button>
          )}

          {favorisDispo.length > 0 && !q && filtreCat === 'Tous' && (
            <div>
              <div className="vp-cat"><span className="vp-cat-ico">⭐</span>Mes favoris</div>
              {favorisDispo.map((p) => carteProduit(p, 'fav'))}
            </div>
          )}

          {filtreCat === 'PROMOS' && source.length === 0 && (
            <div className="vp-promo-vide">
              <span className="vp-eclair" style={{ fontSize: 24 }}>⚡</span>
              <b>Oups, il n'y a rien à voir pour le moment</b>
              <button className="vp-btn ghost sm" style={{ marginTop: 12 }} onClick={() => setFiltreCat('Tous')}>
                Voir tous les produits
              </button>
            </div>
          )}

          {catsAffichees.length > 1 && !toutDeplie && (
            <div className="vp-rub-tout">
              <button className="vp-trash" style={{ marginTop: 0 }}
                onClick={() => setOuvertes(
                  ouvertes.length >= catsAffichees.length ? [] : catsAffichees)}>
                {ouvertes.length >= catsAffichees.length ? 'Tout replier' : 'Tout déplier'}
              </button>
            </div>
          )}

          {/* Les rayons ne s'affichent que sur l'accueil : pendant une
              recherche ou dans une catégorie, on veut la liste, pas
              une vitrine. */}
          {!q && filtreCat === 'Tous' && (
            <>
              {CATEGORIES.filter((c) => dispo.some((p) => catDe(p) === c)).map(rayon)}
              <div className="vp-rayon-sep">
                Tout le catalogue, rubrique par rubrique
              </div>
            </>
          )}

          {q && visibles.length > 0 && (
            <div className="vp-resultats">
              <div className="vp-res-t">
                {visibles.length} résultat{visibles.length > 1 ? 's' : ''} pour
                {' '}« {recherche.trim()} »
                {filtreCat !== 'Tous' && filtreCat !== 'PROMOS' && (
                  <span className="vp-res-e"> · dans tout le catalogue</span>
                )}
              </div>
              {visibles.map((p) => carteProduit(p, 'recherche'))}
            </div>
          )}

          {!q && catsAffichees.map((cat) => {
            const prods = source.filter((p) => catDe(p) === cat);
            if (prods.length === 0) return null;
            const ouverte = toutDeplie || ouvertes.includes(cat);
            return (
              <div className="vp-rub" key={cat}>
                <button className={`vp-rub-t ${ouverte ? 'on' : ''}`}
                  onClick={() => basculerRubrique(cat)}
                  aria-expanded={ouverte}>
                  <span className="vp-rub-ico">{iconeCat(cat)}</span>
                  <span className="vp-rub-nom">{libelleCat(cat)}</span>
                  <span className="vp-rub-nb">{prods.length}</span>
                  <span className="vp-rub-trait" />
                  <svg className="vp-rub-ch" width="17" height="17" viewBox="0 0 24 24"
                    fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M6 9l6 6 6-6" />
                  </svg>
                </button>
                {ouverte && (
                  <div className="vp-rub-c">
                    {prods.map((p) => carteProduit(p, 'liste'))}
                  </div>
                )}
              </div>
            );
          })}

          {!q && (
            <button className="vp-demande-lien"
              onClick={() => { setPanierOuvert(true); }}>
              <span className="vp-rappel-ico">📝</span>
              <span>
                <b>Un produit manque à la liste ?</b>
                <small>Demande un produit déjà proposé, on te confirme le prix</small>
              </span>
              <span className="vp-sondage-fl">›</span>
            </button>
          )}
        </>
      )}

      {ficheProduit()}

      {photoZoom && (
        <div className="vp-visionneuse" onClick={() => setPhotoZoom(null)} role="dialog" aria-modal="true">
          <button className="vp-visionneuse-x" onClick={() => setPhotoZoom(null)} aria-label="Fermer">×</button>
          <img src={photoZoom.url} alt={photoZoom.nom} onClick={(e) => e.stopPropagation()} />
          <div className="vp-visionneuse-nom">{photoZoom.nom}</div>
        </div>
      )}

      {alerteDoublon && dejaCommande.length > 0 && (
        <div className="vp-cmddbl" role="dialog" aria-modal="true" aria-label="Commande déjà enregistrée">
          <div className="vp-cmddbl-boite">
            <div className="vp-cmddbl-tete">
              <span className="vp-cmddbl-ico">⚠️</span>
              <h3>
                Tu as déjà {dejaCommande.length > 1 ? `${dejaCommande.length} commandes` : 'une commande'} enregistrée
                {precommande ? ' pour la réouverture' : " aujourd'hui"}
              </h3>
            </div>

            <div className="vp-cmddbl-txt">
              Si tu valides maintenant, ce panier viendra <b>s'ajouter</b> à
              {dejaCommande.length > 1 ? ' ces commandes' : ' cette commande'} : tu auras
              tout à récupérer et à payer.
            </div>

            {dejaCommande.map((c) => (
              <div className="vp-cmddbl-cmd" key={c.id}>
                <b>
                  Commande de {new Date(c.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </b>
                <ul>
                  {(c.lignes || []).map((l, i) => (
                    <li key={i}>
                      {l.emoji ? `${l.emoji} ` : ''}{nomLigne(l)}
                      {' · '}
                      {l.mode_vente === 'kg' ? `${num(l.quantite)} kg` : `x${num(l.quantite)}`}
                    </li>
                  ))}
                  {(c.lignes || []).length === 0 && <li>détail indisponible</li>}
                </ul>
                <div className="tot">Total estimé : {eur(c.total_estime)}</div>
              </div>
            ))}

            <div className="vp-cmddbl-b">
              <button className="vp-cta" disabled={envoi} onClick={() => envoyer('remplacer')}>
                {envoi ? 'Envoi…' : dejaCommande.length > 1
                  ? 'Remplacer — ne garder que ce panier'
                  : "Remplacer — c'était une erreur"}
              </button>
              <button className="vp-btn" disabled={envoi} onClick={() => envoyer('supplement')}>
                Ajouter en supplément — je veux les deux
              </button>
              <button className="vp-btn ghost" disabled={envoi} onClick={() => setAlerteDoublon(false)}>
                Revenir à mon panier
              </button>
            </div>

            <div className="vp-cmddbl-txt" style={{ marginTop: 14, fontSize: 13 }}>
              « Remplacer » supprime définitivement
              {dejaCommande.length > 1 ? ' les commandes ci-dessus' : ' la commande ci-dessus'} et
              ne garde que le panier en cours.
            </div>
          </div>
        </div>
      )}

      <PastilleWhatsApp url={settings.whatsapp_url} haut={peutCommander && (panierPlein || panierOuvert)} />

      <div className="vp-pied">
        <div className="vp-credit">
          <a href="https://enkraj.fr" target="_blank" rel="noreferrer noopener">Enkraj.fr</a>
        </div>
        <div className="vp-ver">v{VERSION}</div>
      </div>

      {bandeauPush && (
        <BandeauPush
          onOuvrir={() => { setBandeauPush(false); setFeuillePush(true); }}
          onJamais={() => {
            setBandeauPush(false);
            try { window.localStorage.setItem(CLE_BANDEAU_PUSH, 'non'); } catch (e) {}
          }} />
      )}

      <FeuillePush userId={session && session.user.id} ouvert={feuillePush}
        onFermer={() => setFeuillePush(false)} showToast={showToast}
        dejaAbonne={pushActif} surChangement={setPushActif} />

      {peutCommander && (panierPlein || panierOuvert) && (
        <>
          {panierOuvert && <div className="vp-backdrop" onClick={() => setPanierOuvert(false)} />}

          <div className="vp-dock">
            {panierOuvert && (
              <div className="vp-sheet">
                <div className="vp-sheet-head">
                  <span className="vp-th" style={{ marginBottom: 0 }}>Ton panier</span>
                  <button className="vp-sheet-x" onClick={() => setPanierOuvert(false)} aria-label="Fermer le panier">×</button>
                </div>

                {lignes.length === 0 && demandes.length === 0 && (
                  <EtatVide genre="panier"
                    titre="Ton panier est vide"
                    texte="Ajoute un produit depuis la boutique — tu peux tout modifier jusqu'à la fermeture des commandes."
                    action="Retourner à la boutique"
                    onAction={() => setPanierOuvert(false)} />
                )}

                {lignes.map(({ k, p, v, q }) => {
                  const m = MODES[p.mode_vente];
                  const prix = prixVariante(p, v, 'prix_william');
                  const st = sousTotalLigne(p, v, q, 'prix_william');
                  const detail =
                    p.mode_vente === 'kg' ? `${num(q)} kg × ${eur(prix)}`
                    : p.mode_vente === 'piece_pesee' ? `${num(q)} pièce(s) · prix au poids réel`
                    : `${num(q)} × ${eur(prix)}`;
                  return (
                    <div className="vp-sline" key={k}>
                      <span className="l">
                        {p.emoji} {p.origine_fr && <DrapeauFR taille={12} />}{p.nom}{v ? ` — ${v.nom}` : ''}
                        <small>{detail}</small>
                      </span>
                      <span className="vp-step">
                        <button onClick={() => setQty(p, v, q - 1)} aria-label="Retirer un">−</button>
                        <span className="vp-qty">{num(q)}</span>
                        <button onClick={() => setQty(p, v, q + 1)} aria-label="Ajouter un">+</button>
                      </span>
                      <span className="r">{m.pese && p.mode_vente === 'piece_pesee' ? '≈ ' : ''}{eur(st)}</span>
                    </div>
                  );
                })}

                <div className="vp-demandes">
                  <b>Un produit qui n'est pas dans la liste ?</b>
                  <small>Un produit déjà proposé et que tu aimerais retrouver. Le prix te sera confirmé.</small>

                  {demandes.map((d) => (
                    <div className="vp-demande-l" key={d.id}>
                      <span className="l">
                        {d.emoji} {d.nom}
                        <small>{d.unite === 'kg' ? `${num(d.quantite)} kg` : `${num(d.quantite)} pièce(s)`} · prix à confirmer</small>
                      </span>
                      <button className="vp-demande-x" onClick={() => retirerDemande(d.id)} aria-label={`Retirer ${d.nom}`}>×</button>
                    </div>
                  ))}

                  <div className="vp-demande-f">
                    <label className="vp-label" style={{ margin: 0 }}>Écris le produit comme tu veux</label>
                    <input className="vp-input" value={demNom}
                      onChange={(e) => setDemNom(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && ajouterDemande()}
                      placeholder="Ex : une belle côte de bœuf pour 4" autoComplete="off" />

                    {suggestions.length > 0 && (
                      <div className="vp-sugg">
                        <span className="vp-sugg-t">
                          {demNom.trim() ? 'Tu penses peut-être à :' : 'Déjà proposés par le passé :'}
                        </span>
                        {suggestions.map((p) => (
                          <button key={p.id} className="vp-sugg-b" onClick={() => setDemNom(p.nom)}>
                            {p.emoji} {p.nom}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="vp-demande-q">
                      <input className="vp-input" value={demQte} inputMode="decimal"
                        onChange={(e) => setDemQte(e.target.value)} aria-label="Quantité" />
                      <select className="vp-input" value={demUnite} onChange={(e) => setDemUnite(e.target.value)} aria-label="Unité">
                        <option value="piece">pièce(s)</option>
                        <option value="kg">kg</option>
                      </select>
                      <button className="vp-btn ghost sm" onClick={ajouterDemande}>+ Ajouter</button>
                    </div>
                  </div>
                </div>

                {oublis.length > 0 && (
                  <div className="vp-oublis">
                    <b>Tu prends ça d'habitude</b>
                    {oublis.map((p) => {
                      const vs = variantesDe(p);
                      const v = vs.length ? vs[0] : null;
                      const m = MODES[p.mode_vente];
                      return (
                        <div className="vp-oubli-l" key={p.id}>
                          <span className="l">
                            {p.emoji} {p.nom}{v ? ` — ${v.nom}` : ''}
                            <small>{eur(prixVariante(p, v, 'prix_william'))}{m.suffixe}</small>
                          </span>
                          <button className="vp-add" onClick={() => ajouter(p, v)}>Ajouter</button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {precommande && (
                  <div className="vp-prec-panier">
                    <b>🌙 Commande pour la réouverture</b>
                    Elle sera traitée <b>{infoPre.ouverture}</b>, avec les autres commandes
                    de la journée, pour un retrait le <b>{infoPre.retrait}</b>.
                    Les prix et les produits disponibles peuvent évoluer d'ici là.
                  </div>
                )}

                <div className="vp-tot"><span>Total estimé</span><span className="r">{lignes.length === 0 ? 'à confirmer' : `${aDuPese ? '≈ ' : ''}${eur(total)}`}</span></div>
                {demandes.length > 0 && lignes.length > 0 && (
                  <div className="vp-mininote">+ {demandes.length} demande(s) dont le prix te sera confirmé.</div>
                )}
                {aDuPese && (
                  <div className="vp-avert">
                    <b>⚠️ Ce montant n'est qu'une estimation.</b>
                    Les produits au kilo sont calculés sur un <b>poids moyen</b>. Les pièces étant toutes
                    différentes, le poids réel — et donc le prix — <b>sera différent</b>. Le montant définitif
                    te sera communiqué après la pesée chez le fournisseur.
                  </div>
                )}
                {lignes.length > 0 && (
                  <button className="vp-trash" onClick={() => setCart({})}>Vider le panier</button>
                )}

                {connecte && profil ? (
                  <>
                    <div className="vp-identite">
                      <div>
                        <b>{profil.nom}</b>
                        <small>{profil.telephone}</small>
                      </div>
                      <button className="vp-trash" style={{ marginTop: 0 }}
                        onClick={() => { setPanierOuvert(false); ouvrirCompte(true); }}>
                        Mon compte
                      </button>
                    </div>
                    {remise > 0 && (
                      <div className="vp-prec-panier" style={{ marginTop: 10 }}>
                        <b>🎂 Remise anniversaire −{num(codeAnniv.pct)} %</b>
                        Sous-total {eur(totalBrut)} · remise −{eur(remise)} ·
                        <b> à payer {eur(total)}</b>.
                        Appliquée automatiquement, rien à saisir.
                      </div>
                    )}
                    <div className="vp-field">
                      <label className="vp-label">Un mot pour la commande (facultatif)</label>
                      <textarea className="vp-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : je passe vers 18h…" />
                    </div>
                    {lignes.some(({ p }) => dlcApresRetrait(p, dateRetrait)) && (
                      <div className="vp-dlcav" style={{ marginBottom: 12 }}>
                        <b>⚠️ Attention à la date limite</b><br />
                        {lignes.filter(({ p }) => dlcApresRetrait(p, dateRetrait))
                          .map(({ p }) => p.nom).join(', ')}
                        {' '}: la date limite de consommation tombe avant ton retrait du
                        {' '}{fmtDateCourt(dateRetrait)}. Patrice remplacera par un lot
                        plus frais s'il en a, et le prix pourra alors être différent.
                        Sinon, ce produit ne sera pas dans ta commande et ne te sera
                        pas facturé.
                      </div>
                    )}
                    {dejaCommande.length > 0 && (
                      <div className="vp-rupt-note" style={{ marginBottom: 12 }}>
                        ⚠️ Tu as déjà {dejaCommande.length > 1 ? `${dejaCommande.length} commandes` : 'une commande'} enregistrée
                        {precommande ? ' pour la réouverture' : " aujourd'hui"}
                        {' '}({eur(dejaCommande.reduce((s, c) => s + (Number(c.total_estime) || 0), 0))}) :
                        <span style={{ display: 'block', marginTop: 6 }}>
                          {dejaCommande.flatMap((c) => (c.lignes || []).map((l) => (
                            `${sansPoids(l.produit_nom)} (${num(l.quantite)} ${l.mode_vente === 'kg' ? 'kg' : 'pc'})`
                          ))).join(' · ')}
                        </span>
                        <span style={{ display: 'block', marginTop: 6 }}>
                          Au moment de valider, on te demandera si ce panier s'ajoute à
                          {dejaCommande.length > 1 ? ' ces commandes' : ' cette commande'} ou s'il
                          la remplace.
                        </span>
                      </div>
                    )}
                    <button className="vp-cta" disabled={envoi} onClick={() => envoyer()}>
                      {envoi ? 'Envoi…'
                        : lignes.length === 0 ? 'Envoyer ma demande'
                        : precommande ? `Commander pour la réouverture · ${aDuPese ? '≈ ' : ''}${eur(total)}`
                        : `Envoyer ma commande · ${aDuPese ? '≈ ' : ''}${eur(total)}`}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="vp-note" style={{ textAlign: 'left' }}>
                      Un compte est nécessaire pour commander. Il te permet de retrouver
                      tes commandes et tes produits habituels.
                    </div>
                    <div className="vp-grid2" style={{ marginTop: 14 }}>
                      <button className="vp-btn ghost" onClick={() => { setPanierOuvert(false); setModeAuth('connexion'); setAuthOuvert(true); }}>
                        Se connecter
                      </button>
                      <button className="vp-btn" onClick={() => { setPanierOuvert(false); setModeAuth('inscription'); setAuthOuvert(true); }}>
                        S'inscrire
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            <button className="vp-bar" key={`bar-${pulse}`} onClick={() => setPanierOuvert((o) => !o)}>
              <span className="vp-bar-l">
                <span className="vp-bar-ico">🧺<span className="vp-bar-badge">{nbArticles}</span></span>
                <span className="vp-bar-txt">
                  <b>{nbArticles} article{nbArticles > 1 ? 's' : ''}</b>
                  <small>
                    {connecte && profil
                      ? `${salutation(now)} ${profil.nom} · ${panierOuvert ? 'masquer' : 'voir et valider'}`
                      : (panierOuvert ? 'Masquer le panier' : 'Connexion requise pour valider')}
                  </small>
                </span>
              </span>
              <span className="vp-bar-r">
                {lignes.length === 0 ? 'à confirmer' : `${aDuPese ? '≈ ' : ''}${eur(total)}`}
                <svg className={`vp-bar-chev ${panierOuvert ? 'on' : ''}`} width="16" height="16" viewBox="0 0 24 24"
                  fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
                  <path d="M6 15l6-6 6 6" />
                </svg>
              </span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================
   ADMIN
============================================================ */
function Admin({ settings, produits, ouvert, estSemaine, enLigne, commandees, reload, showToast }) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [pinVisible, setPinVisible] = useState(false);
  const [tab, setTab] = useState('commandes');
  const [commandes, setCommandes] = useState([]);
  const [nonLus, setNonLus] = useState(0);
  const [nouvP, setNouvP] = useState(0);   // décisions de Patrice pas encore vues

  // messages du questionnaire pas encore lus
  const compterNonLus = async () => {
    const { count } = await supabase.from('viande_sondage_reponses')
      .select('id', { count: 'exact', head: true }).eq('lu', false);
    setNonLus(count || 0);
  };
  const compterPatrice = async (pin) => {
    const code = pin || pinValide;
    if (!code) return;
    const { data, error } = await supabase.rpc('fournisseur_nouveautes', { p_pin: code });
    if (error) return;                 // migration pas encore passée
    setNouvP(Number(data) || 0);
  };
  useEffect(() => {
    if (!unlocked) return;
    compterNonLus();
    compterPatrice();
    const t = setInterval(() => { compterNonLus(); compterPatrice(); }, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked]);

  // Journée de vente consultée. Par défaut celle en cours, mais on peut
  // revenir sur une journée passée — c'est indispensable pour saisir les
  // poids le lendemain, une fois la date de vente passée au jour suivant.
  const [dateTravail, setDateTravail] = useState(aujourdhuiStr());
  // combien de mois on montre : les deux derniers suffisent au quotidien
  const [moisVisibles, setMoisVisibles] = useState(2);
  const [journees, setJournees] = useState([]);

  const chargerJournees = async () => {
    const { data } = await supabase
      .from('viande_commandes').select('date_vente')
      .order('date_vente', { ascending: false });
    const uniques = [...new Set((data || []).map((r) => r.date_vente).filter(Boolean))];
    setJournees(uniques);
  };

  const loadCommandes = async () => {
    const { data } = await supabase
      .from('viande_commandes')
      .select('*, lignes:viande_commande_lignes(*)')
      .eq('date_vente', dateTravail)
      .order('created_at', { ascending: true });
    if (data) setCommandes(data);
  };
  useEffect(() => {
    if (!unlocked) return;
    chargerJournees();
    loadCommandes();
    const ch = supabase.channel('viande_cmd')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_commandes' }, () => { loadCommandes(); chargerJournees(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_commande_lignes' }, loadCommandes)
      .subscribe();
    const poll = setInterval(loadCommandes, 30000); // le temps réel fait le reste
    return () => { supabase.removeChannel(ch); clearInterval(poll); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, dateTravail, settings.date_vente]);

  // Les onglets travaillent sur la journée choisie, pas sur celle en cours.
  const settingsJour = useMemo(
    () => ({ ...settings, date_vente: dateTravail }),
    [settings, dateTravail]
  );
  const fmtJournee = (d) => {
    try {
      return new Date(d + 'T00:00:00')
        .toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: '2-digit' });
    } catch (e) { return d; }
  };

  /* Le code n'est plus comparé dans le navigateur : il ne part même
     plus du serveur. On lui demande simplement si le code saisi est
     le bon. Le PIN gardé en mémoire sert ensuite aux fonctions
     d'administration qui l'exigent (codes promo, membres). */
  const [pinValide, setPinValide] = useState('');
  const [verif, setVerif] = useState(false);
  const check = async () => {
    const saisi = String(pin || '').trim();
    if (!saisi) return;
    setVerif(true);
    try {
      const { data, error } = await supabase.rpc('pin_admin_ok', { p_pin: saisi });
      if (error) { showToast(messageErreur(error)); return; }
      if (data === true) {
        setPinValide(saisi); setUnlocked(true);
        /* ---- aligner la base sur l'écran ----
           Le code protège l'écran ; la base, elle, ne voit qu'un
           membre ordinaire et refuse silencieusement toute écriture
           sur la fiche d'un autre. On pose donc le statut
           d'administrateur sur ta propre fiche, une fois pour
           toutes. Sans compte membre connecté, il n'y a rien à
           poser — et c'est sans conséquence : les écrans qui
           passent par une fonction protégée par le code continuent
           de fonctionner. */
        supabase.rpc('admin_me_designer', { p_pin: saisi })
          .then(({ data: r }) => {
            if (r === 'pas-connecte') {
              showToast('Connecte-toi avec ton compte membre pour modifier les fiches');
            }
          }, () => {});
      } else { showToast('Code incorrect'); setPin(''); }
    } finally { setVerif(false); }
  };

  if (!unlocked) {
    return (
      <div className="vp-app vp-admin">
        <style>{CSS}</style>
        <div className="vp-gate">
          <h2 style={{ fontSize: 22 }}>Espace organisateur</h2>
          <p style={{ color: 'var(--muted)', margin: '8px 0 18px' }}>Saisis ton code.</p>
          <div className="vp-mdp">
            <input className="vp-input" value={pin} onChange={(e) => setPin(e.target.value)}
              inputMode="numeric" type={pinVisible ? 'text' : 'password'} placeholder="Code"
              style={{ textAlign: 'center', letterSpacing: 4 }}
              onKeyDown={(e) => e.key === 'Enter' && check()} />
            <BoutonOeil visible={pinVisible} onClick={() => setPinVisible(!pinVisible)} />
          </div>
          <button className="vp-cta" style={{ marginTop: 14 }} disabled={verif} onClick={check}>
            {verif ? 'Vérification…' : 'Entrer'}
          </button>
          <button className="vp-foot" style={{ background: 'none', color: 'var(--muted)', marginTop: 18, textDecoration: 'underline' }}
            onClick={() => { window.location.hash = ''; }}>← Retour à la boutique</button>
        </div>
      </div>
    );
  }

  const TABS = [
    ['commandes', `Commandes (${commandes.length})`],
    ['produits', 'Produits'],
    ['export', 'Export'],
    ['pesees', 'Pesées'],
    ['membres', 'Membres'],
    ['sondage', nonLus > 0 ? `Sondage (${nonLus})` : 'Sondage'],
    ['patrice', nouvP > 0 ? `Patrice (${nouvP})` : 'Patrice'],
    ['reglages', 'Réglages'],
  ];

  return (
    <div className="vp-app vp-admin">
      <div className="vp-tabs vp-nav">
        {TABS.map(([k, lbl]) => (
          <button key={k} className={`vp-tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{lbl}</button>
        ))}
      </div>

      <div className={`vp-live ${enLigne > 0 ? 'on' : ''}`}>
        <span className="vp-live-pt" />
        {enLigne === 0
          ? 'Personne sur la boutique en ce moment'
          : `${enLigne} visiteur${enLigne > 1 ? 's' : ''} sur la boutique en ce moment`}
      </div>

      {nouvP > 0 && tab !== 'patrice' && (
        <button className="vp-alerte-msg" onClick={() => setTab('patrice')}>
          <span className="vp-alerte-ico">🧾</span>
          <span>
            <b>{nouvP} décision{nouvP > 1 ? 's' : ''} de Patrice</b>
            <small>prix modifié ou rupture signalée — appuie pour voir</small>
          </span>
          <span className="vp-sondage-fl">›</span>
        </button>
      )}

      {nonLus > 0 && tab !== 'sondage' && (
        <button className="vp-alerte-msg" onClick={() => setTab('sondage')}>
          <span className="vp-alerte-ico">💬</span>
          <span>
            <b>{nonLus} nouveau{nonLus > 1 ? 'x' : ''} message{nonLus > 1 ? 's' : ''}</b>
            <small>dans le questionnaire — appuie pour lire et répondre</small>
          </span>
          <span className="vp-sondage-fl">›</span>
        </button>
      )}

      {(journees.length > 0 || dateTravail !== settings.date_vente) && (
        <div className={`vp-journee ${dateTravail !== aujourdhuiStr() ? 'passee' : ''}`}>
          <label htmlFor="journee">Journée</label>
          <select id="journee" className="vp-quick-select" value={dateTravail}
            onChange={(e) => {
              // l'entrée « plus anciennes » n'est pas une journée :
              // elle déplie la suite sans changer la sélection
              if (e.target.value === '__plus__') { setMoisVisibles((n) => n + 6); return; }
              setDateTravail(e.target.value);
            }}>
            {!journees.includes(aujourdhuiStr()) && (
              <option value={aujourdhuiStr()}>{fmtJournee(aujourdhuiStr())} — aujourd'hui</option>
            )}
            {grouperParMois(journees).slice(0, moisVisibles).map((m) => (
              <optgroup key={m.cle} label={m.nom.charAt(0).toUpperCase() + m.nom.slice(1)}>
                {m.jours.map((d) => (
                  <option key={d} value={d}>
                    {fmtJournee(d)}{d === aujourdhuiStr() ? " — aujourd'hui" : ''}
                  </option>
                ))}
              </optgroup>
            ))}
            {/* La journée consultée doit rester dans la liste même si
                son mois est replié, sinon le menu afficherait du vide. */}
            {dateTravail && !grouperParMois(journees).slice(0, moisVisibles)
              .some((m) => m.jours.includes(dateTravail))
              && dateTravail !== aujourdhuiStr() && (
              <optgroup label="Journée consultée">
                <option value={dateTravail}>{fmtJournee(dateTravail)}</option>
              </optgroup>
            )}
            {grouperParMois(journees).length > moisVisibles && (
              <option value="__plus__">
                ▾ Voir les mois plus anciens ({grouperParMois(journees).length - moisVisibles} restants)
              </option>
            )}
          </select>
          {dateTravail !== aujourdhuiStr() && (
            <button className="vp-btn ghost sm" onClick={() => setDateTravail(aujourdhuiStr())}>
              Revenir à aujourd'hui
            </button>
          )}
        </div>
      )}

      {/* « Journée » tout court était ambigu : jour de commande ou jour de
          retrait ? On l'écrit, ça évite de déplacer des commandes qui sont
          déjà au bon endroit. */}
      <div className="vp-sub" style={{ margin: '-6px 0 12px', textAlign: 'center' }}>
        Commandes prises le <b>{enLettres(dateTravail)}</b> — retrait le{' '}
        <b>{enLettres(dateStr(joursPlusTard(dateDepuis(dateTravail) || new Date(), 1)))}</b>
      </div>

      {commandes.length === 0 && dateTravail === aujourdhuiStr() && journees.length > 0 && (
        <div className="vp-rupt-note" style={{ marginBottom: 14, background: '#FFF8EC', borderColor: '#F1DFBC', color: '#7A5A20' }}>
          Aucune commande aujourd'hui.{' '}
          <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => setDateTravail(journees[0])}>
            Voir le {fmtJournee(journees[0])}
          </button>
        </div>
      )}

      {tab === 'commandes' && <AdminCommandes commandes={commandes} ouvert={ouvert} reload={loadCommandes} showToast={showToast}
        produits={produits} settings={settingsJour} pinAdmin={pinValide} />}
      {tab === 'produits' && <AdminProduits produits={produits} settings={settingsJour} commandees={commandees} reload={reload} showToast={showToast} pinAdmin={pinValide} />}
      {tab === 'export' && <AdminExport commandes={commandes} produits={produits} settings={settingsJour} showToast={showToast} />}
      {tab === 'pesees' && <AdminPesees commandes={commandes} produits={produits} settings={settingsJour} reload={loadCommandes} showToast={showToast} pinAdmin={pinValide} />}
      {tab === 'membres' && <AdminMembres showToast={showToast} settings={settingsJour} pinAdmin={pinValide} />}
      {tab === 'sondage' && <AdminSondage settings={settings} reload={reload} showToast={showToast} onLu={() => setNonLus(0)} />}
      {tab === 'patrice' && (
        <AdminFournisseur showToast={showToast} pinAdmin={pinValide}
          onLu={() => setNouvP(0)} />
      )}
      {tab === 'reglages' && <AdminReglages settings={settings} commandes={commandes} produits={produits} estSemaine={estSemaine} reload={reload} showToast={showToast} />}

      <div className="vp-foot">
        <button onClick={() => { window.location.hash = ''; }}>← Voir la boutique</button>
      </div>
    </div>
  );
}

/* ---------- Admin : saisie d'une commande pour un tiers ----------
   Deux usages : compléter la commande de quelqu'un après un oubli,
   ou créer une commande pour une personne qui n'est pas passée par
   la boutique. La saisie ignore le calendrier et les horaires. */
function AdminSaisie({ commandes, produits, settings, onFait, onFermer, showToast, depart }) {
  /* « depart » = un panier laissé en plan qu'on valide à la place du
     voisin. On crée alors une commande neuve à son nom, pré-remplie. */
  const [mode, setMode] = useState(
    depart ? 'nouvelle' : (commandes.length > 0 ? 'ajout' : 'nouvelle'));
  const [cibleId, setCibleId] = useState(commandes[0] ? commandes[0].id : '');
  const [membres, setMembres] = useState([]);
  const [reperes, setReperes] = useState({});
  const [membreId, setMembreId] = useState('');
  const [filtreMembre, setFiltreMembre] = useState('');
  const [nom, setNom] = useState((depart && depart.nom) || '');
  const [tel, setTel] = useState((depart && depart.telephone) || '');
  const [note, setNote] = useState('');
  const [recherche, setRecherche] = useState('');
  const [choisi, setChoisi] = useState(null);
  const [varId, setVarId] = useState('');
  const [qte, setQte] = useState('1');
  const [poidsReel, setPoidsReel] = useState('');
  // produit hors catalogue : les prix sont saisis à la main
  const [prixPat, setPrixPat] = useState('');
  const [prixWil, setPrixWil] = useState('');
  const [lignes, setLignes] = useState(() => {
    if (!depart || !Array.isArray(depart.lignes)) return [];
    /* On reconstruit les lignes depuis le catalogue : un produit
       retiré ou une variante supprimée entre-temps est simplement
       ignoré, plutôt que de faire échouer toute la saisie. */
    return depart.lignes.map((l, i) => {
      const p = produits.find((x) => String(x.id) === String(l.p));
      if (!p) return null;
      const vs = variantesDe(p);
      const v = l.v ? vs.find((x) => String(x.id) === String(l.v)) : null;
      if (vs.length && !v) return null;
      return { cle: `${p.id}|${v ? v.id : ''}|d${i}`, p, v, q: l.q, pr: null, aChiffrer: false };
    }).filter(Boolean);
  }); // { cle, p, v, q, pr, aChiffrer }

  // montant d'une ligne : sur le poids réel s'il est connu, sinon estimé
  const montantLigne = (p, v, q2, pr, champ) => (
    pr != null ? pr * prixVariante(p, v, champ) : sousTotalLigne(p, v, q2, champ)
  );
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from('viande_clients').select('id, nom, telephone, alias_whatsapp').order('nom'),
      chargerReperes(),
    ]).then(([{ data }, reps]) => {
      setMembres(data || []); setReperes(reps || {});
      if (depart && depart.user_id) setMembreId(String(depart.user_id));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Cinq Nicolas dans la liste : le prénom ne suffit pas à les
     distinguer. On affiche donc le repère que tu leur as donné, et
     le téléphone en dernier recours. */
  const repereDe = (m) => {
    const r = reperes[String(m.id)];
    return (r && r.repere) || m.alias_whatsapp || '';
  };
  const telDeMembre = (m) => {
    const r = reperes[String(m.id)];
    return m.telephone || (r && r.telephone) || '';
  };
  const etiquetteMembre = (m) => {
    const rep = repereDe(m);
    const t = telDeMembre(m);
    return `${m.nom}${rep ? ` — ${rep}` : ''}${t ? ` · ${t}` : ''}`;
  };

  const choisirMembre = (id) => {
    setMembreId(id);
    const m = membres.find((x) => String(x.id) === String(id));
    if (m) { setNom(m.nom); setTel(telDeMembre(m)); }
  };

  /* Le filtre réduit la liste déroulante, mais garde toujours la
     personne déjà choisie — sinon le menu se viderait sous les doigts. */
  const qMembre = normaliser(filtreMembre.trim());
  const qChiffres = qMembre.replace(/\D/g, '');
  const membresVus = qMembre
    ? membres.filter((m) => {
      if (String(m.id) === String(membreId)) return true;       // le choix en cours reste
      if (normaliser(m.nom).includes(qMembre)) return true;
      if (normaliser(repereDe(m)).includes(qMembre)) return true;
      /* Le téléphone ne se compare QUE si on a tapé des chiffres.
         Sinon on cherchait une chaîne vide dans le numéro — et
         « includes('') » est toujours vrai, donc tout le monde
         ressortait et le filtre ne filtrait rien. */
      if (qChiffres.length < 2) return false;
      return String(telDeMembre(m)).replace(/\D/g, '').includes(qChiffres);
    })
    : membres;
  const membreChoisi = membres.find((m) => String(m.id) === String(membreId));

  const q = normaliser(recherche.trim());
  const trouves = q
    ? produits.filter((p) => normaliser(p.nom).includes(q)).slice(0, 8)
    : [];

  const prendre = (p) => {
    setChoisi(p);
    const vs = variantesDe(p);
    setVarId(vs.length ? String(vs[0].id) : '');
    setQte('1'); setPoidsReel('');
    setPrixPat(''); setPrixWil('');
    setRecherche('');
  };

  /* Produit absent du catalogue. On ne crée rien dans la base des
     produits : c'est une ligne de cette commande-là, pas un article
     de la boutique. Même mécanisme que dans la modification d'une
     commande déjà passée. */
  const prendreLibre = () => {
    const n = recherche.trim();
    if (n.length < 2) { showToast('Indique le produit'); return; }
    setChoisi({
      id: null, nom: n, emoji: '➕', mode_vente: 'piece_fixe',
      prix_patrice: 0, prix_william: 0, poids_moyen: null, variantes: [],
    });
    setVarId(''); setQte('1'); setPoidsReel('');
    setPrixPat(''); setPrixWil('');
    setRecherche('');
  };

  const ajouterLigne = () => {
    if (!choisi) return;
    const n = nombre(qte);
    if (isNaN(n) || n <= 0) { showToast('Quantité invalide'); return; }

    let p = choisi;
    let aChiffrer = false;
    if (p.id == null) {
      if (String(p.nom || '').trim().length < 2) { showToast('Indique le produit'); return; }
      /* Les prix restent FACULTATIFS : tu ne sais pas toujours ce que
         Patrice facturera. Sans prix, la ligne emprunte le circuit des
         demandes — « prix à confirmer » chez le voisin, et elle
         t'attend dans l'onglet Pesées avec ses champs de prix. */
      const wil = prixWil.trim() === '' ? 0 : nombre(prixWil);
      if (isNaN(wil) || wil < 0) { showToast('Ton prix est illisible'); return; }
      const pat = prixPat.trim() === '' ? 0 : nombre(prixPat);
      if (isNaN(pat) || pat < 0) { showToast('Prix Patrice illisible'); return; }
      aChiffrer = prixWil.trim() === '' && prixPat.trim() === '';
      p = { ...p, nom: String(p.nom).trim(), prix_patrice: cts(pat), prix_william: cts(wil) };
    }

    const vs = variantesDe(p);
    const v = vs.length ? vs.find((x) => String(x.id) === String(varId)) || vs[0] : null;
    const q2 = p.mode_vente === 'kg' ? n : Math.round(n);
    let pr = null;
    if (p.mode_vente !== 'piece_fixe' && poidsReel.trim() !== '') {
      pr = nombre(poidsReel);
      if (isNaN(pr) || pr <= 0) { showToast('Poids invalide'); return; }
    }
    setLignes((l) => [...l, {
      cle: `${p.id || 'libre'}|${v ? v.id : ''}|${Date.now()}`,
      p, v, q: q2, pr, aChiffrer,
    }]);
    setChoisi(null); setQte('1'); setPoidsReel('');
    setPrixPat(''); setPrixWil('');
  };

  const total = lignes.reduce((t, { p, v, q: q2, pr }) => t + montantLigne(p, v, q2, pr, 'prix_william'), 0);
  const totalPat = lignes.reduce((t, { p, v, q: q2, pr }) => t + montantLigne(p, v, q2, pr, 'prix_patrice'), 0);

  const valider = async () => {
    if (lignes.length === 0) { showToast('Ajoute au moins un produit'); return; }
    if (mode === 'nouvelle' && !nom.trim()) { showToast('Indique le prénom'); return; }
    if (mode === 'ajout' && !cibleId) { showToast('Choisis la commande à compléter'); return; }
    setEnvoi(true);
    try {
      let commandeId = cibleId;
      if (mode === 'nouvelle') {
        const { data: cmd, error } = await supabase.from('viande_commandes').insert({
          user_id: membreId || null,
          nom_client: nom.trim(),
          telephone: tel.trim() || null,
          note: note.trim() || null,
          total_estime: cts(total),
          total_patrice: cts(totalPat),
          date_vente: settings.date_vente,
        }).select().single();
        if (error) throw error;
        commandeId = cmd.id;
      }

      const rows = lignes.map(({ p, v, q: q2, pr, aChiffrer }) => ({
        commande_id: commandeId,
        produit_id: p.id || null,        // null = produit hors catalogue
        produit_nom: p.nom,
        mode_vente: p.mode_vente,
        emoji: p.emoji,
        variante_id: v ? String(v.id) : null,
        variante_nom: v ? v.nom : null,
        prix_patrice: prixVariante(p, v, 'prix_patrice'),
        prix_william: prixVariante(p, v, 'prix_william'),
        poids_moyen: p.mode_vente === 'piece_pesee' ? poidsVariante(p, v) : null,
        quantite: q2,
        sous_total_estime: aChiffrer ? 0 : cts(sousTotalLigne(p, v, q2, 'prix_william')),
        // poids déjà connu : la ligne arrive pesée, rien à ressaisir aux pesées
        poids_reel: pr,
        sous_total_final: pr != null && !aChiffrer
          ? cts(pr * prixVariante(p, v, 'prix_william'))
          : null,
        // une ligne sans prix s'affiche « prix à confirmer » et attend la pesée
        demande: !!aChiffrer,
        demande_origine: aChiffrer ? p.nom : null,
      }));
      const { error: e2 } = await supabase.from('viande_commande_lignes').insert(rows);
      if (e2) {
        if (mode === 'nouvelle') await supabase.from('viande_commandes').delete().eq('id', commandeId);
        throw e2;
      }

      if (mode === 'ajout') {
        // on cumule avec l'existant ; le total définitif sera recalculé aux pesées
        const cible = commandes.find((c) => String(c.id) === String(cibleId));
        await supabase.from('viande_commandes').update({
          total_estime: cts(Number(cible ? cible.total_estime : 0) + total),
          total_patrice: cts(Number(cible ? cible.total_patrice : 0) + totalPat),
          total_final: null,
          statut: 'en_cours',
        }).eq('id', commandeId);
      }

      showToast(mode === 'ajout' ? 'Produits ajoutés à la commande' : 'Commande créée');
      onFait();
    } catch (e) {
      showToast(messageErreur(e) || 'Enregistrement impossible');
    } finally { setEnvoi(false); }
  };

  const vsChoisi = choisi ? variantesDe(choisi) : [];

  return (
    <div className="vp-section vp-saisie">
      <div className="vp-srow">
        <div className="vp-h2" style={{ fontSize: 17 }}>Saisir pour quelqu'un</div>
        <button className="vp-sheet-x" onClick={onFermer} aria-label="Fermer">×</button>
      </div>

      <div className="vp-seg" style={{ marginTop: 12 }}>
        <button className={mode === 'ajout' ? 'on' : ''} disabled={commandes.length === 0}
          onClick={() => setMode('ajout')}>Compléter une commande</button>
        <button className={mode === 'nouvelle' ? 'on' : ''} onClick={() => setMode('nouvelle')}>
          Nouvelle commande
        </button>
      </div>

      {mode === 'ajout' ? (
        <div className="vp-field">
          <label className="vp-label">Commande à compléter</label>
          <select className="vp-input" value={cibleId} onChange={(e) => setCibleId(e.target.value)}>
            {commandes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom_client} · {new Date(c.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {eur(c.total_estime)}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <>
          {membres.length > 0 && (
            <div className="vp-field">
              <label className="vp-label">Membre inscrit (facultatif)</label>
              {membres.length > 8 && (
                <input className="vp-input" value={filtreMembre} autoComplete="off"
                  style={{ marginBottom: 8 }}
                  onChange={(e) => setFiltreMembre(e.target.value)}
                  placeholder="Filtrer : prénom, repère ou téléphone…" />
              )}
              <select className="vp-input" value={membreId} onChange={(e) => choisirMembre(e.target.value)}>
                <option value="">— Personne sans compte —</option>
                {membresVus.map((m) => (
                  <option key={m.id} value={m.id}>{etiquetteMembre(m)}</option>
                ))}
              </select>
              {qMembre && membresVus.length === 0 && (
                <div className="vp-sub" style={{ marginTop: 4, color: 'var(--wine)' }}>
                  Aucun membre ne correspond à « {filtreMembre} ».
                </div>
              )}
              {membreChoisi && (
                <div className="vp-ajout" style={{ marginTop: 8 }}>
                  Tu saisis pour <b>{membreChoisi.nom}</b>
                  {repereDe(membreChoisi) && <> — <b>{repereDe(membreChoisi)}</b></>}
                  {telDeMembre(membreChoisi) && <><br />{telDeMembre(membreChoisi)}</>}
                  {reperes[String(membreChoisi.id)] && reperes[String(membreChoisi.id)].note && (
                    <><br /><span style={{ color: 'var(--muted)' }}>
                      {reperes[String(membreChoisi.id)].note}
                    </span></>
                  )}
                </div>
              )}
              <div className="vp-sub" style={{ marginTop: 4 }}>
                Choisir un membre rattache la commande à son compte : il la verra dans son profil.
                Les repères viennent de l'onglet Membres.
              </div>
            </div>
          )}
          <div className="vp-grid2" style={{ marginTop: 12 }}>
            <div>
              <label className="vp-label">Prénom *</label>
              <input className="vp-input" value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Marie" />
            </div>
            <div>
              <label className="vp-label">Téléphone (facultatif)</label>
              <input className="vp-input" value={tel} onChange={(e) => setTel(e.target.value)} inputMode="tel" />
            </div>
          </div>
        </>
      )}

      <div className="vp-field">
        <label className="vp-label">Ajouter un produit</label>
        {choisi ? (
          <div className="vp-saisie-choix">
            {choisi.id == null ? (
              <>
                <input className="vp-input" value={choisi.nom} autoComplete="off"
                  onChange={(e) => setChoisi((c) => ({ ...c, nom: e.target.value }))}
                  placeholder="Nom du produit" />
                <div className="vp-seg" style={{ marginTop: 8, marginBottom: 0 }}>
                  <button className={choisi.mode_vente !== 'kg' ? 'on' : ''}
                    onClick={() => setChoisi((c) => ({ ...c, mode_vente: 'piece_fixe' }))}>
                    À la pièce
                  </button>
                  <button className={choisi.mode_vente === 'kg' ? 'on' : ''}
                    onClick={() => setChoisi((c) => ({ ...c, mode_vente: 'kg' }))}>
                    Au kilo
                  </button>
                </div>
                <div className="vp-grid2" style={{ marginTop: 8 }}>
                  <div>
                    <label className="vp-label">
                      Prix Patrice {choisi.mode_vente === 'kg' ? '(€/kg)' : '(€)'}
                    </label>
                    <input className="vp-input" inputMode="decimal" value={prixPat}
                      onChange={(e) => setPrixPat(e.target.value)} placeholder="facultatif" />
                  </div>
                  <div>
                    <label className="vp-label">
                      Ton prix {choisi.mode_vente === 'kg' ? '(€/kg)' : '(€)'}
                    </label>
                    <input className="vp-input" inputMode="decimal" value={prixWil}
                      onChange={(e) => setPrixWil(e.target.value)} placeholder="facultatif" />
                  </div>
                </div>
                <div className="vp-sub" style={{ marginTop: 6 }}>
                  Tu ne connais pas encore les prix ? Laisse les deux vides : la ligne
                  s'affiche « prix à confirmer » chez le voisin et t'attend dans
                  l'onglet Pesées.
                </div>
              </>
            ) : (
              <b>{choisi.emoji} {choisi.nom}</b>
            )}
            {vsChoisi.length > 0 && (
              <select className="vp-input" value={varId} onChange={(e) => setVarId(e.target.value)}>
                {vsChoisi.map((v) => <option key={v.id} value={v.id}>{v.nom}</option>)}
              </select>
            )}
            <div className="vp-saisie-q">
              <label className="vp-saisie-c">
                <span>Quantité</span>
                <input className="vp-input" value={qte} inputMode="decimal"
                  onChange={(e) => setQte(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && ajouterLigne()} />
                <em>{choisi.mode_vente === 'kg' ? 'kg' : 'pièce(s)'}</em>
              </label>
              {choisi.mode_vente !== 'piece_fixe' && (
                <label className="vp-saisie-c">
                  <span>Poids réel</span>
                  <input className="vp-input" value={poidsReel} inputMode="decimal"
                    onChange={(e) => setPoidsReel(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && ajouterLigne()}
                    placeholder="facultatif" />
                  <em>kg</em>
                </label>
              )}
            </div>
            <div className="vp-saisie-q">
              <button className="vp-btn sm" onClick={ajouterLigne}>Ajouter la ligne</button>
              <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => { setChoisi(null); setPoidsReel(''); }}>Annuler</button>
            </div>
          </div>
        ) : (
          <>
            <input className="vp-input" value={recherche} onChange={(e) => setRecherche(e.target.value)}
              placeholder="Tape le nom d'un produit…" autoComplete="off"
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                if (trouves.length > 0) prendre(trouves[0]); else prendreLibre();
              }} />
            {trouves.length > 0 && (
              <div className="vp-sugg" style={{ marginTop: 8 }}>
                <span className="vp-sugg-t">Au catalogue :</span>
                {trouves.map((p) => (
                  <button key={p.id} className="vp-sugg-b" onClick={() => prendre(p)}>
                    {p.emoji} {p.nom}{!p.disponible || p.rupture ? ' · hors vente' : ''}
                  </button>
                ))}
              </div>
            )}
            {recherche.trim().length >= 2 && (
              <button className="vp-approx" style={{ marginTop: 8 }} onClick={prendreLibre}>
                ➕ Hors catalogue : « {recherche.trim()} »
              </button>
            )}
          </>
        )}
      </div>

      {lignes.length > 0 && (
        <div className="vp-liste" style={{ marginTop: 12 }}>
          {lignes.map(({ cle, p, v, q: q2, pr, aChiffrer }) => (
            <div className="vp-liste-l" key={cle}>
              <span>
                {p.emoji} {p.nom}{v ? ` — ${v.nom}` : ''}
                <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                  {p.mode_vente === 'kg' ? `${num(q2)} kg` : `${num(q2)} pièce(s)`}
                  {pr != null && <> · pesé {num(pr)} kg</>}
                  {p.id == null && <> · hors catalogue</>}
                </small>
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {aChiffrer
                  ? <span className="vp-badge-dem">À CHIFFRER</span>
                  : <b>{p.mode_vente === 'piece_fixe' || pr != null ? '' : '≈ '}{eur(montantLigne(p, v, q2, pr, 'prix_william'))}</b>}
                <button className="vp-demande-x" onClick={() => setLignes((l) => l.filter((x) => x.cle !== cle))}
                  aria-label="Retirer">×</button>
              </span>
            </div>
          ))}
          <div className="vp-liste-l tot"><span>Total estimé</span><b>{eur(total)}</b></div>
          {lignes.some((l) => l.aChiffrer) && (
            <div className="vp-sub" style={{ marginTop: 6 }}>
              Les lignes « à chiffrer » ne comptent pas encore dans ce total.
            </div>
          )}
        </div>
      )}

      {mode === 'nouvelle' && (
        <div className="vp-field">
          <label className="vp-label">Note (facultatif)</label>
          <input className="vp-input" value={note} onChange={(e) => setNote(e.target.value)}
            placeholder="Ex : oubli de la commande de mardi" />
        </div>
      )}

      <button className="vp-cta" disabled={envoi || lignes.length === 0} onClick={valider}>
        {envoi ? 'Enregistrement…'
          : mode === 'ajout' ? 'Ajouter à cette commande' : 'Créer la commande'}
      </button>
      <div className="vp-sub" style={{ marginTop: 8, textAlign: 'center' }}>
        Journée : {fmtDateCourt(settings.date_vente)}. Les poids et prix se corrigent ensuite dans Pesées.
      </div>
    </div>
  );
}

/* ---- la porte d'entrée ----
   Affichée à la place de la boutique quand l'accès est réservé aux
   membres et que personne n'est connecté. Elle ne montre aucun
   produit et aucun prix : juste de quoi entrer, et une raison de le
   faire. Le catalogue n'est même pas chargé (voir loadBase). */
function PageAccueil({ settings, ouvert, prochaineAt, showToast }) {
  const [mode, setMode] = useState('');
  const [nbVoisins, setNbVoisins] = useState(0);

  useEffect(() => {
    if (!supabase || !settings.date_vente) return;
    let vivant = true;
    supabase.rpc('nb_voisins_du_jour', { p_date: settings.date_vente })
      .then(({ data, error }) => {
        if (vivant && !error) setNbVoisins(Number(data) || 0);
      });
    return () => { vivant = false; };
  }, [settings.date_vente]);

  if (mode) {
    return (
      <div className="vp-app">
        <div style={{ paddingTop: 28 }}>
          <EcranAuth showToast={showToast} modeInitial={mode}
            onFermer={() => setMode('')} onFait={() => setMode('')} />
        </div>
      </div>
    );
  }

  const hFerm = String(settings.heure_fermeture || '19:30').replace(':', 'h');
  const statut = ouvert
    ? `Commandes ouvertes jusqu'à ${hFerm}`
    : prochaineAt
      ? texteReouverture(prochaineAt)
      : 'Commandes fermées pour le moment';

  return (
    <div className="vp-porte">
      <div className="vp-porte-in">
        <img src="/logo-mouton.png" alt="" className="vp-porte-logo" />
        <h1 className="vp-porte-t">{settings.titre}</h1>
        <p className="vp-porte-s">
          La commande groupée de viande entre voisins.<br />
          On commande ensemble, on retire le lendemain.
        </p>

        <div className={`vp-porte-chip ${ouvert ? '' : 'off'}`}>
          <i />
          <span>{statut}</span>
        </div>

        {nbVoisins > 0 && (
          <div className="vp-porte-s" style={{ marginTop: 12, fontSize: 13 }}>
            <b>{nbVoisins} personne{nbVoisins > 1 ? 's' : ''}</b>
            {nbVoisins > 1 ? ' ont' : ' a'} déjà commandé aujourd'hui.
          </div>
        )}

        <div className="vp-porte-b">
          <button className="vp-cta" style={{ marginTop: 0 }}
            onClick={() => setMode('connexion')}>
            J'ai déjà un compte
          </button>
          <button className="vp-btn ghost" onClick={() => setMode('inscription')}>
            Créer mon compte
          </button>
        </div>

        <button className="vp-porte-lien" onClick={() => setMode('oubli')}>
          Mot de passe oublié
        </button>

        <p className="vp-porte-p">
          La boutique est réservée aux voisins du groupe. Le compte est gratuit
          et prend deux minutes : il sert à retrouver tes commandes et tes
          factures, et à savoir à qui remettre quoi le jour du retrait.
        </p>

        <div className="vp-porte-f">
          <a href="https://enkraj.fr" target="_blank" rel="noreferrer">enkraj.fr</a>
          <span aria-hidden="true"> · </span>
          <button className="vp-porte-srv" onClick={() => { window.location.hash = 'admin'; }}>
            Organisateur
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   NOTIFICATIONS PUSH — côté appareil
   Ajouté le 18/12/2026.

   DEUX RÈGLES QUI GOUVERNENT TOUT CE BLOC

   1. On ne déclenche JAMAIS la demande du navigateur sans que la
      personne ait compris ce qu'elle accepte. Un refus est
      définitif : le navigateur ne repose plus la question, jamais.
      D'où la feuille explicative avant la demande.

   2. Sur iPhone, Apple n'autorise les notifications web que depuis
      une boutique installée sur l'écran d'accueil. Tant qu'on est
      dans Safari, on n'affiche pas une demande impossible : on
      explique comment installer.
============================================================ */

/* La clé publique VAPID — publique au sens strict : elle est faite
   pour être lue par tout le monde. La privée vit dans les secrets
   Supabase et ne doit jamais approcher ce fichier. */
const VAPID_PUBLIQUE = 'BPEeVV92Ig2SD4c83VaTvca48QpkAbYYkN-UpIO2__4XGk0HwHURnwIYdzjvPBRAeEu6XlGqA_1-Iza0XyDMyag';

const PUSH_GENRES = [
  { cle: 'note', titre: 'Ma note est prête',
    desc: 'Après la pesée : le montant, et le rappel de venir chercher avant 19 h.' },
  { cle: 'retour', titre: 'Le produit que j\u2019attendais est revenu',
    desc: 'Uniquement pour les produits sur lesquels tu as cliqué « Préviens-moi ».' },
  { cle: 'panier', titre: 'Mon panier n\u2019est pas validé',
    desc: 'Une heure avant la fermeture, si tu as oublié de valider.' },
  { cle: 'promo', titre: 'Une promo sur ce que je prends souvent',
    desc: 'Jamais plus d\u2019une fois par journée de vente.' },
];

function pushPossible() {
  return typeof window !== 'undefined'
    && 'serviceWorker' in navigator
    && 'PushManager' in window
    && 'Notification' in window;
}

/* Installée sur l'écran d'accueil ? C'est la condition d'Apple. */
function estInstallee() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(display-mode: standalone)').matches
    || window.navigator.standalone === true;
}

function estApple() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua)
    || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

/* Le navigateur veut la clé en octets, pas en texte. */
function cleEnOctets(base64) {
  const bourrage = '='.repeat((4 - (base64.length % 4)) % 4);
  const propre = (base64 + bourrage).replace(/-/g, '+').replace(/_/g, '/');
  const brut = window.atob(propre);
  const out = new Uint8Array(brut.length);
  for (let i = 0; i < brut.length; i += 1) out[i] = brut.charCodeAt(i);
  return out;
}

/* Abonne l'appareil et enregistre la ligne. Renvoie un message
   d'erreur lisible, ou null si tout s'est bien passé. */
async function abonnerPush(userId, prefs) {
  if (!pushPossible()) return "Ce navigateur ne gère pas les notifications.";
  if (estApple() && !estInstallee()) return 'installer';
  try {
    const reg = await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return 'refus';

    let abo = await reg.pushManager.getSubscription();
    if (!abo) {
      abo = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: cleEnOctets(VAPID_PUBLIQUE),
      });
    }
    const j = abo.toJSON();
    const { error } = await supabase.from('viande_push').upsert({
      user_id: userId,
      endpoint: j.endpoint,
      p256dh: j.keys.p256dh,
      auth: j.keys.auth,
      prefs,
      agent: String(navigator.userAgent || '').slice(0, 180),
      vu_le: new Date().toISOString(),
    }, { onConflict: 'endpoint' });
    if (error) return messageErreur(error);
    return null;
  } catch (e) {
    return (e && e.message) ? e.message : 'Abonnement impossible.';
  }
}

/* Déclenche un envoi depuis l'écran d'administration. Le code admin
   part dans la requête et c'est la BASE qui le vérifie — il n'est
   écrit nulle part dans la fonction d'envoi. */
async function envoyerPush(pin, charge) {
  try {
    const { data, error } = await supabase.functions.invoke('notifications-push', {
      body: { ...charge, pin },
    });
    if (error) return { err: (error && error.message) || 'Envoi impossible' };
    if (data && data.erreur) return { err: data.erreur };
    return { ok: data || {} };
  } catch (e) {
    return { err: (e && e.message) || 'Envoi impossible' };
  }
}

async function desabonnerPush() {
  try {
    const reg = await navigator.serviceWorker.ready;
    const abo = await reg.pushManager.getSubscription();
    if (!abo) return;
    const pt = abo.endpoint;
    await abo.unsubscribe().catch(() => {});
    /* On supprime vraiment la ligne : un interrupteur qui ne coupe
       rien est pire que pas d'interrupteur du tout. */
    await supabase.from('viande_push').delete().eq('endpoint', pt);
  } catch (e) { /* rien à faire de plus */ }
}

/* ---- écrans vides ----
   Une page nue se lit comme une panne. Un dessin, une phrase qui
   dit ce qui se passe, et de quoi rebondir : l'app a l'air de
   fonctionner même quand elle n'a rien à montrer.
   Les dessins sont tracés ici, pas chargés : aucune image à
   télécharger, et ils suivent la couleur du thème. */
function DessinVide({ genre }) {
  const c = 'currentColor';
  if (genre === 'panier') {
    return (
      <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke={c}
        strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 34h52l-5 38a6 6 0 0 1-6 5H33a6 6 0 0 1-6-5L22 34Z" />
        <path d="M36 34V26a12 12 0 0 1 24 0v8" />
        <path d="M40 50h16" opacity=".45" />
      </svg>
    );
  }
  if (genre === 'recherche') {
    return (
      <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke={c}
        strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="42" cy="42" r="22" />
        <path d="M58 58l16 16" />
        <path d="M34 42h16" opacity=".45" />
      </svg>
    );
  }
  if (genre === 'commandes') {
    return (
      <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke={c}
        strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M26 18h44a4 4 0 0 1 4 4v56a4 4 0 0 1-6 3l-6-4-6 4-6-4-6 4-6-4-6 4a4 4 0 0 1-6-3V22a4 4 0 0 1 4-4Z" />
        <path d="M36 36h24M36 48h24M36 60h14" opacity=".45" />
      </svg>
    );
  }
  // « boutique » — un étal fermé
  return (
    <svg viewBox="0 0 96 96" width="96" height="96" fill="none" stroke={c}
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 38h60v36a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V38Z" />
      <path d="M14 38l6-16h56l6 16" />
      <path d="M34 38v8a14 14 0 0 0 28 0v-8" opacity=".45" />
    </svg>
  );
}

/* ---- la feuille des réglages de notifications ----
   Elle s'ouvre AVANT la demande du navigateur : on explique, on
   laisse cocher, et seulement ensuite on demande. */
function FeuillePush({ userId, ouvert, onFermer, showToast, dejaAbonne, surChangement }) {
  const [prefs, setPrefs] = useState({ note: true, retour: true, panier: true, promo: true });
  const [envoi, setEnvoi] = useState(false);
  const [aInstaller, setAInstaller] = useState(false);

  useEffect(() => {
    if (!ouvert || !userId || !supabase) return;
    supabase.from('viande_push').select('prefs').eq('user_id', userId).limit(1)
      .then(({ data }) => { if (data && data[0] && data[0].prefs) setPrefs(data[0].prefs); },
        () => {});
  }, [ouvert, userId]);

  if (!ouvert) return null;

  const basculer = (cle) => setPrefs((p) => ({ ...p, [cle]: !p[cle] }));

  const activer = async () => {
    setEnvoi(true);
    const err = await abonnerPush(userId, prefs);
    setEnvoi(false);
    if (err === 'installer') { setAInstaller(true); return; }
    if (err === 'refus') {
      showToast('Notifications refusées — réactivables dans les réglages du navigateur');
      onFermer(); return;
    }
    if (err) { showToast(err); return; }
    showToast('C\u2019est activé');
    vibrer(10);
    surChangement && surChangement(true);
    onFermer();
  };

  const enregistrer = async () => {
    setEnvoi(true);
    const { error } = await supabase.from('viande_push')
      .update({ prefs }).eq('user_id', userId);
    setEnvoi(false);
    if (error) { showToast(messageErreur(error)); return; }
    showToast('Préférences enregistrées');
    onFermer();
  };

  const couper = async () => {
    setEnvoi(true);
    await desabonnerPush();
    setEnvoi(false);
    showToast('Notifications désactivées');
    surChangement && surChangement(false);
    onFermer();
  };

  return (
    <>
      <div className="vp-backdrop" onClick={onFermer} />
      <div className="vp-dock">
        <div className="vp-sheet">
          <div className="vp-sheet-head">
            <span className="vp-th" style={{ marginBottom: 0 }}>Mes notifications</span>
            <button className="vp-sheet-x" onClick={onFermer} aria-label="Fermer">×</button>
          </div>

          {aInstaller ? (
            <div className="vp-push-ios">
              <b>Sur iPhone, une étape avant</b>
              <p>
                Apple n'autorise les notifications que depuis une application
                installée. Touche le bouton <b>Partager</b> en bas de Safari,
                puis <b>Sur l'écran d'accueil</b>. Rouvre la boutique depuis
                l'icône, et reviens ici.
              </p>
              <button className="vp-btn ghost" onClick={onFermer}>J'ai compris</button>
            </div>
          ) : (
            <>
              <div className="vp-sub" style={{ marginBottom: 12 }}>
                Choisis ce que tu veux recevoir. Tu pourras changer d'avis
                quand tu veux, depuis Mon compte.
              </div>

              {PUSH_GENRES.map((g) => (
                <button key={g.cle} className="vp-push-l" onClick={() => basculer(g.cle)}
                  aria-pressed={prefs[g.cle] !== false}>
                  <span className={`vp-coche ${prefs[g.cle] !== false ? 'on' : ''}`} aria-hidden="true">
                    {prefs[g.cle] !== false && (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 12.5l5.5 5.5L20 6.5" />
                      </svg>
                    )}
                  </span>
                  <span className="vp-push-t">
                    <b>{g.titre}</b>
                    <small>{g.desc}</small>
                  </span>
                </button>
              ))}

              <button className="vp-cta" disabled={envoi}
                onClick={dejaAbonne ? enregistrer : activer}>
                {envoi ? 'Un instant…'
                  : dejaAbonne ? 'Enregistrer' : 'Activer les notifications'}
              </button>

              {!dejaAbonne && (
                <div className="vp-sub" style={{ textAlign: 'center', marginTop: 10 }}>
                  Ton navigateur te demandera confirmation juste après.
                </div>
              )}

              {dejaAbonne && (
                <button className="vp-trash" onClick={couper}>
                  Ne plus rien recevoir sur cet appareil
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

/* ---- le bandeau d'invitation ----
   Il glisse depuis le haut, reste une dizaine de secondes, et
   repart. Pas 5 : le temps de lire, comprendre et décider. S'il
   repart sans qu'on y touche, rien n'est perdu — l'entrée reste
   en permanence dans Mon compte. */
function BandeauPush({ onOuvrir, onJamais }) {
  const [parti, setParti] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setParti(true), 10000);
    return () => clearTimeout(t);
  }, []);
  if (parti) return null;
  return (
    <div className="vp-bp" role="status">
      <button className="vp-bp-c" onClick={onOuvrir}>
        <span className="vp-bp-i" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
            <path d="M13.7 21a2 2 0 0 1-3.4 0" />
          </svg>
        </span>
        <span className="vp-bp-t">
          <b>Gérer mes notifications</b>
          <small>Être prévenu quand ma note est prête</small>
        </span>
      </button>
      <button className="vp-bp-x" onClick={onJamais}>Ne plus afficher</button>
    </div>
  );
}

function EtatVide({ genre, titre, texte, action, onAction }) {
  return (
    <div className="vp-vide">
      <div className="vp-vide-img"><DessinVide genre={genre} /></div>
      <div className="vp-vide-t">{titre}</div>
      {texte && <div className="vp-vide-s">{texte}</div>}
      {action && (
        <button className="vp-btn ghost" style={{ marginTop: 14 }} onClick={onAction}>
          {action}
        </button>
      )}
    </div>
  );
}

/* ---- écran « choisis un nouveau mot de passe » ----
   Affiché quand on arrive par le lien de récupération reçu par mail.
   Il se pose par-dessus tout le reste : à ce moment-là, la personne
   n'a rien d'autre à faire. */
function EcranNouveauMdp({ showToast, onFini }) {
  const [mdp, setMdp] = useState('');
  const [visible, setVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const valider = async () => {
    if (mdp.length < 8) { showToast('8 caractères minimum'); return; }
    setEnvoi(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: mdp });
      if (error) { showToast(messageAuth(error)); return; }
      showToast('Mot de passe modifié — te voilà connecté');
      onFini();
    } finally { setEnvoi(false); }
  };

  return (
    <>
      <div className="vp-backdrop" />
      <div className="vp-fiche" role="dialog" aria-modal="true" aria-label="Nouveau mot de passe">
        <div className="vp-fiche-c" style={{ paddingBottom: 18 }}>
          <div className="vp-fiche-n">Choisis un nouveau mot de passe</div>
          <div className="vp-sub" style={{ marginTop: 6 }}>
            Tu es arrivé par le lien reçu par e-mail. Pose ton nouveau mot de passe,
            il sera actif tout de suite.
          </div>
          <div className="vp-field" style={{ marginTop: 14 }}>
            <label className="vp-label" htmlFor="rec-mdp">Nouveau mot de passe</label>
            <div className="vp-mdp">
              <input id="rec-mdp" className="vp-input" value={mdp} autoComplete="new-password"
                type={visible ? 'text' : 'password'}
                onChange={(e) => setMdp(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && valider()} />
              <BoutonOeil visible={visible} onClick={() => setVisible(!visible)} />
            </div>
          </div>
          <button className="vp-cta" disabled={envoi} onClick={valider}>
            {envoi ? 'Un instant…' : 'Enregistrer'}
          </button>
          <button className="vp-trash" style={{ display: 'block', margin: '12px auto 0' }}
            onClick={onFini}>
            Plus tard
          </button>
        </div>
      </div>
    </>
  );
}

/* ============================================================
   ESPACE FOURNISSEUR (Patrice) — adresse …/#patrice

   Tout passe par des fonctions de la base qui ne renvoient JAMAIS
   le prix de vente ni aucun total de vente. Masquer des colonnes à
   l'écran ne masque rien : il suffirait d'ouvrir les outils du
   navigateur. Ici, ces valeurs ne quittent pas le serveur.

   Le mot de passe n'est présenté qu'une fois : la base répond par un
   jeton valable douze heures, gardé sur l'appareil.
============================================================ */
const CLE_JETON_F = 'vn_jeton_fournisseur';

function Fournisseur({ settings, showToast }) {
  const [jeton, setJeton] = useState(() => {
    try { return localStorage.getItem(CLE_JETON_F) || ''; } catch (e) { return ''; }
  });
  const [ident, setIdent] = useState('');
  const [mdp, setMdp] = useState('');
  const [mdpVisible, setMdpVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [onglet, setOnglet] = useState('produits');

  const [journee, setJournee] = useState(null);
  const [produits, setProduits] = useState([]);
  const [clients, setClients] = useState([]);
  const [charge, setCharge] = useState(false);
  const [edit, setEdit] = useState(null);      // { id, prix }
  const [maj, setMaj] = useState(false);
  const [rupt, setRupt] = useState('');        // produit en cours de bascule

  const garderJeton = (j) => {
    setJeton(j);
    try { if (j) localStorage.setItem(CLE_JETON_F, j); else localStorage.removeItem(CLE_JETON_F); }
    catch (e) { /* navigation privée : le jeton ne survivra pas, tant pis */ }
  };

  const charger = async (j) => {
    const jt = j || jeton;
    if (!jt) return;
    const [a, b, c] = await Promise.all([
      supabase.rpc('fournisseur_journee', { p_jeton: jt }),
      supabase.rpc('fournisseur_produits', { p_jeton: jt }),
      supabase.rpc('fournisseur_clients', { p_jeton: jt }),
    ]);
    if (a.error) { showToast(messageErreur(a.error)); return; }
    const j1 = (a.data || [])[0] || null;
    if (!j1) { garderJeton(''); showToast('Session expirée — reconnecte-toi'); return; }
    setJournee(j1);
    setProduits(b.data || []);
    setClients(c.data || []);
    setCharge(true);
  };

  useEffect(() => {
    if (jeton) charger(jeton);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connexion = async () => {
    if (!ident.trim() || !mdp) return;
    setEnvoi(true);
    try {
      const { data, error } = await supabase.rpc('fournisseur_ouvrir', {
        p_id: ident.trim(), p_mdp: mdp,
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (!data) { showToast('Identifiant ou mot de passe incorrect'); setMdp(''); return; }
      garderJeton(String(data));
      setMdp('');
      await charger(String(data));
    } finally { setEnvoi(false); }
  };

  const enregistrerPrix = async (p) => {
    const v = nombre(edit.prix);
    if (isNaN(v) || v < 0) { showToast('Prix illisible'); return; }
    setMaj(true);
    try {
      const { data, error } = await supabase.rpc('fournisseur_prix', {
        p_jeton: jeton, p_produit: p.produit_id, p_prix: v,
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (data !== true) { showToast("Prix refusé — produit hors catalogue ou session expirée"); return; }
      setEdit(null);
      showToast(`${p.produit_nom} : ${eur(v)} enregistré`);
      await charger();
    } finally { setMaj(false); }
  };

  /* Signaler qu'un produit ne pourra pas être fourni. Agit sur la
     fiche du produit — il sort de la vente — et jamais sur les
     commandes déjà passées : amputer la commande d'un voisin, c'est
     une décision de William, pas du fournisseur. */
  const basculerRupture = async (p) => {
    const vers = !p.rupture;
    if (vers && !window.confirm(
      `Signaler que « ${p.produit_nom} » ne pourra pas être fourni ?\n\n`
      + 'Il sort de la vente, il est retiré des commandes du jour non finalisées, '
      + 'et William est averti.'
    )) return;
    setRupt(p.produit_id);
    try {
      const { data, error } = await supabase.rpc('fournisseur_rupture', {
        p_jeton: jeton, p_produit: p.produit_id, p_valeur: vers,
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (data !== true) { showToast('Produit hors catalogue ou session expirée'); return; }
      showToast(vers ? `${p.produit_nom} signalé indisponible` : `${p.produit_nom} remis en vente`);
      await charger();
    } finally { setRupt(''); }
  };

  /* ---- les deux tournées ----
     Le serveur renvoie une ligne par produit ET par lieu. Sur
     « Tous » on les refusionne, pour que l'écran de Patrice reste
     exactement celui qu'il connaît ; sur une tournée, il ne voit
     que ce qu'il doit charger dans le camion. */
  const lieuxVus = Array.from(new Set(
    [...produits, ...clients].map((x) => String(x.lieu || 'NOISY'))
  )).sort();
  const [lieuF, setLieuF] = useState('');

  const produitsVue = (() => {
    if (lieuF) return produits.filter((p) => String(p.lieu || 'NOISY') === lieuF);
    const g = {};
    produits.forEach((p) => {
      const k = p.produit_id;
      if (!g[k]) { g[k] = { ...p, quantite: 0, cout: 0 }; }
      g[k].quantite = Number(g[k].quantite) + Number(p.quantite || 0);
      g[k].cout = Number(g[k].cout) + Number(p.cout || 0);
      g[k].prix_patrice = Math.max(Number(g[k].prix_patrice) || 0, Number(p.prix_patrice) || 0);
    });
    return Object.values(g).sort((a, b) => String(a.produit_nom).localeCompare(String(b.produit_nom), 'fr'));
  })();

  const clientsVue = lieuF
    ? clients.filter((l) => String(l.lieu || 'NOISY') === lieuF)
    : clients;

  const coutVue = lieuF
    ? produitsVue.reduce((t, p) => t + (Number(p.cout) || 0), 0)
    : (Number(journee && journee.cout_total) || 0);

  const parClient = (() => {
    const g = {};
    clientsVue.forEach((l) => {
      /* Même prénom dans les deux tournées : on sépare, sinon
         Patrice prépare un seul carton pour deux livraisons. */
      const k = lieuF ? l.client : `${l.client} · ${String(l.lieu || 'NOISY')}`;
      if (!g[k]) g[k] = [];
      g[k].push(l);
    });
    return Object.entries(g);
  })();

  // ---- connexion ----
  if (!jeton || !charge) {
    return (
      <div className="vp-app vp-admin">
        <style>{CSS}</style>
        <div className="vp-gate">
          <h2 style={{ fontSize: 22 }}>Espace fournisseur</h2>
          <p style={{ color: 'var(--muted)', margin: '8px 0 18px' }}>
            Les commandes du jour, avec vos prix.
          </p>
          <div className="vp-field" style={{ textAlign: 'left' }}>
            <label className="vp-label" htmlFor="f-id">Identifiant</label>
            <input id="f-id" className="vp-input" value={ident} autoComplete="username"
              onChange={(e) => setIdent(e.target.value)} />
          </div>
          <div className="vp-field" style={{ textAlign: 'left' }}>
            <label className="vp-label" htmlFor="f-mdp">Mot de passe</label>
            <div className="vp-mdp">
              <input id="f-mdp" className="vp-input" value={mdp} autoComplete="current-password"
                type={mdpVisible ? 'text' : 'password'}
                onChange={(e) => setMdp(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && connexion()} />
              <BoutonOeil visible={mdpVisible} onClick={() => setMdpVisible(!mdpVisible)} />
            </div>
          </div>
          <button className="vp-cta" style={{ marginTop: 6 }} disabled={envoi} onClick={connexion}>
            {envoi ? 'Vérification…' : 'Entrer'}
          </button>
          <button className="vp-trash" style={{ marginTop: 16 }}
            onClick={() => { window.location.hash = ''; }}>
            ← Retour à la boutique
          </button>
        </div>
      </div>
    );
  }

  // ---- l'espace ----
  return (
    <div className="vp-app vp-admin">
      <style>{CSS}</style>

      <div className="vp-section" style={{ marginTop: 14 }}>
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 17 }}>Commandes du {enLettres(journee.jour)}</div>
            <div className="vp-sub">
              {journee.nb_clients} client{journee.nb_clients > 1 ? 's' : ''} ·
              retrait le {enLettres(dateStr(joursPlusTard(dateDepuis(journee.jour) || new Date(), 1)))}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="vp-h2" style={{ fontSize: 17, color: 'var(--wine)' }}>
              {eur(Number(journee.cout_total) || 0)}
            </div>
            <div className="vp-marge">total à facturer</div>
          </div>
        </div>
      </div>

      {lieuxVus.length > 1 && (
        <div className="vp-section" style={{ paddingTop: 12, paddingBottom: 12 }}>
          <div className="vp-sub" style={{ marginBottom: 8 }}>
            Deux lieux de livraison aujourd'hui. Choisissez-en un pour
            préparer une tournée à la fois.
          </div>
          <div className="vp-lieu-tabs" style={{ marginTop: 0 }}>
            <button className={`vp-tab ${lieuF === '' ? 'on' : ''}`}
              onClick={() => { setLieuF(''); setEdit(null); }}>Tout</button>
            {lieuxVus.map((x) => (
              <button key={x} className={`vp-tab ${lieuF === x ? 'on' : ''}`}
                onClick={() => { setLieuF(x); setEdit(null); }}>{x}</button>
            ))}
          </div>
        </div>
      )}

      <div className="vp-seg">
        <button className={onglet === 'produits' ? 'on' : ''} onClick={() => setOnglet('produits')}>
          Par produit
        </button>
        <button className={onglet === 'clients' ? 'on' : ''} onClick={() => setOnglet('clients')}>
          Par client
        </button>
      </div>

      {onglet === 'produits' ? (
        produitsVue.length === 0 ? (
          <div className="vp-empty">Aucune commande pour l'instant.</div>
        ) : (
          <div className="vp-section">
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {produitsVue.length} produit(s) à préparer{lieuF ? ` — ${lieuF}` : ''}
            </div>
            <div className="vp-sub">
              <b>Prix</b> pour corriger un tarif. <b>Rupture</b> si vous ne pourrez pas
              fournir : le produit sort de la vente, il est retiré des commandes du
              jour, et les clients voient « non fourni ». <b>Dispo</b> annule tout.
            </div>
            <div className="vp-liste" style={{ marginTop: 12 }}>
              {produitsVue.map((p) => (
                <div key={`${p.produit_id}|${p.lieu || ''}`}>
                  <div className="vp-liste-l" style={{ alignItems: 'flex-start', opacity: p.rupture ? 0.6 : 1 }}>
                    <span style={{ minWidth: 0 }}>
                      <b style={p.rupture ? { textDecoration: 'line-through' } : undefined}>{p.produit_nom}</b>
                      {p.rupture && <span className="vp-badge-epuise">INDISPONIBLE</span>}
                      <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
                        {num(p.quantite)} {p.mode_vente === 'kg' ? 'kg' : 'pièce(s)'}
                        {' · '}{eur(Number(p.prix_patrice) || 0)}
                        {p.mode_vente === 'piece_fixe' ? ' / pièce' : ' / kg'}
                      </small>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' }}>
                      <b>{eur(Number(p.cout) || 0)}</b>
                      <button className="vp-btn ghost sm"
                        onClick={() => setEdit(edit && edit.id === p.produit_id
                          ? null
                          : { id: p.produit_id, prix: String(Number(p.prix_patrice) || 0).replace('.', ',') })}>
                        Prix
                      </button>
                      <button className={`vp-btn sm ${p.rupture ? '' : 'ghost'}`}
                        disabled={rupt === p.produit_id}
                        onClick={() => basculerRupture(p)}>
                        {p.rupture ? 'Dispo' : 'Rupture'}
                      </button>
                    </span>
                  </div>

                  {edit && edit.id === p.produit_id && (
                    <div className="vp-ajout" style={{ margin: '8px 0 12px' }}>
                      <div className="vp-label">
                        Nouveau prix {p.mode_vente === 'piece_fixe' ? 'à la pièce' : 'au kilo'}
                      </div>
                      <div style={{ display: 'flex', gap: 9, marginTop: 7 }}>
                        <input className="vp-input" inputMode="decimal" value={edit.prix}
                          onChange={(e) => setEdit({ ...edit, prix: e.target.value })}
                          onKeyDown={(e) => e.key === 'Enter' && enregistrerPrix(p)} />
                        <button className="vp-btn" style={{ flex: '0 0 auto' }}
                          disabled={maj} onClick={() => enregistrerPrix(p)}>
                          {maj ? '…' : 'Valider'}
                        </button>
                      </div>
                      <div className="vp-sub" style={{ marginTop: 7 }}>
                        Le nouveau prix s'applique à la fiche du produit et aux commandes
                        du jour non finalisées. William est averti du changement.
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div className="vp-liste-l tot">
                <span>Total à facturer{lieuF ? ` — ${lieuF}` : ''}</span>
                <b>{eur(coutVue)}</b>
              </div>
            </div>
          </div>
        )
      ) : (
        parClient.length === 0 ? (
          <div className="vp-empty">Aucune commande pour l'instant.</div>
        ) : (
          parClient.map(([nom, lignes]) => (
            <div className="vp-section" key={nom}>
              <div className="vp-h2" style={{ fontSize: 16 }}>{nom}</div>
              <div className="vp-liste" style={{ marginTop: 10 }}>
                {lignes.map((l, i) => (
                  <div className="vp-liste-l" key={`${nom}-${i}`}>
                    <span style={{ minWidth: 0 }}>{l.produit_nom}</span>
                    <b style={{ flex: '0 0 auto' }}>
                      {num(l.quantite)} {l.mode_vente === 'kg' ? 'kg' : 'pc'}
                    </b>
                  </div>
                ))}
              </div>
            </div>
          ))
        )
      )}

      <div className="vp-foot">
        <button onClick={() => charger()}>Actualiser</button>
        <button onClick={() => { garderJeton(''); setCharge(false); }}>Se déconnecter</button>
      </div>
    </div>
  );
}

/* ---------- Admin : Commandes ---------- */
function AdminCommandes({ commandes, ouvert, reload, showToast, produits, settings, pinAdmin }) {
  const [saisie, setSaisie] = useState(false);

  /* ---- paniers restés en plan ----
     Des voisins ont rempli un panier sans valider. Une heure avant la
     fermeture, c'est le moment de leur faire signe : un oubli coûte
     une commande à eux et une marge à toi. */
  const [paniers, setPaniers] = useState([]);
  const [panierOuvert, setPanierOuvert] = useState(null);   // user_id déplié
  const [panierValide, setPanierValide] = useState(null);   // panier en cours de saisie
  const [rappelEnvoi, setRappelEnvoi] = useState(false);
  const chargerPaniers = async () => {
    if (!pinAdmin) return;
    const { data, error } = await supabase.rpc('paniers_en_cours', { p_pin: pinAdmin });
    if (error) return;                 // migration pas encore passée
    setPaniers((data || []).filter((p) => !p.a_commande));
  };
  useEffect(() => {
    chargerPaniers();
    const t = setInterval(chargerPaniers, 120000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinAdmin]);

  const resteAvantFin = (() => {
    const j = dateDepuis(settings.date_vente);
    if (!j || !ouvert) return null;
    return horodatage(j, settings.heure_fermeture || '19:30') - Date.now();
  })();
  const derniereHeure = resteAvantFin !== null && resteAvantFin > 0 && resteAvantFin <= 3600000;

  /* Déplacer une commande d'une tournée à l'autre. Une commande
     finalisée ne bouge plus : elle est déjà pesée et facturée. */
  const lieux = lieuxDe(settings);
  const changerLieu = async (c, nouveau) => {
    if (c.statut === 'finalisee') { showToast('Commande finalisée — lieu figé'); return; }
    const { error } = await supabase.from('viande_commandes')
      .update({ lieu: nouveau }).eq('id', c.id);
    if (error) { showToast(messageErreur(error)); return; }
    showToast(`${c.nom_client} → ${nouveau}`);
    vibrer(8);
    reload();
  };

  /* Un panier est stocké en identifiants ; on le relit avec le
     catalogue pour l'afficher en français. */
  const detailPanier = (p) => (Array.isArray(p.lignes) ? p.lignes : []).map((l) => {
    const prod = produits.find((x) => String(x.id) === String(l.p));
    if (!prod) return { nom: 'Produit retiré du catalogue', q: l.q, perdu: true };
    const vs = variantesDe(prod);
    const v = l.v ? vs.find((x) => String(x.id) === String(l.v)) : null;
    return {
      nom: `${prod.nom}${v ? ` — ${v.nom}` : ''}`,
      q: l.q,
      unite: prod.mode_vente === 'kg' ? 'kg' : '',
      perdu: vs.length > 0 && !v,
    };
  });

  const messageRelance = (p) => {
    const h = String(settings.heure_fermeture || '19:30').replace(':', 'h');
    const quand = derniereHeure
      ? "Il reste moins d'une heure"
      : `Les commandes ferment à ${h}`;
    return `Bonjour ${p.nom}, tu as ${p.nb_lignes} produit(s) dans ton panier `
      + `sur ${settings.titre} (environ ${eur(Number(p.total) || 0)}), `
      + `mais la commande n'est pas encore validée. ${quand} : `
      + 'https://viande-noisy.vercel.app';
  };

  /* ---- doublons de la journée ----
     Deux commandes au même nom le même jour : soit la personne a
     vraiment voulu compléter, soit elle a cru que la première n'était
     pas passée. Toi seul peux trancher, donc on signale sans rien
     décider. Le rapprochement se fait sur le compte quand il existe,
     sur le nom sinon — deux « Vincent » sans compte ne sont pas
     forcément la même personne, d'où l'avertissement avant fusion. */
  const [fusionEnCours, setFusionEnCours] = useState('');
  const doublons = (() => {
    const g = {};
    (commandes || []).forEach((c) => {
      const cle = c.user_id ? `u:${c.user_id}` : `n:${normaliser(c.nom_client || '')}`;
      if (!g[cle]) g[cle] = [];
      g[cle].push(c);
    });
    return Object.values(g)
      .filter((l) => l.length > 1)
      .map((l) => [...l].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))));
  })();

  const fusionner = async (groupe) => {
    const [garde, ...autres] = groupe;
    if (groupe.some((c) => c.statut === 'finalisee')) {
      showToast('Une des commandes est déjà finalisée — impossible de fusionner');
      return;
    }
    const sansCompte = !garde.user_id;
    if (!window.confirm(
      `Fusionner les ${groupe.length} commandes de ${garde.nom_client} ?\n\n`
      + `Tous les produits iront dans la plus ancienne (${quandArrivee(garde)}), `
      + `les autres seront supprimées.`
      + (sansCompte
        ? '\n\nATTENTION : ces commandes ne sont pas rattachées à un compte. '
          + 'Vérifie bien qu\'il s\'agit de la même personne.'
        : '')
    )) return;

    setFusionEnCours(String(garde.id));
    try {
      for (const c of autres) {
        /* Les lignes changent de propriétaire plutôt que d'être
           recopiées : poids déjà pesés, prix et remarques suivent
           tels quels, et rien ne peut se dupliquer en route. */
        const { error } = await supabase.from('viande_commande_lignes')
          .update({ commande_id: garde.id }).eq('commande_id', c.id);
        if (error) { showToast(messageErreur(error)); return; }
      }

      // la note de chacun est conservée, bout à bout
      const notes = groupe.map((c) => String(c.note || '').trim()).filter(Boolean);
      // si une seule des deux portait une remise d'anniversaire, on la garde
      const pct = Math.max(...groupe.map((c) => Number(c.remise_pct) || 0));
      const geste = Math.max(...groupe.map((c) => Number(c.remise_geste) || 0));
      const champs = { note: notes.length ? notes.join(' · ') : null };
      if (pct > 0) champs.remise_pct = pct;
      if (geste > 0) champs.remise_geste = geste;
      await supabase.from('viande_commandes').update(champs).eq('id', garde.id);

      const { error: eDel } = await supabase.from('viande_commandes')
        .delete().in('id', autres.map((c) => c.id));
      if (eDel) { showToast(messageErreur(eDel)); return; }

      await recalculerTotauxCommande(garde.id);
      showToast(`${groupe.length} commandes fusionnées pour ${garde.nom_client}`);
      reload();
    } catch (e) {
      showToast(messageErreur(e));
    } finally { setFusionEnCours(''); }
  };
  const total = commandes.reduce((s, c) => s + Number(c.total_estime || 0), 0);
  const marge = commandes.reduce((s, c) => s + (Number(c.total_estime || 0) - Number(c.total_patrice || 0)), 0);

  // Voisins inscrits qui n'ont pas commandé sur cette journée.
  // L'oubli est la première cause de non-commande : un rappel ciblé
  // à 18 h vaut mieux qu'un message de plus dans le groupe.
  const [absents, setAbsents] = useState([]);
  const [voirAbsents, setVoirAbsents] = useState(false);
  const [alias, setAlias] = useState({}); // user_id -> nom WhatsApp

  useEffect(() => {
    const charger = async () => {
      const [{ data: clients }, reps] = await Promise.all([
        supabase.from('viande_clients').select('id, nom, telephone, bloque, alias_whatsapp'),
        chargerReperes(),
      ]);
      const a = {};
      (clients || []).forEach((c) => { if (c.alias_whatsapp) a[String(c.id)] = c.alias_whatsapp; });
      Object.keys(reps).forEach((k) => { if (reps[k].repere) a[k] = reps[k].repere; });
      setAlias(a);
      const { data: histo } = await supabase.from('viande_commandes')
        .select('user_id, created_at');
      const dejaLa = new Set(commandes.map((c) => String(c.user_id)));
      const derniereFois = {};
      (histo || []).forEach((h) => {
        if (!h.user_id) return;
        const k = String(h.user_id);
        const t = new Date(h.created_at).getTime();
        if (!derniereFois[k] || t > derniereFois[k]) derniereFois[k] = t;
      });
      const liste = (clients || [])
        .filter((c) => !c.bloque && !dejaLa.has(String(c.id)))
        .map((c) => {
          const t = derniereFois[String(c.id)];
          return {
            ...c,
            dernier: t || null,
            jours: t ? Math.floor((Date.now() - t) / 86400000) : null,
          };
        })
        .sort((a, b) => {
          if (a.dernier && b.dernier) return a.dernier - b.dernier; // les plus anciens d'abord
          if (a.dernier) return -1;
          return b.dernier ? 1 : 0;
        });
      setAbsents(liste);
    };
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commandes]);

  const texteRelance = () => {
    let t = '📣 À relancer\n\n';
    absents.forEach((a) => {
      t += `${a.nom}${a.alias_whatsapp ? ` (${a.alias_whatsapp})` : ''} — ${a.telephone}`;
      t += a.jours === null ? ' (jamais commandé)\n' : ` (dernière fois il y a ${a.jours} j)\n`;
    });
    return t;
  };

  /* ---- repérage des doublons ----
     Une même personne qui apparaît deux fois sur la journée. C'est
     parfois voulu (un ajout de dernière minute), souvent une erreur :
     on le signale sans trancher, c'est à toi de vérifier avant de
     donner la liste à Patrice. */
  const cleClient = (c) => String(c.user_id || c.telephone || c.nom_client || '');
  const cmdDuClient = (c) => commandes.filter((x) => cleClient(x) === cleClient(c));
  const rangClient = (c) => cmdDuClient(c).findIndex((x) => x.id === c.id) + 1;
  const clientsEnDouble = [...new Set(commandes.map(cleClient))]
    .map((k) => commandes.filter((c) => cleClient(c) === k))
    .filter((g) => g.length > 1);

  const suppr = async (c) => {
    if (!window.confirm(`Supprimer la commande de ${c.nom_client} ?`)) return;
    await supabase.from('viande_commandes').delete().eq('id', c.id);
    showToast('Commande supprimée'); reload();
  };

  /* ============================================================
     DÉPLACER UNE COMMANDE VERS UNE AUTRE JOURNÉE
     « Finalement je passerai demain », ou une journée qui tombe
     pendant une fermeture. On ne recopie rien : la commande entière
     change de date, avec ses lignes, ses poids et sa remise.
     Le stock suit tout seul, puisqu'il se compte par journée.
  ============================================================ */
  const [deplaceId, setDeplaceId] = useState(null);
  const [versDate, setVersDate] = useState('');
  const [deplEnCours, setDeplEnCours] = useState(false);

  const ouvrirDeplacement = (c) => {
    fermerEdition();
    setDeplaceId(c.id);
    setVersDate(prochainsJoursVente(c.date_vente, 1)[0] || '');
  };

  // Ce qui mérite d'être dit avant de valider, sans bloquer :
  // c'est lui qui décide, pas l'application.
  const avertissements = (c, d) => {
    const m = [];
    if (d && !jourCommandable(dateDepuis(d) || new Date())) {
      m.push("Ce jour-là, la boutique ne prend pas de commandes (week-end, férié ou veille de férié). Le déplacement reste possible, c'est toi qui gères le retrait.");
    }
    const pesee = c.total_final != null || (c.lignes || []).some((l) => l.poids_reel != null);
    if (pesee) m.push('Cette commande est déjà pesée : les poids et le total la suivent tels quels.');
    return m;
  };

  const deplacer = async (c) => {
    const d = String(versDate || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { showToast('Choisis une date'); return; }
    if (d === c.date_vente) { showToast('C’est déjà cette journée'); return; }

    // Déjà une commande à son nom ce jour-là ? On prévient, on n'interdit pas.
    let q = supabase.from('viande_commandes').select('id')
      .eq('date_vente', d).neq('id', c.id);
    q = c.user_id ? q.eq('user_id', c.user_id) : q.eq('nom_client', c.nom_client);
    const { data: deja } = await q;
    if (deja && deja.length > 0 && !window.confirm(
      `${c.nom_client} a déjà une commande le ${enLettres(d)}.\n\n`
      + 'La déplacer quand même ? Tu auras deux commandes à son nom ce jour-là.'
    )) return;

    setDeplEnCours(true);
    const { error } = await supabase.from('viande_commandes')
      .update({ date_vente: d }).eq('id', c.id);
    setDeplEnCours(false);
    if (error) { showToast(messageErreur(error)); return; }
    setDeplaceId(null);
    showToast(`Commande de ${c.nom_client} déplacée au ${enLettres(d)}`);
    reload();
  };

  /* ============================================================
     MODIFICATION D'UNE COMMANDE DÉJÀ PASSÉE
     « Rajoute-moi deux saucissons, enlève le poulet » : ça arrive par
     SMS tous les jours. Jusqu'ici il fallait tout supprimer et ressaisir.
     Les changements sont préparés en brouillon puis enregistrés d'un
     coup, comme dans l'onglet Pesées — rien ne part en base tant que
     tu n'as pas appuyé sur Enregistrer.
  ============================================================ */
  const [editId, setEditId] = useState(null);     // commande en cours de modification
  const [modifs, setModifs] = useState({});       // id de ligne -> { qte, suppr }
  const [ajouts, setAjouts] = useState([]);       // lignes à créer
  const [majEnCours, setMajEnCours] = useState(false);

  // formulaire d'ajout de ligne
  const [aNom, setANom] = useState('');
  const [aProduit, setAProduit] = useState(null);
  const [aVar, setAVar] = useState('');
  const [aQte, setAQte] = useState('1');
  // produit hors catalogue : le nom est libre, les prix doivent être saisis
  const [aPat, setAPat] = useState('');
  const [aWil, setAWil] = useState('');
  const [aKilo, setAKilo] = useState(false);

  const videAjout = () => {
    setANom(''); setAProduit(null); setAVar(''); setAQte('1');
    setAPat(''); setAWil(''); setAKilo(false);
  };

  const fermerEdition = () => {
    setEditId(null); setModifs({}); setAjouts([]);
    videAjout();
  };
  const ouvrirEdition = (c) => { fermerEdition(); setEditId(c.id); };

  const qAjout = normaliser(aNom.trim());
  const suggestionsAjout = qAjout.length >= 1
    ? (produits || []).filter((p) => normaliser(p.nom).includes(qAjout)).slice(0, 8)
    : [];
  const prendreProduit = (p) => {
    setAProduit(p); setANom(p.nom);
    const vs = variantesDe(p);
    const v = vs.length ? vs[0] : null;
    setAVar(v ? String(v.id) : '');
    setAKilo(p.mode_vente !== 'piece_fixe');
    setAPat(String(prixVariante(p, v, 'prix_patrice') ?? ''));
    setAWil(String(prixVariante(p, v, 'prix_william') ?? ''));
  };
  // changer de variante change les prix affichés
  const choisirVariante = (idv) => {
    setAVar(idv);
    if (!aProduit) return;
    const v = variantesDe(aProduit).find((x) => String(x.id) === String(idv)) || null;
    setAPat(String(prixVariante(aProduit, v, 'prix_patrice') ?? ''));
    setAWil(String(prixVariante(aProduit, v, 'prix_william') ?? ''));
  };

  const litQte = (l) => {
    const m = modifs[l.id];
    return m && m.qte !== undefined ? m.qte : String(l.quantite ?? '');
  };
  const estSupprimee = (l) => !!(modifs[l.id] && modifs[l.id].suppr);
  const ecrireQte = (l, v) =>
    setModifs((x) => ({ ...x, [l.id]: { ...(x[l.id] || {}), qte: v } }));
  const basculerSuppr = (l) =>
    setModifs((x) => ({ ...x, [l.id]: { ...(x[l.id] || {}), suppr: !estSupprimee(l) } }));

  // quantité changée par rapport à la base, en tolérant « 1,5 » et « 1.5 »
  const qteChangee = (l) => {
    const m = modifs[l.id];
    if (!m || m.qte === undefined) return false;
    const n = nombre(m.qte);
    if (isNaN(n)) return false;
    return cts(n) !== cts(Number(l.quantite) || 0);
  };

  const ajouterAuBrouillon = () => {
    if (aNom.trim().length < 2) { showToast('Indique le produit'); return; }
    const n = nombre(aQte);
    if (isNaN(n) || n <= 0) { showToast('Quantité invalide'); return; }
    /* Les prix sont FACULTATIFS. Un voisin demande un produit par SMS
       bien avant que tu saches ce que Patrice le facture : t'obliger à
       inventer un chiffre maintenant, c'est garantir une erreur.
       Sans prix, la ligne devient une « demande » — le mécanisme qui
       existe déjà pour les produits hors catalogue. Elle s'affiche
       « prix à confirmer » chez le voisin, et t'attend dans l'onglet
       Pesées avec ses champs de prix. */
    const aucunPrix = aWil.trim() === '' && aPat.trim() === '';
    const wil = aWil.trim() === '' ? 0 : nombre(aWil);
    if (isNaN(wil) || wil < 0) { showToast('Ton prix est illisible'); return; }
    const pat = aPat.trim() === '' ? 0 : nombre(aPat);
    if (isNaN(pat) || pat < 0) { showToast('Prix Patrice illisible'); return; }

    const vs = aProduit ? variantesDe(aProduit) : [];
    const v = vs.length ? vs.find((x) => String(x.id) === String(aVar)) || vs[0] : null;
    setAjouts((a) => [...a, {
      cle: `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
      produit: aProduit,                 // null si hors catalogue
      nom: aProduit ? aProduit.nom : aNom.trim(),
      variante: v,
      quantite: n,
      kilo: aKilo,
      prixPat: cts(pat),
      prixWil: cts(wil),
      libre: !aProduit,
      aChiffrer: aucunPrix,              // à tarifer dans l'onglet Pesées
    }]);
    videAjout();
  };
  const retirerAjout = (cle) => setAjouts((a) => a.filter((x) => x.cle !== cle));

  const cmdEnEdition = commandes.find((c) => c.id === editId) || null;
  const nbModifs = !cmdEnEdition ? 0 : (
    (cmdEnEdition.lignes || []).filter((l) => estSupprimee(l) || qteChangee(l)).length
    + ajouts.length
  );

  const enregistrerModifs = async () => {
    const c = cmdEnEdition;
    if (!c || nbModifs === 0) return;
    const aSupprimer = (c.lignes || []).filter(estSupprimee);
    const resteApres = (c.lignes || []).length - aSupprimer.length + ajouts.length;
    if (resteApres === 0) {
      showToast('Une commande ne peut pas être vide — supprime-la entièrement');
      return;
    }
    if (!window.confirm(
      `Enregistrer ${nbModifs} modification(s) sur la commande de ${c.nom_client} ?\n\n`
      + 'Le total sera recalculé.'
    )) return;

    setMajEnCours(true);
    try {
      // 1) suppressions
      if (aSupprimer.length) {
        const { error } = await supabase.from('viande_commande_lignes')
          .delete().in('id', aSupprimer.map((l) => l.id));
        if (error) throw error;
      }
      // 2) quantités modifiées
      for (const l of (c.lignes || [])) {
        if (estSupprimee(l) || !qteChangee(l)) continue;
        const q = l.mode_vente === 'piece_fixe' ? Math.round(nombre(litQte(l))) : cts(nombre(litQte(l)));
        if (!q || q <= 0) continue;
        const { error } = await supabase.from('viande_commande_lignes').update({
          quantite: q,
          // le sous-total suit la nouvelle quantité ; une pesée déjà
          // saisie reste prioritaire et sera reprise dans l'onglet Pesées
          sous_total_estime: cts(sousTotal(l.mode_vente, q, Number(l.prix_william) || 0, l.poids_moyen)),
          sous_total_final: l.poids_reel != null ? cts((Number(l.poids_reel) || 0) * (Number(l.prix_william) || 0)) : null,
          quantite_livree: null,
        }).eq('id', l.id);
        if (error) throw error;
      }
      // 3) lignes ajoutées
      if (ajouts.length) {
        const rows = ajouts.map((aj) => {
          const p = aj.produit;
          const v = aj.variante;
          // hors catalogue : « au poids » devient un prix au kilo, sinon
          // un prix à la pièce. Le poids réel sera saisi à la pesée.
          const mode = p ? p.mode_vente : (aj.kilo ? 'kg' : 'piece_fixe');
          const q = mode === 'piece_fixe' ? Math.round(aj.quantite) : cts(aj.quantite);
          const poidsM = p && p.mode_vente === 'piece_pesee' ? poidsVariante(p, v) : null;
          return {
            commande_id: c.id,
            produit_id: p ? p.id : null,
            produit_nom: aj.nom,
            mode_vente: mode,
            emoji: p ? p.emoji : '➕',
            variante_id: v ? String(v.id) : null,
            variante_nom: v ? v.nom : null,
            prix_patrice: aj.prixPat,
            prix_william: aj.prixWil,
            poids_moyen: poidsM,
            quantite: q,
            quantite_livree: null,
            poids_reel: null,
            sous_total_estime: aj.aChiffrer ? 0 : cts(sousTotal(mode, q, aj.prixWil, poidsM)),
            sous_total_final: null,
            // une ligne sans prix emprunte le circuit des demandes :
            // elle apparaît « prix à confirmer » et attend la pesée
            demande: !!aj.aChiffrer,
            demande_origine: aj.aChiffrer ? aj.nom : null,
          };
        });
        const { error } = await supabase.from('viande_commande_lignes').insert(rows);
        if (error) throw error;
      }
      // 4) totaux, relus depuis la base
      await recalculerTotauxCommande(c.id);
      fermerEdition();
      showToast('Commande modifiée');
      reload();
    } catch (e) {
      console.error('Modification impossible :', e);
      showToast(messageErreur(e) || 'Modification impossible — rien n\'a été perdu');
      reload();
    } finally { setMajEnCours(false); }
  };

  const blocRelance = absents.length === 0 ? null : (
    <div className="vp-section" style={{ marginTop: 14 }}>
      <div className="vp-srow">
        <div>
          <div className="vp-h2" style={{ fontSize: 16 }}>
            {absents.length} voisin(s) sans commande
          </div>
          <div className="vp-sub">Inscrits qui n'ont rien commandé sur cette journée.</div>
        </div>
        <button className="vp-btn ghost sm" onClick={() => setVoirAbsents(!voirAbsents)}>
          {voirAbsents ? 'Masquer' : 'Voir'}
        </button>
      </div>

      {voirAbsents && (
        <>
          <div className="vp-liste" style={{ marginTop: 12 }}>
            {absents.map((a) => (
              <div className="vp-liste-l" key={a.id}>
                <span>
                  {a.nom}
                  <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                    {a.alias_whatsapp ? `${a.alias_whatsapp} · ` : ''}{a.telephone}
                  </small>
                </span>
                <b style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--muted)' }}>
                  {a.jours === null ? 'jamais commandé'
                    : a.jours === 0 ? "dernière fois aujourd'hui"
                    : `il y a ${a.jours} j`}
                </b>
              </div>
            ))}
          </div>
          <button className="vp-btn green" style={{ width: '100%', marginTop: 12 }}
            onClick={async () => { (await copier(texteRelance())) && showToast('Liste copiée'); }}>
            Copier la liste pour WhatsApp
          </button>
        </>
      )}
    </div>
  );

  return (
    <>
      {panierValide && (
        <AdminSaisie key={`pan-${panierValide.user_id}`}
          commandes={commandes} produits={produits} settings={settings}
          showToast={showToast} depart={panierValide}
          onFermer={() => setPanierValide(null)}
          onFait={() => {
            setPanierValide(null); setPanierOuvert(null);
            reload(); chargerPaniers();
          }} />
      )}

      {saisie ? (
        <AdminSaisie commandes={commandes} produits={produits} settings={settings}
          showToast={showToast} onFermer={() => setSaisie(false)}
          onFait={() => { setSaisie(false); reload(); }} />
      ) : (
        <button className="vp-saisie-ouvrir" onClick={() => setSaisie(true)}>
          <span>＋</span> Saisir une commande pour quelqu'un
        </button>
      )}

      {paniers.length > 0 && (
        <div className={derniereHeure ? 'vp-doublon' : 'vp-note'} style={{ textAlign: 'left' }}>
          <b>
            {derniereHeure && '⏳ '}
            {paniers.length} panier{paniers.length > 1 ? 's' : ''} rempli
            {paniers.length > 1 ? 's' : ''} mais pas validé{paniers.length > 1 ? 's' : ''}
          </b>
          <div className="vp-sub" style={{ marginTop: 4 }}>
            {derniereHeure
              ? "Moins d'une heure avant la fermeture — c'est le moment de leur faire signe."
              : 'Des voisins ont commencé une commande sans la terminer.'}
          </div>

          {paniers.map((p, i) => (
            <div className="vp-doublon-l" key={`pan-${i}`}>
              <span style={{ minWidth: 0 }}>
                <b>{p.nom}</b>
                <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                  {p.nb_lignes} produit{p.nb_lignes > 1 ? 's' : ''} · {eur(Number(p.total) || 0)}
                  {' · '}dernier ajout {new Date(p.maj).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </small>
              </span>
              <button className="vp-btn ghost sm" style={{ flex: '0 0 auto' }}
                onClick={() => setPanierOuvert(
                  panierOuvert === p.user_id ? null : p.user_id)}>
                {panierOuvert === p.user_id ? 'Masquer' : 'Voir'}
              </button>
              {numeroWa(p.telephone) ? (
                <a className="vp-btn sm" style={{ flex: '0 0 auto', textDecoration: 'none' }}
                  href={`https://wa.me/${numeroWa(p.telephone)}?text=${encodeURIComponent(texteSortant(messageRelance(p)))}`}
                  target="_blank" rel="noreferrer">
                  Relancer
                </a>
              ) : (
                <button className="vp-btn ghost sm" style={{ flex: '0 0 auto' }}
                  onClick={async () => {
                    (await copier(messageRelance(p))) && showToast('Message copié');
                  }}>
                  Copier
                </button>
              )}

              {panierOuvert === p.user_id && (
                <div className="vp-panier-d">
                  {detailPanier(p).length === 0 ? (
                    <div className="vp-sub">
                      Détail indisponible — ce panier date d'avant la mise à jour.
                    </div>
                  ) : (
                    <>
                      {detailPanier(p).map((d, j) => (
                        <div className="vp-panier-l" key={`d-${j}`}>
                          <b>{num(d.q)}{d.unite}</b>
                          <span style={{ color: d.perdu ? 'var(--muted)' : 'inherit' }}>
                            {d.nom}
                          </span>
                        </div>
                      ))}
                      <button className="vp-btn sm" style={{ marginTop: 8 }}
                        onClick={() => { setPanierValide(p); setSaisie(false); }}>
                        Valider cette commande pour {p.nom}
                      </button>
                      <div className="vp-sub" style={{ marginTop: 6 }}>
                        Ne le fais que s'il te l'a demandé : tu pourras tout
                        relire et corriger avant d'enregistrer.
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}

          <div className="vp-srow" style={{ marginTop: 10, gap: 10 }}>
            <button className="vp-btn sm" disabled={rappelEnvoi}
              onClick={async () => {
                setRappelEnvoi(true);
                const r = await envoyerPush(pinAdmin, { genre: 'panier' });
                setRappelEnvoi(false);
                if (r.err) { showToast(r.err); return; }
                if (r.ok && r.ok.ignore) { showToast('Déjà envoyé pour cette journée'); return; }
                showToast(`Notification envoyée à ${(r.ok && r.ok.envoyes) || 0} appareil(s)`);
              }}>
              {rappelEnvoi ? 'Envoi…' : '🔔 Rappel push à tous'}
            </button>
          </div>
          <div className="vp-sub" style={{ marginTop: 8 }}>
            Un panier disparaît d'ici dès que la commande est validée.
            Le rappel push ne part qu'une fois par journée de vente, et
            seulement vers ceux qui l'ont accepté.
          </div>
        </div>
      )}

      {doublons.map((groupe) => (
        <div className="vp-doublon" key={`dbl-${groupe[0].id}`}>
          <b>
            {groupe.length} commandes au nom de {groupe[0].nom_client}
            {!groupe[0].user_id && ' (sans compte)'}
          </b>
          {groupe.map((c) => (
            <div className="vp-doublon-l" key={`dl-${c.id}`}>
              <span>
                {quandArrivee(c)} · {(c.lignes || []).length} produit(s)
                {c.statut === 'finalisee' && ' · finalisée'}
              </span>
              <b style={{ whiteSpace: 'nowrap' }}>
                {c.total_final != null ? eur(c.total_final) : `≈ ${eur(c.total_estime)}`}
              </b>
            </div>
          ))}
          <div style={{ marginTop: 10 }}>
            <button className="vp-btn sm" disabled={fusionEnCours === String(groupe[0].id)}
              onClick={() => fusionner(groupe)}>
              {fusionEnCours === String(groupe[0].id)
                ? 'Fusion…'
                : 'Fusionner en une seule commande'}
            </button>
          </div>
          <div className="vp-sub" style={{ marginTop: 8 }}>
            Tout part dans la plus ancienne : produits, poids déjà saisis, remarques
            et remise. Les autres sont supprimées. Si ce ne sont pas des doublons,
            ne touche à rien — c'est peut-être un complément volontaire.
          </div>
        </div>
      ))}

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2">{commandes.length} commande(s)</div>
            <div className="vp-sub">{ouvert ? 'Commandes ouvertes' : 'Commandes fermées'}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="vp-h2" style={{ color: 'var(--wine)' }}>{eur(total)}</div>
            <div className="vp-marge">marge ≈ {eur(marge)}</div>
          </div>
        </div>
      </div>

      {clientsEnDouble.length > 0 && (
        <div className="vp-rupt-note" style={{ marginTop: 14 }}>
          <b>
            ⚠️ {clientsEnDouble.length} personne(s) ont plusieurs commandes sur cette journée
          </b>
          <div style={{ marginTop: 6, lineHeight: 1.7 }}>
            {clientsEnDouble.map((g) => (
              <div key={g[0].id}>
                {g[0].nom_client} — {g.length} commandes ·{' '}
                {g.map((c) => new Date(c.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })).join(' puis ')}
                {' · '}{eur(g.reduce((s, c) => s + Number(c.total_estime || 0), 0))} au total
              </div>
            ))}
          </div>
          <div style={{ marginTop: 8 }}>
            Vérifie avant d'envoyer la liste à Patrice : si c'est une erreur, supprime la
            commande en trop ci-dessous.
          </div>
        </div>
      )}

      {commandes.length === 0 ? (
        <div className="vp-empty">Aucune commande pour l'instant. Partage le lien dans ton groupe WhatsApp&nbsp;!</div>
      ) : (
        commandes.map((c) => (
          <div className="vp-cmd" key={c.id}>
            <div className="vp-cmd-head">
              <span className="vp-cmd-name">
                {nomAffiche(c, commandes)}
                {cmdDuClient(c).length > 1 && (
                  /* Plus de « DOUBLON ? » hurlé sur chaque fiche : le
                     numéro dit déjà qu'il y en a plusieurs, et le bloc
                     de fusion en haut de page reste là si c'en est un. */
                  <span className="vp-badge-rang">
                    {rangClient(c)} sur {cmdDuClient(c).length}
                  </span>
                )}
                {pctRemise(c) > 0 && (
                  <span className="vp-badge-pre">🎂 −{num(pctRemise(c))} %</span>
                )}
                {c.precommande && <span className="vp-badge-pre">🌙 HORS HORAIRES</span>}
                {c.statut === 'finalisee' && <span className="vp-pill" style={{ color: 'var(--green)' }}>finalisée</span>}
              </span>
              <span className="vp-cmd-time">{quandArrivee(c)}</span>
            </div>
            {alias[String(c.user_id)] && <div className="vp-alias">🏷️ {alias[String(c.user_id)]}</div>}
            {c.telephone && <div className="vp-sub">{c.telephone}</div>}

            <div className="vp-lieu-r">
              <span className="vp-lieu-e">Livraison</span>
              <select className="vp-lieu-s" value={lieuDe(c, settings)}
                disabled={c.statut === 'finalisee'}
                aria-label={`Lieu de livraison de ${c.nom_client}`}
                onChange={(e) => changerLieu(c, e.target.value)}>
                {lieux.map((x) => <option key={x} value={x}>{x}</option>)}
                {!lieux.includes(lieuDe(c, settings)) && (
                  <option value={lieuDe(c, settings)}>{lieuDe(c, settings)}</option>
                )}
              </select>
            </div>
            {(c.lignes || []).map((l) => {
              const m = MODES[l.mode_vente];
              const q = l.mode_vente === 'kg' ? `${num(l.quantite)} kg` : `${num(l.quantite)} pc`;
              const enEdit = editId === c.id;
              const barree = enEdit && estSupprimee(l);
              return (
                <div className="vp-cmd-l" key={l.id}
                  style={barree ? { opacity: 0.45, textDecoration: 'line-through' } : undefined}>
                  <span>
                    {l.emoji} {nomLigne(l)}
                    {enEdit ? (
                      <input className="vp-winput" style={{ width: 74, marginLeft: 8 }}
                        inputMode="decimal" value={litQte(l)} disabled={barree}
                        onChange={(e) => ecrireQte(l, e.target.value)}
                        aria-label={`Quantité de ${nomLigne(l)}`} />
                    ) : <span className="vp-pill">{q}</span>}
                    {enEdit && <span className="vp-pill" style={{ marginLeft: 6 }}>{l.mode_vente === 'piece_fixe' ? 'pc' : (l.mode_vente === 'kg' ? 'kg' : 'pc à peser')}</span>}
                    {l.demande && <span className="vp-badge-dem">DEMANDE</span>}
                    {enEdit && qteChangee(l) && !barree && (
                      <span className="vp-badge-dbl">MODIFIÉE</span>
                    )}
                  </span>
                  {enEdit ? (
                    <button className={`vp-btn sm ${barree ? '' : 'ghost'}`} style={{ flex: '0 0 auto' }}
                      onClick={() => basculerSuppr(l)}>
                      {barree ? 'Rétablir' : 'Retirer'}
                    </button>
                  ) : (
                    <span style={{ fontWeight: 700 }}>
                      {l.poids_reel != null ? eur(sousTotalFinal(l)) : (m.pese && l.mode_vente !== 'piece_fixe' ? '≈ ' : '') + eur(l.sous_total_estime)}
                    </span>
                  )}
                </div>
              );
            })}

            {editId === c.id && (
              <>
                {ajouts.map((a) => (
                  <div className="vp-cmd-l" key={a.cle} style={{ color: 'var(--green)' }}>
                    <span>
                      {a.produit ? a.produit.emoji : '➕'} {a.nom}
                      {a.variante ? ` — ${a.variante.nom}` : ''}
                      <span className="vp-pill" style={{ marginLeft: 6 }}>
                        {num(a.quantite)} {(a.produit ? a.produit.mode_vente === 'kg' : a.kilo) ? 'kg' : 'pc'}
                      </span>
                      <span className="vp-badge-dbl">
                        {a.aChiffrer ? 'PRIX À FIXER' : a.libre ? 'HORS CATALOGUE' : 'À AJOUTER'}
                      </span>
                      <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                        {a.aChiffrer
                          ? 'à chiffrer dans l\'onglet Pesées'
                          : `${eur(a.prixWil)}${(a.produit ? a.produit.mode_vente !== 'piece_fixe' : a.kilo) ? '/kg' : ' pièce'}`}
                      </small>
                    </span>
                    <button className="vp-btn ghost sm" style={{ flex: '0 0 auto' }}
                      onClick={() => retirerAjout(a.cle)}>Annuler</button>
                  </div>
                ))}

                <div className="vp-ajout" style={{ marginTop: 10 }}>
                  <div className="vp-srow">
                    <b style={{ fontSize: 14.5 }}>Ajouter un produit</b>
                    <button className="vp-sheet-x" onClick={fermerEdition} aria-label="Fermer">×</button>
                  </div>

                  <div className="vp-field">
                    <label className="vp-label">Produit</label>
                    <input className="vp-input" value={aNom} autoComplete="off"
                      onChange={(e) => { setANom(e.target.value); setAProduit(null); }}
                      placeholder="Tape un nom du catalogue, ou écris-le librement" />
                    {!aProduit && suggestionsAjout.length > 0 && (
                      <div className="vp-sugg" style={{ marginTop: 8 }}>
                        <span className="vp-sugg-t">Au catalogue :</span>
                        {suggestionsAjout.map((p) => (
                          <button key={p.id} className="vp-sugg-b" onClick={() => prendreProduit(p)}>
                            {p.emoji} {p.nom}
                          </button>
                        ))}
                      </div>
                    )}
                    {!aProduit && aNom.trim().length >= 2 && (
                      <div className="vp-sub" style={{ marginTop: 6 }}>
                        ➕ <b>Hors catalogue</b> — indique les prix ci-dessous. La ligne
                        n'ajoute rien au catalogue, elle ne vaut que pour cette commande.
                      </div>
                    )}
                    {aProduit && variantesDe(aProduit).length > 0 && (
                      <select className="vp-input" style={{ marginTop: 8 }} value={aVar}
                        onChange={(e) => choisirVariante(e.target.value)}>
                        {variantesDe(aProduit).map((v) => (
                          <option key={v.id} value={v.id}>{v.nom}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  {!aProduit && (
                    <div className="vp-seg" style={{ marginTop: 10 }}>
                      <button className={!aKilo ? 'on' : ''} onClick={() => setAKilo(false)}>À la pièce</button>
                      <button className={aKilo ? 'on' : ''} onClick={() => setAKilo(true)}>Au kilo</button>
                    </div>
                  )}

                  <div className="vp-pl-g">
                    <label>
                      <span>Quantité {(aProduit ? aProduit.mode_vente === 'kg' : aKilo) ? '(kg)' : '(pièces)'}</span>
                      <input className="vp-winput" inputMode="decimal" value={aQte}
                        onChange={(e) => setAQte(e.target.value)} />
                    </label>
                    <label>
                      <span>Prix Patrice</span>
                      <input className="vp-winput" inputMode="decimal" value={aPat}
                        onChange={(e) => setAPat(e.target.value)} placeholder="—" />
                    </label>
                    <label>
                      <span>Ton prix {(aProduit ? aProduit.mode_vente !== 'piece_fixe' : aKilo) ? '/kg' : ''}</span>
                      <input className="vp-winput" inputMode="decimal" value={aWil}
                        onChange={(e) => setAWil(e.target.value)} placeholder="—" />
                    </label>
                  </div>

                  {aWil.trim() === '' && aPat.trim() === '' && (
                    <div className="vp-rupt-note" style={{ marginTop: 8 }}>
                      Prix inconnus&nbsp;? <b>Laisse les deux cases vides.</b> La ligne
                      partira en « prix à confirmer » et t'attendra dans l'onglet
                      <b> Pesées</b>, où tu la chiffreras une fois Patrice passé.
                      Le voisin verra que le montant reste à fixer.
                    </div>
                  )}

                  {!aProduit && aPat.trim() !== '' && !isNaN(nombre(aPat)) && (
                    <button className="vp-approx" style={{ marginTop: 8 }}
                      onClick={() => setAWil(String(cts(nombre(aPat) + 2)))}>
                      Appliquer ta marge habituelle (+2,00 €)
                    </button>
                  )}

                  <button className="vp-btn" style={{ width: '100%', marginTop: 10 }}
                    onClick={ajouterAuBrouillon}>
                    Mettre dans la liste
                  </button>
                  <div className="vp-sub" style={{ marginTop: 6 }}>
                    Un produit du catalogue arrive avec ses prix déjà remplis — tu peux
                    les corriger pour cette commande seulement. Pour un produit que tu
                    ne sais pas encore tarifer, laisse les prix vides.
                  </div>
                </div>
              </>
            )}

            {c.note && <div className="vp-sub" style={{ marginTop: 6, fontStyle: 'italic' }}>« {c.note} »</div>}

            {editId === c.id ? (
              <>
                <button className="vp-cta" style={{ marginTop: 12 }}
                  disabled={majEnCours || nbModifs === 0} onClick={enregistrerModifs}>
                  {majEnCours ? 'Enregistrement…'
                    : nbModifs === 0 ? 'Aucune modification'
                    : `Enregistrer ${nbModifs} modification${nbModifs > 1 ? 's' : ''}`}
                </button>
                <div className="vp-grid2" style={{ marginTop: 8 }}>
                  <button className="vp-btn ghost sm" onClick={fermerEdition}>Abandonner</button>
                  <button className="vp-btn ghost sm" onClick={() => suppr(c)}>Supprimer la commande</button>
                </div>
                <div className="vp-sub" style={{ marginTop: 8 }}>
                  Rien n'est enregistré avant que tu appuies sur le bouton. Le total et
                  la note du voisin seront recalculés.
                </div>
              </>
            ) : (
              <>
                <div className="vp-srow" style={{ marginTop: 10 }}>
                  <span style={{ fontWeight: 800 }}>{c.total_final != null ? eur(c.total_final) : `≈ ${eur(c.total_estime)}`}</span>
                  <div className="vp-macmd-b">
                    <button className="vp-btn sm" onClick={() => ouvrirEdition(c)}>Modifier</button>
                    <button className="vp-btn ghost sm"
                      onClick={() => (deplaceId === c.id ? setDeplaceId(null) : ouvrirDeplacement(c))}>
                      Déplacer
                    </button>
                    <button className="vp-btn ghost sm" onClick={() => suppr(c)}>Supprimer</button>
                  </div>
                </div>

                {deplaceId === c.id && (
                  <div className="vp-ajout" style={{ marginTop: 10 }}>
                    <div className="vp-srow">
                      <b>Déplacer vers une autre journée</b>
                      <button className="vp-sheet-x" onClick={() => setDeplaceId(null)} aria-label="Fermer">×</button>
                    </div>
                    <div className="vp-sub" style={{ marginTop: 4 }}>
                      Actuellement le {enLettres(c.date_vente)}.
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {prochainsJoursVente(c.date_vente, 4).map((d) => (
                        <button key={d} className={`vp-btn sm ${versDate === d ? '' : 'ghost'}`}
                          onClick={() => setVersDate(d)}>
                          {fmtJourBref(d)}
                        </button>
                      ))}
                    </div>

                    <div className="vp-field" style={{ marginTop: 10 }}>
                      <label className="vp-label">Ou choisis une date</label>
                      <input className="vp-input" type="date" value={versDate}
                        onChange={(e) => setVersDate(e.target.value)} />
                    </div>

                    {avertissements(c, versDate).map((t) => (
                      <div className="vp-rupt-note" key={t} style={{ marginTop: 8 }}>{t}</div>
                    ))}

                    <button className="vp-cta" style={{ marginTop: 10 }}
                      disabled={deplEnCours || !versDate || versDate === c.date_vente}
                      onClick={() => deplacer(c)}>
                      {deplEnCours ? 'Déplacement…'
                        : versDate && versDate !== c.date_vente
                          ? `Déplacer au ${enLettres(versDate)}`
                          : 'Choisis une journée'}
                    </button>
                    <div className="vp-sub" style={{ marginTop: 6 }}>
                      La commande quitte cette liste et réapparaît dans la journée
                      choisie, avec ses produits, ses poids et sa remise. Le voisin
                      la retrouve à la nouvelle date dans son compte.
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        ))
      )}

      {blocRelance}
    </>
  );
}

/* ---------- Admin : ce que Patrice a fait ----------
   Lecture seule, protégée par ton code. Trois choses y figurent :
   ses connexions, ses échecs de connexion, et chaque prix modifié
   avec l'avant, l'après et le nombre de lignes de commande que ça
   a touchées. */
function AdminFournisseur({ showToast, pinAdmin, onLu }) {
  const [journal, setJournal] = useState([]);
  const [charge, setCharge] = useState(false);
  const [ident, setIdent] = useState('');
  const [mdp, setMdp] = useState('');
  const [mdpVisible, setMdpVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const [infos, setInfos] = useState(null);
  const chargerInfos = async () => {
    if (!pinAdmin) return;
    const { data, error } = await supabase.rpc('fournisseur_infos', { p_pin: pinAdmin });
    if (error) return;                        // correction pas encore passée
    const i = (data || [])[0] || null;
    setInfos(i);
    if (i && i.identifiant) setIdent((x) => x || i.identifiant);
  };

  const charger = async () => {
    if (!pinAdmin) return;
    chargerInfos();
    const { data, error } = await supabase.rpc('fournisseur_journal_admin', {
      p_pin: pinAdmin, p_jours: 60,
    });
    if (error) { showToast(messageErreur(error)); return; }
    setJournal(data || []);
    setCharge(true);
    // ouvrir l'onglet vaut lecture : l'alerte s'éteint
    const { error: e2 } = await supabase.rpc('fournisseur_journal_vu', { p_pin: pinAdmin });
    if (!e2 && onLu) onLu();
  };
  useEffect(() => {
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinAdmin]);

  const changer = async () => {
    if (!ident.trim()) { showToast('Indique un identifiant'); return; }
    if (mdp.length < 6) { showToast('Mot de passe : 6 caractères minimum'); return; }
    if (!window.confirm('Changer les identifiants de Patrice ? Sa session en cours sera fermée.')) return;
    setEnvoi(true);
    try {
      const { data, error } = await supabase.rpc('fournisseur_changer_mdp', {
        p_pin: pinAdmin, p_id: ident.trim(), p_mdp: mdp,
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (data !== true) { showToast('Refusé par la base'); return; }
      setMdp(''); showToast('Identifiants mis à jour');
      charger();
    } finally { setEnvoi(false); }
  };

  const quand = (t) => {
    try {
      return new Date(t).toLocaleString('fr-FR', {
        weekday: 'short', day: '2-digit', month: '2-digit',
        hour: '2-digit', minute: '2-digit',
      });
    } catch (e) { return String(t); }
  };

  const prix = journal.filter((j) => j.quoi === 'prix');
  const ruptures = journal.filter((j) => j.quoi === 'rupture');
  const echecs = journal.filter((j) => j.quoi === 'echec');

  return (
    <>
      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 17 }}>Espace de Patrice</div>
            <div className="vp-sub">
              Son adresse : <b>…/#patrice</b>. Il y voit les commandes du jour et ses
              prix à lui — jamais tes prix de vente, jamais ta marge, jamais les
              téléphones ni les commentaires des clients.
            </div>
          </div>
          <button className="vp-btn ghost sm" onClick={charger}>Actualiser</button>
        </div>

        <div className="vp-grid2" style={{ marginTop: 14 }}>
          <div>
            <div className="vp-h2" style={{ fontSize: 15 }}>{prix.length}</div>
            <div className="vp-sub">prix modifiés (60 jours)</div>
          </div>
          <div>
            <div className="vp-h2" style={{ fontSize: 15 }}>{ruptures.length}</div>
            <div className="vp-sub">ruptures signalées</div>
          </div>
          <div>
            <div className="vp-h2" style={{ fontSize: 15, color: echecs.length ? 'var(--wine)' : undefined }}>
              {echecs.length}
            </div>
            <div className="vp-sub">connexions refusées</div>
          </div>
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Journal</div>
        <div className="vp-sub">Les 60 derniers jours, du plus récent au plus ancien.</div>
        {!charge ? (
          <div className="vp-empty">Chargement…</div>
        ) : journal.length === 0 ? (
          <div className="vp-empty">Rien pour l'instant — Patrice ne s'est pas encore connecté.</div>
        ) : (
          <div className="vp-liste" style={{ marginTop: 12 }}>
            {journal.map((j, i) => (
              <div className="vp-liste-l" key={`j${i}`} style={{ alignItems: 'flex-start' }}>
                <span style={{ minWidth: 0 }}>
                  <b>
                    {j.quoi === 'prix' ? `Prix modifié — ${j.produit_nom || '?'}`
                      : j.quoi === 'rupture' ? `Rupture — ${j.produit_nom || '?'}`
                      : j.quoi === 'connexion' ? 'Connexion'
                      : j.quoi === 'echec' ? 'Connexion refusée'
                      : j.quoi === 'motdepasse' ? 'Identifiants changés'
                      : j.quoi}
                  </b>
                  <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
                    {quand(j.quand)}
                    {j.quoi === 'prix' && (
                      <>
                        {' · '}{eur(Number(j.avant) || 0)} → <b>{eur(Number(j.apres) || 0)}</b>
                        {Number(j.lignes_maj) > 0 && ` · ${j.lignes_maj} ligne(s) de commande mises à jour`}
                      </>
                    )}
                    {j.detail && j.quoi !== 'prix' && ` · ${j.detail}`}
                  </small>
                </span>
                {j.quoi === 'prix' && (
                  <b style={{
                    flex: '0 0 auto',
                    color: Number(j.apres) > Number(j.avant) ? 'var(--wine)' : 'var(--green)',
                  }}>
                    {Number(j.apres) > Number(j.avant) ? '+' : ''}
                    {eur((Number(j.apres) || 0) - (Number(j.avant) || 0))}
                  </b>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="vp-sub" style={{ marginTop: 10 }}>
          Une hausse de son prix réduit ta marge d'autant : ton prix de vente n'est
          jamais modifié par lui. À toi de décider si tu répercutes, dans l'onglet Produits.
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Changer ses identifiants</div>
        <div className="vp-sub">
          Le mot de passe actuel ne peut pas être affiché — seule une empreinte est
          conservée en base. On ne peut que le remplacer.
        </div>
        {infos && (
          <div className="vp-ajout" style={{ marginTop: 10 }}>
            Identifiant en cours : <b>{infos.identifiant}</b>
            <div className="vp-sub" style={{ marginTop: 4 }}>
              Modifié le {new Date(infos.maj).toLocaleDateString('fr-FR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
              })}
              {' · '}{infos.sessions > 0
                ? `${infos.sessions} session(s) ouverte(s)`
                : 'aucune session ouverte'}
              {!infos.actif && ' · compte désactivé'}
            </div>
          </div>
        )}
        <div className="vp-field">
          <label className="vp-label">Identifiant</label>
          <input className="vp-input" value={ident} onChange={(e) => setIdent(e.target.value)}
            placeholder="laupam" autoComplete="off" />
        </div>
        <div className="vp-field">
          <label className="vp-label">Nouveau mot de passe</label>
          <div className="vp-mdp">
            <input className="vp-input" value={mdp} type={mdpVisible ? 'text' : 'password'}
              onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" />
            <BoutonOeil visible={mdpVisible} onClick={() => setMdpVisible(!mdpVisible)} />
          </div>
        </div>
        <button className="vp-btn" style={{ width: '100%', marginTop: 12 }}
          disabled={envoi} onClick={changer}>
          {envoi ? 'Enregistrement…' : 'Remplacer les identifiants'}
        </button>
      </div>
    </>
  );
}

/* ---------- Admin : Produits ---------- */
function AdminProduits({ produits, settings, commandees, reload, showToast, pinAdmin }) {
  /* ---- qui attend quoi ----
     Alimenté par les voisins depuis la fiche d'un produit épuisé.
     C'est la seule donnée de l'app qui te dise ce qui MANQUE. */
  const [attentes, setAttentes] = useState([]);
  const [voirAttentes, setVoirAttentes] = useState(false);
  const chargerAttentes = async () => {
    if (!pinAdmin) return;
    const { data, error } = await supabase.rpc('attentes_admin', { p_pin: pinAdmin });
    if (error) return;                    // migration pas encore passée
    setAttentes(data || []);
  };
  useEffect(() => {
    chargerAttentes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinAdmin]);
  const solder = async (a) => {
    if (!window.confirm(`Marquer comme prévenus les ${a.combien} voisin(s) qui attendent « ${a.produit_nom} » ?`)) return;
    const { data, error } = await supabase.rpc('attentes_soldees', { p_pin: pinAdmin, p_produit: a.produit_id });
    if (error) { showToast(messageErreur(error)); return; }
    showToast(`${Number(data) || 0} attente(s) soldée(s)`);
    chargerAttentes();
  };

  const vide = { nom: '', categorie: 'Viande', mode_vente: 'piece_pesee', prix_patrice: '', prix_william: '', poids_moyen: '', emoji: '🥩', photo_url: '', stock: '', disponible: true, brouillon: false, rupture: false, origine_fr: false, promo: false, prix_barre: '', ordre: produits.length + 1, dlc: '', variante_label: '', variantes: [] };
  const [form, setForm] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [filtreCat, setFiltreCat] = useState('Tous');
  const [recherche, setRecherche] = useState('');
  // id du produit vers lequel revenir après fermeture du formulaire
  const [retour, setRetour] = useState(null);

  const catsPresentes = CATEGORIES.filter((c) => produits.some((p) => catDe(p) === c));

  const [sansPhoto, setSansPhoto] = useState(false);
  const [filtreDlc, setFiltreDlc] = useState(false);
  const [filtreCar, setFiltreCar] = useState(false);

  // ordre exact du carrousel, pour afficher le rang de chaque produit
  const ordreCarrousel = produits.filter((p) => auCarrousel(p, commandees))
    .sort((a, b) => remiseDe(b) - remiseDe(a))
    .slice(0, MAX_CARROUSEL);
  const rangCarrousel = (p) => ordreCarrousel.findIndex((x) => x.id === p.id) + 1;
  const nbCarrousel = ordreCarrousel.length;
  const [voirAttente, setVoirAttente] = useState(false);

  /* ---- affichage par tranches ----
     À plusieurs centaines de produits, dessiner toutes les fiches
     d'un coup fige le téléphone plusieurs secondes. On n'en montre
     donc qu'une partie, avec un bouton pour la suite. Chaque colonne
     a son propre compteur : charger la suite de l'une ne touche pas
     aux autres.
     Ces deux crochets sont déclarés ICI, avant le retour anticipé du
     formulaire plus bas : React exige que les crochets soient
     toujours appelés dans le même ordre, à chaque rendu. */
  const PAS_LISTE = 50;
  const [limites, setLimites] = useState({});
  // une recherche ou un filtre rebat les cartes : on repart du début
  useEffect(() => { setLimites({}); },
    [recherche, filtreCat, sansPhoto, filtreDlc, filtreCar, voirAttente]);
  // promos qui n'y entrent pas faute de photo
  const promosSansPhoto = produits.filter(
    (p) => p.promo && p.disponible && !p.rupture && !dlcDepassee(p) && !p.photo_url);
  const nbSansPhoto = produits.filter((p) => !p.photo_url).length;
  const nbDlc = produits.filter((p) => p.disponible && dlcDepassee(p)).length;

  const q = normaliser(recherche.trim());
  const produitsAffiches = produits.filter((p) => {
    if (sansPhoto && p.photo_url) return false;
    if (filtreDlc && !dlcDepassee(p)) return false;
    if (filtreCar && rangCarrousel(p) === 0) return false;
    if (filtreCat !== 'Tous' && catDe(p) !== filtreCat) return false;
    if (!q) return true;
    if (normaliser(p.nom).includes(q) || normaliser(p.categorie).includes(q)) return true;
    return variantesDe(p).some((v) => normaliser(v.nom).includes(q));
  });

  // Replace la carte du produit modifié sous les yeux, une fois la liste
  // réaffichée. La liste revient de Supabase en asynchrone, d'où les essais
  // répétés jusqu'à ce que la carte existe dans le DOM.
  useEffect(() => {
    if (form || !retour) return;
    let essais = 0;
    const t = setInterval(() => {
      const el = document.getElementById(`prod-${retour}`);
      if (el) {
        clearInterval(t);
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el.classList.add('vp-flash');
        setTimeout(() => el.classList.remove('vp-flash'), 1600);
        setRetour(null);
      } else if (++essais > 30) {
        clearInterval(t);
        setRetour(null);
      }
    }, 50);
    return () => clearInterval(t);
  }, [form, retour]);

  const ouvrirNouveau = () => {
    setRetour(null);
    setForm({ ...vide, ordre: produits.length + 1 });
    window.scrollTo({ top: 0 });
  };
  const ouvrirEdit = (p) => {
    setRetour(p.id);
    setForm({
      ...p,
      prix_patrice: String(p.prix_patrice ?? ''),
      prix_william: String(p.prix_william ?? ''),
      poids_moyen: p.poids_moyen != null ? String(p.poids_moyen) : '',
      stock: p.stock != null ? String(p.stock) : '',
      photo_url: p.photo_url || '',
      dlc: p.dlc || '',
      rupture: !!p.rupture,
      origine_fr: !!p.origine_fr,
      promo: !!p.promo,
      prix_barre: p.prix_barre != null ? String(p.prix_barre) : '',
      variante_label: p.variante_label || '',
      variantes: variantesDe(p).map((v) => ({
        id: v.id, nom: v.nom || '',
        prix_patrice: v.prix_patrice != null ? String(v.prix_patrice) : '',
        prix_william: v.prix_william != null ? String(v.prix_william) : '',
        poids_moyen: v.poids_moyen != null ? String(v.poids_moyen) : '',
      })),
    });
    window.scrollTo({ top: 0 });
  };

  /* --- édition des variantes --- */
  const nouvelId = () => `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const ajouterVariante = () => setForm((f) => ({
    ...f,
    variante_label: f.variante_label || 'Option',
    variantes: [...(f.variantes || []), { id: nouvelId(), nom: '', prix_patrice: '', prix_william: '', poids_moyen: '' }],
  }));
  const majVariante = (id, champ, val) => setForm((f) => ({
    ...f,
    variantes: f.variantes.map((v) => (v.id === id ? { ...v, [champ]: val } : v)),
  }));
  const retirerVariante = (id) => setForm((f) => ({
    ...f, variantes: f.variantes.filter((v) => v.id !== id),
  }));
  const deplacerVariante = (id, sens) => setForm((f) => {
    const arr = [...f.variantes];
    const i = arr.findIndex((v) => v.id === id);
    const j = i + sens;
    if (i < 0 || j < 0 || j >= arr.length) return f;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return { ...f, variantes: arr };
  });

  const choisirPhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      // On réduit AVANT l'envoi : la photo part en ~70 Ko au lieu de 3 Mo.
      const reduit = await reduireImage(file);
      const estJpeg = reduit !== file || /jpe?g$/i.test(file.name);
      const ext = estJpeg ? 'jpg' : (file.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage.from('viande-photos')
        .upload(path, reduit, { upsert: true, contentType: reduit.type || 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      const { data } = supabase.storage.from('viande-photos').getPublicUrl(path);
      setForm((f) => ({ ...f, photo_url: data.publicUrl }));
      showToast(reduit.size < file.size
        ? `Photo ajoutée · ${poidsLisible(file.size)} → ${poidsLisible(reduit.size)}`
        : 'Photo ajoutée');
    } catch (err) {
      showToast("Échec de l'envoi de la photo");
    } finally { setUploading(false); }
  };

  const appliquerMarge = () => {
    const base = nombre(form.prix_patrice);
    if (isNaN(base)) return;
    const w = cts(base * (1 + Number(settings.marge_defaut) / 100));
    setForm((f) => ({ ...f, prix_william: String(w) }));
  };

  // doublons : même nom, ou un nom contenu dans l'autre (≥ 4 caractères)
  const doublons = (() => {
    if (!form) return [];
    const n = normaliser(form.nom.trim());
    if (n.length < 4) return [];
    return produits.filter((p) => {
      if (form.id && p.id === form.id) return false;
      const a = normaliser(p.nom);
      return a === n || a.includes(n) || n.includes(a);
    });
  })();
  const doublonExact = doublons.some((p) => normaliser(p.nom) === normaliser(form ? form.nom.trim() : ''));

  const enregistrer = async () => {
    if (!form.nom.trim()) { showToast('Nom requis'); return; }
    if (form.prix_patrice !== '' && isNaN(nombre(form.prix_patrice))) { showToast('Prix Patrice illisible'); return; }
    if (form.prix_william !== '' && isNaN(nombre(form.prix_william))) { showToast('Ton prix est illisible'); return; }
    if (doublonExact && !window.confirm(
      `« ${form.nom.trim()} » existe déjà au catalogue.\n\nCréer quand même un second produit portant ce nom ?`
    )) return;
    const vars = (form.variantes || [])
      .filter((v) => v.nom.trim())
      .map((v) => ({
        id: v.id,
        nom: v.nom.trim(),
        prix_patrice: v.prix_patrice === '' ? null : cts(nombre(v.prix_patrice) || 0),
        prix_william: v.prix_william === '' ? null : cts(nombre(v.prix_william) || 0),
        poids_moyen: v.poids_moyen === '' ? null : (nombre(v.poids_moyen) || 0),
      }));
    if ((form.variantes || []).some((v) => !v.nom.trim())) {
      showToast('Une option sans nom sera ignorée');
    }
    const payload = {
      nom: form.nom.trim(), categorie: form.categorie, mode_vente: form.mode_vente,
      prix_patrice: cts(nombre(form.prix_patrice) || 0), prix_william: cts(nombre(form.prix_william) || 0),
      poids_moyen: form.mode_vente === 'piece_pesee' ? (nombre(form.poids_moyen) || null) : null,
      emoji: form.emoji, photo_url: form.photo_url || null, disponible: form.disponible,
      stock: String(form.stock).trim() === '' ? null : cts(nombre(form.stock)),
      brouillon: !!form.brouillon, ordre: Number(form.ordre) || 0,
      dlc: form.dlc || null,
      rupture: !!form.rupture,
      origine_fr: !!form.origine_fr,
      promo: !!form.promo,
      prix_barre: form.prix_barre === '' ? null : cts(nombre(form.prix_barre) || 0),
      variante_label: vars.length ? (form.variante_label.trim() || 'Option') : null,
      variantes: vars,
    };
    // prix d'avant, pour savoir s'il faut proposer la répercussion
    const avant = form.id ? produits.find((x) => x.id === form.id) : null;

    const { error } = form.id
      ? await supabase.from('viande_produits').update(payload).eq('id', form.id)
      : await supabase.from('viande_produits').insert(payload);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }

    setForm(null); reload(); showToast('Produit enregistré');

    if (avant) await proposerRepercussion(avant, { ...payload, id: form.id });
  };

  /* ---- répercuter un prix corrigé sur les commandes en cours ----
     Les lignes de commande figent le prix au moment de l'achat, et
     c'est voulu : personne ne doit voir son total changer après coup.
     Mais quand c'est TOI qui t'es trompé, il faut pouvoir corriger
     partout. D'où une proposition explicite, chiffrée, limitée à la
     journée de vente en cours — les journées passées sont closes. */
  const prixPourLigne = (prod, ligne, champ) => {
    const vs = variantesDe(prod);
    const v = ligne.variante_id
      ? vs.find((x) => String(x.id) === String(ligne.variante_id))
      : null;
    return prixVariante(prod, v || null, champ);
  };

  const proposerRepercussion = async (avant, apres) => {
    const memePrix = cts(Number(avant.prix_william) || 0) === cts(Number(apres.prix_william) || 0)
      && cts(Number(avant.prix_patrice) || 0) === cts(Number(apres.prix_patrice) || 0)
      && JSON.stringify(variantesDe(avant)) === JSON.stringify(variantesDe(apres));
    if (memePrix) return;

    const jour = settings.date_vente;
    const { data: lignes } = await supabase
      .from('viande_commande_lignes')
      .select('id, commande_id, quantite, poids_reel, variante_id, prix_william, rupture, mode_vente, poids_moyen, viande_commandes!inner(date_vente, nom_client)')
      .eq('produit_id', apres.id)
      .eq('viande_commandes.date_vente', jour);

    const touchees = (lignes || []).filter((l) => !l.rupture);
    if (touchees.length === 0) return;

    const clients = [...new Set(touchees.map((l) => l.viande_commandes.nom_client))];
    const ancien = cts(Number(avant.prix_william) || 0);
    const nouveau = cts(Number(apres.prix_william) || 0);
    if (!window.confirm(
      `Ce produit est déjà dans ${touchees.length} commande(s) du ${fmtDateCourt(jour)} :\n`
      + `${clients.slice(0, 6).join(', ')}${clients.length > 6 ? '…' : ''}\n\n`
      + `Leur ligne est figée à ${eur(ancien)}. Veux-tu y appliquer le nouveau prix de ${eur(nouveau)} ?\n\n`
      + `OUI  : les commandes et les factures sont recalculées.\n`
      + `NON  : seules les prochaines commandes utiliseront le nouveau prix.`
    )) { showToast('Nouveau prix gardé pour les prochaines commandes'); return; }

    const aRecalculer = new Set();
    for (const l of touchees) {
      const pw = cts(prixPourLigne(apres, l, 'prix_william') || 0);
      const pp = cts(prixPourLigne(apres, l, 'prix_patrice') || 0);
      const q = Number(l.quantite) || 0;
      const est = cts(sousTotal(l.mode_vente, q, pw, l.poids_moyen));
      const maj = { prix_william: pw, prix_patrice: pp, sous_total_estime: est };
      // ligne déjà pesée : son montant définitif suit le nouveau prix
      if (l.poids_reel != null) maj.sous_total_final = cts(Number(l.poids_reel) * pw);
      else if (l.mode_vente === 'piece_fixe') maj.sous_total_final = null;
      const { error: e2 } = await supabase.from('viande_commande_lignes').update(maj).eq('id', l.id);
      if (e2) { showToast(messageErreur(e2)); return; }
      aRecalculer.add(l.commande_id);
    }
    for (const id of aRecalculer) {
      try { await recalculerTotauxCommande(id); } catch (e) { /* total refait au prochain passage */ }
    }
    reload();
    showToast(`${touchees.length} ligne(s) mise(s) à jour dans ${aRecalculer.size} commande(s)`);
  };
  const supprimer = async (p) => {
    if (!window.confirm(`Supprimer « ${p.nom} » ?`)) return;
    await supabase.from('viande_produits').delete().eq('id', p.id);
    setRetour(null); setForm(null); reload(); showToast('Produit supprimé');
  };
  // modification express de la DLC depuis la liste, sans ouvrir le produit
  const majCategorie = async (p, val) => {
    const { error } = await supabase.from('viande_produits').update({ categorie: val }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setRetour(p.id);
    reload();
  };
  const majDlc = async (p, val) => {
    const { error } = await supabase.from('viande_produits').update({ dlc: val || null }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload();
  };
  const togglePromo = async (p) => {
    const { error } = await supabase.from('viande_produits').update({ promo: !p.promo }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setRetour(p.id);
    reload();
  };
  const toggleFr = async (p) => {
    const { error } = await supabase.from('viande_produits').update({ origine_fr: !p.origine_fr }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setRetour(p.id);
    reload();
  };
  const toggleRupture = async (p) => {
    const { error } = await supabase.from('viande_produits').update({ rupture: !p.rupture }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setRetour(p.id);
    reload();
    /* La rupture est levée : ceux qui avaient cliqué « Préviens-moi »
       sont enfin prévenus. C'est le chaînon qui manquait depuis que
       cette liste d'attente existe. */
    if (p.rupture && pinAdmin) {
      envoyerPush(pinAdmin, {
        genre: 'retour', produit_id: p.id, produit_nom: p.nom,
      }).then((r) => {
        if (r.ok && r.ok.envoyes > 0) {
          showToast(`Rupture levée — ${r.ok.envoyes} personne(s) prévenue(s)`);
        }
      }, () => {});
    }
    showToast(!p.rupture ? 'Marqué en rupture' : 'Rupture levée');
  };
  const toggleDispo = async (p) => {
    await supabase.from('viande_produits').update({ disponible: !p.disponible }).eq('id', p.id);
    setRetour(p.id); // la carte change de colonne : on la suit
    reload();
  };

  const marge = (() => {
    const pa = nombre(form?.prix_patrice), wi = nombre(form?.prix_william);
    if (isNaN(pa) || isNaN(wi) || pa <= 0) return null;
    return { eur: wi - pa, pct: Math.round((wi / pa - 1) * 100) };
  })();

  if (form) {
    const m = MODES[form.mode_vente];
    return (
      <div className="vp-section">
        <div className="vp-h2" style={{ marginBottom: 12 }}>{form.id ? 'Modifier' : 'Nouveau produit'}</div>

        <div className="vp-srow" style={{ marginBottom: 5 }}>
          <label className="vp-label" style={{ margin: 0 }}>Nom</label>
          <button className="vp-approx" onClick={async () => { (await copier('≈')) && showToast('≈ copié'); }}
            title="Copier le signe ≈">≈ copier</button>
        </div>
        <input className="vp-input" value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} placeholder="Ex : Côte de bœuf" />

        {doublons.length > 0 && (
          <div className="vp-doublon">
            <b>{doublonExact ? '⚠️ Ce produit existe déjà' : '⚠️ Produit ressemblant déjà au catalogue'}</b>
            {doublons.slice(0, 4).map((p) => (
              <div className="vp-doublon-l" key={p.id}>
                <span>{p.emoji} {p.nom} <span className="vp-pill">{eur(p.prix_william)}</span></span>
                <button className="vp-btn ghost sm" onClick={() => ouvrirEdit(p)}>Ouvrir celui-ci</button>
              </div>
            ))}
          </div>
        )}

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Catégorie</label>
            <select className="vp-input" value={form.categorie} onChange={(e) => setForm({ ...form, categorie: e.target.value })}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{libelleCat(c)}</option>)}
            </select>
          </div>
          <div>
            <label className="vp-label">Mode de vente</label>
            <select className="vp-input" value={form.mode_vente} onChange={(e) => setForm({ ...form, mode_vente: e.target.value })}>
              <option value="piece_fixe">À la pièce — prix fixe</option>
              <option value="kg">Au kilo — poids souhaité</option>
              <option value="piece_pesee">À la pièce — pesé au kilo</option>
            </select>
          </div>
        </div>
        <div className="vp-sub" style={{ marginTop: 6 }}>
          {form.mode_vente === 'piece_fixe' && 'Le client choisit un nombre de pièces, prix fixe. Aucun poids à saisir.'}
          {form.mode_vente === 'kg' && 'Le client indique un poids souhaité (kg). Prix au kilo, ajusté au poids réel le lendemain.'}
          {form.mode_vente === 'piece_pesee' && 'Le client choisit un nombre de pièces. Prix au kilo, calculé au poids réel le lendemain.'}
        </div>

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Prix Patrice ({m.prixUnite})</label>
            <input className="vp-input" value={form.prix_patrice} inputMode="decimal"
              onChange={(e) => setForm({ ...form, prix_patrice: e.target.value })} placeholder="0.00" />
          </div>
          <div>
            <label className="vp-label">Ton prix ({m.prixUnite})</label>
            <input className="vp-input" value={form.prix_william} inputMode="decimal"
              onChange={(e) => setForm({ ...form, prix_william: e.target.value })} placeholder="0.00" />
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="vp-label">Prix barré (facultatif)</label>
          <input className="vp-input" value={form.prix_barre} inputMode="decimal"
            onChange={(e) => setForm({ ...form, prix_barre: e.target.value })} placeholder="Ex : 19.99" />
          <div className="vp-sub" style={{ marginTop: 4 }}>
            Ancien prix, affiché barré à côté du prix actuel. Laisse vide pour ne rien afficher.
          </div>
        </div>

        <div className="vp-srow" style={{ marginTop: 8 }}>
          <button className="vp-btn ghost sm" onClick={appliquerMarge}>+{settings.marge_defaut}% sur le prix Patrice</button>
          {marge && <span className="vp-marge">marge {eur(marge.eur)} ({marge.pct}%)</span>}
        </div>

        {form.mode_vente === 'piece_pesee' && (
          <div style={{ marginTop: 12 }}>
            <div className="vp-srow" style={{ marginBottom: 5 }}>
              <label className="vp-label" style={{ margin: 0 }}>Poids moyen par pièce (kg) — pour l'estimation</label>
              <button className="vp-approx" onClick={async () => { (await copier('≈')) && showToast('≈ copié'); }}
                title="Copier le signe ≈">≈ copier</button>
            </div>
            <input className="vp-input" value={form.poids_moyen} inputMode="decimal"
              onChange={(e) => setForm({ ...form, poids_moyen: e.target.value })} placeholder="Ex : 1.4" />
          </div>
        )}

        <div style={{ marginTop: 12 }}>
          <label className="vp-label">DLC (facultatif)</label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input className="vp-input" type="date" value={form.dlc || ''}
              onChange={(e) => setForm({ ...form, dlc: e.target.value })} />
            {form.dlc && (
              <button className="vp-btn ghost sm" onClick={() => setForm({ ...form, dlc: '' })}>Effacer</button>
            )}
          </div>
          {form.dlc && infoDlc(form.dlc) && (
            <div style={{ marginTop: 6 }}>
              <span className={`vp-dlc ${infoDlc(form.dlc).classe}`}>{infoDlc(form.dlc).texte}</span>
            </div>
          )}
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="vp-label">Photo (facultatif — sinon l'emoji est utilisé)</label>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            {form.photo_url
              ? <img src={form.photo_url} alt="" loading="lazy" decoding="async" style={{ width: 64, height: 64, borderRadius: 12, objectFit: 'cover', border: '1px solid var(--line)' }} />
              : <div style={{ width: 64, height: 64, borderRadius: 12, background: 'var(--paper)', border: '1px solid var(--line)', display: 'grid', placeItems: 'center', fontSize: 28 }}>{form.emoji}</div>}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label className="vp-btn ghost sm" style={{ display: 'inline-block', cursor: 'pointer', textAlign: 'center' }}>
                {uploading ? 'Envoi…' : (form.photo_url ? 'Changer la photo' : 'Ajouter une photo')}
                <input type="file" accept="image/*" onChange={choisirPhoto} disabled={uploading} style={{ display: 'none' }} />
              </label>
              {form.photo_url && (
                <button className="vp-trash" onClick={() => setForm({ ...form, photo_url: '' })}>Retirer la photo</button>
              )}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 12 }}>
          <label className="vp-label">
            Icône {form.photo_url && <span style={{ fontWeight: 400 }}>(utilisée seulement si pas de photo)</span>}
          </label>

          <div className="vp-emoji-bar">
            <span className="vp-emoji-cur">{form.emoji || '🥩'}</span>
            <input
              className="vp-input"
              value={TOUS_EMOJIS.includes(form.emoji) ? '' : (form.emoji || '')}
              onChange={(e) => {
                const c = Array.from(e.target.value.trim())[0] || '';
                setForm({ ...form, emoji: c });
              }}
              placeholder="Ou colle un emoji ici"
              maxLength={8}
            />
          </div>

          <div className="vp-emoji-box">
            {EMOJIS.map((g) => (
              <div key={g.groupe}>
                <div className="vp-emoji-grp">{g.groupe}</div>
                <div className="vp-emoji-grid">
                  {Array.from(new Set(g.liste)).map((e) => (
                    <button
                      key={g.groupe + e}
                      className={`vp-emoji-btn ${form.emoji === e ? 'on' : ''}`}
                      onClick={() => setForm({ ...form, emoji: e })}
                      aria-label={e}
                    >{e}</button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>


        <div className="vp-varbox">
          <div className="vp-srow">
            <div>
              <div style={{ fontWeight: 800, fontSize: 15 }}>Options</div>
              <div className="vp-sub">Parfums, contenances… Laisse vide si le produit n'en a pas.</div>
            </div>
            <button className="vp-btn ghost sm" onClick={ajouterVariante}>+ Option</button>
          </div>

          {(form.variantes || []).length > 0 && (
            <>
              <div style={{ marginTop: 12 }}>
                <label className="vp-label">Intitulé du choix (vu par le client)</label>
                <input className="vp-input" value={form.variante_label}
                  onChange={(e) => setForm({ ...form, variante_label: e.target.value })}
                  placeholder="Ex : Parfum, Contenance" />
              </div>

              <div className="vp-sub" style={{ marginTop: 12 }}>
                Prix laissé vide = le prix du produit ci-dessus s'applique.
              </div>

              {form.variantes.map((v, i) => (
                <div className="vp-var" key={v.id}>
                  <div className="vp-srow" style={{ alignItems: 'flex-start' }}>
                    <input className="vp-input" value={v.nom}
                      onChange={(e) => majVariante(v.id, 'nom', e.target.value)}
                      placeholder={`Option ${i + 1} — ex : Herbes, 5 L`} />
                    <div className="vp-var-tools">
                      <button className="vp-var-btn" onClick={() => deplacerVariante(v.id, -1)} disabled={i === 0} aria-label="Monter">↑</button>
                      <button className="vp-var-btn" onClick={() => deplacerVariante(v.id, 1)} disabled={i === form.variantes.length - 1} aria-label="Descendre">↓</button>
                      <button className="vp-var-btn del" onClick={() => retirerVariante(v.id)} aria-label="Retirer">×</button>
                    </div>
                  </div>
                  <div className="vp-grid2" style={{ marginTop: 8 }}>
                    <div>
                      <label className="vp-label">Prix Patrice</label>
                      <input className="vp-input" value={v.prix_patrice} inputMode="decimal"
                        onChange={(e) => majVariante(v.id, 'prix_patrice', e.target.value)}
                        placeholder={form.prix_patrice || 'hérité'} />
                    </div>
                    <div>
                      <label className="vp-label">Ton prix</label>
                      <input className="vp-input" value={v.prix_william} inputMode="decimal"
                        onChange={(e) => majVariante(v.id, 'prix_william', e.target.value)}
                        placeholder={form.prix_william || 'hérité'} />
                    </div>
                  </div>
                  {form.mode_vente === 'piece_pesee' && (
                    <div style={{ marginTop: 8 }}>
                      <label className="vp-label">Poids moyen (kg)</label>
                      <input className="vp-input" value={v.poids_moyen} inputMode="decimal"
                        onChange={(e) => majVariante(v.id, 'poids_moyen', e.target.value)}
                        placeholder={form.poids_moyen || 'hérité'} />
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </div>

        <div className="vp-field" style={{ marginTop: 14 }}>
          <label className="vp-label">Quantité disponible (facultatif)</label>
          <input className="vp-input" inputMode="decimal" value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
            placeholder="Laisse vide = illimité" />
          <div className="vp-sub" style={{ marginTop: 4 }}>
            {String(form.stock).trim() === ''
              ? 'Aucune limite : le produit reste commandable tant que tu ne le désactives pas.'
              : `Pour UNE journée de vente. Au-delà de ${num(nombre(form.stock))}, le produit passe en « épuisé » tout seul, et redevient disponible à la vente suivante.`}
          </div>
          {form.id && String(form.stock).trim() !== '' && (() => {
            /* Le nombre saisi ci-dessus est la CAPACITÉ d'une journée ; il ne
               bouge jamais. Ce qui reste se recalcule à chaque commande, d'où
               ce rappel — sans lui on croit que le stock ne descend pas. */
            const pris = Number((commandees || {})[String(form.id)]) || 0;
            const reste = Math.max(0, cts(nombre(form.stock) - pris));
            return (
              <div className="vp-rupt-note" style={{ marginTop: 8 }}>
                Aujourd'hui : <b>{num(pris)}</b> commandé{pris > 1 ? 's' : ''},
                il reste <b>{num(reste)}</b> sur {num(nombre(form.stock))}.
                {reste === 0 && <> Le produit est déjà affiché « épuisé ».</>}
                <div className="vp-sub" style={{ marginTop: 4 }}>
                  Le nombre saisi ci-dessus est la quantité disponible <b>par journée
                  de vente</b> : il ne descend pas, il repart de {num(nombre(form.stock))}
                  {' '}à chaque nouvelle journée.
                </div>
              </div>
            );
          })()}
        </div>

        <div className="vp-srow" style={{ marginTop: 14 }}>
          <span className="vp-label" style={{ margin: 0 }}>Disponible</span>
          <div className={`vp-toggle ${form.disponible ? 'on' : ''}`} onClick={() => setForm({ ...form, disponible: !form.disponible })} />
        </div>

        <div className="vp-srow" style={{ marginTop: 10 }}>
          <div>
            <span className="vp-label" style={{ margin: 0 }}>En attente de préparation</span>
            <div className="vp-sub">
              {form.brouillon
                ? 'Invisible sur la boutique, quel que soit l\'état ci-dessus.'
                : 'Le produit suit l\'état « Disponible ».'}
            </div>
          </div>
          <div className={`vp-toggle ${form.brouillon ? 'on' : ''}`}
            onClick={() => setForm({ ...form, brouillon: !form.brouillon })} />
        </div>

        <label className={`vp-promo-case ${form.promo ? 'on' : ''}`}>
          <input type="checkbox" checked={!!form.promo}
            onChange={(e) => setForm({ ...form, promo: e.target.checked })} />
          <span>
            <b>⚡ Mettre en avant dans PROMOS</b>
            <small>Le produit apparaît dans l'onglet PROMOS de la boutique, avec un badge sur sa fiche.</small>
          </span>
        </label>

        <label className={`vp-fr-case ${form.origine_fr ? 'on' : ''}`}>
          <input type="checkbox" checked={!!form.origine_fr}
            onChange={(e) => setForm({ ...form, origine_fr: e.target.checked })} />
          <span>
            <b><DrapeauFR taille={14} /> Produit français</b>
            <small>Affiche un petit drapeau devant le nom, dans la boutique et au panier.</small>
          </span>
        </label>

        <label className={`vp-rupt-case ${form.rupture ? 'on' : ''}`}>
          <input type="checkbox" checked={!!form.rupture}
            onChange={(e) => setForm({ ...form, rupture: e.target.checked })} />
          <span>
            <b>Produit en rupture</b>
            <small>Retiré de la boutique et signalé en rouge sur les récaps, pour penser à prévenir les clients.</small>
          </span>
        </label>

        <div className="vp-grid2" style={{ marginTop: 18 }}>
          <button className="vp-btn ghost" onClick={() => setForm(null)}>Annuler</button>
          <button className="vp-btn" onClick={enregistrer}>Enregistrer</button>
        </div>
      </div>
    );
  }

  const carte = (p) => {
    const m = MODES[p.mode_vente];
    const mg = p.prix_patrice > 0 ? Math.round((p.prix_william / p.prix_patrice - 1) * 100) : 0;
    const nbVars = variantesDe(p).length;
    const dlc = infoDlc(p.dlc);
    return (
      <div className="vp-cmd" id={`prod-${p.id}`} key={p.id}>
        <div className="vp-srow">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', minWidth: 0 }}>
            {p.photo_url
              ? <img src={p.photo_url} alt="" loading="lazy" decoding="async" style={{ width: 36, height: 36, borderRadius: 9, objectFit: 'cover', flex: '0 0 auto' }} />
              : <span className="vp-tuile vp-tuile-sm" style={{
                  background: `linear-gradient(135deg, ${teintesDe(p)[0]} 0%, ${teintesDe(p)[1]} 100%)`,
                }}>
                  <span className="vp-tuile-e">{p.emoji}</span>
                </span>}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>
                {p.origine_fr && <DrapeauFR />}
                {p.nom}
                {nbVars > 0 && <span className="vp-pill" style={{ marginLeft: 6 }}>
                  {nbVars} {(p.variante_label || 'option').toLowerCase()}{nbVars > 1 ? 's' : ''}
                </span>}
              </div>
              <div className="vp-sub">
                {m.label} · Patrice {eur(p.prix_patrice)} → toi {eur(p.prix_william)}{m.suffixe}
                {p.prix_patrice > 0 && <span className="vp-marge"> · +{mg}%</span>}
              </div>
              {(dlc || p.rupture || p.promo || dlcDepassee(p) || rangCarrousel(p) > 0
                || (p.stock != null && p.stock !== '')) && (
                <div style={{ marginTop: 5, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {p.promo && <span className="vp-badge-promo"><span className="vp-eclair">⚡</span>PROMO</span>}
                  {p.stock != null && p.stock !== '' && (() => {
                    const r = stockRestant(p, commandees);
                    const pris = Math.max(0, cts(Number(p.stock) - (r === null ? Number(p.stock) : r)));
                    return (
                      <span className={r === 0 ? 'vp-badge-epuise' : 'vp-badge-dbl'}>
                        {r === 0
                          ? `ÉPUISÉ · ${num(p.stock)} VENDUS`
                          : `RESTE ${num(r)} / ${num(p.stock)}${pris > 0 ? ` · ${num(pris)} PRIS` : ''}`}
                      </span>
                    );
                  })()}
                  {rangCarrousel(p) > 0 && (
                    <span className="vp-badge-car">CARROUSEL N°{rangCarrousel(p)}</span>
                  )}
                  {p.promo && p.disponible && !p.rupture && !dlcDepassee(p) && !p.photo_url && (
                    <span className="vp-badge-hors">PAS AU CARROUSEL · SANS PHOTO</span>
                  )}
                  {p.rupture && <span className="vp-rupt-pill">EN RUPTURE</span>}
                  {dlcDepassee(p) && <span className="vp-rupt-pill">RETIRÉ · DLC</span>}
                  {dlc && <span className={`vp-dlc ${dlc.classe}`}>{dlc.texte}</span>}
                </div>
              )}
            </div>
          </div>
          <div className={`vp-toggle ${p.disponible ? 'on' : ''}`} onClick={() => toggleDispo(p)} />
        </div>
        <div className="vp-dlc-edit">
          <label htmlFor={`cat-${p.id}`}>Catégorie</label>
          <select id={`cat-${p.id}`} className="vp-quick-select"
            value={catDe(p)} onChange={(e) => majCategorie(p, e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{iconeCat(c)} {libelleCat(c)}</option>
            ))}
          </select>
        </div>

        <div className="vp-dlc-edit">
          <label htmlFor={`dlc-${p.id}`}>DLC</label>
          <input id={`dlc-${p.id}`} className="vp-dlc-input" type="date"
            value={p.dlc || ''} onChange={(e) => majDlc(p, e.target.value)} />
          {p.dlc && <button className="vp-dlc-x" onClick={() => majDlc(p, '')} aria-label="Effacer la DLC">×</button>}
          <button className={`vp-promo-btn ${p.promo ? 'on' : ''}`} onClick={() => togglePromo(p)}
            title={p.promo ? 'Retirer des promos' : 'Mettre en promo'}>⚡</button>
          <button className={`vp-fr-btn ${p.origine_fr ? 'on' : ''}`} onClick={() => toggleFr(p)}
            title={p.origine_fr ? 'Retirer l\'origine française' : 'Marquer comme produit français'}>
            <DrapeauFR taille={13} />
          </button>
          <button className={`vp-rupt-btn ${p.rupture ? 'on' : ''}`} onClick={() => toggleRupture(p)}>
            {p.rupture ? 'En rupture' : 'Rupture'}
          </button>
        </div>
        <div className="vp-grid2" style={{ marginTop: 10 }}>
          <button className="vp-btn ghost sm" onClick={() => ouvrirEdit(p)}>Modifier</button>
          <button className="vp-btn ghost sm" onClick={() => supprimer(p)}>Supprimer</button>
        </div>
      </div>
    );
  };

  if (filtreDlc) {
    produitsAffiches.sort((a, b) => String(a.dlc || '').localeCompare(String(b.dlc || '')));
  }
  if (filtreCar) {
    // même ordre que sur la boutique
    produitsAffiches.sort((a, b) => rangCarrousel(a) - rangCarrousel(b));
  }

  // « voirAttente » masque les deux autres colonnes pour se concentrer
  // sur ce qu'il reste à préparer
  /* ---- affichage par tranches ----
     À plusieurs centaines de produits, dessiner toutes les fiches
     d'un coup fige le téléphone plusieurs secondes. On n'en montre
     donc qu'une partie, avec un bouton pour la suite. Chaque colonne
     a son propre compteur : charger la suite de l'une ne touche pas
     aux autres. */
  // bouton de suite, affiché seulement s'il reste quelque chose
  const boutonSuite = (cle, total) => {
    const reste = total - limiteDe(cle);
    if (reste <= 0) return null;
    return (
      <button className="vp-btn ghost" style={{ width: '100%', marginTop: 4 }}
        onClick={() => voirPlus(cle)}>
        Voir les {Math.min(reste, PAS_LISTE)} produits suivants
        <span style={{ opacity: 0.6 }}> · {reste} restant{reste > 1 ? 's' : ''}</span>
      </button>
    );
  };

  const limiteDe = (cle) => limites[cle] || PAS_LISTE;
  const voirPlus = (cle) =>
    setLimites((l) => ({ ...l, [cle]: limiteDe(cle) + PAS_LISTE }));

  const enAttente = produitsAffiches.filter((p) => p.brouillon);
  const actifs = voirAttente ? [] : produitsAffiches.filter((p) => !p.brouillon && p.disponible);
  const inactifs = voirAttente ? [] : produitsAffiches.filter((p) => !p.brouillon && !p.disponible);
  const nbAttente = produits.filter((p) => p.brouillon).length;

  // Ce qui manque encore pour qu'un produit soit présentable
  const manqueProduit = (p) => [
    !(Number(p.prix_william) > 0) && 'ton prix',
    !p.photo_url && 'une photo',
    p.mode_vente === 'piece_pesee' && !(Number(p.poids_moyen) > 0) && 'le poids moyen',
  ].filter(Boolean);

  const publier = async (p) => {
    const m = manqueProduit(p);
    if (m.length && !window.confirm(
      `Publier « ${p.nom} » ?\n\nIl manque encore : ${m.join(', ')}.\n`
      + 'Sans ton prix, il s\'affichera à 0 € dans la boutique.'
    )) return;
    const { error } = await supabase.from('viande_produits')
      .update({ brouillon: false, disponible: true }).eq('id', p.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload(); showToast(`« ${p.nom} » est en vente`);
  };

  const publierTout = async () => {
    const prets = produits.filter((p) => p.brouillon && manqueProduit(p).length === 0);
    if (!prets.length) { showToast('Aucun produit prêt à publier'); return; }
    if (!window.confirm(`Mettre en vente ${prets.length} produit(s) prêt(s) ?`)) return;
    const { error } = await supabase.from('viande_produits')
      .update({ brouillon: false, disponible: true })
      .in('id', prets.map((p) => p.id));
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload(); showToast(`${prets.length} produit(s) en vente`);
  };


  return (
    <>
      <div className="vp-section vp-srow">
        <div>
          <div className="vp-h2">Produits</div>
          <div className="vp-sub">
            {q || filtreCat !== 'Tous'
              ? `${produitsAffiches.length} résultat${produitsAffiches.length > 1 ? 's' : ''} sur ${produits.length}`
              : `${produits.length} au catalogue · ${produits.filter((p) => p.disponible).length} en vente`}
          </div>
        </div>
        <button className="vp-btn" onClick={ouvrirNouveau}>+ Ajouter</button>
      </div>

      {attentes.length > 0 && (
        <div className="vp-section">
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                {attentes.reduce((n, a) => n + Number(a.combien || 0), 0)} personne(s) attendent un produit
              </div>
              <div className="vp-sub">
                Signalé par les voisins depuis la fiche d'un produit épuisé.
                C'est la seule chose qui te dise ce qui <b>manque</b>.
              </div>
            </div>
            <button className="vp-btn ghost sm" onClick={() => setVoirAttentes((o) => !o)}>
              {voirAttentes ? 'Masquer' : 'Voir'}
            </button>
          </div>

          {voirAttentes && (
            <div className="vp-liste" style={{ marginTop: 12 }}>
              {attentes.map((a) => (
                <div className="vp-liste-l" key={a.produit_id} style={{ alignItems: 'flex-start' }}>
                  <span style={{ minWidth: 0 }}>
                    <b>{a.produit_nom}</b>
                    <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12, marginTop: 2 }}>
                      {a.qui} · depuis le {fmtDateCourt(String(a.depuis).slice(0, 10))}
                    </small>
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' }}>
                    <b>{a.combien}</b>
                    <button className="vp-btn ghost sm" onClick={() => solder(a)}>Prévenus</button>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="vp-search">
        <span className="vp-search-ico">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
          </svg>
        </span>
        <input
          className="vp-input"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher un produit…"
          type="search"
          autoComplete="off"
        />
        {recherche && (
          <button className="vp-search-clear" onClick={() => setRecherche('')} aria-label="Effacer la recherche">×</button>
        )}
      </div>

      {promosSansPhoto.length > 0 && (
        <button className="vp-rupt-note" style={{
          marginBottom: 12, width: '100%', textAlign: 'left',
          background: '#FFF8EC', borderColor: '#F1DFBC', color: '#7A5A20',
        }} onClick={() => { setSansPhoto(true); setFiltreCar(false); setFiltreDlc(false); setFiltreCat('Tous'); }}>
          <b>{promosSansPhoto.length} promo(s) absente(s) du carrousel</b> — il leur manque une photo.
          Appuie pour les compléter.
        </button>
      )}

      {nbDlc > 0 && !filtreDlc && (
        <button className="vp-rupt-note" style={{ marginBottom: 12, width: '100%', textAlign: 'left' }}
          onClick={() => { setFiltreDlc(true); setSansPhoto(false); setFiltreCat('Tous'); }}>
          <b>{nbDlc} produit(s) retiré(s) de la boutique</b> — leur DLC ne couvre plus le retrait
          du lendemain. Appuie pour les afficher.
        </button>
      )}

      {nbAttente > 0 && (
        <div className="vp-section" style={{ marginTop: 0 }}>
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                📦 {nbAttente} produit(s) en attente
              </div>
              <div className="vp-sub">
                Importés, mais invisibles sur la boutique tant qu'ils ne sont pas publiés.
                {produits.filter((p) => p.brouillon && manqueProduit(p).length === 0).length > 0
                  && ` ${produits.filter((p) => p.brouillon && manqueProduit(p).length === 0).length} sont prêts.`}
              </div>
            </div>
            <button className={`vp-btn ${voirAttente ? '' : 'ghost'} sm`}
              onClick={() => setVoirAttente(!voirAttente)}>
              {voirAttente ? 'Tout revoir' : 'Les voir'}
            </button>
          </div>
          {produits.filter((p) => p.brouillon && manqueProduit(p).length === 0).length > 0 && (
            <button className="vp-btn green" style={{ width: '100%', marginTop: 10 }}
              onClick={publierTout}>
              Mettre en vente les{' '}
              {produits.filter((p) => p.brouillon && manqueProduit(p).length === 0).length} produit(s) prêt(s)
            </button>
          )}
        </div>
      )}

      {(nbSansPhoto > 0 || nbDlc > 0 || nbCarrousel > 0) && (
        <div className="vp-tabs" style={{ paddingTop: 0, paddingBottom: 4 }}>
          {nbCarrousel > 0 && (
            <button className={`vp-tab vp-tab-car ${filtreCar ? 'on' : ''}`}
              onClick={() => { setFiltreCar(!filtreCar); setFiltreDlc(false); setSansPhoto(false); }}>
              ⚡ Au carrousel ({nbCarrousel})
            </button>
          )}
          {nbDlc > 0 && (
            <button className={`vp-tab vp-tab-dlc ${filtreDlc ? 'on' : ''}`}
              onClick={() => { setFiltreDlc(!filtreDlc); setSansPhoto(false); setFiltreCar(false); }}>
              ⏱ DLC échue ({nbDlc})
            </button>
          )}
          {nbSansPhoto > 0 && (
            <button className={`vp-tab vp-tab-photo ${sansPhoto ? 'on' : ''}`}
              onClick={() => { setSansPhoto(!sansPhoto); setFiltreDlc(false); setFiltreCar(false); }}>
              📷 Sans photo ({nbSansPhoto})
            </button>
          )}
        </div>
      )}

      {catsPresentes.length > 1 && (
        <div className="vp-tabs" style={{ paddingTop: 0 }}>
          <button className={`vp-tab ${filtreCat === 'Tous' ? 'on' : ''}`} onClick={() => setFiltreCat('Tous')}>
            Tous ({produits.length})
          </button>
          {catsPresentes.map((cat) => (
            <button key={cat} className={`vp-tab ${filtreCat === cat ? 'on' : ''}`} onClick={() => setFiltreCat(cat)}>
              <span className="vp-tab-ico">{iconeCat(cat)}</span>{libelleCat(cat)} ({produits.filter((p) => catDe(p) === cat).length})
            </button>
          ))}
        </div>
      )}

      {produitsAffiches.length === 0 ? (
        <div className="vp-empty">
          {filtreCar
            ? 'Aucun produit au carrousel. Marque une promo ⚡ et donne-lui une photo.'
            : filtreDlc
            ? 'Aucun produit avec une DLC échue.'
            : produits.length === 0
            ? 'Aucun produit. Ajoute les promos de Patrice.'
            : q
              ? <>Aucun produit ne correspond à « {recherche.trim()} ».{' '}
                  <button className="vp-trash" style={{ marginTop: 0 }} onClick={() => { setRecherche(''); setFiltreCat('Tous'); }}>
                    Réinitialiser
                  </button>
                </>
              : 'Aucun produit dans cette catégorie.'}
        </div>
      ) : (
        <div className="vp-cols">
          {enAttente.length > 0 && (
            <div className="vp-col attente">
              <div className="vp-col-head">
                <span className="vp-col-dot" />En attente
                <span className="vp-col-count">{enAttente.length}</span>
              </div>
              <div className="vp-col-aide">
                Importés mais pas encore prêts. Invisibles sur la boutique tant que
                tu ne les publies pas.
              </div>
              {enAttente.slice(0, limiteDe('attente')).map((p) => (
                <div key={`att-${p.id}`}>
                  {carte(p)}
                  <div className="vp-attente-pied">
                    {manqueProduit(p).length > 0
                      ? <span>Manque : {manqueProduit(p).join(', ')}</span>
                      : <span className="pret">Prêt à publier</span>}
                    <button className={`vp-btn sm ${manqueProduit(p).length ? 'ghost' : 'green'}`}
                      onClick={() => publier(p)}>Publier</button>
                  </div>
                </div>
              ))}
              {boutonSuite('attente', enAttente.length)}
            </div>
          )}
          {!voirAttente && (
            <>
              <div className="vp-col">
                <div className="vp-col-head">
                  <span className="vp-col-dot" />En vente
                  <span className="vp-col-count">{actifs.length}</span>
                </div>
                {actifs.length === 0
                  ? <div className="vp-col-empty">Aucun produit en vente.</div>
                  : actifs.slice(0, limiteDe('actifs')).map(carte)}
                {boutonSuite('actifs', actifs.length)}
              </div>
              <div className="vp-col off">
                <div className="vp-col-head">
                  <span className="vp-col-dot" />Désactivés
                  <span className="vp-col-count">{inactifs.length}</span>
                </div>
                {inactifs.length === 0
                  ? <div className="vp-col-empty">Rien de désactivé.</div>
                  : inactifs.slice(0, limiteDe('inactifs')).map(carte)}
                {boutonSuite('inactifs', inactifs.length)}
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}

/* ---------- Admin : Export Patrice ---------- */
/* Le même sélecteur de tournée pour l'export et la pesée : une
   feuille mélangée est une feuille inutilisable pour Patrice. */
function ChoixLieu({ settings, valeur, onChange, commandes }) {
  const lieux = lieuxDe(settings);
  if (lieux.length < 2) return null;
  const compte = (x) => (commandes || []).filter((c) => lieuDe(c, settings) === x).length;
  return (
    <div className="vp-lieu-tabs">
      <button className={`vp-tab ${valeur === '' ? 'on' : ''}`} onClick={() => onChange('')}>
        Tous ({(commandes || []).length})
      </button>
      {lieux.map((x) => (
        <button key={x} className={`vp-tab ${valeur === x ? 'on' : ''}`}
          onClick={() => onChange(x)}>
          {x} ({compte(x)})
        </button>
      ))}
    </div>
  );
}

function AdminExport({ commandes: toutes, produits, settings, showToast }) {
  /* Le filtre de tournée s'applique AVANT tout le reste : les
     totaux, le texte WhatsApp, le PDF et le CSV découlent tous de
     « commandes », donc ils suivent sans qu'on y touche. */
  const [lieu, setLieu] = useState('');
  const enRupture = new Set(produits.filter((p) => p.rupture).map((p) => String(p.id)));

  /* Une journée peut contenir des commandes déjà finalisées — celles
     de la veille qu'on a déplacées, ou une commande réglée d'avance.
     Les inclure dans la feuille pour Patrice, c'est la lui faire
     préparer deux fois. Ce filtre ne change rien en base : il ne
     retire les commandes que des documents imprimés et copiés. */
  const [sansFinalisees, setSansFinalisees] = useState(false);
  const [exclus, setExclus] = useState([]);
  const [choixOuvert, setChoixOuvert] = useState(false);
  const nbFinalisees = (toutes || []).filter((c) => c.statut === 'finalisee').length;
  const estExclu = (c) => exclus.includes(String(c.id));
  const basculerExclu = (c) => setExclus((x) => (
    x.includes(String(c.id)) ? x.filter((i) => i !== String(c.id)) : [...x, String(c.id)]
  ));
  const totalDe = (c) => (c.total_final != null ? c.total_final : c.total_estime) || 0;
  const commandes = (toutes || [])
    .filter((c) => lieu === '' || lieuDe(c, settings) === lieu)
    .filter((c) => !(sansFinalisees && c.statut === 'finalisee'))
    .filter((c) => !estExclu(c));
  const nbEcartees = (toutes || []).length - commandes.length;
  const mentionEcart = nbEcartees > 0
    ? ` · ${nbEcartees} commande(s) écartée(s)`
    : '';

  // agrégation par produit + variante, pour n'importe quel sous-ensemble
  const agregerDe = (cmds) => {
    const agg = {};
    (cmds || []).forEach((c) => (c.lignes || []).forEach((l) => {
      const k = nomLigne(l);
      if (!agg[k]) agg[k] = {
        nom: k, emoji: l.emoji, mode: l.mode_vente, qte: 0, cout: 0,
        rupture: enRupture.has(String(l.produit_id)),
      };
      agg[k].qte += Number(l.quantite || 0);
      agg[k].cout += sousTotal(l.mode_vente, l.quantite, l.prix_patrice, l.poids_moyen);
    }));
    const lg = Object.values(agg);
    return {
      lignes: lg,
      coutTotal: lg.reduce((t, x) => t + (x.rupture ? 0 : x.cout), 0),
      nbRupture: lg.filter((x) => x.rupture).length,
    };
  };
  const { lignes, coutTotal, nbRupture } = agregerDe(commandes);

  /* ---- imprimer les deux tournées d'un coup ----
     Sur « Tous », une impression produit une section par lieu, et
     chaque section commence sur une page neuve. Patrice ne doit
     jamais recevoir une feuille où NOISY se termine au milieu de
     la page et FACULTÉ commence juste en dessous. */
  const tournees = (() => {
    if (lieu !== '') return [{ nom: lieu, cmds: commandes }];
    const vus = [];
    commandes.forEach((c) => {
      const l = lieuDe(c, settings);
      if (!vus.includes(l)) vus.push(l);
    });
    if (vus.length < 2) return [{ nom: '', cmds: commandes }];
    return vus.map((x) => ({
      nom: x, cmds: commandes.filter((c) => lieuDe(c, settings) === x),
    }));
  })();
  const plusieursTournees = tournees.length > 1;

  const uniteTxt = (mode, qte) =>
    mode === 'kg' ? `${num(qte)} kg` : `${num(qte)} pièce(s)`;

  const texte = () => {
    let t = `🧺 Commande pour Patrice — ${fmtDateCourt(settings.date_vente)}`
      + `${lieu ? ` — ${lieu}` : ''}\n\n`;
    // les astérisques mettent la quantité en gras dans WhatsApp
    lignes.filter((x) => !x.rupture).forEach((x) => { t += `• ${sansPoids(x.nom)} : *${uniteTxt(x.mode, x.qte)}*\n`; });
    const r = lignes.filter((x) => x.rupture);
    if (r.length) {
      t += `\n❌ En rupture (non commandé) :\n`;
      r.forEach((x) => { t += `• ${sansPoids(x.nom)}\n`; });
    }
    t += `\nCoût total estimé (prix Patrice) : ${eur(coutTotal)}`;
    return t;
  };

  const csv = () => {
    let c = 'Produit;Mode;Quantite;Unite;Rupture;Cout estime\n';
    lignes.forEach((x) => {
      const unite = x.mode === 'kg' ? 'kg' : 'piece';
      c += `${x.nom};${MODES[x.mode].label};${num(x.qte)};${unite};${x.rupture ? 'OUI' : ''};${(Math.round(x.cout * 100) / 100).toString().replace('.', ',')}\n`;
    });
    const blob = new Blob(['\ufeff' + c], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `commande-patrice-${settings.date_vente}${lieu ? `-${lieu.toLowerCase()}` : ''}.csv`; a.click();
  };

  // Feuille de préparation : une section par client, dans l'ordre d'arrivée.
  // C'est ce qu'on a en main au moment de répartir les commandes.
  const imprimerParClient = () => {
    const blocsDe = (cmds) => cmds.map((c) => {
      const rows = (c.lignes || []).map((l) => {
        const rupt = enRupture.has(String(l.produit_id));
        const q = l.mode_vente === 'kg' ? `${num(l.quantite)} kg` : `${num(l.quantite)} pc`;
        const auKilo = l.mode_vente !== 'piece_fixe' || !!l.demande;
        const unite = auKilo ? '/kg' : '/pc';
        return `<tr class="${rupt ? 'rupture' : ''}">
          <td class="prod"><span class="nom">${esc(sansPoids(nomLigne(l)))}</span>${rupt ? ' — EN RUPTURE' : ''}</td>
          <td class="qtec c">${esc(q)}</td>
          <td class="c">${rupt || !auKilo ? '—' : '<span class="saisie"></span>'}</td>
          <td class="n">${l.demande && !(Number(l.prix_patrice) > 0) ? 'à fixer' : esc(eur(Number(l.prix_patrice)) + unite)}</td>
        </tr>`;
      }).join('');
      return `<div class="bloc">
        <h2 class="maj">${esc(nomAffiche(c, toutes))}</h2>
        <table class="pesee">
          <colgroup>
            <col class="c-prod"><col class="c-qte"><col class="c-poids"><col class="c-prix">
          </colgroup>
          <thead><tr>
            <th>Produit</th>
            <th class="c">Qté</th>
            <th class="c">Poids réel (kg)</th>
            <th class="n">Prix Patrice</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    }).join('');
    const corps = tournees.map((t, i) => `
      <div class="tournee${i > 0 ? ' suite' : ''}">
        <div class="tete">
          <div class="barre"></div>
          <div>
            <h1>Feuille de pesée${t.nom ? ` — ${esc(t.nom)}` : ''}</h1>
            <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}
              · ${t.cmds.length} client(s) · à remplir par Patrice${mentionEcart}</div>
          </div>
        </div>
        ${blocsDe(t.cmds)}
      </div>`).join('') + `
      <div class="pied">
        Colonne « Poids réel » à compléter à la pesée. Les lignes à la pièce n'ont pas de poids à saisir.
      </div>`;
    if (!imprimerDocument(
      `Feuille de pesee ${settings.date_vente}${lieu ? ` ${lieu}` : ''}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  const imprimer = () => {
    const section = (t, i) => {
      const a = agregerDe(t.cmds);
      const rows = a.lignes.map((x) => `
        <tr class="${x.rupture ? 'rupture' : ''}">
          <td><span class="nom">${esc(sansPoids(x.nom))}</span>${x.rupture ? ' — EN RUPTURE' : ''}</td>
          <td class="n qtec">${esc(uniteTxt(x.mode, x.qte))}</td>
          <td class="n">${x.rupture ? '—' : esc(eur(x.cout))}</td>
        </tr>`).join('');
      return `
        <div class="tournee${i > 0 ? ' suite' : ''}">
          <div class="tete">
            <div class="barre"></div>
            <div>
              <h1>Commande groupée${t.nom ? ` — ${esc(t.nom)}` : ''}</h1>
              <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}
                · quantités cumulées de ${t.cmds.length} commande(s)${mentionEcart}</div>
            </div>
          </div>
          <table>
            <thead><tr><th>Produit</th><th style="text-align:right">Quantité</th>
              <th style="text-align:right">Coût estimé</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
          <div class="grand">
            <span>Coût total estimé${t.nom ? ` — ${esc(t.nom)}` : ''}</span>
            <span>${esc(eur(a.coutTotal))}</span>
          </div>
        </div>`;
    };
    const corps = tournees.map(section).join('')
      + (plusieursTournees
        ? `<div class="grand total2"><span>Coût total des ${tournees.length} tournées</span>
             <span>${esc(eur(coutTotal))}</span></div>`
        : '')
      + `<div class="pied">Viande Noisy — document généré le ${esc(new Date().toLocaleDateString('fr-FR'))}</div>`;
    if (!imprimerDocument(
      `Commande Patrice ${settings.date_vente}${lieu ? ` ${lieu}` : ''}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  // Message prêt à coller dans le groupe WhatsApp : promos du jour,
  // heure de fermeture, lien de la boutique.
  const annonce = () => {
    const promos = produits.filter((p) => p.disponible && !p.rupture && p.promo);
    const lien = typeof window !== 'undefined' ? window.location.origin : '';
    let t = `🥩 ${settings.titre}\n\n`;
    if (promos.length) {
      t += `⚡ Les promos du jour :\n`;
      promos.forEach((p) => {
        const m = MODES[p.mode_vente];
        t += `• ${p.nom} — ${eur(p.prix_william)}${m.suffixe}`;
        if (p.prix_barre > 0 && p.prix_barre > p.prix_william) {
          t += ` (au lieu de ${eur(p.prix_barre)})`;
        }
        t += `\n`;
      });
      t += `\n`;
    }
    t += `🕒 Commandes jusqu'à ${settings.heure_fermeture}\n`;
    t += `👉 ${lien}\n\n`;
    t += `Retrait le lendemain. Commandes du dimanche ${String(settings.heure_dimanche || '12:00').replace(':', 'h')} au jeudi soir.\n`;
    t += `Pas de livraisons ni de retrait les week-ends et jours fériés.`;
    return t;
  };

  return (
    <>
      {(toutes || []).length > 0 && (
        <div className="vp-section">
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                Commandes prises en compte · {commandes.length}/{(toutes || []).length}
              </div>
              <div className="vp-sub">
                Vaut pour tout cet onglet : la feuille de pesée, le récap pour Patrice,
                l'impression par produit et le fichier Excel. Rien n'est modifié en base.
              </div>
            </div>
            <button className="vp-btn ghost sm" onClick={() => setChoixOuvert((o) => !o)}>
              {choixOuvert ? 'Masquer' : 'Choisir'}
            </button>
          </div>

          <ChoixLieu settings={settings} valeur={lieu} onChange={setLieu}
            commandes={toutes} />
          {lieu !== '' && (
            <div className="vp-rupt-note" style={{ marginTop: 10 }}>
              Feuille <b>{lieu}</b> seulement. Pense à imprimer l'autre tournée
              avant de passer la commande à Patrice.
            </div>
          )}

          {nbFinalisees > 0 && (
            <div className="vp-srow" style={{ marginTop: 12, gap: 12 }}>
              <div>
                <b style={{ fontSize: 13.5 }}>Ignorer les commandes déjà finalisées</b>
                <div className="vp-sub" style={{ marginTop: 2 }}>
                  {nbFinalisees} commande{nbFinalisees > 1 ? 's' : ''} de cette journée
                  {nbFinalisees > 1 ? ' sont' : ' est'} déjà finalisée{nbFinalisees > 1 ? 's' : ''}.
                </div>
              </div>
              <div className={`vp-toggle ${sansFinalisees ? 'on' : ''}`}
                style={{ flex: '0 0 auto' }}
                onClick={() => setSansFinalisees(!sansFinalisees)} />
            </div>
          )}

          {choixOuvert && (
            <div className="vp-liste" style={{ marginTop: 12 }}>
              {(toutes || []).map((c) => {
                const auto = sansFinalisees && c.statut === 'finalisee';
                const dedans = !estExclu(c) && !auto;
                return (
                  <label className="vp-liste-l" key={`ex-${c.id}`}
                    style={{ cursor: auto ? 'default' : 'pointer', gap: 10 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <input type="checkbox" checked={dedans} disabled={auto}
                        onChange={() => basculerExclu(c)}
                        style={{ width: 20, height: 20, accentColor: 'var(--wine)', flex: '0 0 auto' }} />
                      <span style={{
                        textDecoration: dedans ? 'none' : 'line-through',
                        opacity: dedans ? 1 : 0.55,
                      }}>
                        {nomAffiche(c, toutes)}
                        {c.statut === 'finalisee' && (
                          <span className="vp-pill" style={{ marginLeft: 6, color: 'var(--green)' }}>finalisée</span>
                        )}
                      </span>
                    </span>
                    <b style={{ opacity: dedans ? 1 : 0.45, whiteSpace: 'nowrap' }}>
                      {eur(totalDe(c))}
                    </b>
                  </label>
                );
              })}
              <div className="vp-grid2" style={{ marginTop: 10 }}>
                <button className="vp-btn ghost sm" onClick={() => setExclus([])}>
                  Tout compter
                </button>
                <button className="vp-btn ghost sm"
                  onClick={() => setExclus((toutes || []).map((c) => String(c.id)))}>
                  Tout écarter
                </button>
              </div>
            </div>
          )}

          {nbEcartees > 0 && (
            <div className="vp-rupt-note" style={{ marginTop: 10 }}>
              {nbEcartees} commande{nbEcartees > 1 ? 's' : ''} écartée{nbEcartees > 1 ? 's' : ''} des
              documents de cet onglet. Les commandes elles-mêmes ne bougent pas.
            </div>
          )}
        </div>
      )}

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>Annonce du jour</div>
            <div className="vp-sub">Message prêt à coller dans le groupe WhatsApp.</div>
          </div>
        </div>
        <div className="vp-pre" style={{ marginTop: 12 }}>{annonce()}</div>
        <button className="vp-btn green" style={{ width: '100%', marginTop: 12 }}
          onClick={async () => { (await copier(annonce())) && showToast('Annonce copiée'); }}>
          Copier l'annonce
        </button>
      </div>

      <div className="vp-section">
        <div className="vp-h2">Récap pour Patrice</div>
        <div className="vp-sub">Quantités cumulées de toutes les commandes. À envoyer après la fermeture.</div>


        {nbRupture > 0 && (
          <div className="vp-rupt-note">
            {nbRupture} produit(s) en rupture — exclus du total et signalés en rouge sur l'impression.
          </div>
        )}
        {lignes.length === 0 ? (
          <div className="vp-empty">Pas encore de commande à cumuler.</div>
        ) : (
          <>
            <div className="vp-pre" style={{ marginTop: 12 }}>{texte()}</div>
            <button className="vp-cta" style={{ marginTop: 14 }} onClick={imprimerParClient}>
              Imprimer / PDF — feuille de pesée
            </button>
            <div className="vp-sub" style={{ marginTop: 6 }}>
              Une section par client, avec une case vide par ligne au kilo pour que Patrice
              y note le poids réel. Tu recopies ensuite ces poids dans l'onglet Pesées.
            </div>

            <div className="vp-grid2" style={{ marginTop: 16 }}>
              <button className="vp-btn green" onClick={async () => { (await copier(texte())) && showToast('Copié — colle dans WhatsApp'); }}>Copier pour Patrice</button>
              <button className="vp-btn ghost" onClick={imprimer}>Imprimer par produit</button>
            </div>
            <button className="vp-btn ghost" style={{ width: '100%', marginTop: 10 }} onClick={csv}>Télécharger CSV</button>
            <div className="vp-sub" style={{ marginTop: 8 }}>
              Les quantités cumulées ci-dessus servent à passer commande chez Patrice.
              Pour obtenir un PDF, choisis « Enregistrer au format PDF » dans la liste des imprimantes.
            </div>
          </>
        )}
      </div>
    </>
  );
}

/* ---------- Admin : Pesées & notes (recalcul du lendemain) ---------- */
function AdminPesees({ commandes: toutesCmd, produits, settings, reload, showToast, pinAdmin }) {
  const [vue, setVue] = useState('client');

  /* Deux tournées = deux feuilles. Le filtre est posé ici, en amont :
     les totaux, les notes, le récap WhatsApp et les impressions
     découlent tous de « commandes », donc ils suivent d'eux-mêmes. */
  const [lieu, setLieu] = useState('');
  const commandes = (toutesCmd || [])
    .filter((c) => lieu === '' || lieuDe(c, settings) === lieu);

  /* Imprimer « Tous » = une tournée après l'autre, chacune sur ses
     propres pages. Voir la règle .tournee.suite dans le style
     d'impression. */
  const tournees = (() => {
    if (lieu !== '') return [{ nom: lieu, cmds: commandes }];
    const vus = [];
    commandes.forEach((c) => {
      const l = lieuDe(c, settings);
      if (!vus.includes(l)) vus.push(l);
    });
    if (vus.length < 2) return [{ nom: '', cmds: commandes }];
    return vus.map((x) => ({
      nom: x, cmds: commandes.filter((c) => lieuDe(c, settings) === x),
    }));
  })();

  /* ---- envoi des notes sur WhatsApp ----
     Les noms WhatsApp servent à écrire « @Jeannot » plutôt que « Jean
     Dupont » dans le récap du groupe. Attention : coller « @Jeannot »
     n'crée PAS une vraie mention WhatsApp (voir plus bas dans l'écran),
     c'est seulement plus lisible pour le groupe. */
  const [alias, setAlias] = useState({});   // user_id -> repère affiché
  const [repTel, setRepTel] = useState({}); // user_id -> numéro corrigé
  const chargerAlias = async () => {
    const [{ data }, reps] = await Promise.all([
      supabase.from('viande_clients').select('id, alias_whatsapp'),
      chargerReperes(),
    ]);
    const a = {};
    (data || []).forEach((c) => { if (c.alias_whatsapp) a[String(c.id)] = c.alias_whatsapp; });
    const t = {};
    Object.keys(reps).forEach((k) => {
      if (reps[k].repere) a[k] = reps[k].repere;   // ton repère l'emporte
      if (reps[k].telephone) t[k] = reps[k].telephone;
    });
    setAlias(a); setRepTel(t);
  };
  useEffect(() => { chargerAlias();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const nomWa = (c) => alias[String(c.user_id)] || c.nom_client;
  // numéro de la commande, à défaut celui que tu as corrigé une fois pour toutes
  const telDe = (c) => c.telephone || repTel[String(c.user_id)] || '';

  // numéro au format international sans « + », tel que l'attend wa.me
  const telWa = (c) => {
    const d = String(telDe(c) || '').replace(/\D/g, '');
    if (!d) return null;
    if (d.startsWith('33')) return d;
    if (d.startsWith('0')) return `33${d.slice(1)}`;
    return d;
  };

  // envois déjà faits : avec quinze voisins, on perd vite le fil
  /* ---- geste commercial ----
     Un produit moins beau que prévu, un voisin qui dépanne, une
     erreur de ma part : la remise se décide au moment de la pesée,
     pas à la commande. Un montant en euros, un motif, et c'est dit
     sur sa facture — une remise sans explication inquiète plus
     qu'elle ne fait plaisir. */
  const [gesteEdit, setGesteEdit] = useState(null); // { id, montant, motif }
  const [gesteEnvoi, setGesteEnvoi] = useState(false);

  const ouvrirGeste = (c) => setGesteEdit({
    id: c.id,
    montant: Number(c.remise_geste) > 0 ? String(c.remise_geste) : '',
    motif: c.remise_motif || '',
  });

  const enregistrerGeste = async (c) => {
    const brut = (gesteEdit.montant || '').trim();
    const m = brut === '' ? 0 : nombre(brut);
    if (isNaN(m) || m < 0) { showToast('Montant illisible'); return; }
    const plafond = totalBrutCmd(c) - montantRemise(totalBrutCmd(c), c);
    if (m > plafond) {
      showToast(`Trop élevé : le total après remise est de ${eur(plafond)}`);
      return;
    }
    setGesteEnvoi(true);
    try {
      const { error } = await supabase.from('viande_commandes').update({
        remise_geste: cts(m),
        remise_motif: m > 0 ? (gesteEdit.motif.trim() || 'Geste commercial') : null,
      }).eq('id', c.id);
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      // le total figé doit suivre, sinon la facture et l'écran divergent
      await supabase.from('viande_commandes')
        .update({ total_final: c.total_final != null ? cts(totalCmd({ ...c, remise_geste: m })) : null })
        .eq('id', c.id);
      setGesteEdit(null);
      reload();
      showToast(m > 0 ? `Remise de ${eur(m)} accordée` : 'Remise retirée');
    } finally { setGesteEnvoi(false); }
  };

  const [envoyes, setEnvoyes] = useState([]);
  const dejaEnvoye = (c) => envoyes.includes(c.id);
  /* « vue » = sa facture finalisée s'est affichée dans son espace
     membre. Pas qu'il l'a lue en détail, ni qu'il va payer. */
  const quandVue = (t) => {
    try {
      const d = new Date(t);
      const auj = new Date().toDateString() === d.toDateString();
      const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      return auj ? `à ${h.replace(':', 'h')}` : `le ${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} à ${h.replace(':', 'h')}`;
    } catch (e) { return ''; }
  };
  const nbVues = commandes.filter((c) => c.total_final != null && c.facture_vue_le).length;
  const nbFinalisees = commandes.filter((c) => c.total_final != null).length;
  const marquerEnvoye = (c) => setEnvoyes((e) => (e.includes(c.id) ? e : [...e, c.id]));

  /* ---- numéro corrigé sur place ----
     Une commande saisie à la main n'a pas toujours de numéro, et il
     arrive qu'un voisin en change. Plutôt que d'aller le chercher dans
     l'onglet Membres, on le règle ici, au moment où ça bloque. */
  const [telEdit, setTelEdit] = useState(null);  // { id, tel, pseudo }
  const [telEnvoi, setTelEnvoi] = useState(false);

  const ouvrirTel = (c) => setTelEdit({
    id: c.id,
    tel: telDe(c),
    pseudo: alias[String(c.user_id)] || '',
  });

  const enregistrerTel = async (c) => {
    const v = (telEdit && telEdit.tel ? telEdit.tel : '').trim();
    const ps = (telEdit && telEdit.pseudo ? telEdit.pseudo : '').trim();
    const chiffres = v.replace(/\D/g, '');
    if (v && (chiffres.length < 9 || chiffres.length > 15)) {
      showToast('Numéro invalide — 10 chiffres, ou +33…');
      return;
    }
    setTelEnvoi(true);
    try {
      const { error } = await supabase.from('viande_commandes')
        .update({ telephone: v || null }).eq('id', c.id);
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      // Membre identifié : le repère et le numéro sont rangés dans ta
      // table à toi, pour ne pas les ressaisir à chaque commande.
      let rep = null;
      if (c.user_id) {
        rep = await enregistrerRepere(c.user_id, { repere: ps || null, telephone: v || null });
        if (rep.ok) {
          setAlias((a) => {
            const n = { ...a };
            if (ps) n[String(c.user_id)] = ps; else delete n[String(c.user_id)];
            return n;
          });
          setRepTel((t) => {
            const n = { ...t };
            if (v) n[String(c.user_id)] = v; else delete n[String(c.user_id)];
            return n;
          });
        }
      }
      setTelEdit(null);
      reload();
      if (rep && !rep.ok) { showToast(`Commande à jour, mais le repère : ${rep.message}`); return; }
      showToast(rep ? 'Enregistré — et retenu pour les prochaines fois' : 'Enregistré');
    } finally { setTelEnvoi(false); }
  };
  // ajout d'une ligne à la volée, pendant la pesée : il arrive que des
  // produits soient demandés par SMS après la clôture des commandes
  const [ajoutPour, setAjoutPour] = useState(null); // id de commande
  const [aNom, setANom] = useState('');
  const [aProduit, setAProduit] = useState(null);
  const [aVar, setAVar] = useState('');
  const [aQte, setAQte] = useState('1');
  const [aPoids, setAPoids] = useState('');
  const [aPat, setAPat] = useState('');
  const [aWil, setAWil] = useState('');
  const [aKilo, setAKilo] = useState(false);
  const [aEnvoi, setAEnvoi] = useState(false);

  const reinitAjout = () => {
    setANom(''); setAProduit(null); setAVar(''); setAQte('1');
    setAPoids(''); setAPat(''); setAWil(''); setAKilo(false);
  };
  const ouvrirAjout = (c) => { reinitAjout(); setAjoutPour(c.id); };

  const qAjout = normaliser(aNom.trim());
  const suggestionsAjout = qAjout.length >= 1
    ? (produits || []).filter((p) => normaliser(p.nom).includes(qAjout)).slice(0, 6)
    : [];

  const prendreProduit = (p) => {
    setAProduit(p);
    setANom(p.nom);
    const vs = variantesDe(p);
    setAVar(vs.length ? String(vs[0].id) : '');
    setAKilo(p.mode_vente !== 'piece_fixe');
    setAPat(String(p.prix_patrice ?? ''));
    setAWil(String(p.prix_william ?? ''));
  };

  const enregistrerAjout = async (c) => {
    if (aNom.trim().length < 2) { showToast('Indique le produit'); return; }
    const qn = nombre(aQte);
    if (isNaN(qn) || qn <= 0) { showToast('Quantité invalide'); return; }
    const pr = aPoids.trim() === '' ? null : nombre(aPoids);
    if (pr !== null && (isNaN(pr) || pr <= 0)) { showToast('Poids invalide'); return; }
    const wil = cts(nombre(aWil) || 0);
    const pat = cts(nombre(aPat) || 0);
    const vs = aProduit ? variantesDe(aProduit) : [];
    const v = vs.length ? vs.find((x) => String(x.id) === String(aVar)) || vs[0] : null;
    const modeV = aKilo ? (aProduit && aProduit.mode_vente === 'kg' ? 'kg' : 'piece_pesee') : 'piece_fixe';
    const base = pr != null ? pr * wil : (aKilo ? 0 : qn * wil);

    setAEnvoi(true);
    try {
      const { error } = await supabase.from('viande_commande_lignes').insert({
        commande_id: c.id,
        produit_id: aProduit ? aProduit.id : null,
        produit_nom: aProduit ? aProduit.nom : aNom.trim(),
        mode_vente: modeV,
        emoji: aProduit ? aProduit.emoji : '➕',
        variante_id: v ? String(v.id) : null,
        variante_nom: v ? v.nom : null,
        prix_patrice: pat,
        prix_william: wil,
        poids_moyen: null,
        quantite: aKilo && aProduit && aProduit.mode_vente === 'kg' ? qn : Math.round(qn),
        quantite_livree: null,
        poids_reel: pr,
        sous_total_estime: cts(base),
        sous_total_final: pr != null || !aKilo ? cts(base) : null,
        demande: false,
        demande_origine: null,
      });
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      // les totaux figés en base ne valent plus rien : on les refait depuis
      // les lignes, sinon le profil du client afficherait l'ancien montant
      // et la marge resterait calculée sans ce produit.
      await recalculerTotauxCommande(c.id);
      setAjoutPour(null);
      reinitAjout();
      showToast('Produit ajouté — pense à enregistrer les pesées');
      reload();
    } finally { setAEnvoi(false); }
  };
  // Corrections saisies : id de ligne -> { poids, pat, wil, rupture }
  // Ce qui n'est pas saisi retombe sur la valeur enregistrée en base.
  const [edits, setEdits] = useState({});
  const [enCours, setEnCours] = useState(false);

  const ruptProduit = new Set((produits || []).filter((p) => p.rupture).map((p) => String(p.id)));

  const lire = (l, champ, defaut) => {
    const e = edits[l.id];
    return e && e[champ] !== undefined ? e[champ] : defaut;
  };
  const ecrire = (l, champ, val) =>
    setEdits((x) => ({ ...x, [l.id]: { ...(x[l.id] || {}), [champ]: val } }));

  const valPoids = (l) => lire(l, 'poids', l.poids_reel != null ? String(l.poids_reel) : '');
  // quantité réellement servie ; à défaut, celle commandée
  const valQte = (l) => lire(l, 'qte',
    l.quantite_livree != null ? String(l.quantite_livree) : String(l.quantite ?? ''));
  const qteLivree = (l) => {
    const n = nombre(valQte(l));
    return isNaN(n) || n < 0 ? (Number(l.quantite) || 0) : n;
  };
  const partiel = (l) => qteLivree(l) !== (Number(l.quantite) || 0);
  const valPat = (l) => lire(l, 'pat', l.prix_patrice != null ? String(l.prix_patrice) : '');
  const valWil = (l) => lire(l, 'wil', l.prix_william != null ? String(l.prix_william) : '');
  const estRupture = (l) =>
    lire(l, 'rupture', l.rupture != null ? l.rupture : ruptProduit.has(String(l.produit_id)));

  const basculerRupture = (l) => ecrire(l, 'rupture', !estRupture(l));

  // poids retenu : saisi, sinon enregistré, sinon estimé sur le poids moyen
  const poidsRetenu = (l) => {
    const v = valPoids(l);
    const n = nombre(v);
    if (v !== '' && !isNaN(n)) return n;
    if (l.poids_reel != null) return Number(l.poids_reel);
    return poidsEstime(l.mode_vente, l.quantite, l.poids_moyen);
  };
  const estEstime = (l) => {
    if (estRupture(l) || l.mode_vente === 'piece_fixe') return false;
    const v = valPoids(l);
    return (v === '' || isNaN(nombre(v))) && l.poids_reel == null;
  };

  /* Une seule règle, pour toutes les lignes : un poids saisi fait
     foi et la ligne est facturée au kilo ; sans poids, elle est
     facturée à la pièce si elle se vend ainsi, sinon au poids estimé.
     Avant, ce traitement était réservé aux demandes — d'où
     l'impossibilité de peser un produit ajouté à la main. */
  const montant = (l, prixTexte) => {
    if (estRupture(l)) return 0;
    const prix = nombre(prixTexte) || 0;
    const v = valPoids(l);
    const n = nombre(v);
    if (v !== '' && !isNaN(n) && n > 0) return n * prix;
    if (l.mode_vente === 'piece_fixe') return qteLivree(l) * prix;
    return poidsRetenu(l) * prix;
  };
  const stLive = (l) => montant(l, valWil(l));
  const stPatriceLive = (l) => montant(l, valPat(l));

  // brut = somme des lignes ; net = après la remise d'anniversaire.
  // Tout ce qui est montré au client passe par totalCmd.
  const totalBrutCmd = (c) => (c.lignes || []).reduce((s, l) => s + stLive(l), 0);
  const totalCmd = (c) => apresRemise(totalBrutCmd(c), c);
  const totalPatriceCmd = (c) => (c.lignes || []).reduce((s, l) => s + stPatriceLive(l), 0);
  const totalGroupe = commandes.reduce((s, c) => s + totalCmd(c), 0);

  /* ---- notes écartées du récap ----
     Une commande déjà réglée, une erreur, celle de l'association, un
     voisin qui paiera la semaine prochaine : il y a toujours une raison
     d'en sortir une des comptes. On ne touche ni à la commande, ni à la
     note du voisin, ni à la base — uniquement aux documents récapitulatifs.
     Le choix n'est pas enregistré : il vaut pour l'impression en cours. */
  const [exclus, setExclus] = useState([]);
  const [choixExclus, setChoixExclus] = useState(false);
  const estExclu = (c) => exclus.includes(String(c.id));
  const basculerExclu = (c) => setExclus((x) => (
    x.includes(String(c.id)) ? x.filter((i) => i !== String(c.id)) : [...x, String(c.id)]
  ));
  const retenues = commandes.filter((c) => !estExclu(c));
  const totalRetenu = retenues.reduce((s, c) => s + totalCmd(c), 0);
  const totalPatriceRetenu = retenues.reduce((s, c) => s + totalPatriceCmd(c), 0);

  const nbModifs = Object.keys(edits).length;

  // regroupement par produit
  const groupes = {};
  commandes.forEach((c) => (c.lignes || []).forEach((l) => {
    const k = nomLigne(l);
    if (!groupes[k]) groupes[k] = { nom: k, emoji: l.emoji, lignes: [] };
    groupes[k].lignes.push({ l, client: c.nom_client });
  }));
  const liste = Object.values(groupes);

  // applique un prix à toutes les lignes d'un même produit
  const [prixGroupe, setPrixGroupe] = useState({}); // "nom|champ" -> valeur saisie
  const appliquerAuGroupe = (g, champ, val) => {
    setPrixGroupe((x) => ({ ...x, [`${g.nom}|${champ}`]: val }));
    setEdits((x) => {
      const n = { ...x };
      g.lignes.forEach(({ l }) => { n[l.id] = { ...(n[l.id] || {}), [champ]: val }; });
      return n;
    });
  };

  const enregistrer = async () => {
    setEnCours(true);
    try {
      for (const c of commandes) {
        for (const l of (c.lignes || [])) {
          if (!edits[l.id]) continue;
          const rupt = estRupture(l);
          const v = valPoids(l);
          const pr = (v !== '' && !isNaN(nombre(v))) ? nombre(v) : null;
          const maj = {
            quantite_livree: rupt ? 0 : qteLivree(l),
            poids_reel: rupt ? null : pr,
            prix_patrice: cts(nombre(valPat(l)) || 0),
            prix_william: cts(nombre(valWil(l)) || 0),
            rupture: rupt,
            sous_total_final: cts(stLive(l)),
          };
          // libellé reformulé d'une demande, pour la feuille de Patrice
          if (l.demande && edits[l.id].nom !== undefined && edits[l.id].nom.trim()) {
            maj.produit_nom = edits[l.id].nom.trim();
          }
          const { error } = await supabase.from('viande_commande_lignes').update(maj).eq('id', l.id);
          const err = messageErreur(error);
          if (err) { showToast(err); setEnCours(false); return; }
        }
        const tousTraites = (c.lignes || []).every((l) =>
          l.mode_vente === 'piece_fixe' || estRupture(l) || valPoids(l) !== '');
        await supabase.from('viande_commandes').update({
          total_final: cts(totalCmd(c)),
          total_patrice: cts(totalPatriceCmd(c)),
          statut: tousTraites ? 'finalisee' : 'en_cours',
        }).eq('id', c.id);
      }
      setEdits({});
      showToast('Enregistré — totaux recalculés');
      reload();
    } finally { setEnCours(false); }
  };

  /* ---- sorties texte ---- */
  /* ---- une ligne de note, en texte ----
     Même ordre de priorité que la note imprimée : un poids saisi fait
     foi, quel que soit le mode de vente. Les deux documents doivent
     dire la même chose au centime et au gramme près — un voisin qui
     compare le papier et le message ne doit jamais trouver d'écart.

     Pour les pièces pesées, on donne le nombre de pièces ET le poids
     total : « 2 pièces · 1,850 kg ». Sans le nombre, on ne sait plus
     ce qu'on a reçu ; sans le poids, on ne peut pas vérifier le prix. */
  const ligneTxt = (l) => {
    const n = nomLigne(l);
    if (estRupture(l)) return `• ${n} : ❌ EN RUPTURE — non fourni\n`;

    const pSaisi = valPoids(l) !== '' && !isNaN(nombre(valPoids(l)));
    const q = qteLivree(l);
    const pieces = l.mode_vente !== 'kg' && q > 0
      ? `${num(q)} pièce${q > 1 ? 's' : ''}${partiel(l) ? ` sur ${num(l.quantite)}` : ''} · `
      : '';

    if (pSaisi) {
      const kg = nombre(valPoids(l));
      const unite = l.mode_vente !== 'kg' && q > 1 ? ` (≈ ${num(kg / q)} kg/pièce)` : '';
      return `• ${n} : ${pieces}${num(kg)} kg${unite}`
        + ` × ${eur(nombre(valWil(l)))}/kg = ${eur(stLive(l))}\n`;
    }

    if (l.mode_vente === 'piece_fixe') {
      const q2 = partiel(l) ? `${num(q)} (sur ${num(l.quantite)} commandé(s))` : num(l.quantite);
      return `• ${n} : ${q2} × ${eur(nombre(valWil(l)))} = ${eur(stLive(l))}\n`;
    }

    if (estEstime(l)) return `• ${n} : ${pieces}poids à confirmer\n`;

    const kg = poidsRetenu(l);
    const unite = l.mode_vente !== 'kg' && q > 1 ? ` (≈ ${num(kg / q)} kg/pièce)` : '';
    return `• ${n} : ${pieces}${num(kg)} kg${unite}`
      + ` × ${eur(nombre(valWil(l)))}/kg = ${eur(stLive(l))}\n`;
  };
  const noteClient = (c) => {
    let t = `🥩 ${settings.titre} — ${fmtDateCourt(settings.date_vente)}\nNote de ${nomAffiche(c, toutesCmd)}\n\n`;
    (c.lignes || []).forEach((l) => { t += ligneTxt(l); });
    if (pctRemise(c) > 0) {
      t += `\nSous-total : ${eur(totalBrutCmd(c))}`;
      t += `\n🎂 Remise anniversaire −${num(pctRemise(c))} % : −${eur(montantRemise(totalBrutCmd(c), c))}`;
    }
    if (geste(c) > 0) {
      if (pctRemise(c) <= 0) t += `\nSous-total : ${eur(totalBrutCmd(c))}`;
      t += `\n${c.remise_motif || 'Geste commercial'} : −${eur(geste(c))}`;
    }
    t += `\nTotal : ${eur(totalCmd(c))}\nMerci ! 😊`;
    return t;
  };
  const recapGlobal = () => {
    let t = `🥩 Récap commandes — ${fmtDateCourt(settings.date_vente)}`
      + `${lieu ? ` — ${lieu}` : ''}\n\n`;
    retenues.forEach((c) => { t += `${nomAffiche(c, toutesCmd)} : ${eur(totalCmd(c))}\n`; });
    t += `\nTotal groupe : ${eur(totalRetenu)}`;
    return t;
  };

  /* Même récap, mais avec les noms WhatsApp précédés d'un @ : chacun
     retrouve sa ligne d'un coup d'œil. Ce n'est pas une vraie mention
     WhatsApp (impossible par collage), seulement un repère visuel. */
  const recapArobase = () => {
    let t = `🥩 ${settings.titre} — notes du ${fmtDateCourt(settings.date_vente)}\n\n`;
    retenues.forEach((c) => { t += `@${nomWa(c)} — ${eur(totalCmd(c))}\n`; });
    t += `\nTotal du groupe : ${eur(totalRetenu)}`;
    t += `\n\nLe détail de ta note est dans ton compte sur la boutique 🙂`;
    return t;
  };

  /* Annonce sans aucun montant : chacun consulte sa note dans son compte.
     C'est la version à privilégier — personne n'a à savoir ce que
     dépensent les autres. */
  const annonceNotes = () => (
    `🥩 ${settings.titre}\n\n`
    + `Vos notes du ${fmtDateCourt(settings.date_vente)} sont en ligne ✅\n\n`
    + `Connectez-vous sur la boutique et ouvrez « Mon compte » : `
    + `vous y trouverez le détail de votre commande et le montant à régler.\n\n`
    + `À tout de suite pour la distribution !`
  );

  // Ouvre WhatsApp sur la conversation du voisin, message déjà écrit.
  const ouvrirWa = (c) => {
    const tel = telWa(c);
    if (!tel) { showToast(`Pas de numéro pour ${c.nom_client}`); return; }
    const url = `https://wa.me/${tel}?text=${encodeURIComponent(texteSortant(noteClient(c)))}`;
    marquerEnvoye(c);
    /* En plus de WhatsApp : une notification sur son téléphone s'il
       l'a acceptée. Si l'envoi échoue, on ne dit rien — WhatsApp est
       parti, c'est l'essentiel, et une alerte d'erreur ici ne ferait
       que semer le doute sur un message correctement envoyé. */
    if (c.user_id && pinAdmin) {
      envoyerPush(pinAdmin, {
        genre: 'note', user_id: c.user_id, montant: eur(totalCmd(c)),
      }).then(() => {}, () => {});
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  /* ---- impressions ---- */
  // Note destinée au client : uniquement TES prix, jamais le coût Patrice.
  // C'est le document qu'on peut lui mettre entre les mains.
  const blocNote = (c) => {
    const rows = (c.lignes || []).map((l) => {
      const rupt = estRupture(l);
      // même ordre de priorité que le calcul : un poids saisi fait foi
      const pSaisi = valPoids(l) !== '' && !isNaN(nombre(valPoids(l)));
      const q = qteLivree(l);
      const pieces = l.mode_vente !== 'kg' && q > 0
        ? `${num(q)} pc${partiel(l) ? ` sur ${num(l.quantite)}` : ''} · ` : '';
      const detail = rupt ? 'non fourni'
        : pSaisi
          ? `${pieces}${num(nombre(valPoids(l)))} kg × ${eur(nombre(valWil(l)))}/kg`
        : l.mode_vente === 'piece_fixe'
          ? `${partiel(l) ? `${num(qteLivree(l))} sur ${num(l.quantite)}` : num(l.quantite)} × ${eur(nombre(valWil(l)))}`
          : estEstime(l) ? `${num(l.quantite)} ${l.mode_vente === 'kg' ? 'kg' : 'pc'} · poids à confirmer`
          : `${pieces}${num(poidsRetenu(l))} kg × ${eur(nombre(valWil(l)))}/kg`;
      return `<tr class="${rupt ? 'rupture' : ''}">
        <td class="prod"><span class="nom">${esc(nomLigne(l))}</span></td>
        <td class="qte">${esc(detail)}</td>
        <td class="n">${rupt ? '—' : (estEstime(l) ? '≈ ' : '') + esc(eur(stLive(l)))}</td>
      </tr>`;
    }).join('');
    return `<div class="bloc note-client">
      <h2>${esc(nomAffiche(c, toutesCmd))}</h2>
      <div class="tel">${esc(settings.titre)} — ${esc(fmtDateCourt(settings.date_vente))}</div>
      <table class="notecl">
        <colgroup><col class="n-prod"><col class="n-det"><col class="n-tot"></colgroup>
        <thead><tr><th>Produit</th><th>Détail</th><th class="n">Montant</th></tr></thead>
        <tbody>${rows}
          ${pctRemise(c) > 0 ? `<tr>
            <td class="prod"><span class="nom">🎂 Remise anniversaire −${esc(num(pctRemise(c)))} %</span></td>
            <td class="qte">sur ${esc(eur(totalBrutCmd(c)))}</td>
            <td class="n">−${esc(eur(montantRemise(totalBrutCmd(c), c)))}</td>
          </tr>` : ''}
          ${geste(c) > 0 ? `<tr>
            <td class="prod"><span class="nom">${esc(c.remise_motif || 'Geste commercial')}</span></td>
            <td class="qte">remise</td>
            <td class="n">−${esc(eur(geste(c)))}</td>
          </tr>` : ''}
          <tr class="ligne-tot">
            <td class="tot">Total à régler</td><td></td>
            <td class="n tot">${esc(eur(totalCmd(c)))}</td>
          </tr>
        </tbody>
      </table>
      <div class="pied" style="margin-top:10px;text-align:left">
        Les produits au kilo sont facturés au poids réel constaté à la pesée. Merci !
      </div>
    </div>`;
  };

  const imprimerNote = (c) => {
    const corps = `
      <div class="tete mince"><div class="barre"></div><div>
        <h1>Détail de ta commande</h1>
        <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}</div>
      </div></div>
      ${blocNote(c)}`;
    if (!imprimerDocument(`Note ${nomAffiche(c, toutesCmd)}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  const imprimerToutesNotes = () => {
    const corps = tournees.map((t, i) => `
      <div class="tournee${i > 0 ? ' suite' : ''}">
        <div class="tete mince"><div class="barre"></div><div>
          <h1>Notes des clients${t.nom ? ` — ${esc(t.nom)}` : ''}</h1>
          <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}
            · ${t.cmds.length} note(s) · à distribuer</div>
        </div></div>
        ${t.cmds.map(blocNote).join('')}
      </div>`).join('');
    if (!imprimerDocument(
      `Notes ${settings.date_vente}${lieu ? ` ${lieu}` : ''}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  const imprimerListe = () => {
    const corps = tournees.map((t, i) => {
      const rows = t.cmds.map((c) => `
        <tr>
          <td class="prod">${esc(nomAffiche(c, toutesCmd))}</td>
          <td class="qte gris">${esc(c.telephone || '')}</td>
          <td class="n tot">${esc(eur(totalCmd(c)))}</td>
          <td class="c"><span class="saisie"></span></td>
        </tr>`).join('');
      const sous = t.cmds.reduce((n, c) => n + totalCmd(c), 0);
      return `
      <div class="tournee${i > 0 ? ' suite' : ''}">
        <div class="tete"><div class="barre"></div><div>
          <h1>Liste d'encaissement${t.nom ? ` — ${esc(t.nom)}` : ''}</h1>
          <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}
            · ${t.cmds.length} client(s)</div>
        </div></div>
        <table class="liste">
          <colgroup><col class="l-nom"><col class="l-tel"><col class="l-tot"><col class="l-paye"></colgroup>
          <thead><tr><th>Client</th><th>Téléphone</th><th class="n">À encaisser</th><th class="c">Réglé</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="grand">
          <span>Total${t.nom ? ` — ${esc(t.nom)}` : ' groupe'}</span>
          <span>${esc(eur(sous))}</span>
        </div>
      </div>`;
    }).join('')
      + (tournees.length > 1
        ? `<div class="grand total2"><span>Total des ${tournees.length} tournées</span>
             <span>${esc(eur(totalGroupe))}</span></div>`
        : '')
      + `<div class="pied">Viande Noisy — document généré le ${esc(new Date().toLocaleDateString('fr-FR'))}</div>`;
    if (!imprimerDocument(`Liste ${settings.date_vente}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  const imprimer = () => {
    const blocsDe = (cmds) => cmds.map((c) => {
      const rows = (c.lignes || []).map((l) => {
        const rupt = estRupture(l);
        /* Ce document sert à vérifier la facture de Patrice : le
           détail doit donc être calculé avec SES prix, pas les tiens.
           Le tien est rappelé en petit sous le montant à encaisser,
           pour garder la marge lisible ligne par ligne. */
        const unite = l.mode_vente === 'piece_fixe' ? '' : '/kg';
        const detail = rupt ? 'EN RUPTURE — non fourni'
          : l.mode_vente === 'piece_fixe'
            ? `${partiel(l) ? `${num(qteLivree(l))} sur ${num(l.quantite)}` : num(l.quantite)} × ${eur(nombre(valPat(l)))}`
          : estEstime(l) ? `${num(l.quantite)} ${l.mode_vente === 'kg' ? 'kg' : 'pc'} · poids à confirmer`
          : `${num(poidsRetenu(l))} kg × ${eur(nombre(valPat(l)))}/kg`;
        const approx = estEstime(l) ? '≈ ' : '';
        const cellMoi = rupt
          ? '—'
          : `${approx}${esc(eur(stLive(l)))}<div class="pu">${esc(eur(nombre(valWil(l))) + unite)}</div>`;
        return `<tr class="${rupt ? 'rupture' : ''}">
          <td class="prod"><span class="nom">${esc(nomLigne(l))}</span></td>
          <td class="qte">${esc(detail)}</td>
          <td class="n gris">${rupt ? '—' : approx + esc(eur(stPatriceLive(l)))}</td>
          <td class="n">${cellMoi}</td>
        </tr>`;
      }).join('');
      return `<div class="bloc">
        <h2>${esc(nomAffiche(c, toutesCmd))}</h2>
        <div class="tel">${esc(c.telephone || '')}</div>
        <table class="totaux">
          <colgroup><col class="t-prod"><col class="t-det"><col class="t-pat"><col class="t-moi"></colgroup>
          <thead><tr><th>Produit</th><th>Détail · prix Patrice</th><th class="n">Coût Patrice</th><th class="n">À encaisser</th></tr></thead>
          <tbody>${rows}
            <tr class="ligne-tot">
              <td class="tot">Total</td><td></td>
              <td class="n tot gris">${esc(eur(totalPatriceCmd(c)))}</td>
              <td class="n tot">${esc(eur(totalCmd(c)))}</td>
            </tr>
          </tbody>
        </table>
        ${c.note ? `<div class="note">« ${esc(c.note)} »</div>` : ''}
      </div>`;
    }).join('');

    /* Un bilan par tournée — c'est ce qui te sert à régler Patrice
       livraison par livraison — puis le bilan de la journée. */
    const bilan = (titre, cmds, final) => {
      const pat = cmds.reduce((n, c) => n + totalPatriceCmd(c), 0);
      const moi = cmds.reduce((n, c) => n + totalCmd(c), 0);
      return `
        <div class="bilan${final ? ' final' : ''}">
          ${titre ? `<div class="bilan-c"><span class="bilan-l">${esc(titre)}</span><span class="bilan-v"></span></div>` : ''}
          <div class="bilan-c"><span class="bilan-l">Total à payer à Patrice</span><span class="bilan-v">${esc(eur(pat))}</span></div>
          <div class="bilan-c"><span class="bilan-l">Total à encaisser</span><span class="bilan-v">${esc(eur(moi))}</span></div>
          <div class="bilan-c vert"><span class="bilan-l">Marge</span><span class="bilan-v">${esc(eur(moi - pat))}</span></div>
        </div>`;
    };

    const sections = tournees.map((t, i) => {
      const cmds = t.cmds.filter((c) => !estExclu(c));
      return `
      <div class="tournee${i > 0 ? ' suite' : ''}">
        <div class="tete mince"><div class="barre"></div><div>
          <h1>Totaux à encaisser${t.nom ? ` — ${esc(t.nom)}` : ''}</h1>
          <div class="meta"><b>${esc(settings.titre)}</b> — ${esc(fmtDateCourt(settings.date_vente))}
            · ${cmds.length} client(s)${exclus.length
              ? ` · ${exclus.length} note(s) écartée(s) du récap`
              : ''}</div>
        </div></div>
        ${blocsDe(cmds)}
        ${bilan(t.nom ? `Bilan ${t.nom}` : '', cmds, tournees.length === 1)}
      </div>`;
    }).join('');

    const corps = sections
      + (tournees.length > 1 ? bilan('Bilan de la journée', retenues, true) : '')
      + `<div class="pied">Viande Noisy — document généré le ${esc(new Date().toLocaleDateString('fr-FR'))}</div>`;
    if (!imprimerDocument(`Totaux ${settings.date_vente}`, corps)) {
      showToast('Autorise les fenêtres pop-up pour imprimer');
    }
  };

  /* ---- bloc de saisie d'une ligne ----
     Volontairement une fonction qui renvoie du JSX, et NON un composant
     défini ici : React verrait un nouveau type de composant à chaque
     rendu, démonterait les champs et le curseur sauterait à chaque
     caractère tapé. */
  /* ---- retirer une ligne pour de bon ----
     À ne pas confondre avec « Rupture », qui garde la ligne visible à
     0 € : le voisin voit alors sur sa note que le produit était
     commandé mais non fourni. Supprimer efface toute trace — c'est
     pour une ligne saisie par erreur, pas pour un produit manquant.
     Le dialogue de confirmation rappelle la différence. */
  const supprimerLigne = async (l) => {
    if (!window.confirm(
      `Supprimer « ${nomLigne(l)} » de cette commande ?\n\n`
      + `La ligne disparaît complètement, et le total est recalculé.\n\n`
      + `Si le produit était bien commandé mais que Patrice ne l'a pas `
      + `fourni, utilise plutôt « Rupture » : le voisin verra sur sa note `
      + `que tu ne l'as pas oublié.`
    )) return;
    const commandeId = l.commande_id;
    const { error } = await supabase.from('viande_commande_lignes')
      .delete().eq('id', l.id);
    if (error) { showToast(messageErreur(error)); return; }
    /* La modification en attente sur cette ligne n'a plus d'objet :
       la garder ferait réécrire une ligne qui n'existe plus. */
    setEdits((x) => { const y = { ...x }; delete y[l.id]; return y; });
    try { await recalculerTotauxCommande(commandeId); } catch (e) { /* refait au prochain passage */ }
    showToast('Ligne supprimée');
    vibrer(8);
    reload();
  };

  const ligneSaisie = (l, sousTitre) => {
    const rupt = estRupture(l);
    /* Le poids est saisissable sur TOUTE ligne. Un produit ajouté à la
       main « à la pièce » se révèle souvent vendu au kilo une fois
       Patrice passé ; verrouiller le champ obligeait à supprimer la
       ligne et à la refaire. Poids saisi = facturé au poids, sinon à
       la pièce. Une ligne de catalogue vendue à la pièce n'a rien à y
       mettre : le champ reste vide et sans effet. */
    const auPoids = l.mode_vente !== 'piece_fixe';
    const poidsSaisi = valPoids(l) !== '' && !isNaN(nombre(valPoids(l)));
    return (
      <div className={`vp-pl ${rupt ? 'rupt' : ''}`} key={l.id}>
        <div className="vp-pl-h">
          <div className="nm">
            <span className={rupt ? 'vp-barre' : ''}>{sousTitre}</span>
            {l.demande && <span className="vp-badge-dem">DEMANDE</span>}
            {l.demande && !(nombre(valWil(l)) > 0) && (
              <small style={{ color: '#B3261E', fontWeight: 700 }}>Prix à fixer ci-dessous</small>
            )}
            <small>
              {l.mode_vente === 'kg' ? `${num(l.quantite)} kg souhaités`
                : `${num(l.quantite)} pièce(s)`}
              {rupt ? ' · non fourni' : ''}
            </small>
          </div>
          <button className={`vp-rupt-btn ${rupt ? 'on' : ''}`} onClick={() => basculerRupture(l)}>
            {rupt ? 'En rupture' : 'Rupture'}
          </button>
          <button className="vp-pl-x" onClick={() => supprimerLigne(l)}
            title={`Supprimer ${nomLigne(l)} de la commande`}
            aria-label={`Supprimer ${nomLigne(l)} de la commande`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="3" strokeLinecap="round">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {l.demande && (
          <div className="vp-reform">
            <span className="vp-reform-o">
              Le client a écrit : <i>« {l.demande_origine || l.produit_nom} »</i>
            </span>
            <label>
              <span>Libellé pour Patrice</span>
              <input className="vp-input" value={lire(l, 'nom', l.produit_nom || '')}
                onChange={(e) => ecrire(l, 'nom', e.target.value)}
                placeholder="Reformule pour que Patrice comprenne" />
            </label>
          </div>
        )}

        <div className="vp-pl-g">
          <label>
            <span>Livré</span>
            <input className="vp-winput" inputMode="decimal" disabled={rupt}
              value={valQte(l)} onChange={(e) => ecrire(l, 'qte', e.target.value)} />
          </label>
          <label>
            <span>Poids (kg){!auPoids && !poidsSaisi ? ' · facultatif' : ''}</span>
            <input className="vp-winput" inputMode="decimal"
              placeholder={auPoids ? 'kg' : 'à la pièce'}
              disabled={rupt} value={valPoids(l)}
              onChange={(e) => ecrire(l, 'poids', e.target.value)} />
          </label>
          <label>
            <span>Prix Patrice</span>
            <input className="vp-winput" inputMode="decimal" disabled={rupt}
              value={valPat(l)} onChange={(e) => ecrire(l, 'pat', e.target.value)} />
          </label>
          <label>
            <span>Ton prix</span>
            <input className="vp-winput" inputMode="decimal" disabled={rupt}
              value={valWil(l)} onChange={(e) => ecrire(l, 'wil', e.target.value)} />
          </label>
        </div>

        <div className="vp-pl-f">
          <span>
            coût {eur(stPatriceLive(l))}
            {!rupt && partiel(l) && (
              <b className="vp-partiel">{num(qteLivree(l))} livré(s) sur {num(l.quantite)}</b>
            )}
          </span>
          <b>{estEstime(l) ? '≈ ' : ''}{eur(stLive(l))}</b>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="vp-section">
        <div className="vp-h2">Pesées &amp; ajustements</div>
        <div className="vp-sub">
          Saisis les poids réels et corrige les prix si Patrice a changé ses tarifs.
          Tout se recalcule en direct, y compris les impressions.
        </div>
        <div className="vp-vue">
          <button className={`vp-tab ${vue === 'client' ? 'on' : ''}`} onClick={() => setVue('client')}>Par client</button>
          <button className={`vp-tab ${vue === 'produit' ? 'on' : ''}`} onClick={() => setVue('produit')}>Par produit</button>
        </div>
        <ChoixLieu settings={settings} valeur={lieu} onChange={setLieu}
          commandes={toutesCmd} />
        {lieu !== '' && (
          <div className="vp-rupt-note" style={{ marginTop: 10 }}>
            Tu ne vois que la tournée <b>{lieu}</b>. Les totaux, le récap et
            « tout finaliser » ne portent que sur elle — l'autre tournée
            t'attend, elle n'est pas oubliée.
          </div>
        )}
      </div>

      {commandes.length === 0 ? (
        <div className="vp-empty">Aucune commande pour cette journée.</div>
      ) : vue === 'client' ? (
        commandes.map((c) => (
          <div className="vp-section" key={c.id}>
            <div className="vp-srow">
              <div>
                <div className="vp-h2" style={{ fontSize: 17 }}>{nomAffiche(c, toutesCmd)}</div>
                {c.telephone && <div className="vp-sub">{c.telephone}</div>}
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="vp-h2" style={{ fontSize: 17, color: 'var(--wine)' }}>{eur(totalCmd(c))}</div>
                {pctRemise(c) > 0 && (
                  <div className="vp-marge" style={{ color: 'var(--wine)' }}>
                    🎂 −{num(pctRemise(c))} % ({eur(montantRemise(totalBrutCmd(c), c))})
                  </div>
                )}
                {geste(c) > 0 && (
                  <div className="vp-marge" style={{ color: 'var(--green)' }}>
                    −{eur(geste(c))} · {c.remise_motif || 'geste'}
                  </div>
                )}
                <div className="vp-marge">marge {eur(totalCmd(c) - totalPatriceCmd(c))}</div>
              </div>
            </div>

            {gesteEdit && gesteEdit.id === c.id ? (
              <div className="vp-ajout" style={{ marginTop: 10 }}>
                <div className="vp-srow">
                  <b style={{ fontSize: 14.5 }}>Remise sur la commande de {c.nom_client}</b>
                  <button className="vp-sheet-x" onClick={() => setGesteEdit(null)} aria-label="Annuler">×</button>
                </div>
                <div className="vp-grid2" style={{ marginTop: 10 }}>
                  <div>
                    <label className="vp-label">Montant (€)</label>
                    <input className="vp-input" inputMode="decimal" autoFocus
                      value={gesteEdit.montant} placeholder="0"
                      onChange={(e) => setGesteEdit({ ...gesteEdit, montant: e.target.value })} />
                  </div>
                  <div>
                    <label className="vp-label">Motif, vu par le client</label>
                    <input className="vp-input" value={gesteEdit.motif}
                      placeholder="Ex : morceau plus petit que prévu"
                      onChange={(e) => setGesteEdit({ ...gesteEdit, motif: e.target.value })} />
                  </div>
                </div>
                <div className="vp-sub" style={{ marginTop: 6 }}>
                  Retranché après la remise d'anniversaire s'il y en a une.
                  Laisse le montant vide pour annuler la remise.
                </div>
                <div className="vp-grid2" style={{ marginTop: 10 }}>
                  <button className="vp-btn ghost" onClick={() => setGesteEdit(null)}>Annuler</button>
                  <button className="vp-btn green" disabled={gesteEnvoi}
                    onClick={() => enregistrerGeste(c)}>
                    {gesteEnvoi ? 'Enregistrement…' : 'Appliquer'}
                  </button>
                </div>
              </div>
            ) : (
              <button className="vp-ajout-b" onClick={() => ouvrirGeste(c)}>
                {geste(c) > 0 ? `✎ Remise de ${eur(geste(c))}` : '− Accorder une remise'}
              </button>
            )}
            <div style={{ marginTop: 10 }}>
              {(c.lignes || []).map((l) => ligneSaisie(l, `${l.emoji} ${nomLigne(l)}`))}
            </div>
            {ajoutPour === c.id ? (
              <div className="vp-ajout">
                <div className="vp-srow">
                  <b style={{ fontSize: 14.5 }}>Ajouter un produit à {c.nom_client}</b>
                  <button className="vp-sheet-x" onClick={() => { setAjoutPour(null); reinitAjout(); }}
                    aria-label="Annuler">×</button>
                </div>

                <div className="vp-field">
                  <label className="vp-label">Produit</label>
                  <input className="vp-input" value={aNom} autoComplete="off"
                    onChange={(e) => { setANom(e.target.value); setAProduit(null); }}
                    placeholder="Tape un nom, ou écris-le librement" />
                  {!aProduit && suggestionsAjout.length > 0 && (
                    <div className="vp-sugg" style={{ marginTop: 8 }}>
                      {suggestionsAjout.map((p) => (
                        <button key={p.id} className="vp-sugg-b" onClick={() => prendreProduit(p)}>
                          {p.emoji} {p.nom}
                        </button>
                      ))}
                    </div>
                  )}
                  {aProduit && variantesDe(aProduit).length > 0 && (
                    <select className="vp-input" style={{ marginTop: 8 }} value={aVar}
                      onChange={(e) => setAVar(e.target.value)}>
                      {variantesDe(aProduit).map((v) => (
                        <option key={v.id} value={v.id}>{v.nom}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="vp-seg" style={{ marginTop: 10 }}>
                  <button className={!aKilo ? 'on' : ''} onClick={() => setAKilo(false)}>À la pièce</button>
                  <button className={aKilo ? 'on' : ''} onClick={() => setAKilo(true)}>Au poids</button>
                </div>

                <div className="vp-pl-g">
                  <label>
                    <span>Quantité</span>
                    <input className="vp-winput" inputMode="decimal" value={aQte}
                      onChange={(e) => setAQte(e.target.value)} />
                  </label>
                  <label>
                    <span>Poids (kg)</span>
                    <input className="vp-winput" inputMode="decimal" value={aPoids} disabled={!aKilo}
                      onChange={(e) => setAPoids(e.target.value)} placeholder={aKilo ? 'kg' : '—'} />
                  </label>
                  <label>
                    <span>Prix Patrice</span>
                    <input className="vp-winput" inputMode="decimal" value={aPat}
                      onChange={(e) => setAPat(e.target.value)} />
                  </label>
                  <label>
                    <span>Ton prix</span>
                    <input className="vp-winput" inputMode="decimal" value={aWil}
                      onChange={(e) => setAWil(e.target.value)} />
                  </label>
                </div>

                <div className="vp-pl-f">
                  <span>
                    coût {eur(aPoids.trim() !== '' && !isNaN(nombre(aPoids))
                      ? nombre(aPoids) * (nombre(aPat) || 0)
                      : (aKilo ? 0 : (nombre(aQte) || 0) * (nombre(aPat) || 0)))}
                  </span>
                  <b>
                    {eur(aPoids.trim() !== '' && !isNaN(nombre(aPoids))
                      ? nombre(aPoids) * (nombre(aWil) || 0)
                      : (aKilo ? 0 : (nombre(aQte) || 0) * (nombre(aWil) || 0)))}
                  </b>
                </div>

                <button className="vp-btn" style={{ width: '100%', marginTop: 10 }}
                  disabled={aEnvoi} onClick={() => enregistrerAjout(c)}>
                  {aEnvoi ? 'Ajout…' : 'Ajouter cette ligne'}
                </button>
                <div className="vp-sub" style={{ marginTop: 6 }}>
                  Au poids sans pesée saisie, la ligne arrive à 0 € : tu la complètes juste au-dessus.
                </div>
              </div>
            ) : (
              <button className="vp-ajout-b" onClick={() => ouvrirAjout(c)}>
                ＋ Ajouter un produit à cette commande
              </button>
            )}

            {c.note && <div className="vp-sub" style={{ marginTop: 8, fontStyle: 'italic' }}>« {c.note} »</div>}
            <div className="vp-grid2" style={{ marginTop: 10 }}>
              <button className="vp-btn ghost sm"
                onClick={async () => { (await copier(noteClient(c))) && showToast(`Note de ${c.nom_client} copiée`); }}>
                Copier sa note
              </button>
              <button className="vp-btn ghost sm" onClick={() => imprimerNote(c)}>
                Imprimer sa note
              </button>
            </div>
          </div>
        ))
      ) : (
        liste.map((g) => (
          <div className="vp-section" key={g.nom}>
            <div className="vp-h2" style={{ fontSize: 16 }}>{g.emoji} {g.nom}</div>
            <div className="vp-groupe-prix">
              <span>Appliquer à tout le produit</span>
              <input className="vp-winput" inputMode="decimal" placeholder="Patrice"
                value={prixGroupe[`${g.nom}|pat`] ?? ''}
                onChange={(e) => appliquerAuGroupe(g, 'pat', e.target.value)} />
              <input className="vp-winput" inputMode="decimal" placeholder="Ton prix"
                value={prixGroupe[`${g.nom}|wil`] ?? ''}
                onChange={(e) => appliquerAuGroupe(g, 'wil', e.target.value)} />
            </div>
            {g.lignes.map(({ l, client }) => ligneSaisie(l, client))}
          </div>
        ))
      )}

      {commandes.length > 0 && (
        <>
          <button className="vp-cta" disabled={enCours || nbModifs === 0} onClick={enregistrer}>
            {enCours ? 'Enregistrement…'
              : nbModifs === 0 ? 'Aucune modification à enregistrer'
              : `Enregistrer ${nbModifs} ligne${nbModifs > 1 ? 's' : ''} & recalculer`}
          </button>

          <div className="vp-section" style={{ marginTop: 14 }}>
            <div className="vp-srow">
              <div className="vp-h2" style={{ fontSize: 16 }}>Feuille de totaux</div>
              <div style={{ textAlign: 'right' }}>
                <div className="vp-h2" style={{ fontSize: 16, color: 'var(--wine)' }}>{eur(totalRetenu)}</div>
                <div className="vp-marge">marge {eur(totalRetenu - totalPatriceRetenu)}</div>
              </div>
            </div>
            <div className="vp-sub">
              À payer à Patrice : <b>{eur(totalPatriceRetenu)}</b>.
            </div>

            {exclus.length > 0 && (
              <div className="vp-rupt-note" style={{ marginTop: 10 }}>
                {exclus.length} note{exclus.length > 1 ? 's' : ''} écartée{exclus.length > 1 ? 's' : ''} du
                récap — {eur(totalGroupe - totalRetenu)} non compté{(totalGroupe - totalRetenu) > 1 ? 's' : ''}.
                Les commandes restent intactes.
              </div>
            )}

            {commandes.length > 1 && (
              <>
                <button className="vp-btn ghost sm" style={{ marginTop: 10 }}
                  onClick={() => setChoixExclus((o) => !o)}>
                  {choixExclus
                    ? 'Masquer la sélection'
                    : `Choisir les notes à compter (${retenues.length}/${commandes.length})`}
                </button>

                {choixExclus && (
                  <div className="vp-liste" style={{ marginTop: 10 }}>
                    {commandes.map((c) => (
                      <label className="vp-liste-l" key={`ex-${c.id}`} style={{ cursor: 'pointer', gap: 10 }}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <input type="checkbox" checked={!estExclu(c)}
                            onChange={() => basculerExclu(c)}
                            style={{ width: 20, height: 20, accentColor: 'var(--wine)', flex: '0 0 auto' }} />
                          <span style={{
                            textDecoration: estExclu(c) ? 'line-through' : 'none',
                            opacity: estExclu(c) ? 0.55 : 1,
                          }}>
                            {nomAffiche(c, toutesCmd)}
                            {c.statut === 'finalisee' && (
                              <span className="vp-pill" style={{ marginLeft: 6, color: 'var(--green)' }}>finalisée</span>
                            )}
                          </span>
                        </span>
                        <b style={{ opacity: estExclu(c) ? 0.45 : 1, whiteSpace: 'nowrap' }}>{eur(totalCmd(c))}</b>
                      </label>
                    ))}
                    <div className="vp-grid2" style={{ marginTop: 10 }}>
                      <button className="vp-btn ghost sm" onClick={() => setExclus([])}>
                        Tout compter
                      </button>
                      <button className="vp-btn ghost sm"
                        onClick={() => setExclus(commandes.map((c) => String(c.id)))}>
                        Tout écarter
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            <button className="vp-cta" style={{ marginTop: 12 }} onClick={imprimerToutesNotes}>
              Imprimer les notes des clients
            </button>
            <div className="vp-sub" style={{ marginTop: 6 }}>
              Une note par voisin, avec <b>tes prix uniquement</b> — aucun coût Patrice.
              C'est le document à leur remettre. Les notes écartées y figurent quand même :
              une note en trop se jette, une note manquante se paie.
            </div>

            <div className="vp-grid2" style={{ marginTop: 16 }}>
              <button className="vp-btn ghost" onClick={imprimer}>Détail + coûts (pour toi)</button>
              <button className="vp-btn green" onClick={async () => { (await copier(recapGlobal())) && showToast('Récap global copié'); }}>Copier le récap</button>
            </div>
          </div>

          <div className="vp-section">
            <div className="vp-srow">
              <div>
                <div className="vp-h2" style={{ fontSize: 16 }}>Envoyer les notes sur WhatsApp</div>
                <div className="vp-sub">
                  Un message privé par voisin, sa note déjà écrite. C'est la seule façon
                  d'être réellement notifié — et personne ne voit ce que dépensent les autres.
                </div>
              </div>
              <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                <div className="vp-h2" style={{ fontSize: 16, color: 'var(--green)' }}>
                  {envoyes.length}/{commandes.length}
                </div>
                <div className="vp-marge">envoyés</div>
                {nbFinalisees > 0 && (
                  <div className="vp-marge" style={{ marginTop: 2 }}>
                    {nbVues}/{nbFinalisees} factures vues
                  </div>
                )}
              </div>
            </div>

            <div className="vp-liste" style={{ marginTop: 12 }}>
              {commandes.map((c) => (
                telEdit && telEdit.id === c.id ? (
                  <div className="vp-liste-l" key={c.id} style={{ display: 'block' }}>
                    <div style={{ fontWeight: 700 }}>{c.nom_client}</div>
                    <div className="vp-sub" style={{ marginTop: 2 }}>
                      {c.user_id
                        ? 'Enregistré sur la commande et dans sa fiche membre.'
                        : "Commande saisie à la main : ça ne vaut que pour cette commande."}
                    </div>
                    <label className="vp-label" style={{ marginTop: 8 }}>Téléphone</label>
                    <input className="vp-input" autoFocus
                      inputMode="tel" type="tel" placeholder="06 12 34 56 78"
                      value={telEdit.tel}
                      onChange={(e) => setTelEdit({ ...telEdit, tel: e.target.value })}
                      onKeyDown={(e) => { if (e.key === 'Enter') enregistrerTel(c); }} />
                    {c.user_id && (
                      <>
                        <label className="vp-label" style={{ marginTop: 10 }}>Ton repère pour cette personne</label>
                        <input className="vp-input" value={telEdit.pseudo}
                          placeholder="Ex : Amélie Mouranchon, Vincent le grand…"
                          onChange={(e) => setTelEdit({ ...telEdit, pseudo: e.target.value })}
                          onKeyDown={(e) => { if (e.key === 'Enter') enregistrerTel(c); }} />
                        <div className="vp-sub" style={{ marginTop: 5 }}>
                          Remplace le nom du compte partout dans l'admin, et dans le
                          récap du groupe. Retenu pour les prochaines commandes.
                        </div>
                      </>
                    )}
                    <div className="vp-grid2" style={{ marginTop: 10 }}>
                      <button className="vp-btn ghost sm" onClick={() => setTelEdit(null)}>Annuler</button>
                      <button className="vp-btn green sm" disabled={telEnvoi}
                        onClick={() => enregistrerTel(c)}>
                        {telEnvoi ? 'Enregistrement…' : 'Enregistrer'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="vp-liste-l" key={c.id}>
                    <span style={{ minWidth: 0 }}>
                      {dejaEnvoye(c) ? '✅ ' : ''}
                      {alias[String(c.user_id)] || c.nom_client}
                      <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                        {alias[String(c.user_id)]
                          ? `compte : ${c.nom_client} · `
                          : (c.user_id ? '🏷️ sans repère · ' : '')}
                        {telDe(c)
                          ? telDe(c)
                          : <span style={{ color: 'var(--wine)', fontWeight: 700 }}>sans numéro</span>}
                        {' · '}{eur(totalCmd(c))}
                        {c.total_final != null && (
                          c.facture_vue_le
                            ? <span style={{ color: 'var(--green)', fontWeight: 700 }}>
                                {' · '}facture vue {quandVue(c.facture_vue_le)}
                              </span>
                            : <span>{' · '}facture pas encore ouverte</span>
                        )}
                      </small>
                    </span>
                    <div className="vp-macmd-b">
                      <button className="vp-btn ghost sm" onClick={() => ouvrirTel(c)}
                        aria-label={`Modifier le numéro et le nom WhatsApp de ${c.nom_client}`}>
                        {c.telephone ? '✎' : '＋ numéro'}
                      </button>
                      <button className={`vp-btn sm ${dejaEnvoye(c) ? 'ghost' : 'green'}`}
                        disabled={!telWa(c)} onClick={() => ouvrirWa(c)}>
                        {dejaEnvoye(c) ? 'Renvoyer' : 'Envoyer'}
                      </button>
                    </div>
                  </div>
                )
              ))}
            </div>

            {envoyes.length > 0 && (
              <button className="vp-btn ghost sm" style={{ marginTop: 10 }}
                onClick={() => setEnvoyes([])}>
                Remettre les coches à zéro
              </button>
            )}

            <div className="vp-sub" style={{ marginTop: 12 }}>
              Chaque bouton ouvre la conversation du voisin avec le message prêt&nbsp;:
              il te reste à appuyer sur envoyer. Les coches ✅ te servent à ne pas
              perdre le fil — elles disparaissent si tu recharges la page.
              <br />
              <b>＋ numéro</b> ou <b>✎</b> pour corriger sur place le téléphone et le
              nom WhatsApp. Pour un membre, la correction va aussi dans sa fiche&nbsp;:
              tu ne la refais pas à la commande suivante. L'onglet <b>Membres</b> permet
              de compléter tous les noms WhatsApp d'un coup.
            </div>
          </div>

          <div className="vp-section">
            <div className="vp-h2" style={{ fontSize: 16 }}>Un seul message dans le groupe</div>
            <div className="vp-sub">
              Si tu préfères tout annoncer d'un coup, deux formulations à coller
              dans le groupe WhatsApp.
            </div>

            <button className="vp-btn green" style={{ width: '100%', marginTop: 12 }}
              onClick={async () => { (await copier(annonceNotes())) && showToast('Annonce copiée'); }}>
              Copier « vos notes sont en ligne » (sans montants)
            </button>
            <div className="vp-sub" style={{ marginTop: 6 }}>
              Recommandé : chacun ouvre « Mon compte » et voit sa note détaillée.
              Aucun montant n'est étalé dans le groupe.
            </div>

            <button className="vp-btn" style={{ width: '100%', marginTop: 14 }}
              onClick={async () => { (await copier(recapArobase())) && showToast('Récap avec @ copié'); }}>
              Copier le récap avec les @noms
            </button>
            <div className="vp-rupt-note" style={{ marginTop: 8 }}>
              <b>À savoir :</b> un «&nbsp;@nom&nbsp;» collé dans WhatsApp reste du
              texte simple — il ne déclenche <b>aucune notification</b> et n'apparaît
              pas en bleu. WhatsApp ne crée une vraie mention que si tu tapes le
              «&nbsp;@&nbsp;» toi-même dans la zone de saisie et que tu choisis le
              contact dans la liste qui s'ouvre. Ce récap sert donc juste à ce que
              chacun repère sa ligne. Pour être sûr que les gens voient leur montant,
              utilise les envois individuels juste au-dessus.
            </div>
          </div>

          <div className="vp-section">
            <div className="vp-h2" style={{ fontSize: 16 }}>Liste d'encaissement</div>
            <div className="vp-sub">Un nom, un montant. À imprimer pour faire le tour des voisins.</div>
            <div className="vp-liste">
              {commandes.map((c) => (
                <div className="vp-liste-l" key={c.id}>
                  <span>{nomAffiche(c, toutesCmd)}</span>
                  <b>{eur(totalCmd(c))}</b>
                </div>
              ))}
              <div className="vp-liste-l tot"><span>Total groupe</span><b>{eur(totalGroupe)}</b></div>
            </div>
            <button className="vp-btn" style={{ width: '100%', marginTop: 12 }} onClick={imprimerListe}>
              Imprimer / PDF — liste d'encaissement
            </button>
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Admin : Membres ---------- */
/* Mot de passe provisoire lisible : pas de 0/O ni 1/l, parce qu'il
   va être dicté ou recopié depuis WhatsApp. */
function motDePasseProvisoire() {
  const lettres = 'abcdefghijkmnpqrstuvwxyz';
  const chiffres = '23456789';
  let out = '';
  for (let i = 0; i < 5; i += 1) out += lettres[Math.floor(Math.random() * lettres.length)];
  out += '-';
  for (let i = 0; i < 4; i += 1) out += chiffres[Math.floor(Math.random() * chiffres.length)];
  return out;
}

function AdminMembres({ showToast, settings, pinAdmin }) {
  /* ---- réinitialiser le mot de passe d'un membre ----
     Porte de secours quand l'e-mail de récupération n'arrive pas :
     Supabase n'envoie que deux mails par heure pour tout le projet,
     depuis un domaine souvent filtré. On pose un mot de passe
     provisoire, tu le transmets de vive voix ou par WhatsApp. */
  const [mdpFait, setMdpFait] = useState(null);   // { id, valeur }
  const [mdpEnCours, setMdpEnCours] = useState('');

  const reinitMdp = async (m) => {
    if (!m.email) { showToast(`Pas d'adresse e-mail pour ${m.nom}`); return; }
    if (!window.confirm(
      `Poser un mot de passe provisoire pour ${m.nom} ?\n\n`
      + `Son mot de passe actuel sera remplacé. Tu devras lui transmettre le nouveau.`
    )) return;
    const provisoire = motDePasseProvisoire();
    setMdpEnCours(String(m.id));
    try {
      const { data, error } = await supabase.rpc('admin_reinit_mdp', {
        p_pin: pinAdmin, p_email: m.email, p_mdp: provisoire,
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (data === 'introuvable') { showToast(`Aucun compte à l'adresse ${m.email}`); return; }
      if (data !== 'ok') { showToast('Refusé par la base'); return; }
      setMdpFait({ id: String(m.id), valeur: provisoire });
      showToast('Mot de passe provisoire posé');
    } finally { setMdpEnCours(''); }
  };

  const [membres, setMembres] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [recherche, setRecherche] = useState('');

  const [reperes, setReperes] = useState({});

  const charger = async () => {
    const [{ data, error }, reps] = await Promise.all([
      supabase.from('viande_clients').select('*').order('created_at', { ascending: false }),
      chargerReperes(),
    ]);
    if (error) showToast(messageErreur(error));
    setMembres(data || []);
    setReperes(reps);
    setChargement(false);
  };
  useEffect(() => { charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ton repère d'abord, le nom qu'il a donné à l'inscription ensuite
  const repereDe = (m) => {
    const r = reperes[String(m.id)];
    return (r && r.repere) || m.alias_whatsapp || '';
  };

  /* ---- pseudo WhatsApp ----
     Le champ est facultatif à l'inscription et beaucoup le laissent
     vide, ou s'inscrivent sous un nom qui n'est pas celui affiché sur
     WhatsApp. Sans ce repère, impossible de retrouver la bonne
     conversation au moment d'envoyer les notes. */
  const [aliasEdit, setAliasEdit] = useState(null); // { id, valeur }
  const [aliasEnvoi, setAliasEnvoi] = useState(false);
  // 'tous' | 'repere' | 'anniv' | 'incomplet'
  const [filtre, setFiltre] = useState('tous');

  /* ---- codes promo ----
     Tu peux en créer un à la main (dépannage, geste commercial) et
     voir tous ceux qui circulent. Les fonctions sont protégées par
     ton code PIN, vérifié côté base. */
  const PIN = pinAdmin || '';
  const [codes, setCodes] = useState([]);
  const [codesOuvert, setCodesOuvert] = useState(false);
  const [changements, setChangements] = useState([]);
  const [codeEnCours, setCodeEnCours] = useState(false);

  const chargerCodes = async () => {
    const [{ data: cs }, { data: ch }] = await Promise.all([
      supabase.rpc('admin_lister_codes', { p_pin: PIN }),
      supabase.rpc('admin_changements_naissance', { p_pin: PIN }),
    ]);
    setCodes(cs || []);
    setChangements(ch || []);
  };
  useEffect(() => { if (PIN) chargerCodes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [PIN]);

  const etatCode = (c) => {
    if (c.utilise_le) return { txt: 'utilisé', coul: 'var(--muted)' };
    if (new Date(c.expire_le) <= new Date()) return { txt: 'expiré', coul: 'var(--muted)' };
    const j = Math.ceil((new Date(c.expire_le) - new Date()) / 86400000);
    return { txt: `actif · ${j} j`, coul: 'var(--green)' };
  };

  const creerCodePour = async (m) => {
    const pct = window.prompt(`Remise pour ${m.nom} — pourcentage ?`, '5');
    if (pct === null) return;
    const n = nombre(pct);
    if (isNaN(n) || n <= 0 || n >= 100) { showToast('Pourcentage invalide'); return; }
    const jours = window.prompt('Valable combien de jours ?', '7');
    if (jours === null) return;
    const j = Math.round(nombre(jours));
    if (isNaN(j) || j < 1) { showToast('Durée invalide'); return; }
    setCodeEnCours(true);
    try {
      const { data, error } = await supabase.rpc('admin_creer_code', {
        p_pin: PIN, p_user: m.id, p_pct: n, p_jours: j, p_motif: 'geste',
      });
      if (error) { showToast(messageErreur(error)); return; }
      if (!data) { showToast('Refusé — vérifie ton code PIN dans Réglages'); return; }
      await chargerCodes();
      setCodesOuvert(true);
      showToast(`Code ${data} créé pour ${m.nom} — ${n} % pendant ${j} j`);
    } finally { setCodeEnCours(false); }
  };

  const supprimerCode = async (c) => {
    if (!window.confirm(`Supprimer le code ${c.code} de ${c.nom} ?`)) return;
    const { error } = await supabase.rpc('admin_supprimer_code', { p_pin: PIN, p_code: c.code });
    if (error) { showToast(messageErreur(error)); return; }
    chargerCodes(); showToast('Code supprimé');
  };

  const reactiverCode = async (c) => {
    if (!window.confirm(`Rendre le code ${c.code} à nouveau utilisable pendant 7 jours ?`)) return;
    const { error } = await supabase.rpc('admin_reactiver_code', { p_pin: PIN, p_code: c.code, p_jours: 7 });
    if (error) { showToast(messageErreur(error)); return; }
    chargerCodes(); showToast('Code réactivé');
  };

  /* ---- corriger les coordonnées ----
     Le téléphone ne vit que dans viande_clients : un update suffit.
     L'adresse, elle, existe aussi dans le compte de connexion, et
     c'est une fonction en base qui change les deux ensemble. Sans
     ça, l'écran afficherait la bonne adresse pendant que le voisin
     continuerait à se connecter avec l'ancienne. */
  const [coordEdit, setCoordEdit] = useState(null);   // { id, tel, email }
  const [coordEnvoi, setCoordEnvoi] = useState(false);

  const enregistrerCoord = async (m) => {
    const tel = String(coordEdit.tel || '').trim();
    const mail = String(coordEdit.email || '').trim().toLowerCase();
    setCoordEnvoi(true);
    try {
      if (tel !== String(m.telephone || '')) {
        const r = await majFicheClient(m.id, { telephone: tel || null });
        if (!r.ok) { showToast(r.message); return; }
      }
      if (mail && mail !== String(m.email || '').toLowerCase()) {
        const { data, error } = await supabase.rpc('admin_changer_email', {
          p_pin: pinAdmin, p_user_id: m.id, p_email: mail,
        });
        if (error) { showToast(messageErreur(error)); return; }
        if (data === 'refus') { showToast('Refusé — vérifie ton code dans Réglages'); return; }
        if (data === 'invalide') { showToast('Cette adresse ne ressemble pas à une adresse'); return; }
        if (data === 'prise') { showToast('Cette adresse est déjà utilisée par un autre compte'); return; }
        if (data === 'introuvable') { showToast('Compte de connexion introuvable'); return; }
        if (data !== 'ok') { showToast('Changement refusé par la base'); return; }
      }
      setCoordEdit(null);
      charger();
      showToast('Coordonnées corrigées');
    } finally { setCoordEnvoi(false); }
  };

  const enregistrerAlias = async (m) => {
    const v = (aliasEdit && aliasEdit.valeur ? aliasEdit.valeur : '').trim();
    setAliasEnvoi(true);
    try {
      const r = await enregistrerRepere(m.id, { repere: v || null });
      if (!r.ok) { showToast(r.message); return; }
      setAliasEdit(null);
      charger();
      showToast(v ? `Repère enregistré : ${v}` : 'Repère effacé');
    } finally { setAliasEnvoi(false); }
  };

  const basculerBlocage = async (m) => {
    if (!m.bloque && !window.confirm(
      `Bloquer ${m.nom} ?\n\nSon compte restera actif mais il ne pourra plus commander.`
    )) return;
    const r = await majFicheClient(m.id, { bloque: !m.bloque });
    if (!r.ok) { showToast(r.message); return; }
    charger();
    showToast(!m.bloque ? 'Compte bloqué' : 'Blocage levé');
  };

  const q = normaliser(recherche.trim());
  const parRecherche = !q ? membres : membres.filter((m) =>
    normaliser(m.nom).includes(q) || normaliser(m.email).includes(q)
    || normaliser(repereDe(m)).includes(q)
    || String(m.telephone || '').includes(recherche.trim()));
  const nbSansAlias = membres.filter((m) => !m.bloque && !repereDe(m)).length;
  // Un profil « complet » a de quoi envoyer une facture et penser à la
  // personne le jour venu.
  const profilComplet = (m) => !!(m.nom && m.telephone && m.date_naissance && m.ville);
  const manques = (m) => [
    !repereDe(m) && 'repère',
    !m.date_naissance && 'anniversaire',
    !m.ville && 'commune',
    !m.telephone && 'téléphone',
  ].filter(Boolean);

  const listeFiltree =
      filtre === 'repere'    ? parRecherche.filter((m) => !repereDe(m))
    : filtre === 'anniv'     ? parRecherche.filter((m) => !m.date_naissance)
    : filtre === 'incomplet' ? parRecherche.filter((m) => !profilComplet(m))
    : parRecherche;

  const nbSansAnniv = membres.filter((m) => !m.bloque && !m.date_naissance).length;
  const nbIncomplets = membres.filter((m) => !m.bloque && !profilComplet(m)).length;
  const nbAnnivAuj = membres.filter((m) => estAnniversaire(m.date_naissance)).length;

  // Homonymes : c'est là que le repère devient indispensable.
  const prenomsEnDouble = new Set(
    Object.entries(
      membres.reduce((acc, m) => {
        const k = normaliser(String(m.nom || '').trim().split(/\s+/)[0]);
        if (k) acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {})
    ).filter(([, n]) => n > 1).map(([k]) => k)
  );
  const estHomonyme = (m) =>
    prenomsEnDouble.has(normaliser(String(m.nom || '').trim().split(/\s+/)[0]));

  const texte = () => membres
    .filter((m) => !m.bloque)
    .map((m) => `${m.nom}${repereDe(m) ? ` (${repereDe(m)})` : ''} : ${m.telephone}`)
    .join('\n');

  /* ---- parrainages ----
     Qui fait réellement grandir le groupe. Les noms sont regroupés
     sans tenir compte de la casse ni des accents, sinon « Jean-Luc »
     et « jean luc » comptent pour deux. */
  const [parrainsOuvert, setParrainsOuvert] = useState(false);
  const classementParrains = Object.values(
    membres.reduce((acc, m) => {
      const nomP = String(m.parrain || '').trim();
      if (!nomP) return acc;
      const k = normaliser(nomP);
      if (!acc[k]) acc[k] = { nom: nomP, cle: k, filleuls: [] };
      acc[k].filleuls.push(m);
      return acc;
    }, {})
  ).sort((a, b) => b.filleuls.length - a.filleuls.length);

  /* Le nom saisi correspond-il à un compte ? On compare le texte libre
     au prénom du compte et au repère, sans casse ni accents, et on
     accepte qu'il soit contenu dans l'autre (« Jean » ↔ « Jean Dupont »).
     Trouvé, le parrain est récompensable en un clic. */
  const compteDuParrain = (p2) => membres.find((m) => {
    const a2 = normaliser(m.nom);
    const b2 = normaliser(repereDe(m));
    return a2 === p2.cle || b2 === p2.cle
      || (p2.cle.length >= 4 && (a2.includes(p2.cle) || p2.cle.includes(a2)))
      || (b2 && p2.cle.length >= 4 && (b2.includes(p2.cle) || p2.cle.includes(b2)));
  }) || null;

  /* ---- export de la base ----
     Un seul fichier, lisible par Excel comme par les outils d'envoi
     (Brevo, Mailchimp, Sendinblue…). La colonne « Newsletter » est
     la première chose à filtrer avant d'écrire à qui que ce soit. */
  const nbNews = membres.filter((m) => !m.bloque && m.newsletter !== false).length;
  const nbRefus = membres.filter((m) => !m.bloque && m.newsletter === false).length;

  const exporter = (seulementAbonnes) => {
    const liste = membres
      .filter((m) => !m.bloque)
      .filter((m) => (seulementAbonnes ? m.newsletter !== false : true))
      .filter((m) => (seulementAbonnes ? String(m.email || '').includes('@') : true));
    if (!liste.length) { showToast('Personne à exporter'); return; }

    const entetes = [
      'Nom', 'Repere', 'Email', 'Telephone', 'Nom WhatsApp',
      'Commune', 'Code postal', 'Anniversaire', 'Date de naissance',
      'Newsletter', 'Parraine par', 'Inscrit le',
    ];
    const lignes = liste.map((m) => [
      m.nom || '',
      repereDe(m),
      m.email || '',
      m.telephone || '',
      m.alias_whatsapp || '',
      m.ville || '',
      m.code_postal || '',
      m.date_naissance ? annivLisible(m.date_naissance) : '',
      m.date_naissance ? String(m.date_naissance).slice(0, 10) : '',
      m.newsletter === false ? 'non' : 'oui',
      m.parrain || '',
      m.created_at ? new Date(m.created_at).toLocaleDateString('fr-FR') : '',
    ]);

    const jour = new Date().toISOString().slice(0, 10);
    const nomFichier = seulementAbonnes
      ? `viande-noisy-newsletter-${jour}.csv`
      : `viande-noisy-membres-${jour}.csv`;
    if (telecharger(nomFichier, versCsv(entetes, lignes))) {
      showToast(`${liste.length} contact(s) exporté(s)`);
    } else {
      showToast('Téléchargement impossible sur cet appareil');
    }
  };

  /* ---- anniversaires ----
     Pas d'envoi automatique possible : WhatsApp n'autorise l'écriture
     qu'aux numéros qui ont donné leur accord, et ce n'est le cas que
     du tien. L'app te prévient donc, et tu envoies d'un clic — ce qui
     vaut mieux qu'un message robot, pour ce genre d'attention. */
  const [annivOuvert, setAnnivOuvert] = useState(false);

  const aFeter = membres
    .filter((m) => !m.bloque && m.date_naissance)
    .map((m) => ({ m, dans: joursAvantAnniv(m.date_naissance) }))
    .filter((x) => x.dans !== null && x.dans <= 30)
    .sort((a, b) => a.dans - b.dans);
  const aujourdhui = aFeter.filter((x) => x.dans === 0);

  const messageAnniv = (m) => (
    `🎂 Joyeux anniversaire ${m.nom} !\n\n`
    + `Une très belle journée à toi, de la part de ${(settings && settings.titre) || 'Viande Noisy'}. 🥩\n`
    + `Profite bien, et à bientôt pour la prochaine commande !`
  );

  const envoyerAnniv = (m) => {
    const d = String(m.telephone || '').replace(/\D/g, '');
    if (!d) { showToast(`Pas de numéro pour ${m.nom}`); return; }
    const tel = d.startsWith('33') ? d : d.startsWith('0') ? `33${d.slice(1)}` : d;
    window.open(
      `https://wa.me/${tel}?text=${encodeURIComponent(texteSortant(messageAnniv(m)))}`,
      '_blank', 'noopener,noreferrer'
    );
  };

  const quand = (n) => (n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} jours`);

  return (
    <>
      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2">{membres.length} membre(s)</div>
            <div className="vp-sub">
              Inscription libre et immédiate. Tu peux bloquer un compte ici si besoin.
            </div>
          </div>
          <button className="vp-btn ghost sm"
            onClick={async () => { (await copier(texte())) && showToast('Liste copiée'); }}>
            Copier
          </button>
        </div>

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <button className="vp-btn green sm" onClick={() => exporter(true)}>
            ✉️ Export newsletter ({nbNews})
          </button>
          <button className="vp-btn ghost sm" onClick={() => exporter(false)}>
            📄 Export complet
          </button>
        </div>
        <div className="vp-sub" style={{ marginTop: 6 }}>
          Fichier CSV, ouvrable dans Excel et importable dans Brevo ou Mailchimp.
          L'export newsletter ne contient que les personnes ayant une adresse e-mail
          et <b>n'ayant pas refusé</b> de recevoir tes annonces
          {nbRefus > 0 ? ` (${nbRefus} refus à ce jour)` : ''}.
          Pense à inclure un lien de désinscription dans tes envois.
        </div>

        <div className="vp-tabs" style={{ marginTop: 12 }}>
          <button className={filtre === 'tous' ? 'on' : ''} onClick={() => setFiltre('tous')}>
            Tous ({membres.length})
          </button>
          {nbIncomplets > 0 && (
            <button className={filtre === 'incomplet' ? 'on' : ''} onClick={() => setFiltre('incomplet')}>
              📋 Profil à compléter ({nbIncomplets})
            </button>
          )}
          {nbSansAnniv > 0 && (
            <button className={filtre === 'anniv' ? 'on' : ''} onClick={() => setFiltre('anniv')}>
              🎂 Sans date ({nbSansAnniv})
            </button>
          )}
          {nbSansAlias > 0 && (
            <button className={filtre === 'repere' ? 'on' : ''} onClick={() => setFiltre('repere')}>
              🏷️ Sans repère ({nbSansAlias})
            </button>
          )}
        </div>

        <div className="vp-sub" style={{ marginTop: 8 }}>
          {filtre === 'repere' ? (
            <>Un repère, c'est <b>ta</b> façon de reconnaître quelqu'un : nom de famille,
            surnom, lieu-dit. Il remplace le nom du compte partout dans l'admin —
            indispensable quand quatre Vincent commandent le même jour.</>
          ) : filtre === 'anniv' ? (
            <>Ceux qui n'ont pas renseigné leur date de naissance. Elle est facultative,
            mais sans elle pas de remise d'anniversaire — un petit rappel dans le groupe
            suffit souvent.</>
          ) : filtre === 'incomplet' ? (
            <>Il manque à ces comptes au moins un élément parmi : repère, date
            d'anniversaire, commune, téléphone. Le détail est indiqué sur chaque fiche.</>
          ) : (
            <>
              {membres.filter((m) => profilComplet(m)).length} profil(s) complet(s)
              sur {membres.length}.
              {nbAnnivAuj > 0 && <> · <b style={{ color: 'var(--wine)' }}>
                🎉 {nbAnnivAuj} anniversaire{nbAnnivAuj > 1 ? 's' : ''} aujourd'hui
              </b></>}
            </>
          )}
        </div>
      </div>

      {aFeter.length > 0 && (
        <div className="vp-section" style={{ marginTop: 14 }}>
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                🎂 {aujourdhui.length > 0
                  ? `${aujourdhui.length} anniversaire${aujourdhui.length > 1 ? 's' : ''} aujourd'hui`
                  : `Prochain anniversaire ${quand(aFeter[0].dans)}`}
              </div>
              <div className="vp-sub">{aFeter.length} dans les 30 jours qui viennent.</div>
            </div>
            <button className="vp-btn ghost sm" onClick={() => setAnnivOuvert(!annivOuvert)}>
              {annivOuvert ? 'Masquer' : 'Voir'}
            </button>
          </div>

          {(annivOuvert || aujourdhui.length > 0) && (
            <div className="vp-liste" style={{ marginTop: 12 }}>
              {(annivOuvert ? aFeter : aujourdhui).map(({ m, dans }) => (
                <div className="vp-liste-l" key={m.id}>
                  <span style={{ minWidth: 0 }}>
                    {dans === 0 ? '🎉 ' : ''}{repereDe(m) || m.nom}
                    <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                      {annivLisible(m.date_naissance)} · {quand(dans)}
                      {m.telephone ? '' : ' · sans numéro'}
                    </small>
                  </span>
                  <button className={`vp-btn sm ${dans === 0 ? 'green' : 'ghost'}`}
                    style={{ flex: '0 0 auto' }}
                    disabled={!m.telephone} onClick={() => envoyerAnniv(m)}>
                    Souhaiter
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="vp-sub" style={{ marginTop: 10 }}>
            Le bouton ouvre la conversation WhatsApp avec le message déjà écrit —
            tu peux le retoucher avant d'envoyer. Pas d'envoi automatique&nbsp;:
            WhatsApp n'autorise l'écriture qu'aux numéros qui l'ont accepté, et
            un mot de ta main vaut mieux qu'un message de robot.
          </div>
        </div>
      )}

      {classementParrains.length > 0 && (
        <div className="vp-section" style={{ marginTop: 14 }}>
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                🤝 {classementParrains.length} parrain(s)
              </div>
              <div className="vp-sub">
                {classementParrains.reduce((n, p2) => n + p2.filleuls.length, 0)} inscriptions
                amenées par un voisin.
              </div>
            </div>
            <button className="vp-btn ghost sm" onClick={() => setParrainsOuvert(!parrainsOuvert)}>
              {parrainsOuvert ? 'Masquer' : 'Voir'}
            </button>
          </div>

          {parrainsOuvert && (
            <>
              <div className="vp-liste" style={{ marginTop: 12 }}>
                {classementParrains.map((p2, i) => {
                  const compte = compteDuParrain(p2);
                  return (
                    <div className="vp-liste-l" key={p2.nom + i}>
                      <span style={{ minWidth: 0 }}>
                        {i === 0 ? '🥇 ' : i === 1 ? '🥈 ' : i === 2 ? '🥉 ' : ''}
                        <b>{p2.nom}</b>
                        {!compte && <span className="vp-badge-dbl">PAS DE COMPTE</span>}
                        <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                          {p2.filleuls.length} filleul(s) : {p2.filleuls.map((f) => f.nom).join(', ')}
                        </small>
                      </span>
                      <div className="vp-macmd-b">
                        {compte && (
                          <button className="vp-btn ghost sm" disabled={codeEnCours}
                            onClick={() => creerCodePour(compte)}>🎁 Merci</button>
                        )}
                        <b style={{ alignSelf: 'center' }}>{p2.filleuls.length}</b>
                      </div>
                    </div>
                  );
                })}
              </div>

            </>
          )}
        </div>
      )}

      {(codes.length > 0 || changements.length > 0) && (
        <div className="vp-section" style={{ marginTop: 14 }}>
          <div className="vp-srow">
            <div>
              <div className="vp-h2" style={{ fontSize: 16 }}>
                🎁 {codes.filter((c) => !c.utilise_le && new Date(c.expire_le) > new Date()).length} code(s) actif(s)
              </div>
              <div className="vp-sub">
                {codes.length} au total · {codes.filter((c) => c.utilise_le).length} utilisé(s)
                {changements.length > 0 && ` · ${changements.length} changement(s) de date`}
              </div>
            </div>
            <button className="vp-btn ghost sm" onClick={() => setCodesOuvert(!codesOuvert)}>
              {codesOuvert ? 'Masquer' : 'Voir'}
            </button>
          </div>

          {codesOuvert && (
            <>
              <div className="vp-liste" style={{ marginTop: 12 }}>
                {codes.map((c) => {
                  const e = etatCode(c);
                  return (
                    <div className="vp-liste-l" key={c.code}>
                      <span style={{ minWidth: 0 }}>
                        <b>{c.code}</b> · {num(c.pct)} %
                        <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                          {c.nom} · <span style={{ color: e.coul, fontWeight: 700 }}>{e.txt}</span>
                          {c.motif !== 'anniversaire' ? ` · ${c.motif}` : ' · anniversaire'}
                        </small>
                      </span>
                      <div className="vp-macmd-b">
                        {c.utilise_le && (
                          <button className="vp-btn ghost sm" onClick={() => reactiverCode(c)}>Rendre</button>
                        )}
                        <button className="vp-btn ghost sm" onClick={() => supprimerCode(c)}>Suppr.</button>
                      </div>
                    </div>
                  );
                })}
                {codes.length === 0 && <div className="vp-liste-l"><span>Aucun code émis.</span></div>}
              </div>

              {changements.length > 0 && (
                <>
                  <div className="vp-h2" style={{ fontSize: 15, marginTop: 16 }}>
                    Dates de naissance modifiées
                  </div>
                  <div className="vp-sub">
                    Un code par personne et par an, quoi qu'il arrive — mais une date
                    qui bouge souvent mérite un coup d'œil.
                  </div>
                  <div className="vp-liste" style={{ marginTop: 10 }}>
                    {changements.map((h, i) => (
                      <div className="vp-liste-l" key={i}>
                        <span style={{ minWidth: 0 }}>
                          {h.nom}
                          <small style={{ display: 'block', color: 'var(--muted)', fontSize: 12 }}>
                            {h.ancienne ? annivLisible(h.ancienne) : '(vide)'} → {h.nouvelle ? annivLisible(h.nouvelle) : '(vide)'}
                            {' · '}{new Date(h.change_le).toLocaleDateString('fr-FR')}
                          </small>
                        </span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      )}

      {membres.length > 3 && (
        <div className="vp-search">
          <span className="vp-search-ico">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" />
            </svg>
          </span>
          <input className="vp-input" value={recherche} type="search" autoComplete="off"
            onChange={(e) => setRecherche(e.target.value)} placeholder="Nom, nom WhatsApp, e-mail ou téléphone…" />
          {recherche && (
            <button className="vp-search-clear" onClick={() => setRecherche('')} aria-label="Effacer">×</button>
          )}
        </div>
      )}

      {chargement ? (
        <div className="vp-empty">Chargement…</div>
      ) : listeFiltree.length === 0 ? (
        <div className="vp-empty">
          {membres.length === 0 ? 'Aucun compte pour l\'instant.' : 'Aucun membre ne correspond.'}
        </div>
      ) : listeFiltree.map((m) => (
        <div className="vp-cmd" key={m.id}>
          <div className="vp-srow">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>
                {m.nom}
                {estAnniversaire(m.date_naissance) && (
                  <span className="vp-badge-dbl">🎉 ANNIVERSAIRE AUJOURD'HUI</span>
                )}
                {m.bloque && <span className="vp-rupt-pill" style={{ marginLeft: 6 }}>BLOQUÉ</span>}
              </div>
              {repereDe(m)
                ? <div className="vp-alias">🏷️ {repereDe(m)}</div>
                : (
                  <div className="vp-alias" style={{
                    opacity: estHomonyme(m) ? 1 : 0.6,
                    color: estHomonyme(m) ? 'var(--wine)' : undefined,
                  }}>
                    {estHomonyme(m) ? '⚠️ homonyme — pas encore de repère' : 'pas de repère'}
                  </div>
                )}
              <div className="vp-sub">
                {m.telephone || <span style={{ color: 'var(--wine)', fontWeight: 700 }}>sans téléphone</span>}
                {m.ville && <> · {m.ville}{m.code_postal ? ` (${m.code_postal})` : ''}</>}
              </div>
              <div className="vp-sub">
                {m.date_naissance ? (
                  <b style={estAnniversaire(m.date_naissance)
                    ? { color: 'var(--wine)' } : undefined}>
                    🎂 {annivLisible(m.date_naissance)}
                    {!estAnniversaire(m.date_naissance) && joursAvantAnniv(m.date_naissance) <= 30
                      && ` · dans ${joursAvantAnniv(m.date_naissance)} j`}
                  </b>
                ) : (
                  <span style={{ opacity: 0.6 }}>🎂 date non renseignée</span>
                )}
                {m.date_naissance_changements > 0 && (
                  <> · <span style={{ color: 'var(--wine)', fontWeight: 700 }}>
                    modifiée {m.date_naissance_changements}×
                  </span></>
                )}
                {m.newsletter === false && <> · ✉️ <b>désabonné</b></>}
              </div>
              <div className="vp-sub">{m.email || <i>pas d'adresse</i>}</div>
              {m.parrain && (
                <div className="vp-sub" style={{ marginTop: 3 }}>
                  🤝 lien donné par <b>{m.parrain}</b>
                </div>
              )}
              {manques(m).length > 0 && (
                <div className="vp-sub" style={{ marginTop: 3, opacity: 0.75 }}>
                  📋 manque : {manques(m).join(', ')}
                </div>
              )}
            </div>
            <span className="vp-cmd-time">
              {new Date(m.created_at).toLocaleDateString('fr-FR')}
            </span>
          </div>

          {coordEdit && coordEdit.id === m.id ? (
            <div style={{ marginTop: 10 }}>
              <label className="vp-label">Téléphone</label>
              <input className="vp-input" autoFocus type="tel" value={coordEdit.tel}
                placeholder="06 12 34 56 78"
                onChange={(e) => setCoordEdit({ ...coordEdit, tel: e.target.value })} />
              <label className="vp-label" style={{ marginTop: 10 }}>Adresse e-mail</label>
              <input className="vp-input" type="email" value={coordEdit.email}
                placeholder="prenom@exemple.fr"
                onChange={(e) => setCoordEdit({ ...coordEdit, email: e.target.value })} />
              <div className="vp-sub" style={{ marginTop: 6 }}>
                L'adresse sert aussi à se connecter. En la corrigeant, tu
                changes son identifiant — préviens-le, sinon il essaiera
                encore l'ancienne.
              </div>
              <div className="vp-grid2" style={{ marginTop: 10 }}>
                <button className="vp-btn ghost sm" onClick={() => setCoordEdit(null)}>Annuler</button>
                <button className="vp-btn green sm" disabled={coordEnvoi}
                  onClick={() => enregistrerCoord(m)}>
                  {coordEnvoi ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>
          ) : aliasEdit && aliasEdit.id === m.id ? (
            <div style={{ marginTop: 10 }}>
              <label className="vp-label">Ton repère pour cette personne</label>
              <input className="vp-input" autoFocus value={aliasEdit.valeur}
                placeholder="Ex : Amélie Mouranchon, Vincent le grand, Christophe du moulin…"
                onChange={(e) => setAliasEdit({ id: m.id, valeur: e.target.value })}
                onKeyDown={(e) => { if (e.key === 'Enter') enregistrerAlias(m); }} />
              <div className="vp-grid2" style={{ marginTop: 8 }}>
                <button className="vp-btn ghost sm" onClick={() => setAliasEdit(null)}>Annuler</button>
                <button className="vp-btn green sm" disabled={aliasEnvoi}
                  onClick={() => enregistrerAlias(m)}>
                  {aliasEnvoi ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>
          ) : (
            <div className="vp-grid2" style={{ marginTop: 10 }}>
              <button className={`vp-btn ${!repereDe(m) && estHomonyme(m) ? '' : 'ghost'} sm`}
                onClick={() => setAliasEdit({ id: m.id, valeur: repereDe(m) })}>
                {repereDe(m) ? '✎ Repère' : '🏷️ Repère'}
              </button>
              <button className="vp-btn ghost sm"
                onClick={() => setCoordEdit({
                  id: m.id, tel: m.telephone || '', email: m.email || '',
                })}>
                ✎ Coordonnées
              </button>
              <button className={`vp-btn ${m.bloque ? '' : 'ghost'} sm`}
                onClick={() => basculerBlocage(m)}
                style={{ gridColumn: '1 / -1' }}>
                {m.bloque ? 'Débloquer' : 'Bloquer'}
              </button>
            </div>
          )}

          {!aliasEdit || aliasEdit.id !== m.id ? (
            <>
              <div className="vp-grid2" style={{ marginTop: 8 }}>
                <button className="vp-btn ghost sm"
                  disabled={codeEnCours} onClick={() => creerCodePour(m)}>
                  🎁 Code promo
                </button>
                <button className="vp-btn ghost sm"
                  disabled={mdpEnCours === String(m.id) || !m.email}
                  onClick={() => reinitMdp(m)}>
                  {mdpEnCours === String(m.id) ? '…' : '🔑 Mot de passe'}
                </button>
              </div>

              {mdpFait && mdpFait.id === String(m.id) && (
                <div className="vp-ajout" style={{ marginTop: 8 }}>
                  <div className="vp-label">Mot de passe provisoire de {m.nom}</div>
                  <div style={{
                    fontFamily: 'ui-monospace, monospace', fontSize: 20, fontWeight: 800,
                    letterSpacing: '.04em', margin: '6px 0 8px', userSelect: 'all',
                  }}>{mdpFait.valeur}</div>
                  <div className="vp-grid2">
                    <button className="vp-btn green sm" onClick={async () => {
                      (await copier(mdpFait.valeur)) && showToast('Copié');
                    }}>Copier</button>
                    <button className="vp-btn ghost sm" onClick={() => setMdpFait(null)}>
                      J'ai noté
                    </button>
                  </div>
                  <div className="vp-sub" style={{ marginTop: 8 }}>
                    Il ne sera plus affiché après fermeture — la base n'en garde qu'une
                    empreinte, impossible de le relire. Transmets-le-lui, et dis-lui de
                    le remplacer dans « Mon compte ».
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      ))}
    </>
  );
}

/* ---------- Admin : Sondage ---------- */
function AdminSondage({ settings, reload, showToast, onLu }) {
  const [f, setF] = useState({
    sondage_actif: !!settings.sondage_actif,
    sondage_titre: settings.sondage_titre || 'Ton avis nous intéresse',
    sondage_question: settings.sondage_question || '',
    sondage_merci: settings.sondage_merci || '',
  });
  const [reponses, setReponses] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [brouillons, setBrouillons] = useState({}); // id -> texte de réponse en cours
  const [envoiId, setEnvoiId] = useState(null);

  const charger = async () => {
    const { data, error } = await supabase
      .from('viande_sondage_reponses')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) showToast(messageErreur(error));
    setReponses(data || []);
    setChargement(false);
  };

  // Ouvrir l'onglet vaut lecture : on marque les nouvelles réponses comme lues.
  useEffect(() => {
    const init = async () => {
      await charger();
      await supabase.from('viande_sondage_reponses').update({ lu: true }).eq('lu', false);
      if (onLu) onLu();
    };
    init();
    const ch = supabase.channel('viande_sondage')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'viande_sondage_reponses' }, charger)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const repondre = async (r) => {
    const texte = (brouillons[r.id] ?? r.reponse_admin ?? '').trim();
    if (!texte) { showToast('Écris ta réponse'); return; }
    setEnvoiId(r.id);
    const { error } = await supabase.from('viande_sondage_reponses').update({
      reponse_admin: texte,
      reponse_admin_at: new Date().toISOString(),
      reponse_vue: false, // la personne verra une pastille jusqu'à lecture
    }).eq('id', r.id);
    setEnvoiId(null);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setBrouillons((b) => { const n = { ...b }; delete n[r.id]; return n; });
    charger();
    showToast(r.user_id ? 'Réponse envoyée — visible dans son profil' : 'Réponse enregistrée');
  };

  const basculer = async () => {
    const nouveau = !f.sondage_actif;
    setF((x) => ({ ...x, sondage_actif: nouveau }));
    const { error } = await supabase.from('viande_settings')
      .update({ sondage_actif: nouveau }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); setF((x) => ({ ...x, sondage_actif: !nouveau })); return; }
    reload();
    showToast(nouveau ? 'Questionnaire visible sur la boutique' : 'Questionnaire masqué');
  };

  const sauver = async () => {
    const { error } = await supabase.from('viande_settings').update({
      sondage_titre: f.sondage_titre.trim() || 'Ton avis nous intéresse',
      sondage_question: f.sondage_question.trim() || null,
      sondage_merci: f.sondage_merci.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload(); showToast('Questionnaire enregistré');
  };

  const supprimer = async (r) => {
    if (!window.confirm('Supprimer ce message ?')) return;
    const { error } = await supabase.from('viande_sondage_reponses').delete().eq('id', r.id);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    charger(); showToast('Message supprimé');
  };

  const texte = () => {
    let t = `💬 Messages reçus (${reponses.length})\n\n`;
    reponses.forEach((r) => { t += `• ${r.nom || 'Anonyme'} : ${r.reponse}\n`; });
    return t;
  };

  const imprimer = () => {
    const rows = reponses.map((r) => `
      <tr>
        <td class="prod">${esc(r.nom || 'Anonyme')}</td>
        <td class="qte gris">${esc(new Date(r.created_at).toLocaleDateString('fr-FR'))}</td>
        <td>${esc(r.reponse)}${r.reponse_admin ? `<div class="note">↳ ${esc(r.reponse_admin)}</div>` : ''}</td>
      </tr>`).join('');
    const corps = `
      <div class="tete mince"><div class="barre"></div><div>
        <h1>Messages du questionnaire</h1>
        <div class="meta"><b>${esc(settings.titre)}</b> · ${reponses.length} message(s)</div>
      </div></div>
      <table class="liste">
        <colgroup><col class="s-nom"><col class="s-date"><col class="s-rep"></colgroup>
        <thead><tr><th>Qui</th><th>Date</th><th>Message</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
    if (!imprimerDocument('Questionnaire', corps)) showToast('Autorise les fenêtres pop-up pour imprimer');
  };

  const nbSansReponse = reponses.filter((r) => !r.reponse_admin).length;

  return (
    <>
      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2">{f.sondage_actif ? '🟢 Questionnaire visible' : '⚪ Questionnaire masqué'}</div>
            <div className="vp-sub">
              Réservé aux membres connectés : tu sais qui écrit, et tu peux répondre.
            </div>
          </div>
          <div className={`vp-toggle ${f.sondage_actif ? 'on' : ''}`} onClick={basculer} />
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div className="vp-h2" style={{ fontSize: 16 }}>Messages</div>
          <span className="vp-pill">{nbSansReponse} sans réponse · {reponses.length} au total</span>
        </div>

        {chargement ? (
          <div className="vp-empty">Chargement…</div>
        ) : reponses.length === 0 ? (
          <div className="vp-empty">Aucun message pour l'instant.</div>
        ) : (
          <>
            <div style={{ marginTop: 10 }}>
              {reponses.map((r) => (
                <div className={`vp-rep ${r.reponse_admin ? '' : 'attente'}`} key={r.id}>
                  <div className="vp-srow" style={{ alignItems: 'baseline' }}>
                    <b>{r.nom || 'Anonyme'}{!r.user_id && <span className="vp-pill" style={{ marginLeft: 6 }}>ancien, sans compte</span>}</b>
                    <span className="vp-cmd-time">
                      {new Date(r.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                    </span>
                  </div>
                  <p className="vp-rep-t">{r.reponse}</p>

                  {r.reponse_admin && brouillons[r.id] === undefined ? (
                    <div className="vp-rep-admin">
                      <span className="vp-rep-admin-l">
                        Ta réponse{r.reponse_vue ? ' · lue ✓' : ' · pas encore lue'}
                      </span>
                      <p>{r.reponse_admin}</p>
                      <button className="vp-trash" style={{ marginTop: 0 }}
                        onClick={() => setBrouillons((b) => ({ ...b, [r.id]: r.reponse_admin }))}>
                        Modifier
                      </button>
                    </div>
                  ) : r.user_id ? (
                    <div className="vp-rep-form">
                      <textarea className="vp-input" rows={2}
                        value={brouillons[r.id] ?? ''}
                        onChange={(e) => setBrouillons((b) => ({ ...b, [r.id]: e.target.value }))}
                        placeholder={`Répondre à ${r.nom}…`} />
                      <button className="vp-btn sm" disabled={envoiId === r.id} onClick={() => repondre(r)}>
                        {envoiId === r.id ? 'Envoi…' : 'Envoyer la réponse'}
                      </button>
                    </div>
                  ) : (
                    <div className="vp-sub" style={{ marginTop: 6 }}>
                      Message laissé avant les comptes : impossible de répondre dans l'application.
                    </div>
                  )}

                  <button className="vp-trash" onClick={() => supprimer(r)}>Supprimer</button>
                </div>
              ))}
            </div>
            <div className="vp-grid2" style={{ marginTop: 12 }}>
              <button className="vp-btn green" onClick={async () => { (await copier(texte())) && showToast('Messages copiés'); }}>Copier</button>
              <button className="vp-btn" onClick={imprimer}>Imprimer / PDF</button>
            </div>
          </>
        )}
      </div>

      <div className="vp-section">
        <label className="vp-label">Titre de l'encart</label>
        <input className="vp-input" value={f.sondage_titre}
          onChange={(e) => setF({ ...f, sondage_titre: e.target.value })}
          placeholder="Ex : Ton avis nous intéresse" />
        <div className="vp-field">
          <label className="vp-label">Question posée</label>
          <textarea className="vp-input" rows={3} value={f.sondage_question}
            onChange={(e) => setF({ ...f, sondage_question: e.target.value })}
            placeholder="Ex : Quels produits aimerais-tu voir ?" />
        </div>
        <div className="vp-field">
          <label className="vp-label">Message de remerciement</label>
          <textarea className="vp-input" rows={2} value={f.sondage_merci}
            onChange={(e) => setF({ ...f, sondage_merci: e.target.value })}
            placeholder="Ex : Merci de ta réponse !" />
        </div>
        <button className="vp-cta" onClick={sauver}>Enregistrer le questionnaire</button>
      </div>
    </>
  );
}

/* ---------- Admin : Réglages ---------- */
function AdminReglages({ settings, commandes, produits, estSemaine, reload, showToast }) {
  const [f, setF] = useState({
    titre: settings.titre,
    heure_ouverture: settings.heure_ouverture || '09:00',
    heure_dimanche: settings.heure_dimanche || '12:00',
    phare_accroche: settings.phare_accroche || '',
    heure_fermeture: settings.heure_fermeture,
    heure_bascule: settings.heure_bascule || '00:00',
    lieux: lieuxDe(settings).join(', '),
    vente_active: settings.vente_active,
    message_accueil: settings.message_accueil || '',
    style_boutique: settings.style_boutique || '',
    pin_actuel: '',
    pin_nouveau: '',
    marge_defaut: String(settings.marge_defaut),
    precommande_active: settings.precommande_active !== false,
    whatsapp_url: settings.whatsapp_url || '',
    email_alerte: settings.email_alerte || '',
    alerte_wa_numero: settings.alerte_wa_numero || '',
    alerte_wa_cle: settings.alerte_wa_cle || '',
    conges_dernier_jour: settings.conges_dernier_jour || '',
    conges_retour: settings.conges_retour || '',
    conges_marge: String(settings.conges_marge ?? 1),
    conges_motif: settings.conges_motif || '',
  });

  /* ---- congés ----
     On saisit le dernier jour de présence et la date de reprise ;
     l'aperçu ci-dessous montre les dates réellement appliquées, pour
     que tu les vérifies au lieu de me croire sur parole. */
  const [congesEnvoi, setCongesEnvoi] = useState(false);
  const apercuConges = infoFermeture({
    conges_dernier_jour: f.conges_dernier_jour,
    conges_retour: f.conges_retour,
    conges_marge: nombre(f.conges_marge),
    conges_motif: f.conges_motif,
  }, Date.now());

  const enregistrerConges = async () => {
    if (!f.conges_dernier_jour || !f.conges_retour) {
      showToast('Renseigne les deux dates'); return;
    }
    if (new Date(f.conges_retour) <= new Date(f.conges_dernier_jour)) {
      showToast('La reprise doit être après ton dernier jour'); return;
    }
    const m = Math.round(nombre(f.conges_marge));
    if (isNaN(m) || m < 0 || m > 14) { showToast('Marge invalide (0 à 14 jours)'); return; }
    setCongesEnvoi(true);
    try {
      const { error } = await supabase.from('viande_settings').update({
        conges_dernier_jour: f.conges_dernier_jour,
        conges_retour: f.conges_retour,
        conges_marge: m,
        conges_motif: f.conges_motif.trim() || null,
        updated_at: new Date().toISOString(),
      }).eq('id', 1);
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      reload(); showToast('Fermeture programmée');
    } finally { setCongesEnvoi(false); }
  };

  const annulerConges = async () => {
    if (!window.confirm('Annuler la fermeture programmée ? La boutique reprend son calendrier habituel.')) return;
    const { error } = await supabase.from('viande_settings').update({
      conges_dernier_jour: null, conges_retour: null, conges_motif: null,
      updated_at: new Date().toISOString(),
    }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    setF((x) => ({ ...x, conges_dernier_jour: '', conges_retour: '', conges_motif: '' }));
    reload(); showToast('Fermeture annulée');
  };

  const todayStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  };

  /* ---- Allègement des photos déjà en ligne ----
     Les photos envoyées avant cette version sont restées en pleine
     résolution. On les retélécharge une fois, on les réduit dans le
     navigateur, on les renvoie allégées et on efface les originales.
     C'est une opération à faire UNE fois, depuis un ordinateur ou un
     téléphone en wifi. Rien n'est perdu si on l'interrompt : chaque
     photo est traitée indépendamment. */
  const [opti, setOpti] = useState(null); // { total, faits, ignores, echecs, avant, apres, encours }
  const [optiJournal, setOptiJournal] = useState([]);
  const optiStop = useRef(false);

  const cheminStockage = (url) => {
    const m = String(url || '').match(/\/viande-photos\/(.+)$/);
    return m ? decodeURIComponent(m[1].split('?')[0]) : null;
  };

  const optimiserPhotos = async () => {
    if (!window.confirm(
      "Alléger toutes les photos du catalogue ?\n\n"
      + "Chaque photo est retéléchargée, réduite, puis remplacée par sa version légère. "
      + "L'opération peut prendre quelques minutes. Reste sur cette page, de préférence en wifi."
    )) return;

    optiStop.current = false;
    setOptiJournal([]);
    const { data: liste, error } = await supabase
      .from('viande_produits').select('id, nom, photo_url')
      .not('photo_url', 'is', null).order('ordre');
    const err = messageErreur(error);
    if (err) { showToast(err); return; }

    const cibles = (liste || []).filter((p) => cheminStockage(p.photo_url));
    if (!cibles.length) { showToast('Aucune photo à alléger'); return; }

    const st = { total: cibles.length, faits: 0, ignores: 0, echecs: 0, avant: 0, apres: 0, encours: true };
    setOpti({ ...st });
    const ajouterAuJournal = (ligne) => setOptiJournal((j) => [ligne, ...j].slice(0, 40));

    for (const p of cibles) {
      if (optiStop.current) break;
      setOpti({ ...st, nomEnCours: p.nom });
      try {
        const rep = await fetch(p.photo_url, { cache: 'reload' });
        if (!rep.ok) throw new Error('téléchargement refusé');
        const original = await rep.blob();
        st.avant += original.size;

        // Deuxième gain, invisible mais énorme : la durée de cache. Par
        // défaut Supabase annonce 1 heure, donc un visiteur qui revient
        // retélécharge tout. On repasse les photos avec un cache d'un an.
        const cacheCourt = !/max-age=\s*(\d{6,})/.test(rep.headers.get('cache-control') || '');

        let aEnvoyer = original.size > 120 * 1024 ? await reduireImage(original) : null;
        if (aEnvoyer && aEnvoyer.size >= original.size * 0.9) aEnvoyer = null;

        if (!aEnvoyer && !cacheCourt) {
          st.apres += original.size; st.ignores += 1;
          ajouterAuJournal(`• ${p.nom} — déjà optimale (${poidsLisible(original.size)})`);
          setOpti({ ...st }); continue;
        }
        const nouveauBlob = aEnvoyer || original;
        const typeBlob = aEnvoyer ? 'image/jpeg' : (original.type || 'image/jpeg');
        const extBlob = aEnvoyer ? 'jpg' : (/png$/i.test(original.type || '') ? 'png' : 'jpg');

        const chemin = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extBlob}`;
        const { error: eUp } = await supabase.storage.from('viande-photos')
          .upload(chemin, nouveauBlob, { upsert: true, contentType: typeBlob, cacheControl: '31536000' });
        if (eUp) throw eUp;

        const { data: pub } = supabase.storage.from('viande-photos').getPublicUrl(chemin);
        const { error: eMaj } = await supabase.from('viande_produits')
          .update({ photo_url: pub.publicUrl }).eq('id', p.id);
        if (eMaj) {
          await supabase.storage.from('viande-photos').remove([chemin]); // on ne laisse pas d'orphelin
          throw eMaj;
        }

        const ancien = cheminStockage(p.photo_url);
        if (ancien && ancien !== chemin) {
          await supabase.storage.from('viande-photos').remove([ancien]);
        }

        st.apres += nouveauBlob.size; st.faits += 1;
        ajouterAuJournal(aEnvoyer
          ? `✓ ${p.nom} — ${poidsLisible(original.size)} → ${poidsLisible(nouveauBlob.size)}`
          : `✓ ${p.nom} — cache rallongé (${poidsLisible(original.size)})`);
        setOpti({ ...st });
      } catch (e) {
        st.echecs += 1;
        ajouterAuJournal(`✗ ${p.nom} — ${e && e.message ? e.message : 'échec'}`);
        setOpti({ ...st });
      }
    }

    st.encours = false;
    setOpti({ ...st });
    reload();
    showToast(optiStop.current
      ? `Arrêté — ${st.faits} photo(s) allégée(s)`
      : `Terminé — ${st.faits} photo(s) allégée(s)`);
  };

  /* L'apparence s'applique tout de suite, sans passer par Enregistrer :
     c'est un essai, on veut le voir et pouvoir revenir en arrière. */
  const changerStyle = async (valeur) => {
    const avant = f.style_boutique;
    setF((x) => ({ ...x, style_boutique: valeur }));
    const { error } = await supabase.from('viande_settings')
      .update({ style_boutique: valeur || null, updated_at: new Date().toISOString() }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); setF((x) => ({ ...x, style_boutique: avant })); return; }
    reload();
    showToast(valeur === 'epure' ? 'Apparence : Épure'
      : valeur === 'flottant' ? 'Apparence : Flottant'
      : 'Apparence habituelle rétablie');
  };

  const basculerPrecommande = async () => {
    const nouveau = !f.precommande_active;
    setF((x) => ({ ...x, precommande_active: nouveau }));
    const { error } = await supabase.from('viande_settings')
      .update({ precommande_active: nouveau, updated_at: new Date().toISOString() }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); setF((x) => ({ ...x, precommande_active: !nouveau })); return; }
    reload();
    showToast(nouveau ? 'Commandes hors horaires acceptées' : 'Commandes hors horaires refusées');
  };

  /* ---- ouverture exceptionnelle ----
     Elle ne vaut que pour UN jour, celui qui est enregistré ici. Avant,
     seul « aujourd'hui » était possible : la préparer la veille pour un
     jour férié ne marchait pas, elle expirait à minuit sans rien dire.
     On peut maintenant choisir la date, et l'écran affiche toujours
     celle qui est enregistrée — y compris quand elle est passée. */
  /* ---- produit phare ----
     Le prix n'est pas saisi ici : c'est celui de la fiche produit, avec
     son prix barré. Une promo affichée à un endroit et facturée à un
     autre, c'est comme ça qu'on se retrouve avec deux vérités. */
  const [filtrePhare, setFiltrePhare] = useState('');
  const phareId = String(settings.phare_produit_id || '');
  const phareProduit = (produits || []).find((p) => String(p.id) === phareId) || null;
  const ecrirePhare = async (champs, message) => {
    const { error } = await supabase.from('viande_settings')
      .update({ ...champs, updated_at: new Date().toISOString() }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload();
    if (message) showToast(message);
  };
  const qPhare = normaliser(filtrePhare.trim());
  const phareListe = (produits || [])
    .filter((p) => !p.brouillon)
    .filter((p) => String(p.id) === phareId || !qPhare || normaliser(p.nom).includes(qPhare))
    .slice(0, 60);
  const pharePrix = phareProduit
    ? prixVariante(phareProduit, (variantesDe(phareProduit) || [])[0] || null, 'prix_william')
    : 0;
  const phareSouci = phareProduit
    ? (!phareProduit.disponible ? 'il est hors vente'
      : phareProduit.rupture ? 'il est en rupture'
      : null)
    : (phareId ? 'ce produit n\u2019existe plus' : null);

  const forcageDate = String(settings.ouverture_forcee_le || '').slice(0, 10);
  const forceeAuj = forcageDate === todayStr();
  const forcagePasse = !!forcageDate && forcageDate < todayStr();
  const forcageAVenir = !!forcageDate && forcageDate > todayStr();

  const ecrireForcage = async (valeur, message) => {
    const { error } = await supabase.from('viande_settings')
      .update({ ouverture_forcee_le: valeur, updated_at: new Date().toISOString() }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload();
    showToast(message);
  };
  const basculerForcage = () => (forceeAuj
    ? ecrireForcage(null, 'Ouverture exceptionnelle levée')
    : ecrireForcage(todayStr(), "Boutique ouverte pour aujourd'hui"));

  const toggleVente = async () => {
    const nouveau = !f.vente_active;
    setF((x) => ({ ...x, vente_active: nouveau }));
    await supabase.from('viande_settings').update({ vente_active: nouveau, updated_at: new Date().toISOString() }).eq('id', 1);
    reload();
    showToast(nouveau
      ? (estSemaine ? 'Horaires automatiques réactivés' : 'Boutique ouverte manuellement')
      : (estSemaine ? 'Boutique fermée manuellement' : 'Boutique fermée'));
  };

  const sauver = async () => {
    const { error } = await supabase.from('viande_settings').update({
      titre: f.titre.trim() || 'Viande Noisy',
      date_vente: jourVenteCourant(f.heure_bascule),
      heure_ouverture: f.heure_ouverture, heure_fermeture: f.heure_fermeture,
      heure_dimanche: f.heure_dimanche, heure_bascule: f.heure_bascule,
      /* Au moins un lieu, toujours : une liste vide ferait disparaître
         le menu déroulant des commandes. */
      lieux: (() => {
        const l = String(f.lieux || '').split(',')
          .map((x) => x.trim()).filter((x) => x !== '');
        return l.length ? l : LIEUX_DEFAUT;
      })(),
      vente_active: f.vente_active, message_accueil: f.message_accueil.trim() || null,
      marge_defaut: nombre(f.marge_defaut) || 0,
      whatsapp_url: f.whatsapp_url.trim() || null,
      email_alerte: f.email_alerte.trim() || null,
      alerte_wa_numero: f.alerte_wa_numero.trim() || null,
      alerte_wa_cle: f.alerte_wa_cle.trim() || null,
      updated_at: new Date().toISOString(),
    }).eq('id', 1);
    const err = messageErreur(error);
    if (err) { showToast(err); return; }
    reload(); showToast('Réglages enregistrés');
  };

  /* ---- suppression des commandes d'une journée ----
     Ce bouton s'appelait « Démarrer une nouvelle vente », ce qui
     laissait croire à une remise à zéro inoffensive. Il ne fait
     pourtant qu'une chose : EFFACER les commandes d'une journée.
     Depuis que les voisins retrouvent leurs factures dans leur
     compte, les effacer leur fait perdre leur historique. Le bouton
     reste — il sert après une série d'essais — mais il dit
     maintenant ce qu'il fait, et demande une confirmation écrite. */
  const [purgeEnCours, setPurgeEnCours] = useState(false);

  const changerPin = async () => {
    const actuel = f.pin_actuel.trim();
    const nouveau = f.pin_nouveau.trim();
    if (!actuel || !nouveau) { showToast('Renseigne les deux codes'); return; }
    if (nouveau.length < 4) { showToast('Choisis au moins 4 caractères'); return; }
    const { data, error } = await supabase.rpc('admin_changer_pin', {
      p_actuel: actuel, p_nouveau: nouveau,
    });
    if (error) { showToast(messageErreur(error)); return; }
    if (data !== true) { showToast('Code actuel incorrect'); return; }
    setF((x) => ({ ...x, pin_actuel: '', pin_nouveau: '' }));
    showToast('Code remplacé — garde-le bien');
  };

  const supprimerJournee = async () => {
    const jour = settings.date_vente;
    setPurgeEnCours(true);
    try {
      const { data: cmds, error } = await supabase.from('viande_commandes')
        .select('id, nom_client, total_estime').eq('date_vente', jour);
      const err = messageErreur(error);
      if (err) { showToast(err); return; }
      const liste = cmds || [];
      if (liste.length === 0) { showToast('Aucune commande sur cette journée'); return; }

      const noms = [...new Set(liste.map((c) => c.nom_client))].slice(0, 8).join(', ');
      const total = liste.reduce((t, c) => t + (Number(c.total_estime) || 0), 0);
      const reponse = window.prompt(
        `⚠️ SUPPRESSION DÉFINITIVE\n\n`
        + `${liste.length} commande(s) du ${fmtDateCourt(jour)}, soit ${eur(total)}.\n`
        + `${noms}${liste.length > 8 ? '…' : ''}\n\n`
        + `Ces personnes perdront la facture correspondante dans leur compte.\n`
        + `Cette action est irréversible.\n\n`
        + `Tape SUPPRIMER pour confirmer :`
      );
      if ((reponse || '').trim().toUpperCase() !== 'SUPPRIMER') {
        showToast('Annulé — rien n\'a été supprimé');
        return;
      }

      const ids = liste.map((c) => c.id);
      await supabase.from('viande_commande_lignes').delete().in('commande_id', ids);
      const { error: e2 } = await supabase.from('viande_commandes').delete().in('id', ids);
      const err2 = messageErreur(e2);
      if (err2) { showToast(err2); return; }
      reload();
      showToast(`${liste.length} commande(s) supprimée(s)`);
    } finally { setPurgeEnCours(false); }
  };

  const JOURS = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
  const jourActuel = JOURS[new Date().getDay()];

  return (
    <>
      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2">{f.vente_active ? '🟢 Activée' : '🔴 Désactivée'}</div>
            <div className="vp-sub">
              {f.vente_active
                ? `${jourActuel} — la boutique suit le calendrier : dimanche ${f.heure_dimanche} à jeudi ${f.heure_fermeture}`
                : `${jourActuel} — boutique coupée, rien n'est visible`}
            </div>
          </div>
          <div className={`vp-toggle ${f.vente_active ? 'on' : ''}`} onClick={toggleVente} />
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Apparence de la boutique</div>
        <div className="vp-sub">
          Change seulement l'habillage, pour tout le monde et tout de suite. Les produits,
          les prix et les commandes ne bougent pas. L'admin garde son apparence.
        </div>
        <div className="vp-seg" style={{ marginTop: 12 }}>
          <button className={!f.style_boutique ? 'on' : ''} onClick={() => changerStyle('')}>
            Actuelle
          </button>
          <button className={f.style_boutique === 'epure' ? 'on' : ''} onClick={() => changerStyle('epure')}>
            Épure
          </button>
          <button className={f.style_boutique === 'flottant' ? 'on' : ''} onClick={() => changerStyle('flottant')}>
            Flottant
          </button>
        </div>
        <div className="vp-sub" style={{ marginTop: 8 }}>
          {f.style_boutique === 'epure'
            ? 'Aucun encadré : des filets d\u2019un pixel, beaucoup de blanc, la typographie fait le travail.'
            : f.style_boutique === 'flottant'
              ? 'Des surfaces blanches arrondies qui flottent sur un fond chaud, ombres très douces.'
              : 'Cartes encadrées sur fond crème — l\u2019habillage d\u2019origine.'}
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {f.precommande_active ? '🌙 Commandes hors horaires acceptées' : 'Commandes hors horaires refusées'}
            </div>
            <div className="vp-sub">
              {f.precommande_active
                ? "Boutique fermée, les voisins peuvent quand même commander. Leur commande rejoint la prochaine journée d'ouverture, et ils en sont prévenus."
                : 'Boutique fermée, la commande est impossible : les voisins ne voient que les horaires de réouverture.'}
            </div>
          </div>
          <div className={`vp-toggle ${f.precommande_active ? 'on' : ''}`} onClick={basculerPrecommande} />
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {settings.acces_membres ? '🔒 Boutique réservée aux membres' : 'Boutique ouverte à tous'}
            </div>
            <div className="vp-sub">
              {settings.acces_membres
                ? "Sans compte, on arrive sur une page d'accueil : connexion, création de compte, mot de passe oublié. Aucun produit, aucun prix."
                : "N'importe qui avec le lien voit les produits et les prix sans se connecter."}
            </div>
          </div>
          <div className={`vp-toggle ${settings.acces_membres ? 'on' : ''}`}
            onClick={() => ecrirePhare(
              { acces_membres: !settings.acces_membres },
              !settings.acces_membres
                ? 'Boutique réservée aux membres'
                : 'Boutique ouverte à tous',
            )} />
        </div>
        {settings.acces_membres && (
          <div className="vp-rupt-note" style={{ marginTop: 10 }}>
            Les liens produit que tu colles dans WhatsApp demanderont une connexion
            avant de s'ouvrir. Pense-y si tu cherches à recruter de nouveaux voisins.
          </div>
        )}
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {settings.phare_actif ? '⭐ Produit phare affiché' : 'Produit phare'}
            </div>
            <div className="vp-sub">
              Un seul produit, en très grand tout en haut de la boutique. Son prix
              reste celui de sa fiche — mets-y un prix barré dans l'onglet Produits
              et la remise s'affichera en pastille.
            </div>
          </div>
          <div className={`vp-toggle ${settings.phare_actif ? 'on' : ''}`}
            onClick={() => ecrirePhare(
              { phare_actif: !settings.phare_actif },
              !settings.phare_actif ? 'Produit phare affiché' : 'Produit phare masqué',
            )} />
        </div>

        <div className="vp-field" style={{ marginTop: 12 }}>
          <label className="vp-label">Quel produit</label>
          <input className="vp-input" value={filtrePhare} autoComplete="off"
            style={{ marginBottom: 8 }} placeholder="Filtrer par nom…"
            onChange={(e) => setFiltrePhare(e.target.value)} />
          <select className="vp-input" value={phareId}
            onChange={(e) => ecrirePhare({ phare_produit_id: e.target.value || null },
              e.target.value ? 'Produit phare enregistré' : 'Produit phare retiré')}>
            <option value="">— Aucun —</option>
            {phareListe.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom} · {eur(prixVariante(p, (variantesDe(p) || [])[0] || null, 'prix_william'))}
              </option>
            ))}
          </select>
        </div>

        <div className="vp-field">
          <label className="vp-label">Accroche</label>
          <input className="vp-input" value={f.phare_accroche}
            placeholder="Le coup de cœur"
            onChange={(e) => setF({ ...f, phare_accroche: e.target.value })}
            onBlur={() => ecrirePhare({ phare_accroche: f.phare_accroche.trim() || null })} />
          <div className="vp-sub" style={{ marginTop: 4 }}>
            Quelques mots, affichés en pastille au-dessus du nom. Vide = « Le coup de cœur ».
          </div>
        </div>

        {phareProduit && (
          <div className="vp-ajout" style={{ marginTop: 4 }}>
            <b>{phareProduit.nom}</b> — {eur(pharePrix)}
            {phareProduit.prix_barre > 0 && phareProduit.prix_barre > pharePrix && (
              <> au lieu de {eur(phareProduit.prix_barre)}
                {' '}(−{Math.round(((phareProduit.prix_barre - pharePrix) / phareProduit.prix_barre) * 100)} %)</>
            )}
            {!phareProduit.photo_url && (
              <div className="vp-sub" style={{ marginTop: 4 }}>
                Ce produit n'a pas de photo : la vignette sera une tuile de couleur.
                En tête de boutique, une vraie photo change tout.
              </div>
            )}
          </div>
        )}

        {phareSouci && (
          <div className="vp-rupt-note" style={{ marginTop: 10 }}>
            Le bloc ne s'affichera pas : {phareSouci}. Une grosse promo sur un article
            qu'on ne peut pas acheter fait plus de mal que pas de promo du tout.
          </div>
        )}
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {forceeAuj ? '⚡ Ouverture exceptionnelle active' : 'Ouverture exceptionnelle'}
            </div>
            <div className="vp-sub">
              {forceeAuj
                ? "La boutique est ouverte aujourd'hui malgré le calendrier et les horaires. Elle se referme seule à minuit."
                : "Ouvre la boutique un jour précis, même un vendredi, un jour férié ou en dehors des horaires."}
            </div>
          </div>
          <div className={`vp-toggle ${forceeAuj ? 'on' : ''}`} onClick={basculerForcage} />
        </div>

        {forceeAuj && (
          <div className="vp-rupt-note" style={{ marginTop: 10 }}>
            Pense au retrait : une commande passée aujourd'hui se retire demain.
          </div>
        )}

        {forcageAVenir && (
          <div className="vp-note" style={{ marginTop: 10 }}>
            ⏳ Ouverture exceptionnelle <b>programmée</b> pour le {enLettres(forcageDate)}.
            Elle s'activera toute seule ce jour-là.
          </div>
        )}

        {forcagePasse && (
          <div className="vp-rupt-note" style={{ marginTop: 10 }}>
            La dernière ouverture exceptionnelle était enregistrée pour le{' '}
            <b>{enLettres(forcageDate)}</b> — elle est <b>expirée</b>. Une ouverture
            exceptionnelle ne vaut que pour le jour choisi.
          </div>
        )}

        <div className="vp-field" style={{ marginTop: 12 }}>
          <label className="vp-label" htmlFor="forcage-date">
            Ou programme-la pour un jour précis
          </label>
          <div style={{ display: 'flex', gap: 9 }}>
            <input id="forcage-date" className="vp-input" type="date"
              value={forcageDate}
              onChange={(e) => {
                const v = e.target.value;
                if (!v) return;
                ecrireForcage(v, v === todayStr()
                  ? "Boutique ouverte pour aujourd'hui"
                  : `Ouverture programmée pour le ${enLettres(v)}`);
              }} />
            {forcageDate && (
              <button className="vp-btn ghost" style={{ flex: '0 0 auto' }}
                onClick={() => ecrireForcage(null, 'Ouverture exceptionnelle supprimée')}>
                Retirer
              </button>
            )}
          </div>
          <div className="vp-sub" style={{ marginTop: 6 }}>
            Utile la veille d'un jour férié : tu la poses à l'avance, elle s'active
            toute seule le jour dit. Un seul jour à la fois.
          </div>
        </div>
      </div>

      {!estSemaine && !f.vente_active && (
        <div className="vp-note" style={{ marginBottom: 14 }}>
          Week-end : boutique fermée par défaut. Active le bouton si tu as une promo exceptionnelle.
        </div>
      )}

      <div className="vp-section">
        <label className="vp-label">Titre de la vente</label>
        <input className="vp-input" value={f.titre} onChange={(e) => setF({ ...f, titre: e.target.value })} placeholder="Ex : Promo du week-end" />

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Ouverture auto (lun-ven)</label>
            <input className="vp-input" type="time" value={f.heure_ouverture} onChange={(e) => setF({ ...f, heure_ouverture: e.target.value })} />
            <label className="vp-label" style={{ marginTop: 10 }}>Ouverture le dimanche</label>
            <input className="vp-input" type="time" value={f.heure_dimanche}
              onChange={(e) => setF({ ...f, heure_dimanche: e.target.value })} />
          </div>
          <div>
            <label className="vp-label">Fermeture auto</label>
            <input className="vp-input" type="time" value={f.heure_fermeture} onChange={(e) => setF({ ...f, heure_fermeture: e.target.value })} />
            <label className="vp-label" style={{ marginTop: 10 }}>Bascule vers la journée suivante</label>
            <input className="vp-input" type="time" value={f.heure_bascule}
              onChange={(e) => setF({ ...f, heure_bascule: e.target.value })} />
          </div>
        </div>
        <div className="vp-sub" style={{ marginTop: 8 }}>
          {f.heure_bascule === '00:00' ? (
            <>
              <b>Bascule à minuit.</b> Une commande validée après la fermeture
              se pose encore sur la liste du jour — pratique pour rattraper un
              retardataire, gênant si tu as déjà imprimé.
            </>
          ) : (
            <>
              <b>Bascule à {String(f.heure_bascule).replace(':', 'h')}.</b> Passé
              cette heure, une commande nouvelle part sur la prochaine journée
              de vente : ta liste du soir ne bouge plus. Mets-la après ta
              fermeture ({String(f.heure_fermeture || '19:30').replace(':', 'h')}),
              jamais avant.
            </>
          )}
        </div>
        <div className="vp-sub" style={{ marginTop: 8 }}>
          Commandes ouvertes du <b>dimanche {f.heure_dimanche}</b> au <b>jeudi soir</b>, retrait le lendemain.
          Vendredi et samedi fermés, ainsi que les jours fériés et la veille d'un jour férié
          (le retrait serait impossible). L'heure d'ouverture ci-dessus s'applique du lundi au
          jeudi ; le dimanche, c'est toujours 12h.
        </div>

        <div className="vp-field">
          <label className="vp-label">Lieux de livraison</label>
          <input className="vp-input" value={f.lieux}
            placeholder="NOISY, FACULTÉ"
            onChange={(e) => setF({ ...f, lieux: e.target.value })} />
          <div className="vp-sub" style={{ marginTop: 6 }}>
            Séparés par des virgules. <b>Le premier est le lieu par défaut</b> :
            toute commande nouvelle y est rangée. Si tu renommes un lieu, les
            commandes déjà rangées dessus gardent l'ancien nom — déplace-les
            depuis l'onglet Commandes avant de renommer.
          </div>
        </div>

        <div className="vp-field">
          <label className="vp-label">Message d'accueil</label>
          <textarea className="vp-input" value={f.message_accueil} onChange={(e) => setF({ ...f, message_accueil: e.target.value })} />
        </div>

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Marge par défaut (%)</label>
            <input className="vp-input" value={f.marge_defaut} inputMode="decimal" onChange={(e) => setF({ ...f, marge_defaut: e.target.value })} />
          </div>
        </div>

        <button className="vp-cta" onClick={sauver}>Enregistrer les réglages</button>

        {/* Le code n'est plus un réglage comme un autre : il ne sort
            jamais du serveur, et le changer exige de connaître
            l'ancien. */}
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          <div className="vp-h2" style={{ fontSize: 15 }}>Changer le code organisateur</div>
          <div className="vp-sub">
            Il n'est plus stocké dans les réglages et n'est jamais envoyé aux
            visiteurs. Impossible de l'afficher — seulement de le remplacer.
          </div>
          <div className="vp-grid2" style={{ marginTop: 10 }}>
            <div>
              <label className="vp-label">Code actuel</label>
              <input className="vp-input" type="password" value={f.pin_actuel} autoComplete="off"
                onChange={(e) => setF({ ...f, pin_actuel: e.target.value })} />
            </div>
            <div>
              <label className="vp-label">Nouveau code</label>
              <input className="vp-input" type="password" value={f.pin_nouveau} autoComplete="new-password"
                onChange={(e) => setF({ ...f, pin_nouveau: e.target.value })} />
            </div>
          </div>
          <button className="vp-btn ghost" style={{ marginTop: 10 }} onClick={changerPin}>
            Remplacer le code
          </button>
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-srow">
          <div>
            <div className="vp-h2" style={{ fontSize: 16 }}>
              {settings.conges_dernier_jour ? '📅 Fermeture programmée' : 'Congés, absence'}
            </div>
            <div className="vp-sub">
              Indique ton dernier jour de présence et la date de reprise.
              L'app prévient les voisins {PREAVIS_JOURS} jours à l'avance, puis
              ferme les commandes toute seule.
            </div>
          </div>
          {settings.conges_dernier_jour && (
            <button className="vp-btn ghost sm" onClick={annulerConges}>Annuler</button>
          )}
        </div>

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Mon dernier jour</label>
            <input className="vp-input" type="date" value={f.conges_dernier_jour}
              onChange={(e) => setF({ ...f, conges_dernier_jour: e.target.value })} />
          </div>
          <div>
            <label className="vp-label">Reprise des commandes</label>
            <input className="vp-input" type="date" value={f.conges_retour}
              min={f.conges_dernier_jour || undefined}
              onChange={(e) => setF({ ...f, conges_retour: e.target.value })} />
          </div>
        </div>

        <div className="vp-grid2" style={{ marginTop: 10 }}>
          <div>
            <label className="vp-label">Marge de sécurité (jours)</label>
            <input className="vp-input" inputMode="numeric" value={f.conges_marge}
              onChange={(e) => setF({ ...f, conges_marge: e.target.value })} />
            <div className="vp-sub" style={{ marginTop: 4 }}>
              Nombre de jours d'arrêt avant ton dernier jour. 1 par défaut.
            </div>
          </div>
          <div>
            <label className="vp-label">Motif (facultatif)</label>
            <input className="vp-input" value={f.conges_motif}
              onChange={(e) => setF({ ...f, conges_motif: e.target.value })}
              placeholder="Ex : congés de fin d'année" />
            <div className="vp-sub" style={{ marginTop: 4 }}>
              Affiché aux voisins sous l'annonce.
            </div>
          </div>
        </div>

        {apercuConges ? (
          <div className="vp-rupt-note" style={{ marginTop: 12 }}>
            <b>Ce qui va réellement se passer</b>
            <div style={{ marginTop: 6, lineHeight: 1.8 }}>
              Annonce aux voisins dès le <b>{apercuConges.txtAnnonce}</b><br />
              Dernière commande possible : <b>{apercuConges.txtDerniereCommande}</b><br />
              Dernier retrait : <b>{apercuConges.txtDernierRetrait}</b><br />
              Commandes bloquées à partir du <b>{apercuConges.txtBlocage}</b><br />
              Reprise le <b>{apercuConges.txtRetour}</b>
            </div>
            <div style={{ marginTop: 8 }}>
              Les week-ends et jours fériés sont déjà écartés : la dernière
              commande tombe forcément sur un jour qui permet un retrait.
            </div>
          </div>
        ) : (f.conges_dernier_jour || f.conges_retour) ? (
          <div className="vp-sub" style={{ marginTop: 10 }}>
            Renseigne les deux dates pour voir l'aperçu.
          </div>
        ) : null}

        <button className="vp-cta" style={{ marginTop: 12 }}
          disabled={congesEnvoi} onClick={enregistrerConges}>
          {congesEnvoi ? 'Enregistrement…' : 'Programmer la fermeture'}
        </button>
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Groupe WhatsApp</div>
        <div className="vp-sub">Lien d'invitation du groupe. Un bouton apparaît alors sur la boutique et après chaque commande.</div>
        <input className="vp-input" style={{ marginTop: 10 }} value={f.whatsapp_url}
          onChange={(e) => setF({ ...f, whatsapp_url: e.target.value })}
          placeholder="https://chat.whatsapp.com/…" inputMode="url" />
        {f.whatsapp_url && !/^https:\/\/(chat\.whatsapp\.com|wa\.me)\//.test(f.whatsapp_url.trim()) && (
          <div className="vp-rupt-note" style={{ marginTop: 8 }}>
            Lien inhabituel : attendu sous la forme https://chat.whatsapp.com/… (WhatsApp → groupe → Inviter via un lien).
          </div>
        )}
        {f.whatsapp_url && (
          <a className="vp-wa" href={f.whatsapp_url} target="_blank" rel="noreferrer noopener">Tester le lien</a>
        )}
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Alerte WhatsApp à chaque commande</div>
        <div className="vp-sub">Reçois un message WhatsApp dès qu'un voisin commande. Réglage en 3 étapes, une seule fois.</div>

        <ol className="vp-etapes">
          <li>Enregistre le numéro <b>+34 644 51 95 23</b> dans tes contacts (nom au choix, « Alerte Viande » par exemple).</li>
          <li>Envoie-lui sur WhatsApp le message exact :<br />
            <button className="vp-approx" style={{ marginTop: 5 }}
              onClick={async () => { (await copier('I allow callmebot to send me messages')) && showToast('Message copié'); }}>
              Copier « I allow callmebot to send me messages »
            </button>
          </li>
          <li>Il répond avec une clé (« your apikey is 123456 »). Recopie ton numéro et cette clé ci-dessous.</li>
        </ol>

        <div className="vp-grid2" style={{ marginTop: 12 }}>
          <div>
            <label className="vp-label">Ton numéro (avec +33)</label>
            <input className="vp-input" value={f.alerte_wa_numero}
              onChange={(e) => setF({ ...f, alerte_wa_numero: e.target.value })}
              placeholder="+33612345678" inputMode="tel" />
          </div>
          <div>
            <label className="vp-label">Clé reçue</label>
            <input className="vp-input" value={f.alerte_wa_cle}
              onChange={(e) => setF({ ...f, alerte_wa_cle: e.target.value })}
              placeholder="123456" inputMode="numeric" />
          </div>
        </div>

        <button className="vp-btn green" style={{ width: '100%', marginTop: 12 }}
          onClick={() => {
            if (!f.alerte_wa_numero.trim() || !f.alerte_wa_cle.trim()) { showToast('Renseigne le numéro et la clé'); return; }
            envoyerAlerteWhatsApp(
              { alerte_wa_numero: f.alerte_wa_numero, alerte_wa_cle: f.alerte_wa_cle },
              '🥩 Test Viande Noisy — si tu lis ce message, les alertes fonctionnent.');
            showToast('Test envoyé — pense à Enregistrer les réglages');
          }}>
          Envoyer un message de test
        </button>
        <div className="vp-sub" style={{ marginTop: 8 }}>
          Pense à <b>Enregistrer les réglages</b> ensuite. Laisse les deux champs vides pour couper les alertes.
        </div>
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Alerte par mail <span className="vp-pill">optionnel</span></div>
        <div className="vp-sub">Demande une installation à part (fichier alerte-mail-installation.md). Inutile si les alertes WhatsApp te suffisent.</div>
        <input className="vp-input" style={{ marginTop: 10 }} value={f.email_alerte}
          onChange={(e) => setF({ ...f, email_alerte: e.target.value })}
          placeholder="ton.adresse@exemple.fr" inputMode="email" type="email" />
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Alléger les photos <span className="vp-pill">à faire une fois</span></div>
        <div className="vp-sub">
          Les photos envoyées depuis un téléphone pèsent plusieurs mégaoctets chacune, alors
          qu'elles s'affichent dans une vignette. Cet outil les réduit une bonne fois : le site
          s'ouvre beaucoup plus vite et la consommation de l'hébergement s'effondre.
          Les nouvelles photos sont désormais réduites automatiquement à l'envoi.
        </div>

        {opti && (
          <div className="vp-rupt-note" style={{ marginTop: 12 }}>
            <div style={{ fontWeight: 700 }}>
              {opti.encours
                ? `En cours — ${opti.faits + opti.ignores + opti.echecs} / ${opti.total}`
                : `Terminé — ${opti.total} photo(s) examinée(s)`}
            </div>
            <div style={{ marginTop: 4 }}>
              {opti.faits} allégée(s) · {opti.ignores} déjà bonne(s) · {opti.echecs} échec(s)
            </div>
            {opti.avant > 0 && (
              <div style={{ marginTop: 4 }}>
                Poids du catalogue : <b>{poidsLisible(opti.avant)}</b> → <b>{poidsLisible(opti.apres)}</b>
                {opti.apres < opti.avant && (
                  <> · soit {Math.round((1 - opti.apres / opti.avant) * 100)} % de moins</>
                )}
              </div>
            )}
            {opti.encours && opti.nomEnCours && (
              <div style={{ marginTop: 4, opacity: 0.75 }}>Traitement : {opti.nomEnCours}</div>
            )}
          </div>
        )}

        {optiJournal.length > 0 && (
          <div style={{
            marginTop: 10, maxHeight: 180, overflowY: 'auto', fontSize: 13,
            lineHeight: 1.6, padding: '8px 10px', borderRadius: 10,
            border: '1px solid var(--line)',
          }}>
            {optiJournal.map((l, i) => <div key={i}>{l}</div>)}
          </div>
        )}

        {opti && opti.encours ? (
          <button className="vp-btn ghost" style={{ marginTop: 12 }}
            onClick={() => { optiStop.current = true; showToast('Arrêt après la photo en cours'); }}>
            Arrêter
          </button>
        ) : (
          <button className="vp-btn green" style={{ marginTop: 12 }} onClick={optimiserPhotos}>
            Alléger les photos du catalogue
          </button>
        )}
      </div>

      <div className="vp-section">
        <div className="vp-h2" style={{ fontSize: 16 }}>Effacer les commandes du jour</div>
        <div className="vp-sub">
          Supprime définitivement toutes les commandes du <b>{fmtDateCourt(settings.date_vente)}</b>.
          Les produits et les comptes ne sont pas touchés.
        </div>
        <div className="vp-rupt-note" style={{ marginTop: 10 }}>
          <b>À n'utiliser qu'après une série d'essais.</b> Les voisins concernés
          perdront la facture correspondante dans leur compte, et tu perdras la
          trace de ce qu'ils doivent. Une nouvelle journée de vente démarre toute
          seule chaque jour : tu n'as rien à faire pour repartir à zéro.
        </div>
        <button className="vp-btn ghost" style={{ marginTop: 12 }}
          disabled={purgeEnCours} onClick={supprimerJournee}>
          {purgeEnCours ? 'Un instant…' : 'Effacer les commandes du jour'}
        </button>
      </div>
    </>
  );
}
