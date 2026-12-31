/* ---------- Exploitations, énergie et fabrication ---------- */
const INDUSTRY_COST = 10000;
const INDUSTRY_DAILY_CASH = 1000;
const INDUSTRY_WORKER_COUNT = 50;
const INDUSTRY_WORKER_UNITS_PER_DAY = 1;
const INDUSTRY_ENERGY_KW = 500;
const INDUSTRY_DAY = 86400000;
const INDUSTRY_HOUR = 3600000;
const INDUSTRY_ENERGY_TTL = 72 * INDUSTRY_HOUR;
let industryTickRunning = false;
let industryQuery = '';
let industryTier = 0;
let industryLimit = 60;
let INDUSTRY_GROUPS = null;

function industryFresh() {
  return { version: 1, lastTick: Date.now(), exploits: [], energy: [], products: {} };
}
function industryLoad() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(INDUSTRY_KEY) || 'null'); } catch (_) {}
  const fresh = industryFresh();
  s = s && typeof s === 'object' ? s : fresh;
  s.version = 1;
  s.lastTick = +s.lastTick || Date.now();
  if (!Array.isArray(s.exploits)) s.exploits = [];
  if (!Array.isArray(s.energy)) s.energy = [];
  if (!s.products || typeof s.products !== 'object') s.products = {};
  return s;
}
function industrySave(s) {
  try { localStorage.setItem(INDUSTRY_KEY, JSON.stringify(s)); } catch (_) {}
}
function industryGroups() {
  if (INDUSTRY_GROUPS) return INDUSTRY_GROUPS;
  const minerals = MINE.filter(m => {
    try { return KIND_OK.min(m) && m.cat !== 'Plante'; } catch (_) { return m.cat !== 'Plante'; }
  });
  const plants = MINE.filter(m => m.cat === 'Plante');
  INDUSTRY_GROUPS = { min: minerals, plant: plants };
  return INDUSTRY_GROUPS;
}
function industryDe(name) {
  return /^[aeiouyàâäéèêëîïôöùûüœh]/i.test(name) ? `d’${name}` : `de ${name}`;
}
const INDUSTRY_TIER_INFO = [
  null,
  { label: 'Village rustique', emoji: '🌾' },
  { label: 'Bourg artisanal', emoji: '🏘️' },
  { label: 'Ville industrielle', emoji: '🏭' },
  { label: 'Ville moderne', emoji: '🏙️' },
  { label: 'Ville du futur', emoji: '🌆' }
];
function industryBuildRecipes() {
  const R = (name, qty = 1) => ({ type: 'raw', name, qty });
  const P = (key, qty = 1) => ({ type: 'product', id: `city-${key}`, qty });
  const definitions = [
    [
      ['t1-poutre','Poutre de bois brut','Structure','🪵',[R('Chêne pédonculé',2),R('Silex')]],
      ['t1-planche','Planche de bois brut','Structure','🪚',[R('Pin sylvestre',2),R('Silex')]],
      ['t1-corde','Corde de fibres','Structure','🪢',[R('Ortie',2),R('Papyrus')]],
      ['t1-pierre','Pierre taillée','Structure','🪨',[R('Granite',2),R('Silex')]],
      ['t1-moellon','Moellon de calcaire','Structure','🪨',[R('Calcaire',2),R('Silex')]],
      ['t1-brique','Brique crue','Structure','🧱',[R('Argile',3),R('Ortie')]],
      ['t1-mortier','Mortier d’argile','Structure','🪣',[R('Argile',2),R('Calcaire'),R('Ortie')]],
      ['t1-torchis','Mur de torchis','Structure','🧱',[R('Argile',2),R('Ortie',2),P('t1-poutre')]],
      ['t1-chaume','Toit de chaume','Structure','🌾',[R('Ortie',3),R('Papyrus',2)]],
      ['t1-tuile-seche','Tuile d’argile séchée','Structure','🔶',[R('Argile',2),R('Silex')]],
      ['t1-hutte','Hutte en bois','Habitat','🛖',[P('t1-poutre',2),P('t1-torchis'),P('t1-chaume')]],
      ['t1-hutte-roseaux','Hutte de roseaux','Habitat','🏠',[R('Papyrus',4),P('t1-corde'),P('t1-mortier')]],
      ['t1-abri','Abri sous roche','Habitat','⛺',[R('Granite',3),P('t1-poutre'),P('t1-corde')]],
      ['t1-chemin','Chemin de terre battue','Voirie','🛤️',[R('Argile',3),R('Calcaire'),P('t1-mortier')]],
      ['t1-sentier','Sentier forestier','Voirie','🌲',[R('Silex',2),R('Ortie'),P('t1-planche')]],
      ['t1-pont-bois','Pont de bois rudimentaire','Voirie','🌉',[P('t1-poutre',2),P('t1-planche'),P('t1-corde')]],
      ['t1-gue','Gué aménagé','Voirie','💧',[R('Granite',3),R('Silex',2),P('t1-moellon')]],
      ['t1-pont-pierre','Petit pont de pierre','Voirie','🌉',[P('t1-pierre',2),P('t1-moellon'),P('t1-mortier')]],
      ['t1-bornes','Bornes de chemin','Voirie','🪧',[P('t1-moellon'),R('Silex'),R('Calcaire')]],
      ['t1-entrepot','Entrepôt rustique','Structure','🏚️',[P('t1-poutre',2),P('t1-planche',2),P('t1-chaume')]],
      ['t1-grenier','Grenier sur pilotis','Production','🌾',[P('t1-poutre',2),P('t1-planche'),R('Bambou',2),P('t1-corde')]],
      ['t1-etable','Étable rustique','Production','🐄',[P('t1-poutre',2),P('t1-torchis'),P('t1-chaume')]],
      ['t1-poulailler','Poulailler rustique','Production','🐔',[P('t1-planche',2),R('Bambou',2),P('t1-corde')]],
      ['t1-cloture','Clôture en bois','Structure','🪵',[P('t1-poutre'),P('t1-corde',2)]],
      ['t1-porte','Porte de village','Structure','🚪',[P('t1-planche',2),P('t1-poutre'),R('Silex')]],
      ['t1-outil','Outil en silex','Production','🪓',[R('Silex',2),P('t1-poutre')]],
      ['t1-pieu','Pieu de bois','Structure','📍',[P('t1-poutre'),R('Silex')]],
      ['t1-puits','Puits rustique','Eau','💧',[P('t1-pierre',2),P('t1-mortier'),P('t1-poutre'),P('t1-corde')]],
      ['t1-canal','Canal d’irrigation','Eau','💧',[R('Argile',3),R('Calcaire'),P('t1-mortier')]],
      ['t1-reserve','Réserve d’eau en argile','Eau','🏺',[R('Argile',3),P('t1-brique')]],
      ['t1-bassin','Bassin de rétention','Eau','💧',[R('Argile',2),P('t1-moellon'),P('t1-mortier')]],
      ['t1-point-eau','Point d’eau public','Eau','🚰',[P('t1-moellon'),P('t1-pierre'),P('t1-canal')]],
      ['t1-quinoa','Culture de quinoa','Production','🌾',[R('Quinoa',2),R('Argile'),P('t1-canal')]],
      ['t1-riz','Culture de riz','Production','🌾',[R('Riz',2),R('Argile'),R('Papyrus'),P('t1-canal')]],
      ['t1-pommes','Culture de pommes de terre','Production','🥔',[R('Pomme de terre sauvage',2),R('Argile'),R('Ortie')]],
      ['t1-verger','Verger d’oliviers','Nature','🫒',[R('Olivier',2),R('Argile'),P('t1-cloture')]],
      ['t1-vignoble','Vignoble rustique','Production','🍇',[R('Vigne',2),P('t1-pieu',2),P('t1-corde')]],
      ['t1-lavande','Jardin de lavande','Nature','💜',[R('Lavande',2),R('Argile'),P('t1-cloture')]],
      ['t1-tournesols','Champ de tournesols','Production','🌻',[R('Tournesol',2),R('Argile'),P('t1-canal')]],
      ['t1-prairie','Prairie fleurie','Nature','🌼',[R('Rose de Damas'),R('Lavande'),R('Ortie',2)]],
      ['t1-haie','Haie vive','Nature','🌿',[R('Hêtre'),R('Ortie',2),P('t1-pieu')]],
      ['t1-bosquet','Bosquet d’arbres','Nature','🌳',[R('Hêtre',2),R('Chêne pédonculé'),R('Ortie')]],
      ['t1-parc','Parc rustique','Nature','🌳',[P('t1-bosquet'),P('t1-lavande'),P('t1-sentier')]],
      ['t1-potager','Petit jardin potager','Nature','🥕',[R('Quinoa'),R('Pomme de terre sauvage'),P('t1-cloture'),P('t1-canal')]],
      ['t1-mare','Mare du village','Nature','🐸',[R('Argile',2),R('Papyrus',2),P('t1-moellon')]],
      ['t1-aire-repos','Aire de repos','Services','🪑',[P('t1-planche'),P('t1-pierre'),R('Ortie')]],
      ['t1-banc','Banc public en bois','Services','🪑',[P('t1-planche'),P('t1-pieu',2)]],
      ['t1-place','Place du village','Services','🏘️',[P('t1-moellon',2),R('Argile',2),P('t1-mortier')]],
      ['t1-four-pain','Four à pain rustique','Production','🍞',[R('Argile',3),P('t1-pierre',2),R('Silex')]],
      ['t1-foyer','Foyer communautaire','Services','🔥',[P('t1-pierre',2),R('Silex',2),P('t1-poutre')]],
      ['t1-four-chaux','Four à chaux rudimentaire','Production','♨️',[R('Calcaire',3),R('Charbon'),P('t1-brique')]],
      ['t1-compost','Fosse de compost','Nature','♻️',[R('Ortie',2),R('Quinoa'),R('Argile')]],
      ['t1-latrine','Latrine rustique','Services','🚻',[P('t1-planche',2),R('Argile',2),P('t1-compost')]],
      ['t1-tour-bois','Tour de guet en bois','Services','🗼',[P('t1-poutre',3),P('t1-planche'),P('t1-corde')]],
      ['t1-echoppe','Échoppe rustique','Services','🏪',[P('t1-poutre',2),P('t1-planche'),P('t1-chaume')]],
      ['t1-atelier','Atelier d’artisan','Production','🛠️',[P('t1-poutre'),P('t1-planche'),P('t1-outil')]],
      ['t1-sechoir','Séchoir à récoltes','Production','🌾',[R('Bambou',3),P('t1-corde',2),P('t1-planche')]],
      ['t1-battage','Aire de battage','Production','🌾',[R('Argile',2),P('t1-planche'),P('t1-pierre')]],
      ['t1-signal','Signal de fumée','Services','🔥',[P('t1-poutre',2),R('Silex'),P('t1-foyer')]],
      ['t1-panier','Panier tressé','Production','🧺',[R('Bambou',2),R('Ortie'),P('t1-corde')]]
    ],
    [
      ['t2-pierre-fine','Pierre de taille fine','Structure','🪨',[P('t1-pierre'),R('Silex'),R('Calcaire')]],
      ['t2-four-briques','Four à briques','Production','🧱',[P('t1-four-pain'),P('t1-brique',2),R('Charbon',2)]],
      ['t2-brique-cuite','Brique cuite','Structure','🧱',[P('t1-brique'),P('t2-four-briques'),R('Charbon')]],
      ['t2-tuile-cuite','Tuile cuite','Structure','🔶',[P('t1-tuile-seche'),P('t2-four-briques'),R('Charbon')]],
      ['t2-chaux','Chaux vive','Structure','⚗️',[P('t1-four-chaux'),R('Calcaire',2)]],
      ['t2-mortier-chaux','Mortier de chaux','Structure','🪣',[P('t2-chaux'),R('Argile'),R('Calcaire')]],
      ['t2-poutre-assemblee','Poutre assemblée','Structure','🪵',[P('t1-poutre'),P('t1-corde'),R('Chêne pédonculé')]],
      ['t2-charpente','Charpente de bois','Structure','🏗️',[P('t2-poutre-assemblee',2),P('t1-planche'),P('t1-corde')]],
      ['t2-toit-tuiles','Toit de tuiles','Structure','🔶',[P('t2-tuile-cuite',2),P('t2-charpente')]],
      ['t2-maison-pierre','Maison en pierre','Habitat','🏠',[P('t2-pierre-fine',2),P('t2-mortier-chaux'),P('t2-charpente')]],
      ['t2-colombages','Maison à colombages','Habitat','🏡',[P('t2-poutre-assemblee',2),P('t1-torchis'),P('t1-chaume')]],
      ['t2-maison-bourg','Maison de bourg','Habitat','🏘️',[P('t2-brique-cuite',2),P('t2-pierre-fine'),P('t2-toit-tuiles')]],
      ['t2-rue-pavee','Rue pavée','Voirie','🛣️',[P('t2-pierre-fine',2),P('t1-moellon'),P('t2-mortier-chaux')]],
      ['t2-place-pavee','Place pavée','Voirie','🏙️',[P('t1-moellon',2),P('t2-pierre-fine'),P('t2-mortier-chaux')]],
      ['t2-pont-pierre','Pont en pierre','Voirie','🌉',[P('t2-pierre-fine',2),P('t1-pont-pierre'),P('t2-mortier-chaux')]],
      ['t2-escalier','Escalier en pierre','Structure','🪜',[P('t2-pierre-fine',2),P('t2-mortier-chaux'),R('Granite')]],
      ['t2-cheminee','Cheminée en pierre','Structure','🔥',[P('t2-pierre-fine'),P('t2-brique-cuite'),P('t2-mortier-chaux')]],
      ['t2-moulin-eau','Moulin à eau','Production','⚙️',[P('t2-pierre-fine',2),P('t2-poutre-assemblee'),R('Chêne pédonculé',2),P('t1-canal')]],
      ['t2-moulin-vent','Moulin à vent','Production','🌬️',[P('t2-poutre-assemblee',2),P('t1-planche'),P('t1-corde'),P('t2-pierre-fine')]],
      ['t2-minoterie','Minoterie artisanale','Production','🌾',[P('t2-moulin-eau'),P('t1-battage'),P('t1-sechoir')]],
      ['t2-jardin-clos','Jardin clos','Nature','🌷',[P('t1-cloture'),P('t1-lavande'),P('t1-puits')]],
      ['t2-potager-clos','Jardin potager clos','Nature','🥕',[P('t1-cloture'),P('t1-potager'),P('t1-reserve')]],
      ['t2-verger-clos','Verger clos','Nature','🫒',[P('t1-cloture'),P('t1-verger'),P('t1-puits')]],
      ['t2-pepiniere','Pépinière','Nature','🌱',[P('t1-bosquet'),P('t1-cloture'),P('t1-reserve')]],
      ['t2-parc-paysager','Parc paysager','Nature','🌳',[P('t1-parc'),P('t2-jardin-clos'),P('t1-cloture')]],
      ['t2-elevage-ovin','Élevage ovin','Production','🐑',[P('t1-cloture'),P('t1-etable'),P('t1-prairie')]],
      ['t2-elevage-bovin','Élevage bovin','Production','🐄',[P('t1-etable'),P('t1-cloture'),P('t1-quinoa')]],
      ['t2-basse-cour','Basse-cour','Production','🐓',[P('t1-poulailler'),P('t1-cloture'),P('t1-tournesols')]],
      ['t2-porcherie','Porcherie','Production','🐖',[P('t1-etable'),P('t1-torchis'),P('t1-compost')]],
      ['t2-bergerie','Bergerie en pierre','Production','🐑',[P('t2-elevage-ovin'),P('t2-pierre-fine'),P('t2-mortier-chaux')]],
      ['t2-ecurie','Écurie','Production','🐴',[P('t1-etable'),P('t2-poutre-assemblee'),P('t1-cloture')]],
      ['t2-clapier','Clapier','Production','🐇',[P('t1-poulailler'),R('Bambou',2),P('t1-cloture')]],
      ['t2-rucher','Rucher','Production','🐝',[P('t1-bosquet'),P('t1-cloture'),R('Lavande')]],
      ['t2-colombier','Colombier','Production','🕊️',[P('t1-tour-bois'),P('t2-brique-cuite'),P('t2-pierre-fine')]],
      ['t2-grange','Grange','Structure','🏚️',[P('t1-entrepot'),P('t2-poutre-assemblee'),P('t1-chaume')]],
      ['t2-grenier-voute','Grenier voûté','Structure','🌾',[P('t1-grenier'),P('t2-brique-cuite',2),P('t2-mortier-chaux')]],
      ['t2-halle','Halle couverte','Services','🏛️',[P('t2-poutre-assemblee',2),P('t1-planche'),P('t2-pierre-fine')]],
      ['t2-fontaine','Fontaine de village','Eau','⛲',[P('t1-point-eau'),P('t2-pierre-fine'),P('t2-mortier-chaux'),R('Calcaire')]],
      ['t2-aqueduc','Aqueduc rustique','Eau','💧',[P('t1-canal'),P('t2-pierre-fine'),P('t2-mortier-chaux'),R('Calcaire',2)]],
      ['t2-reservoir','Réservoir couvert','Eau','💧',[P('t1-reserve'),P('t2-brique-cuite'),P('t1-chaume')]],
      ['t2-rigoles','Réseau de rigoles','Eau','💧',[P('t1-canal',2),P('t1-reserve'),P('t2-mortier-chaux')]],
      ['t2-puits-roue','Puits à roue','Eau','💧',[P('t1-puits'),P('t2-poutre-assemblee'),P('t1-corde')]],
      ['t2-bain-public','Bain public','Services','🛁',[P('t1-bassin'),P('t1-four-chaux'),P('t2-pierre-fine'),P('t1-canal')]],
      ['t2-laverie','Laverie publique','Services','🧺',[P('t1-point-eau'),P('t1-canal'),P('t2-pierre-fine')]],
      ['t2-echoppe-bourg','Boutique de bourg','Services','🏪',[P('t1-echoppe'),P('t2-pierre-fine'),P('t1-chaume')]],
      ['t2-auberge','Auberge','Services','🍺',[P('t1-hutte'),P('t1-entrepot'),P('t1-four-pain'),R('Chêne pédonculé')]],
      ['t2-mairie','Mairie rustique','Services','🏛️',[P('t1-place'),P('t1-echoppe'),P('t2-pierre-fine'),P('t1-chaume')]],
      ['t2-ecole','École de village','Services','🏫',[P('t1-hutte'),P('t1-banc'),P('t1-echoppe')]],
      ['t2-chapelle','Chapelle de pierre','Services','⛪',[P('t2-pierre-fine',2),P('t2-mortier-chaux'),P('t2-poutre-assemblee'),P('t1-chaume')]],
      ['t2-infirmerie','Infirmerie','Services','⚕️',[P('t1-hutte'),P('t1-lavande'),P('t1-reserve')]],
      ['t2-marche','Marché couvert','Services','🏪',[P('t1-place'),P('t2-poutre-assemblee',2),P('t1-chaume')]],
      ['t2-potier','Atelier de potier','Production','🏺',[P('t1-atelier'),P('t1-four-pain'),R('Argile',2)]],
      ['t2-tisserand','Atelier de tisserand','Production','🧵',[P('t1-atelier'),P('t1-corde'),R('Ortie',2)]],
      ['t2-scierie','Scierie','Production','🪚',[P('t1-atelier'),P('t1-planche'),R('Chêne pédonculé',2)]],
      ['t2-forge','Forge de village','Production','⚒️',[P('t1-atelier'),P('t1-four-pain'),R('Hématite'),R('Charbon')]],
      ['t2-tour-pierre','Tour de guet en pierre','Services','🗼',[P('t1-tour-bois'),P('t2-pierre-fine'),P('t2-mortier-chaux')]],
      ['t2-mur-enceinte','Mur d’enceinte','Structure','🧱',[P('t1-torchis'),P('t2-pierre-fine'),P('t2-mortier-chaux'),R('Granite')]],
      ['t2-porte-fortifiee','Porte fortifiée','Structure','🚪',[P('t1-porte'),P('t2-pierre-fine'),P('t2-mortier-chaux')]],
      ['t2-peage','Station de péage','Services','🪙',[P('t1-chemin'),P('t1-echoppe'),P('t1-cloture')]],
      ['t2-relais','Relais de poste','Services','📮',[P('t1-hutte'),P('t1-etable'),P('t1-point-eau'),P('t1-banc')]]
    ],
    [
      ['t3-poutrelle','Poutrelle métallique','Structure','🏗️',[P('t2-forge'),R('Hématite',2),R('Charbon',2)]],
      ['t3-rail','Rail en acier','Mobilité','🛤️',[P('t3-poutrelle'),R('Magnétite'),R('Charbon')]],
      ['t3-voie','Voie ferrée','Mobilité','🛤️',[P('t3-rail',2),P('t2-pierre-fine'),P('t1-planche')]],
      ['t3-gare','Gare ferroviaire','Mobilité','🚉',[P('t3-voie'),P('t2-halle'),P('t2-charpente')]],
      ['t3-route-bitumee','Route bitumée','Voirie','🛣️',[P('t2-rue-pavee'),R('Charbon',2),R('Calcaire'),R('Soufre')]],
      ['t3-boulevard','Boulevard urbain','Voirie','🛣️',[P('t3-route-bitumee'),P('t2-place-pavee'),R('Granite')]],
      ['t3-beton','Béton industriel','Structure','🧱',[P('t2-four-briques'),R('Calcaire',2),R('Argile'),R('Charbon'),R('Granite')]],
      ['t3-brique-industrielle','Brique industrielle','Structure','🧱',[P('t2-brique-cuite'),P('t2-four-briques'),R('Charbon')]],
      ['t3-verre','Verre plat','Structure','🪟',[P('t2-four-briques'),R('Quartz',2),R('Soufre'),R('Charbon')]],
      ['t3-fenetre','Fenêtre industrielle','Structure','🪟',[P('t3-verre'),P('t2-poutre-assemblee')]],
      ['t3-pont-metallique','Pont métallique','Voirie','🌉',[P('t3-poutrelle',2),P('t2-pont-pierre'),P('t2-mortier-chaux')]],
      ['t3-immeuble-poutrelles','Immeuble en poutrelles','Habitat','🏢',[P('t3-poutrelle',3),P('t2-maison-pierre'),P('t3-beton')]],
      ['t3-usine-textile','Usine textile','Production','🏭',[P('t2-tisserand'),P('t3-poutrelle',2),P('t3-brique-industrielle',2),P('t2-charpente')]],
      ['t3-usine-siderurgique','Usine sidérurgique','Production','🏭',[P('t2-forge'),P('t2-four-briques'),R('Hématite',2),R('Charbon',3),P('t3-poutrelle')]],
      ['t3-cimenterie','Cimenterie','Production','🏭',[P('t2-four-briques'),R('Calcaire',3),R('Argile',2),R('Charbon',2),P('t3-poutrelle')]],
      ['t3-conduite','Conduite en fonte','Réseaux','🕳️',[P('t2-forge'),R('Magnétite',2),R('Charbon')]],
      ['t3-reseau-eau','Réseau d’eau pressurisé','Eau','💧',[P('t2-aqueduc'),P('t3-conduite',2),P('t2-reservoir')]],
      ['t3-chateau-eau','Château d’eau','Eau','🗼',[P('t2-reservoir'),P('t3-poutrelle',2),P('t3-conduite')]],
      ['t3-pompage','Station de pompage','Eau','⚙️',[P('t2-moulin-eau'),P('t3-conduite'),R('Cuivre natif'),R('Charbon')]],
      ['t3-egout','Égout couvert','Réseaux','🕳️',[P('t1-canal'),P('t2-mortier-chaux'),P('t2-brique-cuite'),R('Calcaire')]],
      ['t3-epuration','Station d’épuration','Eau','♻️',[P('t3-egout'),P('t1-bassin'),R('Cuivre natif'),R('Calcaire')]],
      ['t3-centrale-charbon','Centrale à charbon','Énergie','⚡',[P('t2-four-briques'),P('t2-forge'),R('Charbon',4),R('Cuivre natif'),P('t3-poutrelle')]],
      ['t3-cable','Câble électrique','Réseaux','🔌',[P('t2-forge'),R('Cuivre natif',2),R('Cassitérite'),R('Hévéa')]],
      ['t3-reseau-electricite','Réseau électrique urbain','Énergie','🔌',[P('t3-centrale-charbon'),P('t3-cable',3),P('t2-moulin-vent')]],
      ['t3-lampadaire','Lampadaire à gaz','Services','💡',[P('t2-forge'),R('Cuivre natif'),R('Charbon'),R('Quartz')]],
      ['t3-eclairage','Éclairage public','Services','💡',[P('t3-lampadaire',2),P('t3-reseau-electricite'),P('t3-poutrelle')]],
      ['t3-telegraph','Ligne télégraphique','Réseaux','📡',[P('t2-moulin-vent'),R('Cuivre natif',2),R('Chêne pédonculé'),R('Cassitérite')]],
      ['t3-poste','Bureau de poste industriel','Services','📮',[P('t2-relais'),P('t3-telegraph'),P('t2-halle'),P('t2-pierre-fine')]],
      ['t3-tramway','Tramway urbain','Mobilité','🚋',[P('t3-rail'),P('t3-cable'),R('Cuivre natif'),P('t2-forge')]],
      ['t3-reseau-tramway','Réseau de tramway','Mobilité','🚋',[P('t3-tramway',2),P('t3-voie'),P('t3-reseau-electricite')]],
      ['t3-station-tramway','Station de tramway','Mobilité','🚏',[P('t3-reseau-tramway'),P('t2-halle'),P('t2-rue-pavee')]],
      ['t3-tunnel','Tunnel ferroviaire','Mobilité','🕳️',[P('t3-voie'),P('t2-pierre-fine',2),P('t3-poutrelle'),R('Magnétite')]],
      ['t3-viaduc','Viaduc industriel','Voirie','🌉',[P('t3-pont-metallique'),P('t2-pierre-fine',2),P('t3-beton')]],
      ['t3-quai','Quai portuaire','Mobilité','⚓',[P('t1-pont-bois'),P('t2-pierre-fine'),P('t3-beton'),R('Chêne pédonculé',2)]],
      ['t3-entrepot-industriel','Entrepôt industriel','Structure','🏭',[P('t2-grange'),P('t3-poutrelle',2),P('t3-brique-industrielle',2)]],
      ['t3-hangar','Hangar métallique','Structure','🏗️',[P('t2-poutre-assemblee'),P('t3-poutrelle',3),P('t2-toit-tuiles')]],
      ['t3-immeuble-rapport','Immeuble de rapport','Habitat','🏢',[P('t2-maison-bourg'),P('t3-poutrelle',2),P('t3-brique-industrielle',2),P('t3-fenetre',2)]],
      ['t3-ecole-primaire','École primaire','Services','🏫',[P('t2-ecole'),P('t3-brique-industrielle',2),P('t3-poutrelle'),P('t3-fenetre',2)]],
      ['t3-hopital','Hôpital urbain','Services','🏥',[P('t2-infirmerie'),P('t3-brique-industrielle',2),P('t3-reseau-electricite'),P('t3-reseau-eau')]],
      ['t3-hotel-ville','Hôtel de ville','Services','🏛️',[P('t2-mairie'),P('t2-pierre-fine'),P('t2-mortier-chaux'),P('t2-toit-tuiles')]],
      ['t3-theatre','Théâtre municipal','Services','🎭',[P('t2-halle'),P('t2-pierre-fine'),P('t3-brique-industrielle'),R('Chêne pédonculé')]],
      ['t3-musee','Musée municipal','Services','🏛️',[P('t2-halle'),P('t2-pierre-fine',2),P('t2-toit-tuiles'),R('Marbre')]],
      ['t3-bibliotheque','Bibliothèque publique','Services','📚',[P('t3-ecole-primaire'),P('t3-brique-industrielle'),R('Chêne pédonculé'),P('t3-fenetre')]],
      ['t3-caserne','Caserne de pompiers','Services','🚒',[P('t2-tour-pierre'),P('t3-reseau-eau'),R('Cuivre natif'),P('t3-brique-industrielle')]],
      ['t3-commissariat','Commissariat','Services','🚓',[P('t2-mairie'),P('t2-pierre-fine'),P('t3-brique-industrielle'),R('Silex')]],
      ['t3-parc-public','Parc public industriel','Nature','🌳',[P('t2-parc-paysager'),P('t2-fontaine'),P('t1-chemin'),R('Ortie')]],
      ['t3-square','Square urbain','Nature','🌷',[P('t2-place-pavee'),P('t2-parc-paysager'),R('Lavande'),P('t1-banc')]],
      ['t3-cimetiere','Cimetière paysager','Nature','🪦',[P('t2-chapelle'),P('t2-parc-paysager'),P('t2-pierre-fine'),R('Cyprès')]],
      ['t3-botanique','Jardin botanique','Nature','🌿',[P('t2-pepiniere'),P('t2-verger-clos'),P('t2-fontaine'),R('Papyrus')]],
      ['t3-serre','Serre chauffée','Nature','🌱',[P('t2-potager-clos'),P('t2-four-briques'),P('t3-verre',2),R('Charbon')]],
      ['t3-laiterie','Laiterie industrielle','Production','🏭',[P('t2-elevage-bovin'),P('t2-halle'),R('Cuivre natif'),R('Charbon')]],
      ['t3-brasserie','Brasserie industrielle','Production','🍺',[P('t2-auberge'),P('t2-four-briques'),R('Cuivre natif'),R('Riz'),R('Charbon')]],
      ['t3-conserverie','Conserverie','Production','🥫',[P('t2-verger-clos'),P('t2-four-briques'),R('Cassitérite'),R('Charbon')]],
      ['t3-minoterie-industrielle','Minoterie industrielle','Production','🌾',[P('t2-minoterie'),P('t3-poutrelle'),P('t3-brique-industrielle'),R('Quinoa')]],
      ['t3-distillerie','Distillerie','Production','🍷',[P('t2-moulin-vent'),P('t2-four-briques'),R('Cuivre natif'),R('Vigne')]],
      ['t3-poste-transformation','Poste de transformation','Énergie','⚡',[P('t3-centrale-charbon'),R('Cuivre natif',2),R('Cassitérite'),P('t3-brique-industrielle')]],
      ['t3-transformateur','Transformateur urbain','Énergie','⚡',[P('t3-poste-transformation'),P('t3-cable'),P('t3-poutrelle')]],
      ['t3-tour-industrielle','Tour industrielle','Structure','🗼',[P('t2-tour-pierre'),P('t3-poutrelle',2),R('Magnétite',2),R('Cuivre natif')]],
      ['t3-abattoir','Abattoir municipal','Production','🏭',[P('t2-porcherie'),P('t3-poutrelle'),P('t3-brique-industrielle'),P('t1-canal')]],
      ['t3-halle-marchandises','Halle aux marchandises','Mobilité','📦',[P('t3-gare'),P('t3-entrepot-industriel'),P('t3-poutrelle')]]
    ],
    [
      ['t4-beton-arme','Béton armé','Structure','🏗️',[P('t3-beton'),P('t3-poutrelle',2),R('Granite'),R('Calcaire')]],
      ['t4-route-moderne','Route moderne','Voirie','🛣️',[P('t3-route-bitumee'),P('t3-beton'),R('Granite')]],
      ['t4-autoroute','Autoroute urbaine','Voirie','🛣️',[P('t4-route-moderne'),P('t3-boulevard'),P('t3-beton')]],
      ['t4-echangeur','Échangeur autoroutier','Voirie','🛣️',[P('t4-autoroute'),P('t3-pont-metallique'),P('t4-beton-arme')]],
      ['t4-ossature','Ossature acier','Structure','🏗️',[P('t3-poutrelle',3),P('t3-immeuble-poutrelles'),P('t3-rail')]],
      ['t4-facade','Façade vitrée','Structure','🪟',[P('t3-fenetre',2),P('t3-verre'),P('t3-poutrelle'),R('Quartz')]],
      ['t4-ascenseur','Ascenseur','Services','🛗',[P('t3-poutrelle'),P('t3-cable'),R('Cuivre natif'),P('t3-fenetre')]],
      ['t4-tour-bureaux','Tour de bureaux','Habitat','🏢',[P('t4-ossature'),P('t4-facade',2),P('t4-beton-arme'),R('Cuivre natif'),P('t4-ascenseur')]],
      ['t4-immeuble-moderne','Immeuble résidentiel moderne','Habitat','🏘️',[P('t3-immeuble-rapport'),P('t4-beton-arme'),P('t4-facade',2),R('Cuivre natif')]],
      ['t4-maison-contemporaine','Maison contemporaine','Habitat','🏡',[P('t2-maison-bourg'),P('t4-beton-arme'),P('t4-facade'),R('Teck')]],
      ['t4-lotissement','Lotissement pavillonnaire','Habitat','🏘️',[P('t4-maison-contemporaine',3),P('t4-route-moderne'),P('t3-reseau-eau')]],
      ['t4-centre-commercial','Centre commercial','Services','🏬',[P('t2-marche'),P('t3-immeuble-poutrelles'),P('t4-facade',2),P('t4-beton-arme')]],
      ['t4-supermarche','Supermarché','Services','🛒',[P('t3-conserverie'),P('t2-halle'),P('t4-facade'),P('t4-beton-arme'),P('t3-reseau-electricite')]],
      ['t4-usine-automatisee','Usine automatisée','Production','🏭',[P('t3-usine-textile'),P('t3-centrale-charbon'),P('t3-cable',2),R('Cuivre natif',2)]],
      ['t4-chaine-montage','Chaîne de montage','Production','⚙️',[P('t3-usine-siderurgique'),P('t3-poutrelle',2),P('t3-cable',2),R('Magnétite')]],
      ['t4-raffinerie','Raffinerie urbaine','Production','🏭',[P('t3-distillerie'),P('t3-usine-siderurgique'),R('Cuivre natif'),R('Soufre')]],
      ['t4-centrale-geothermique','Centrale géothermique','Énergie','⚡',[P('t3-centrale-charbon'),R('Basalte',2),R('Cuivre natif'),P('t4-beton-arme')]],
      ['t4-reseau-electrique-moderne','Réseau électrique moderne','Énergie','🔌',[P('t3-reseau-electricite'),P('t3-cable',3),P('t3-poste-transformation'),R('Cuivre natif')]],
      ['t4-sous-station','Sous-station électrique','Énergie','⚡',[P('t3-poste-transformation'),P('t4-beton-arme'),R('Cuivre natif'),R('Cassitérite')]],
      ['t4-cable-souterrain','Câble souterrain','Réseaux','🔌',[P('t3-cable'),P('t4-beton-arme'),R('Hévéa'),R('Cuivre natif')]],
      ['t4-chateau-eau-moderne','Château d’eau moderne','Eau','🗼',[P('t3-chateau-eau'),P('t4-beton-arme'),P('t3-poutrelle'),R('Cuivre natif')]],
      ['t4-traitement-eau','Usine de traitement de l’eau','Eau','💧',[P('t3-epuration'),P('t4-beton-arme'),R('Cuivre natif'),R('Calcaire')]],
      ['t4-assainissement','Réseau d’assainissement moderne','Réseaux','🕳️',[P('t3-egout'),P('t3-conduite',2),P('t4-beton-arme'),R('Cuivre natif')]],
      ['t4-pompage-moderne','Station de pompage moderne','Eau','⚙️',[P('t3-pompage'),P('t3-cable'),P('t3-conduite'),P('t4-beton-arme')]],
      ['t4-reservoir-enterre','Réservoir enterré','Eau','💧',[P('t2-reservoir'),P('t4-beton-arme'),P('t3-conduite'),R('Calcaire')]],
      ['t4-telephonie','Téléphonie fixe','Réseaux','☎️',[P('t3-telegraph'),P('t3-cable'),R('Cuivre natif'),R('Cassitérite')]],
      ['t4-central-tel','Central téléphonique','Réseaux','📞',[P('t3-poste'),P('t4-telephonie'),P('t3-cable',2),P('t3-verre')]],
      ['t4-reseau-tel','Réseau téléphonique','Réseaux','📡',[P('t4-central-tel'),P('t4-telephonie',2),P('t3-cable',2)]],
      ['t4-fibre','Liaison fibre optique','Réseaux','📡',[P('t4-reseau-tel'),R('Quartz',2),R('Hévéa'),P('t3-cable')]],
      ['t4-datacenter','Centre de données','Services','🖥️',[P('t4-central-tel'),P('t4-fibre',2),P('t4-beton-arme'),P('t4-reseau-electrique-moderne')]],
      ['t4-internet','Réseau internet urbain','Réseaux','🌐',[P('t4-datacenter'),P('t4-fibre',3),P('t4-reseau-tel')]],
      ['t4-hopital-moderne','Hôpital moderne','Services','🏥',[P('t3-hopital'),P('t4-beton-arme'),P('t4-facade',2),P('t4-reseau-electrique-moderne'),P('t4-traitement-eau')]],
      ['t4-ecole-moderne','École moderne','Services','🏫',[P('t3-ecole-primaire'),P('t4-beton-arme'),P('t4-facade',2),P('t4-internet')]],
      ['t4-universite','Université','Services','🎓',[P('t3-bibliotheque'),P('t4-ecole-moderne'),P('t4-beton-arme'),P('t4-facade',2)]],
      ['t4-stade','Stade municipal','Services','🏟️',[P('t3-theatre'),P('t4-beton-arme',2),P('t4-ossature'),P('t3-eclairage')]],
      ['t4-piscine','Piscine publique','Services','🏊',[P('t4-traitement-eau'),P('t4-beton-arme'),P('t2-fontaine'),P('t4-facade')]],
      ['t4-gare-moderne','Gare moderne','Mobilité','🚉',[P('t3-gare'),P('t4-beton-arme'),P('t4-facade',2),P('t4-reseau-electrique-moderne')]],
      ['t4-metro','Tunnel de métro','Mobilité','🚇',[P('t3-tunnel'),P('t4-beton-arme',2),P('t4-reseau-electrique-moderne')]],
      ['t4-rame-metro','Rame de métro','Mobilité','🚇',[P('t3-tramway'),P('t4-ossature'),P('t4-reseau-electrique-moderne'),R('Cuivre natif',2)]],
      ['t4-reseau-metro','Réseau de métro','Mobilité','🚇',[P('t4-metro'),P('t4-rame-metro',2),P('t4-gare-moderne',2)]],
      ['t4-pont-routier','Pont routier moderne','Voirie','🌉',[P('t3-viaduc'),P('t4-beton-arme',2),P('t4-route-moderne')]],
      ['t4-tour-habitation','Tour d’habitation','Habitat','🏢',[P('t4-immeuble-moderne'),P('t4-ossature'),P('t4-facade',3),P('t4-ascenseur')]],
      ['t4-parking','Parking étagé','Mobilité','🅿️',[P('t4-beton-arme',2),P('t4-ossature'),P('t4-route-moderne'),P('t4-ascenseur')]],
      ['t4-parc-moderne','Parc urbain moderne','Nature','🌳',[P('t3-parc-public'),P('t4-traitement-eau'),P('t3-eclairage'),P('t4-route-moderne')]],
      ['t4-jardin-toit','Jardin sur toit','Nature','🌱',[P('t4-immeuble-moderne'),P('t3-serre'),P('t4-traitement-eau'),R('Ortie')]],
      ['t4-foret-urbaine','Forêt urbaine','Nature','🌲',[P('t3-botanique'),P('t4-parc-moderne'),R('Hêtre',2),R('Pin sylvestre',2)]],
      ['t4-epuration-moderne','Station d’épuration moderne','Eau','♻️',[P('t4-traitement-eau'),P('t4-assainissement'),P('t4-beton-arme'),P('t4-reseau-electrique-moderne')]],
      ['t4-centre-tri','Centre de tri','Nature','♻️',[P('t3-conserverie'),P('t4-chaine-montage'),P('t4-beton-arme'),P('t3-cable')]],
      ['t4-valorisation','Centre de valorisation','Nature','♻️',[P('t4-centre-tri'),P('t4-usine-automatisee'),P('t4-reseau-electrique-moderne')]],
      ['t4-caserne-moderne','Caserne moderne','Services','🚒',[P('t3-caserne'),P('t4-beton-arme'),P('t4-facade'),P('t4-reseau-tel')]],
      ['t4-commissariat-moderne','Commissariat moderne','Services','🚓',[P('t3-commissariat'),P('t4-beton-arme'),P('t4-facade'),P('t4-internet')]],
      ['t4-hotel-ville-moderne','Hôtel de ville moderne','Services','🏛️',[P('t3-hotel-ville'),P('t4-beton-arme'),P('t4-facade',2),P('t4-internet')]],
      ['t4-musee-moderne','Musée moderne','Services','🖼️',[P('t3-musee'),P('t4-facade',2),P('t4-beton-arme'),P('t4-internet')]],
      ['t4-bibliotheque-moderne','Bibliothèque moderne','Services','📚',[P('t3-bibliotheque'),P('t4-facade',2),P('t4-internet'),P('t4-beton-arme')]],
      ['t4-port-moderne','Port moderne','Mobilité','⚓',[P('t3-quai'),P('t4-beton-arme',2),P('t4-ossature'),P('t4-reseau-electrique-moderne')]],
      ['t4-tour-controle','Tour de contrôle','Services','🗼',[P('t4-tour-bureaux'),P('t4-facade',2),P('t4-internet'),P('t4-reseau-electrique-moderne')]],
      ['t4-aeroport','Aéroport régional','Mobilité','✈️',[P('t4-autoroute'),P('t4-gare-moderne'),P('t4-beton-arme',2),P('t4-tour-controle')]],
      ['t4-logistique','Plateforme logistique','Mobilité','📦',[P('t3-entrepot-industriel'),P('t4-chaine-montage'),P('t4-autoroute'),P('t4-internet')]],
      ['t4-campus-numerique','Campus numérique','Services','💻',[P('t4-universite'),P('t4-datacenter'),P('t4-internet'),P('t4-facade')]],
      ['t4-poste-commande','Poste de commande urbain','Services','🖥️',[P('t4-datacenter'),P('t4-internet'),P('t4-hotel-ville-moderne'),P('t4-reseau-electrique-moderne')]]
    ],
    [
      ['t5-beton-carbone','Béton bas carbone','Structure','🧱',[P('t4-beton-arme'),R('Graphite'),R('Calcaire'),P('t3-cimenterie')]],
      ['t5-materiau-intelligent','Matériau autoréparant','Structure','🧬',[P('t5-beton-carbone'),R('Quartz'),R('Hévéa'),R('Platine')]],
      ['t5-route-intelligente','Route intelligente','Voirie','🛣️',[P('t4-route-moderne'),P('t4-fibre'),P('t4-reseau-electrique-moderne'),R('Graphite')]],
      ['t5-autoroute-intelligente','Autoroute intelligente','Voirie','🛣️',[P('t4-autoroute'),P('t5-route-intelligente'),P('t4-echangeur')]],
      ['t5-poutrelle-futur','Poutrelle à mémoire de forme','Structure','🏗️',[P('t4-ossature'),R('Molybdénite'),R('Chromite'),R('Platine')]],
      ['t5-facade-active','Façade active','Structure','🪟',[P('t4-facade'),R('Quartz',2),R('Cuivre natif'),P('t4-fibre')]],
      ['t5-arcologie','Arcologie','Habitat','🌆',[P('t4-tour-bureaux'),P('t5-poutrelle-futur',3),P('t5-facade-active',3),P('t5-beton-carbone',2)]],
      ['t5-habitat-modulaire','Habitat modulaire','Habitat','🏘️',[P('t4-lotissement'),P('t5-materiau-intelligent',2),P('t5-facade-active'),P('t4-internet')]],
      ['t5-dome-habitat','Dôme climatique','Habitat','🏕️',[P('t5-materiau-intelligent',2),P('t5-facade-active',2),P('t4-beton-arme')]],
      ['t5-ferme-verticale','Ferme verticale','Production','🌱',[P('t3-serre'),P('t4-ossature'),P('t4-traitement-eau'),P('t4-reseau-electrique-moderne')]],
      ['t5-ferme-urbaine','Réseau de fermes urbaines','Production','🌾',[P('t5-ferme-verticale',3),P('t5-habitat-modulaire'),P('t4-internet')]],
      ['t5-serre-automatique','Serre automatique','Production','🌿',[P('t5-ferme-verticale'),P('t4-usine-automatisee'),P('t4-internet'),R('Quartz')]],
      ['t5-centrale-solaire','Centrale solaire','Énergie','☀️',[P('t4-centrale-geothermique'),R('Quartz',3),R('Cuivre natif',2),P('t4-facade')]],
      ['t5-centrale-fusion','Centrale à fusion','Énergie','⚡',[P('t4-centrale-geothermique'),R('Platine',2),R('Chromite'),P('t4-beton-arme',2)]],
      ['t5-reseau-energie-intelligent','Réseau énergétique intelligent','Énergie','🔌',[P('t5-centrale-solaire'),P('t5-centrale-fusion'),P('t4-reseau-electrique-moderne'),P('t4-fibre')]],
      ['t5-stockage-energie','Stockage énergétique','Énergie','🔋',[P('t5-reseau-energie-intelligent'),R('Graphite',2),R('Bauxite'),R('Platine'),R('Cuivre natif')]],
      ['t5-eolienne-urbaine','Éolienne urbaine','Énergie','🌬️',[P('t2-moulin-vent'),P('t5-poutrelle-futur'),P('t5-stockage-energie'),R('Cuivre natif')]],
      ['t5-usine-zero-dechet','Usine à zéro déchet','Production','🏭',[P('t4-usine-automatisee'),P('t4-valorisation'),P('t5-reseau-energie-intelligent'),P('t4-internet')]],
      ['t5-imprimante-3d','Imprimante 3D urbaine','Production','🖨️',[P('t4-chaine-montage'),R('Quartz'),R('Platine'),P('t4-internet')]],
      ['t5-materiau-imprime','Matériau imprimé 3D','Structure','🧱',[P('t5-imprimante-3d'),P('t5-beton-carbone'),R('Graphite')]],
      ['t5-usine-alimentaire','Usine alimentaire urbaine','Production','🍽️',[P('t5-ferme-verticale'),P('t4-supermarche'),P('t5-imprimante-3d'),P('t5-reseau-energie-intelligent')]],
      ['t5-eau-atmospherique','Récupération atmosphérique de l’eau','Eau','💧',[P('t4-traitement-eau'),P('t5-reseau-energie-intelligent'),R('Quartz'),R('Cuivre natif')]],
      ['t5-reseau-eau-boucle','Réseau d’eau en boucle','Eau','💧',[P('t5-eau-atmospherique'),P('t4-assainissement'),P('t4-reservoir-enterre'),P('t4-fibre')]],
      ['t5-epuration-biologique','Station d’épuration biologique','Eau','♻️',[P('t4-epuration-moderne'),P('t5-ferme-verticale'),P('t5-reseau-eau-boucle')]],
      ['t5-tri-automatique','Tri automatisé des déchets','Nature','♻️',[P('t4-centre-tri'),P('t4-internet'),P('t5-imprimante-3d'),P('t5-reseau-energie-intelligent')]],
      ['t5-economie-circulaire','Centre d’économie circulaire','Nature','♻️',[P('t5-tri-automatique'),P('t5-usine-zero-dechet'),P('t5-materiau-imprime')]],
      ['t5-liaison-quantique','Liaison quantique','Réseaux','📡',[P('t4-fibre'),R('Platine'),R('Quartz',2),P('t4-datacenter')]],
      ['t5-ia-urbaine','Intelligence artificielle urbaine','Réseaux','🧠',[P('t4-datacenter'),P('t4-internet'),P('t5-liaison-quantique'),R('Platine')]],
      ['t5-jumeau-numerique','Jumeau numérique de la ville','Réseaux','🗺️',[P('t5-ia-urbaine'),P('t4-internet'),P('t4-poste-commande'),R('Quartz')]],
      ['t5-capteurs-urbains','Réseau de capteurs urbains','Réseaux','📡',[P('t5-ia-urbaine'),P('t4-fibre',2),R('Cuivre natif'),R('Graphite')]],
      ['t5-metro-maglev','Métro maglev','Mobilité','🚇',[P('t4-reseau-metro'),P('t5-poutrelle-futur',2),R('Platine'),P('t5-reseau-energie-intelligent')]],
      ['t5-train-automatique','Train automatique','Mobilité','🚆',[P('t4-rame-metro'),P('t5-ia-urbaine'),P('t5-reseau-energie-intelligent'),P('t5-liaison-quantique')]],
      ['t5-gare-futur','Gare intermodale','Mobilité','🚉',[P('t4-gare-moderne'),P('t5-train-automatique'),P('t5-metro-maglev'),P('t5-jumeau-numerique')]],
      ['t5-navette-autonome','Navette autonome','Mobilité','🚕',[P('t4-rame-metro'),P('t5-ia-urbaine'),P('t5-stockage-energie'),P('t5-capteurs-urbains')]],
      ['t5-voie-autonome','Voie réservée aux navettes','Voirie','🛣️',[P('t5-navette-autonome',2),P('t5-route-intelligente'),P('t5-capteurs-urbains')]],
      ['t5-port-spatial','Port spatial','Mobilité','🚀',[P('t4-aeroport'),P('t5-poutrelle-futur',3),P('t5-reseau-energie-intelligent'),R('Platine',2)]],
      ['t5-terminal-orbital','Terminal orbital','Mobilité','🛸',[P('t5-port-spatial'),P('t5-arcologie'),P('t5-liaison-quantique'),R('Platine',2)]],
      ['t5-hopital-futur','Hôpital intelligent','Services','🏥',[P('t4-hopital-moderne'),P('t5-ia-urbaine'),P('t5-reseau-eau-boucle'),P('t5-reseau-energie-intelligent')]],
      ['t5-ecole-futur','École immersive','Services','🏫',[P('t4-ecole-moderne'),P('t5-ia-urbaine'),P('t5-facade-active'),P('t5-reseau-energie-intelligent')]],
      ['t5-campus-recherche','Campus de recherche','Services','🎓',[P('t4-campus-numerique'),P('t5-ecole-futur'),P('t5-liaison-quantique'),P('t5-jumeau-numerique')]],
      ['t5-secours-autonome','Centre de secours autonome','Services','🚒',[P('t4-caserne-moderne'),P('t5-navette-autonome',2),P('t5-ia-urbaine'),P('t5-reseau-eau-boucle')]],
      ['t5-securite-predictive','Sécurité urbaine prédictive','Services','🛡️',[P('t4-commissariat-moderne'),P('t5-capteurs-urbains'),P('t5-ia-urbaine'),P('t5-jumeau-numerique')]],
      ['t5-mairie-numerique','Mairie numérique','Services','🏛️',[P('t4-hotel-ville-moderne'),P('t5-jumeau-numerique'),P('t5-ia-urbaine'),P('t5-facade-active')]],
      ['t5-parc-climatique','Parc climatique','Nature','🌳',[P('t4-parc-moderne'),P('t5-reseau-eau-boucle'),P('t5-capteurs-urbains'),P('t5-dome-habitat')]],
      ['t5-foret-verticale','Forêt verticale','Nature','🌲',[P('t5-arcologie'),P('t5-ferme-verticale'),R('Hêtre',2),R('Pin sylvestre',2),P('t5-reseau-eau-boucle')]],
      ['t5-biodome','Jardin sous biodôme','Nature','🌿',[P('t4-jardin-toit'),P('t5-dome-habitat'),P('t5-reseau-eau-boucle'),P('t5-reseau-energie-intelligent')]],
      ['t5-corridor-ecologique','Corridor écologique','Nature','🌿',[P('t5-parc-climatique'),P('t4-foret-urbaine'),P('t5-reseau-eau-boucle'),R('Ortie',2)]],
      ['t5-lagune-urbaine','Lagune urbaine','Nature','🏖️',[P('t5-reseau-eau-boucle'),P('t5-parc-climatique'),R('Basalte',2),R('Papyrus',2)]],
      ['t5-centre-sport','Centre sportif intelligent','Services','🏟️',[P('t4-stade'),P('t5-ia-urbaine'),P('t5-reseau-energie-intelligent'),P('t5-facade-active')]],
      ['t5-piscine-futur','Piscine à eau recyclée','Services','🏊',[P('t4-piscine'),P('t5-reseau-eau-boucle'),P('t5-reseau-energie-intelligent'),P('t5-facade-active')]],
      ['t5-marche-futur','Marché alimentaire local','Services','🏪',[P('t4-supermarche'),P('t5-usine-alimentaire'),P('t5-ferme-urbaine'),P('t5-ia-urbaine')]],
      ['t5-logistique-autonome','Logistique autonome','Mobilité','📦',[P('t4-logistique'),P('t5-navette-autonome',2),P('t5-ia-urbaine'),P('t5-imprimante-3d')]],
      ['t5-entrepot-vertical','Entrepôt vertical','Structure','🏗️',[P('t4-logistique'),P('t5-poutrelle-futur',2),P('t5-imprimante-3d'),P('t5-stockage-energie')]],
      ['t5-tour-energie','Tour à énergie positive','Énergie','🌆',[P('t5-arcologie'),P('t5-centrale-solaire'),P('t5-eolienne-urbaine'),P('t5-stockage-energie')]],
      ['t5-quartier-autonome','Quartier autonome','Habitat','🏘️',[P('t5-habitat-modulaire',2),P('t5-ferme-urbaine'),P('t5-reseau-eau-boucle'),P('t5-reseau-energie-intelligent')]],
      ['t5-district-circulaire','District circulaire','Habitat','♻️',[P('t5-quartier-autonome'),P('t5-economie-circulaire'),P('t5-tri-automatique'),P('t5-jumeau-numerique')]],
      ['t5-centre-commande-ville','Centre de commande de la ville','Services','🖥️',[P('t4-poste-commande'),P('t5-jumeau-numerique'),P('t5-ia-urbaine'),P('t5-reseau-energie-intelligent')]],
      ['t5-bouclier-climatique','Bouclier climatique','Structure','🛡️',[P('t5-dome-habitat',2),P('t5-materiau-intelligent',2),P('t5-reseau-energie-intelligent'),R('Platine')]],
      ['t5-cite-jardin','Cité-jardin du futur','Habitat','🌆',[P('t5-quartier-autonome'),P('t5-foret-verticale'),P('t5-parc-climatique'),P('t5-marche-futur')]],
      ['t5-ville-futur','Ville du futur','Habitat','🌆',[P('t5-cite-jardin'),P('t5-district-circulaire'),P('t5-centre-commande-ville'),P('t5-bouclier-climatique'),P('t5-gare-futur')]]
    ]
  ];
  const defaultEnergy = [0, 0, 50, 140, 360];
  const basePrice = [35, 110, 320, 900, 2400];
  const recipes = [];
  definitions.forEach((items, index) => {
    const tier = index + 1;
    for (const [key, name, category, emoji, ingredients] of items) {
      recipes.push({
        id: `city-${key}`,
        name,
        tier,
        category,
        emoji,
        energy: defaultEnergy[index],
        price: basePrice[index] + ingredients.reduce((sum, ingredient) => sum + ingredient.qty * 5, 0),
        ingredients,
        raw: ingredients.filter(ingredient => ingredient.type === 'raw').map(ingredient => ingredient.name).join(' ')
      });
    }
  });
  return recipes.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name, 'fr'));
}
function industryValidate(recipes) {
  const errors = [];
  const ids = new Set(), names = new Set(), byId = new Map();
  const tierCounts = [0, 0, 0, 0, 0, 0];
  if (recipes.length !== 300) errors.push(`Nombre de recettes : ${recipes.length} au lieu de 300`);
  for (const recipe of recipes) {
    if (ids.has(recipe.id)) errors.push(`Identifiant dupliqué : ${recipe.id}`);
    if (names.has(recipe.name)) errors.push(`Nom dupliqué : ${recipe.name}`);
    ids.add(recipe.id); names.add(recipe.name); byId.set(recipe.id, recipe);
    if (!Number.isInteger(recipe.tier) || recipe.tier < 1 || recipe.tier > 5) errors.push(`Niveau invalide : ${recipe.id}`);
    else tierCounts[recipe.tier]++;
    if (recipe.tier <= 2 ? recipe.energy !== 0 : !(recipe.energy > 0)) errors.push(`Énergie invalide : ${recipe.id}`);
    if (!recipe.category || !recipe.emoji || !Array.isArray(recipe.ingredients) || !recipe.ingredients.length) errors.push(`Recette incomplète : ${recipe.id}`);
  }
  for (let tier = 1; tier <= 5; tier++) {
    if (tierCounts[tier] !== 60) errors.push(`Niveau ${tier} : ${tierCounts[tier]} recettes au lieu de 60`);
  }
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients || []) {
      if (!(ingredient.qty > 0)) errors.push(`Quantité invalide : ${recipe.id}`);
      if (ingredient.type === 'product') {
        const parent = byId.get(ingredient.id);
        if (!parent) errors.push(`Ingrédient absent : ${recipe.id} -> ${ingredient.id}`);
        else if (parent.tier > recipe.tier) errors.push(`Dépendance vers un niveau supérieur : ${recipe.id} -> ${ingredient.id}`);
      } else if (ingredient.type === 'raw') {
        if (!MINE.some(m => m.n === ingredient.name)) errors.push(`Ressource absente : ${ingredient.name}`);
      } else errors.push(`Type d’ingrédient invalide : ${recipe.id}`);
    }
  }
  const visited = new Set(), visiting = new Set();
  function visit(id) {
    if (visited.has(id)) return;
    if (visiting.has(id)) { errors.push(`Cycle de fabrication : ${id}`); return; }
    visiting.add(id);
    const recipe = byId.get(id);
    for (const ingredient of recipe ? recipe.ingredients : []) {
      if (ingredient.type === 'product' && byId.has(ingredient.id)) visit(ingredient.id);
    }
    visiting.delete(id); visited.add(id);
  }
  for (const id of byId.keys()) visit(id);
  function hasLowerAncestor(id, tier, seen = new Set()) {
    if (seen.has(id)) return false;
    seen.add(id);
    const recipe = byId.get(id);
    for (const ingredient of recipe ? recipe.ingredients : []) {
      if (ingredient.type !== 'product') continue;
      const parent = byId.get(ingredient.id);
      if (!parent) continue;
      if (parent.tier < tier || hasLowerAncestor(parent.id, tier, seen)) return true;
    }
    return false;
  }
  for (const recipe of recipes) {
    if (recipe.tier > 1 && !hasLowerAncestor(recipe.id, recipe.tier)) errors.push(`Aucun héritage du niveau inférieur : ${recipe.id}`);
  }
  return { ok: errors.length === 0, count: recipes.length, tierCounts, errors };
}
const INDUSTRY_RECIPES = industryBuildRecipes();
const INDUSTRY_BY_ID = new Map(INDUSTRY_RECIPES.map(r => [r.id, r]));
const INDUSTRY_VALIDATION = industryValidate(INDUSTRY_RECIPES);
if (!INDUSTRY_VALIDATION.ok) console.warn('Industrie', INDUSTRY_VALIDATION.errors);
function industryAddEnergy(state, count, from, to) {
  if (!count || to <= from) return 0;
  let cursor = Math.max(from, to - INDUSTRY_ENERGY_TTL);
  let produced = 0;
  while (cursor < to) {
    const next = Math.min(cursor + INDUSTRY_HOUR, to);
    const hours = (next - cursor) / INDUSTRY_HOUR;
    const amount = count * INDUSTRY_ENERGY_KW * hours;
    if (amount > 0) {
      state.energy.push({ id: uid(), amount, created: next, expires: next + INDUSTRY_ENERGY_TTL });
      produced += amount;
    }
    cursor = next;
  }
  return produced;
}
function industryAccrue(state, game, from, to) {
  const elapsed = Math.max(0, to - from);
  const result = { cash: 0, raw: 0, energy: 0 };
  if (!elapsed) return result;
  const counts = { min: 0, plant: 0, energy: 0 };
  for (const exploit of state.exploits) {
    if (counts[exploit.type] !== undefined) counts[exploit.type]++;
  }
  const exploitCount = counts.min + counts.plant + counts.energy;
  if (exploitCount) {
    result.cash = exploitCount * INDUSTRY_DAILY_CASH * elapsed / INDUSTRY_DAY;
    game.cash = +((+game.cash || 0) + result.cash).toFixed(2);
  }
  game.inv = game.inv || {};
  game.first = game.first || {};
  for (const kind of ['min', 'plant']) {
    if (!counts[kind]) continue;
    const discovered = industryGroups()[kind].filter(m => game.first[m.n]);
    const total = counts[kind] * INDUSTRY_WORKER_COUNT * INDUSTRY_WORKER_UNITS_PER_DAY * elapsed / INDUSTRY_DAY;
    if (!discovered.length || total <= 0) continue;
    const share = total / discovered.length;
    for (const m of discovered) game.inv[m.n] = (+game.inv[m.n] || 0) + share;
    result.raw += total;
  }
  if (counts.energy) result.energy = industryAddEnergy(state, counts.energy, from, to);
  state.energy = state.energy.filter(batch => batch && batch.expires > to && +batch.amount > 0.000001);
  state.lastTick = to;
  return result;
}
function industryTick() {
  if (industryTickRunning) return;
  industryTickRunning = true;
  try {
    const state = industryLoad();
    const now = Date.now();
    if (!state.exploits.length && !state.energy.length) {
      state.lastTick = now;
      industrySave(state);
      return;
    }
    const game = mload();
    industryAccrue(state, game, Math.min(state.lastTick, now), now);
    industrySave(state);
    msave(game);
  } catch (error) {
    console.warn('industrie', error);
  } finally {
    industryTickRunning = false;
  }
}
function industryEnergy(state) {
  const batches = state.energy.filter(b => b && b.expires > Date.now() && +b.amount > 0);
  return {
    total: batches.reduce((sum, b) => sum + +b.amount, 0),
    nextExpiry: batches.length ? Math.min(...batches.map(b => +b.expires)) : 0,
    batches: batches.length
  };
}
function industryConsumeEnergy(state, amount) {
  const batches = state.energy.filter(b => b && b.expires > Date.now() && +b.amount > 0).sort((a, b) => a.expires - b.expires);
  const available = batches.reduce((sum, batch) => sum + +batch.amount, 0);
  if (available + 0.000001 < amount) {
    state.energy = batches;
    return false;
  }
  let remaining = amount;
  for (const batch of batches) {
    const used = Math.min(+batch.amount, remaining);
    batch.amount = +batch.amount - used;
    remaining -= used;
    if (remaining <= 0.000001) break;
  }
  state.energy = batches.filter(b => +b.amount > 0.000001);
  return remaining <= 0.000001;
}
function industryCanCraft(recipe, state, game) {
  const missing = [];
  const energy = industryEnergy(state);
  if (energy.total + 0.000001 < recipe.energy) missing.push(`${Math.ceil(recipe.energy - energy.total)} kWh`);
  for (const ingredient of recipe.ingredients) {
    if (ingredient.type === 'raw') {
      const available = game.first && game.first[ingredient.name] ? (+game.inv[ingredient.name] || 0) : 0;
      if (available + 0.000001 < ingredient.qty) missing.push(ingredient.name);
    } else {
      const available = +state.products[ingredient.id] || 0;
      if (available + 0.000001 < ingredient.qty) {
        const parent = INDUSTRY_BY_ID.get(ingredient.id);
        missing.push(parent ? parent.name : ingredient.id);
      }
    }
  }
  return { ok: missing.length === 0, missing };
}
function industryFmtQty(value) {
  return (+value || 0).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}
