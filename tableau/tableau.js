// Tableau de bord de l'administrateur. Rien n'est protégé ici : c'est la base qui refuse tout autre compte (serveur/tableau-admin.sql, dépôt greeny).
// La clé ci-dessous est publique, comme dans l'application. Les textes des jardiniers sont toujours posés avec textContent.
(() => {
  if (window.top !== window.self) return;                        // jamais affiché dans une autre page
  const URL_BASE = 'https://hvhlbyzcpkslyfnggquk.supabase.co', CLE = 'sb_publishable_vv8m_V1sxdyyp8xFXePK-Q_IHqsIkRW';
  const ROBOT = '0x4AAAAAAHCYCKS9AGWq8erB', MEMOIRE = 'greeny.tableau';
  const $ = (id) => document.getElementById(id);
  const el = (nom, props = {}, ...enfants) => { const e = Object.assign(document.createElement(nom), props); e.append(...enfants); return e; };
  const svg = (nom, attrs, texte) => { const e = document.createElementNS('http://www.w3.org/2000/svg', nom); for (const k in attrs) e.setAttribute(k, attrs[k]); if (texte != null) e.textContent = texte; return e; };
  const nb = (n) => Number(n).toLocaleString('fr-FR'), dollars = (m) => (m / 1e6).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const jour = (j, o = { day: 'numeric', month: 'short' }) => new Date(j + 'T12:00:00Z').toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' });
  const heure = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  const dire = (t) => { $('etat').textContent = t; };

  // Le jeton dure une heure et disparaît avec l'onglet. Le mot de passe n'est jamais gardé.
  let jeton = sessionStorage.getItem(MEMOIRE);
  const garder = (j) => { jeton = j; if (j) sessionStorage.setItem(MEMOIRE, j); else sessionStorage.removeItem(MEMOIRE); };
  const appeler = async (chemin, corps, auth) => {
    const r = await fetch(URL_BASE + chemin, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000), body: JSON.stringify(corps),
      headers: { apikey: CLE, 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) } });
    const texte = await r.text();
    let lu = {};
    try { lu = texte ? JSON.parse(texte) : {}; } catch { /* page d'erreur d'un relais */ }
    if (!r.ok) throw Object.assign(new Error(lu.error_code || lu.code || ''), { statut: r.status });
    return lu;
  };

  const preuve = () => new Promise((oui, non) => {
    const poser = () => {
      const boite = $('robot').appendChild(document.createElement('div'));
      const id = window.turnstile.render(boite, { sitekey: ROBOT, language: 'fr',
        callback: (j) => { window.turnstile.remove(id); boite.remove(); oui(j); },
        'error-callback': () => { boite.remove(); non(new Error('robot')); return true; } });
    };
    if (window.turnstile) return poser();
    document.head.append(el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', onload: poser, onerror: () => non(new Error('robot')) }));
  });

  // La vérification part dès l'ouverture, pendant que l'administrateur tape. Une preuve sert une fois et vaut cinq minutes.
  let avance = null;
  const preparer = () => {
    if (avance) return;
    const a = avance = { fin: Infinity };
    a.preuve = preuve();
    a.preuve.then(() => { a.fin = Date.now() + 24e4; }, () => { if (avance === a) avance = null; });
  };
  const prendre = () => {
    if (avance && Date.now() > avance.fin) avance = null;
    preparer();
    const { preuve: p } = avance;
    avance = null;
    return p;
  };

  const montrer = (connecte) => { $('entree').hidden = connecte; $('sortir').hidden = $('relire').hidden = !connecte; if (!connecte) { $('tableau').hidden = true; $('tableau').replaceChildren(); } };
  const sortir = (mot = '') => {
    if (jeton) appeler('/auth/v1/logout?scope=local', {}, jeton).catch(() => {});
    garder(null); montrer(false); preparer(); dire(mot);
  };
  const lire = async () => {
    montrer(true); dire('Lecture…'); $('relire').disabled = true;
    try {
      const d = await appeler('/rest/v1/rpc/admin_tableau', {}, jeton);
      dessiner(d); dire('');
    } catch (e) {
      if (e.statut === 401) sortir('Ta connexion a expiré. Reconnecte-toi.');
      else if (e.statut === 403) sortir('Ce compte n’a pas accès au tableau de bord.');
      else { $('tableau').hidden = true; dire(e.statut === 404 ? 'La base n’a pas encore cette fonction.' : 'Lecture impossible. Vérifie ta connexion Internet, puis touche « Actualiser ».'); }
    } finally { $('relire').disabled = false; }
  };
  $('entree').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const corps = { email: $('email').value.trim(), password: $('passe').value }, entrer = async () => {
      dire('Vérification contre les robots…');
      const captcha_token = await prendre().catch(prendre);        // une panne passagère : un deuxième essai
      dire('Connexion…');
      return appeler('/auth/v1/token?grant_type=password', { ...corps, gotrue_meta_security: { captcha_token } });
    };
    $('entrer').disabled = true;
    try {
      const r = await entrer().catch((e) => { if (e.message !== 'captcha_failed') throw e; return entrer(); });
      $('passe').value = ''; garder(r.access_token); await lire();
    } catch (e) {
      preparer();
      dire(e.message === 'invalid_credentials' ? 'E-mail ou mot de passe incorrect.' : e.message === 'robot' ? 'La vérification contre les robots n’a pas marché. Recharge la page.' : e.statut === 429 ? 'Trop d’essais. Attends quelques minutes.' : 'Connexion impossible. Réessaie dans un moment.');
    } finally { $('entrer').disabled = false; }
  });
  $('sortir').addEventListener('click', () => sortir());
  $('relire').addEventListener('click', lire);

  const L = 320, H = 130, G = 34, B = 20;                        // taille du dessin, marge des nombres et des dates
  const courbe = (points, nom) => {
    const boite = el('div', { className: 'courbe' });
    if (points.length < 2) return el('p', { className: 'petit', textContent: 'La courbe apparaîtra demain, avec un deuxième relevé.' });
    const haut = Math.max(...points.map((p) => p.v), 1), pas = 10 ** Math.floor(Math.log10(haut)), max = Math.ceil(haut / pas) * pas;
    const t = points.map((p) => Date.parse(p.jour)), t0 = t[0], t1 = t.at(-1);
    const x = (i) => G + ((t[i] - t0) / (t1 - t0)) * (L - G - 8), y = (v) => 8 + (1 - v / max) * (H - B - 8);
    const s = svg('svg', { viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': `${nom} : de ${nb(points[0].v)} le ${jour(points[0].jour)} à ${nb(points.at(-1).v)} le ${jour(points.at(-1).jour)}` });
    for (const v of [0, max]) s.append(svg('line', { x1: G, x2: L, y1: y(v), y2: y(v), class: 'grille' }), svg('text', { x: G - 6, y: y(v) + 4, 'text-anchor': 'end' }, nb(v)));
    s.append(svg('text', { x: G, y: H - 2 }, jour(points[0].jour)), svg('text', { x: L, y: H - 2, 'text-anchor': 'end' }, jour(points.at(-1).jour)),
      svg('path', { d: points.map((p, i) => (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p.v).toFixed(1)).join(''), class: 'ligne' }));
    const repere = svg('line', { y1: 8, y2: H - B, class: 'repere', visibility: 'hidden' }), point = svg('circle', { r: 5, class: 'point' }), bulle = el('div', { className: 'bulle', hidden: true });
    const placer = (i) => { point.setAttribute('cx', x(i)); point.setAttribute('cy', y(points[i].v)); };
    const quitter = () => { repere.setAttribute('visibility', 'hidden'); bulle.hidden = true; placer(points.length - 1); };
    s.append(repere, point); quitter();
    s.addEventListener('pointermove', (ev) => {
      const c = s.getBoundingClientRect(), px = ((ev.clientX - c.left) / c.width) * L;
      let i = 0; for (let k = 1; k < points.length; k++) if (Math.abs(x(k) - px) < Math.abs(x(i) - px)) i = k;
      placer(i); repere.setAttribute('x1', x(i)); repere.setAttribute('x2', x(i)); repere.setAttribute('visibility', 'visible');
      bulle.textContent = `${jour(points[i].jour)} : ${nb(points[i].v)}`; bulle.hidden = false;
      const p = x(i) / L; bulle.style.left = p * 100 + '%'; bulle.style.transform = `translateX(${p > 0.6 ? '-108%' : '8%'})`;
    });
    s.addEventListener('pointerleave', quitter);
    boite.append(s, bulle);
    return boite;
  };
  const tableau = (titres, lignes, gauche = 1) => {
    const c = (nom) => (v, i) => el(nom, { textContent: v, className: i < gauche ? 'g' : '' });
    return el('div', { className: 'defile' }, el('table', {}, el('thead', {}, el('tr', {}, ...titres.map(c('th')))), el('tbody', {}, ...lignes.map((l) => el('tr', {}, ...l.map(c('td')))))));
  };
  const GENRES = { jardin: 'Dessins de jardin', probleme: 'Recherches de maladie', plante: 'Plantes reconnues' };

  const dessiner = (d) => {
    const aujourdhui = new Date(d.maintenant).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
    const releves = [...d.releves.filter((r) => r.jour < aujourdhui), { jour: aujourdhui, ...d.totaux }];
    const carte = (nom, cle, note) => {
      const points = releves.filter((r) => r[cle] != null).map((r) => ({ jour: r.jour, v: r[cle] }));
      const avant = points.findLast((p) => Date.parse(p.jour) <= Date.parse(aujourdhui) - 7 * 864e5), ecart = avant && d.totaux[cle] - avant.v;
      return el('div', { className: 'carte' }, el('h3', { textContent: nom }), el('p', { className: 'valeur', textContent: nb(d.totaux[cle]) }),
        el('p', { className: 'petit', textContent: [avant ? (ecart ? `${ecart > 0 ? '+' : '−'}${nb(Math.abs(ecart))} en 7 jours` : 'Stable sur 7 jours') : '', note].filter(Boolean).join(' · ') }), courbe(points, nom));
    };
    const reconstitues = d.releves.filter((r) => r.reconstitue);
    const chiffres = el('section', {}, el('h2', { textContent: 'Jardiniers et jardins' }),
      el('div', { className: 'cartes' }, carte('Inscrits', 'comptes', d.non_confirmes ? `${nb(d.non_confirmes)} sans e-mail confirmé` : ''), carte('Jardins', 'jardins', 'enregistrés sur un compte'), carte('Plantations', 'plantations', 'dans ces jardins')),
      el('p', { className: 'petit', style: 'margin-top:14px', textContent: 'Les jardins gardés seulement sur un téléphone ne sont pas comptés.' + (reconstitues.length ? ` Jusqu’au ${jour(reconstitues.at(-1).jour)}, les courbes ne tiennent pas compte des comptes et jardins déjà supprimés.` : '') }),
      el('details', {}, el('summary', { textContent: 'Voir les chiffres jour par jour' }), tableau(['Jour', 'Inscrits', 'Jardins', 'Plantations'], releves.slice().reverse().map((r) => [jour(r.jour, { day: 'numeric', month: 'short', year: 'numeric' }), nb(r.comptes), nb(r.jardins), r.plantations == null ? 'non noté' : nb(r.plantations)]))));

    const { plafond, depense, reserve, mois } = d.ia, part = plafond ? (depense + reserve) / plafond : 1, large = (v) => `width:${plafond ? Math.min(100, (v / plafond) * 100) : 0}%`;
    const jauge = el('div', { className: 'jauge', role: 'img', ariaLabel: `${Math.round(part * 100)} % du plafond` }, el('i', { style: large(depense) }));
    if (reserve) jauge.append(el('i', { style: large(reserve) }));
    const ia = el('section', {}, el('h2', { textContent: 'Intelligence artificielle, ce mois-ci' }),
      el('div', { className: 'carte' }, el('p', { className: 'valeur', textContent: dollars(depense) }), el('p', { className: 'petit', textContent: `sur ${dollars(plafond)} partagés entre tous les jardiniers` }), jauge,
        el('p', { textContent: part >= 1 ? '⚠ Plafond atteint : les photos sont arrêtées jusqu’au mois prochain.' : part >= 0.8 ? '⚠ Bientôt au plafond : les photos s’arrêteront pour tout le monde.' : `Il reste ${dollars(plafond - depense - reserve)}.` }),
        reserve ? el('p', { className: 'petit', textContent: `${dollars(reserve)} mis de côté pour des analyses pas encore terminées (partie claire).` }) : ''),
      mois.length ? tableau(['Mois', 'Demande', 'Réussies', 'Ratées', 'En cours', 'Coût'], mois.map((m) => [jour(m.mois + '-01', { month: 'long', year: 'numeric' }), GENRES[m.genre] ?? m.genre, nb(m.faites), nb(m.echecs), nb(m.en_cours), m.genre === 'plante' ? 'gratuit' : dollars(m.cout)]), 2) : el('p', { textContent: 'Aucune analyse depuis six mois.' }));

    const liste = el('div'), estSignalement = (r) => r.message.startsWith('[SIGNALEMENT ');
    const remplir = (tri) => {
      const l = d.retours.derniers.filter((r) => tri === 'tous' || (tri === 'signalements') === estSignalement(r));
      liste.replaceChildren(...(l.length ? l.map((r) => {
        const [, sujet, suite] = /^\[SIGNALEMENT (\w+)\] ([\s\S]*)$/.exec(r.message) ?? [], noms = { contenu: 'un contenu partagé', personne: 'une personne', ia: 'une réponse de l’IA' };
        const c = el('article', { className: 'carte retour' }, el('h3', { textContent: sujet ? `⚑ Signalement sur ${noms[sujet] ?? sujet}` : 'Retour' }),
          el('p', { className: 'petit', textContent: [heure(r.recu_le), `version ${r.version}`, r.appareil, r.avec_compte ? 'avec un compte' : 'sans compte', `n° ${r.id}`].filter(Boolean).join(' · ') }), el('pre', { textContent: suite ?? r.message }));
        if (r.panne) c.append(el('details', {}, el('summary', { textContent: 'Détail de la panne' }), el('pre', { textContent: r.panne })));
        return c;
      }) : [el('p', { textContent: tri === 'signalements' ? 'Aucun signalement.' : 'Aucun message.' })]));
      boutons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.tri === tri));
    };
    const { total, signalements } = d.retours;
    const boutons = [['signalements', `Signalements (${nb(signalements)})`], ['retours', `Retours (${nb(total - signalements)})`], ['tous', `Tous (${nb(total)})`]].map(([tri, textContent]) => {
      const b = el('button', { type: 'button', textContent, onclick: () => remplir(tri) }); b.dataset.tri = tri; return b;
    });
    remplir('signalements');
    const messages = el('section', {}, el('h2', { textContent: 'Messages des jardiniers' }), el('div', { className: 'choix' }, ...boutons), liste);
    if (total > d.retours.derniers.length) messages.append(el('p', { className: 'petit', textContent: `Seuls les ${nb(d.retours.derniers.length)} derniers messages sont affichés.` }));
    $('tableau').replaceChildren(el('p', { className: 'petit', textContent: `Lu le ${heure(d.maintenant)}` }), chiffres, messages, ia);
    $('tableau').hidden = false;
  };

  if (jeton) lire(); else { montrer(false); preparer(); }
})();