function industryType(type) {
  return {
    min: { label: 'Exploitation minière', emoji: '⛏️', detail: '50 unités de minéraux/jour + 1 000 €/jour' },
    plant: { label: 'Exploitation forestière', emoji: '🌲', detail: '50 unités de végétaux/jour + 1 000 €/jour' },
    energy: { label: 'Exploitation énergétique', emoji: '⚡', detail: '500 kW + 1 000 €/jour' }
  }[type];
}
async function buildIndustry(type) {
  industryTick();
  const game = mload();
  const info = industryType(type);
  if (!info) return;
  if ((+game.cash || 0) < INDUSTRY_COST) return toast(`Il faut ${fmtEur(INDUSTRY_COST)} pour construire`);
  if (!confirm(`Construire une ${info.label.toLowerCase()} pour ${fmtEur(INDUSTRY_COST)} ?`)) return;
  const state = industryLoad();
  game.cash = +((+game.cash || 0) - INDUSTRY_COST).toFixed(2);
  state.exploits.push({ id: uid(), type, created: Date.now() });
  state.lastTick = Date.now();
  industrySave(state); msave(game);
  toast(`${info.emoji} ${info.label} construite`);
  await vIndustry();
}
async function craftIndustry(id) {
  industryTick();
  const recipe = INDUSTRY_BY_ID.get(id);
  if (!recipe) return;
  const state = industryLoad(), game = mload();
  const check = industryCanCraft(recipe, state, game);
  if (!check.ok) return toast('Manque : ' + check.missing.slice(0, 3).join(', '));
  if (!industryConsumeEnergy(state, recipe.energy)) return toast('Cette énergie vient d’expirer. Réessaie.');
  for (const ingredient of recipe.ingredients) {
    if (ingredient.type === 'raw') game.inv[ingredient.name] = (+game.inv[ingredient.name] || 0) - ingredient.qty;
    else state.products[ingredient.id] = (+state.products[ingredient.id] || 0) - ingredient.qty;
  }
  state.products[id] = (+state.products[id] || 0) + 1;
  industrySave(state); msave(game);
  toast(`${recipe.emoji} ${recipe.name} fabriqué`);
  await vIndustry();
}
async function sellIndustryProduct(id, all) {
  industryTick();
  const recipe = INDUSTRY_BY_ID.get(id);
  const state = industryLoad();
  const available = recipe ? (+state.products[id] || 0) : 0;
  if (!recipe || available <= 0) return;
  const qty = all ? available : 1;
  const gain = recipe.price * qty;
  const game = mload();
  game.cash = +((+game.cash || 0) + gain).toFixed(2);
  state.products[id] = available - qty;
  industrySave(state); msave(game);
  toast(`vente : +${fmtEur(gain)}`);
  await vIndustry();
}
async function vIndustry() {
  industryTick();
  const state = industryLoad(), game = mload();
  const energy = industryEnergy(state);
  const energyCount = state.exploits.filter(e => e.type === 'energy').length;
  const power = energyCount * INDUSTRY_ENERGY_KW;
  const counts = { min: 0, plant: 0, energy: 0 };
  state.exploits.forEach(e => { if (counts[e.type] !== undefined) counts[e.type]++; });
  const filtered = INDUSTRY_RECIPES.filter(recipe => {
    if (industryTier && recipe.tier !== industryTier) return false;
    if (!industryQuery) return true;
    const haystack = (recipe.name + ' ' + recipe.category + ' ' + recipe.raw + ' ' + INDUSTRY_TIER_INFO[recipe.tier].label).toLowerCase();
    return haystack.includes(industryQuery.toLowerCase());
  });
  const visible = filtered.slice(0, industryLimit);
  const owned = INDUSTRY_RECIPES.filter(recipe => (+state.products[recipe.id] || 0) > 0);
  const legacyCount = Object.keys(state.products).filter(key => key.startsWith('ind-') && (+state.products[key] || 0) > 0).length;
  const recipeCard = recipe => {
    const check = industryCanCraft(recipe, state, game);
    const ingredients = recipe.ingredients.map(ingredient => {
      if (ingredient.type === 'raw') {
        const stock = game.first && game.first[ingredient.name] ? (+game.inv[ingredient.name] || 0) : 0;
        return `${ingredient.qty} × ${esc(ingredient.name)} <small>(stock ${industryFmtQty(stock)})</small>`;
      }
      const parent = INDUSTRY_BY_ID.get(ingredient.id);
      const stock = +state.products[ingredient.id] || 0;
      return `${ingredient.qty} × ${esc(parent ? parent.name : ingredient.id)} <small>(stock ${industryFmtQty(stock)})</small>`;
    }).join('<br>');
    return `<div class="wtxt" style="margin-bottom:10px"><b>${recipe.emoji} ${esc(recipe.name)}</b> <span class="hint">· ${INDUSTRY_TIER_INFO[recipe.tier].label}</span><br><small>${esc(recipe.category)} · ${recipe.energy ? recipe.energy + ' kWh' : 'Sans énergie'} · vente ${fmtEur(recipe.price)}</small><div style="margin:7px 0">${ingredients}</div><small>En stock : <b>${industryFmtQty(state.products[recipe.id])}</b></small><button class="btn sec block" data-craft="${recipe.id}" style="margin-top:8px" ${check.ok ? '' : 'disabled'}>${check.ok ? 'Fabriquer' : 'Manque : ' + esc(check.missing.slice(0, 2).join(', '))}</button></div>`;
  };
  app.innerHTML = header('🏭 Industrie', '#/') + `<main>
    <div class="wtxt"><b>${fmtEur(game.cash)}</b> disponible<br><small>${state.exploits.length} exploitation(s) · ${industryFmtQty(energy.total)} kWh stockés · ${power} kW installés</small></div>
    <h2>Construire</h2><p class="hint">Chaque exploitation coûte ${fmtEur(INDUSTRY_COST)} et rapporte ${fmtEur(INDUSTRY_DAILY_CASH)} par jour. La production continue quand l’app est fermée.</p><p class="hint">Les exploitations minière et forestière produisent 50 unités par jour, réparties entre les ressources déjà découvertes. L’énergie produit 500 kWh par heure et par exploitation ; chaque lot expire après 72 h, avec un maximum de 36 000 kWh stockés par exploitation.</p>
    <div class="row">${['min', 'plant', 'energy'].map(type => { const info = industryType(type); return `<button class="btn sec" data-build="${type}" style="flex:1;min-width:150px;flex-direction:column"><span>${info.emoji} ${esc(info.label)}</span><small>${fmtEur(INDUSTRY_COST)} · ${esc(info.detail)}</small></button>`; }).join('')}</div>
    <div class="wtxt" style="margin-top:12px">${['min', 'plant', 'energy'].map(type => counts[type] ? `<div>${industryType(type).emoji} <b>${counts[type]}</b> × ${esc(industryType(type).label)}<br><small>${esc(industryType(type).detail)}</small></div>` : '').join('') || '<small>Aucune exploitation pour le moment.</small>'}</div>
    ${power || energy.total ? `<div class="wtxt"><b>⚡ ${industryFmtQty(energy.total)} kWh disponibles</b><br><small>${power} kW · ${energy.batches} lot(s) · expiration après 72 h${energy.nextExpiry ? ' · prochaine le ' + new Date(energy.nextExpiry).toLocaleString('fr-FR') : ''}</small></div>` : ''}
    <div class="row" style="margin:12px 0"><a class="btn sec" style="flex:1" href="#/mine/box">📦 Stock</a><a class="btn sec" style="flex:1" href="#/mine/market">💰 Marché</a><a class="btn sec" style="flex:1" href="#/mine/refinery">⚗️ Raffinerie</a></div>
    <h2>Fabrication · 300 éléments de ville</h2><p class="hint">5 époques, de la hutte rustique à la ville du futur. Les niveaux 1 et 2 fonctionnent sans énergie ; les suivants utilisent les produits des époques précédentes.${INDUSTRY_VALIDATION.ok ? ' Recettes validées.' : ' Erreur de validation des recettes.'}</p>
    <input id="ind-search" type="search" placeholder="Chercher un bâtiment, une route, une ressource…" value="${esc(industryQuery)}" style="width:100%;padding:12px;border-radius:12px;border:1px solid #cdbb98;font-size:16px;margin-bottom:9px">
    <select id="ind-tier" style="width:100%;padding:12px;border-radius:12px;border:1px solid #cdbb98;font-size:16px;background:#fff;margin-bottom:12px"><option value="0">Toutes les époques</option>${[1, 2, 3, 4, 5].map(t => `<option value="${t}" ${industryTier === t ? 'selected' : ''}>${t}. ${INDUSTRY_TIER_INFO[t].emoji} ${INDUSTRY_TIER_INFO[t].label}</option>`).join('')}</select>
    <p class="hint">${filtered.length} recette(s) affichée(s)</p>
    ${visible.map(recipeCard).join('')}
    ${filtered.length > industryLimit ? `<button class="btn sec block" id="ind-more" style="margin-bottom:14px">Afficher plus (${Math.min(60, filtered.length - industryLimit)})</button>` : ''}
    ${legacyCount ? `<p class="hint">${legacyCount} ancien(s) objet(s) ind-* conservé(s) dans la sauvegarde. Leurs recettes ont été remplacées par les éléments de ville.</p>` : ''}
    <h2>Éléments manufacturés en stock</h2>
    ${owned.length ? owned.map(recipe => `<div class="wtxt"><b>${recipe.emoji} ${esc(recipe.name)}</b><br><small>${industryFmtQty(state.products[recipe.id])} en stock · ${fmtEur(recipe.price)} pièce</small><div class="row" style="margin-top:8px"><button class="btn sec" style="flex:1" data-sell="${recipe.id}">Vendre 1</button><button class="btn" style="flex:1" data-sell-all="${recipe.id}">Tout vendre</button></div></div>`).join('') : '<p class="hint">Aucun élément manufacturé en stock.</p>'}
  </main>`;
  app.querySelectorAll('[data-build]').forEach(button => button.onclick = () => buildIndustry(button.dataset.build));
  app.querySelectorAll('[data-craft]').forEach(button => button.onclick = () => craftIndustry(button.dataset.craft));
  app.querySelectorAll('[data-sell]').forEach(button => button.onclick = () => sellIndustryProduct(button.dataset.sell, false));
  app.querySelectorAll('[data-sell-all]').forEach(button => button.onclick = () => sellIndustryProduct(button.dataset.sellAll, true));
  const search = $('#ind-search');
  if (search) search.oninput = () => {
    industryQuery = search.value;
    industryLimit = 60;
    vIndustry().then(() => {
      const next = $('#ind-search');
      if (next) { next.focus(); next.setSelectionRange(next.value.length, next.value.length); }
    });
  };
  const tier = $('#ind-tier');
  if (tier) tier.onchange = () => { industryTier = +tier.value || 0; industryLimit = 60; vIndustry(); };
  const more = $('#ind-more');
  if (more) more.onclick = () => { industryLimit += 60; vIndustry(); };
}
function industryAddHomeTile() {
  if (location.hash && location.hash !== '#/' || $('#industry-tile')) return;
  const html = `<a id="industry-tile" class="tile" href="#/mine/industry" style="background:linear-gradient(145deg,#52677a,#263746)"><span class="te">🏭</span><b>Industrie</b><small>Exploitations et éléments de ville</small></a>`;
  const tiles = document.querySelector('.tiles');
  if (tiles) tiles.insertAdjacentHTML('beforeend', html);
  else {
    const main = $('main');
    if (main) main.insertAdjacentHTML('afterbegin', `<a id="industry-tile" class="btn block" href="#/mine/industry" style="margin-bottom:12px">🏭 Industrie · exploitations et éléments de ville</a>`);
  }
}
if (typeof MutationObserver !== 'undefined') {
  const industryRoot = $('#app');
  if (industryRoot) {
    const industryObserver = new MutationObserver(industryAddHomeTile);
    industryObserver.observe(industryRoot, { childList: true, subtree: true });
  }
}
window.addEventListener('hashchange', () => setTimeout(industryAddHomeTile, 0));
document.addEventListener('visibilitychange', () => industryTick());
window.addEventListener('pagehide', () => industryTick());
setInterval(industryTick, 60000);
window.INDUSTRY_READY = true;
industryTick();
