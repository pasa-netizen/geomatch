/* =============================================================================
   GeoMatch – app.js
   -----------------------------------------------------------------------------
   Offline didaktická hra na párování trojic (Název – Obrázek – Vlastnost)
   pro procvičování rovinné a prostorové geometrie (2. stupeň ZŠ).

   Architektura: Model – View – Controller (MVC)
     • Shape       (Model)       – jeden geometrický útvar z databáze
     • Card        (View/Model)  – jedna karta na ploše a její vizuální stavy
     • GameEngine  (Controller)  – herní logika, vyhodnocení, skóre, časomíra
     • UIManager   (View)        – lišta, statistiky, mřížka, modální okna,
                                   celá obrazovka, přetahování karet

   O názvech:
     • Vlastní názvy (proměnné, funkce, pomocné metody) jsou česky bez diakritiky.
     • Anglicky zůstávají jen klíčová slova JavaScriptu, funkce prohlížeče
       (document, addEventListener, setTimeout…) a názvy povinné podle zadání:
       4 třídy a jejich atributy/metody z třídního diagramu
       (např. Card.isMatched, GameEngine.checkMatch()).

   Soubor je klasický skript (ne ES modul), takže funguje i po otevření
   index.html přímo z disku (file://) bez lokálního serveru a bez CORS chyb.
   Všechna data i SVG grafika jsou přímo zde – nic se nestahuje z internetu.
   ============================================================================= */

'use strict';

/* =============================================================================
   0) NASTAVENÍ A KONSTANTY
   ============================================================================= */

/** Herní nastavení – lze snadno upravit. Object.freeze = objekt nejde změnit. */
const NASTAVENI = Object.freeze({
  POCET_UTVARU_V_KOLE: 5,     // počet útvarů v kole (5 útvarů = 15 karet)
  DOBA_CHYBY_MS: 600,         // jak dlouho svítí chybná trojice červeně
  PRODLEVA_VYHRY_MS: 650,     // prodleva před zobrazením okna s gratulací
  PRAH_TAZENI_PX: 10,         // o kolik pixelů se musí pohnout prst/myš, než začne přetahování
  POMER_KARTY: 0.95,          // ideální poměr výška/šířka karty (pro výpočet mřížky)
  MIN_PISMO_PX: 9,            // nejmenší písmo při automatickém zmenšování textu
  TYPY_KARET: ['NAME', 'IMAGE', 'PROPERTY'],   // hodnoty dané zadáním
});

/** České popisky typů karet (zobrazují se ve štítku karty). */
const POPISKY_TYPU = Object.freeze({
  NAME: 'Název',
  IMAGE: 'Obrázek',
  PROPERTY: 'Vlastnost',
});

/** CSS varianta karty podle typu (např. třída „karta--nazev“). */
const TRIDY_TYPU = Object.freeze({
  NAME: 'nazev',
  IMAGE: 'obrazek',
  PROPERTY: 'vlastnost',
});

/** Malé ikonky do štítků karet (inline SVG). */
const IKONY_TYPU = Object.freeze({
  NAME: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 19 10 5h1l6 14M6.5 14h8" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  IMAGE: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 20 9 9l4 7 3-4 5 8z" fill="currentColor"/><circle cx="17" cy="6" r="2.5" fill="currentColor"/></svg>',
  PROPERTY: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 6h14M5 12h14M5 18h9" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
});

/* -----------------------------------------------------------------------------
   Společný vizuální styl SVG náčrtů (kontrastní obrys, jemná výplň)
   -------------------------------------------------------------------------- */
const BARVY_SVG = Object.freeze({
  obrys: '#1f2937',        // obrys / viditelné hrany
  vypln: '#fde68a',        // hlavní výplň (přední stěna)
  vyplnSvetla: '#fef3c7',  // světlejší stěna (horní podstava)
  vyplnTmava: '#fcd34d',   // tmavší stěna (boční)
  znacka: '#b45309',       // značky (shodné strany, pravý úhel, poloměr)
});

/** Atributy viditelné hrany / obrysu. */
const HRANA = `stroke="${BARVY_SVG.obrys}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"`;
/** Atributy neviditelné (zakryté) hrany – čárkovaně, jak je zvykem v geometrii. */
const SKRYTA_HRANA = `fill="none" stroke="${BARVY_SVG.obrys}" stroke-width="2.4" stroke-dasharray="7 6" stroke-linecap="round"`;
/** Atributy pomocných značek. */
const ZNACKA = `fill="none" stroke="${BARVY_SVG.znacka}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
/** Úvodní tag SVG – jednotný viewBox 200×160, obrázek se škáluje bez ztráty ostrosti. */
const SVG_ZACATEK = '<svg viewBox="0 0 200 160" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">';
const SVG_KONEC = '</svg>';

/* =============================================================================
   1) LOKÁLNÍ „JSON" DATABÁZE ÚTVARŮ
   -----------------------------------------------------------------------------
   Každý záznam má klíče dané zadáním: id, name, category ('2D' | '3D'),
   imageSrc (SVG řetězec), propertyText. Vlastnosti jsou formulovány tak, aby
   jednoznačně určily útvar i v režimu MIX (např. čtverec × kosočtverec).
   ============================================================================= */
const DATABAZE_UTVARU = [
  /* ------------------------------- 2D ÚTVARY ------------------------------- */
  {
    id: 'ctverec',
    name: 'Čtverec',
    category: '2D',
    propertyText: 'Má 4 stejně dlouhé strany a 4 pravé úhly. Úhlopříčky jsou stejně dlouhé a navzájem kolmé.',
    imageSrc:
      SVG_ZACATEK +
      `<rect x="50" y="30" width="100" height="100" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      // značky shodných stran
      `<path d="M100 24V36M100 124V136M44 80H56M144 80H156" ${ZNACKA}/>` +
      // značka pravého úhlu
      `<path d="M50 116H64V130" ${ZNACKA}/>` +
      `<circle cx="57" cy="123" r="1.8" fill="${BARVY_SVG.znacka}"/>` +
      SVG_KONEC,
  },
  {
    id: 'obdelnik',
    name: 'Obdélník',
    category: '2D',
    propertyText: 'Protější strany jsou stejně dlouhé, sousední strany jsou různě dlouhé. Všechny 4 úhly jsou pravé.',
    imageSrc:
      SVG_ZACATEK +
      `<rect x="25" y="40" width="150" height="80" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      // jedna čárka = delší strany, dvě čárky = kratší strany
      `<path d="M100 34V46M100 114V126M19 77H31M19 83H31M169 77H181M169 83H181" ${ZNACKA}/>` +
      `<path d="M25 106H39V120" ${ZNACKA}/>` +
      `<circle cx="32" cy="113" r="1.8" fill="${BARVY_SVG.znacka}"/>` +
      SVG_KONEC,
  },
  {
    id: 'rovnostranny-trojuhelnik',
    name: 'Rovnostranný trojúhelník',
    category: '2D',
    propertyText: 'Má 3 stejně dlouhé strany. Všechny tři vnitřní úhly mají velikost 60°.',
    imageSrc:
      SVG_ZACATEK +
      `<polygon points="40,135 160,135 100,31.1" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      `<path d="M100 129V141M64.8 80.1 75.2 86.1M124.8 86.1 135.2 80.1" ${ZNACKA}/>` +
      SVG_KONEC,
  },
  {
    id: 'pravouhly-trojuhelnik',
    name: 'Pravoúhlý trojúhelník',
    category: '2D',
    propertyText: 'Jeden jeho vnitřní úhel je pravý (90°). Nejdelší strana leží proti pravému úhlu a jmenuje se přepona.',
    imageSrc:
      SVG_ZACATEK +
      `<polygon points="40,135 165,135 40,35" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      `<path d="M40 117H58V135" ${ZNACKA}/>` +
      `<circle cx="49" cy="126" r="2" fill="${BARVY_SVG.znacka}"/>` +
      SVG_KONEC,
  },
  {
    id: 'kosoctverec',
    name: 'Kosočtverec',
    category: '2D',
    propertyText: 'Má 4 stejně dlouhé strany, ale žádný jeho úhel není pravý. Úhlopříčky jsou na sebe kolmé.',
    imageSrc:
      SVG_ZACATEK +
      `<polygon points="30,80 100,35 170,80 100,125" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      // úhlopříčky (čárkovaně)
      `<path d="M30 80H170M100 35V125" fill="none" stroke="${BARVY_SVG.znacka}" stroke-width="1.8" stroke-dasharray="5 5"/>` +
      // značky shodných stran
      `<path d="M61.8 52.5 68.2 62.5M138.2 52.5 131.8 62.5M131.8 97.5 138.2 107.5M68.2 97.5 61.8 107.5" ${ZNACKA}/>` +
      SVG_KONEC,
  },
  {
    id: 'kosodelnik',
    name: 'Kosodélník',
    category: '2D',
    propertyText: 'Protější strany jsou rovnoběžné a stejně dlouhé, sousední strany jsou různě dlouhé. Nemá žádný pravý úhel.',
    imageSrc:
      SVG_ZACATEK +
      `<polygon points="20,125 130,125 180,40 70,40" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      // jedna čárka = delší strany, dvě čárky = šikmé strany
      `<path d="M125 34V46M75 119V131" ${ZNACKA}/>` +
      `<path d="M41.3 76.9 51.7 82.9M38.3 82.1 48.7 88.1M151.3 76.9 161.7 82.9M148.3 82.1 158.7 88.1" ${ZNACKA}/>` +
      SVG_KONEC,
  },
  {
    id: 'lichobeznik',
    name: 'Lichoběžník',
    category: '2D',
    propertyText: 'Je to čtyřúhelník, který má právě jednu dvojici rovnoběžných stran – základny.',
    imageSrc:
      SVG_ZACATEK +
      `<polygon points="15,125 185,125 140,45 55,45" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      // šipky = rovnoběžné základny
      `<path d="M93 39 100 45 93 51M95 119 102 125 95 131" ${ZNACKA}/>` +
      SVG_KONEC,
  },
  {
    id: 'kruh',
    name: 'Kruh',
    category: '2D',
    propertyText: 'Všechny jeho body mají od středu vzdálenost nejvýše r (poloměr). Obsah S = π · r².',
    imageSrc:
      SVG_ZACATEK +
      `<circle cx="100" cy="80" r="58" fill="${BARVY_SVG.vypln}" ${HRANA}/>` +
      `<path d="M100 80H158" ${ZNACKA}/>` +
      `<circle cx="100" cy="80" r="3.6" fill="${BARVY_SVG.obrys}"/>` +
      `<text x="129" y="73" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-style="italic" font-weight="700" fill="${BARVY_SVG.znacka}">r</text>` +
      SVG_KONEC,
  },

  /* ------------------------------ 3D TĚLESA ------------------------------- */
  {
    id: 'krychle',
    name: 'Krychle',
    category: '3D',
    propertyText: 'Má 8 vrcholů, 12 hran a 6 stěn. Všechny stěny jsou shodné čtverce.',
    imageSrc:
      SVG_ZACATEK +
      // stěny (přední, horní, pravá)
      `<rect x="40" y="60" width="80" height="80" fill="${BARVY_SVG.vypln}"/>` +
      `<polygon points="40,60 80,25 160,25 120,60" fill="${BARVY_SVG.vyplnSvetla}"/>` +
      `<polygon points="120,60 160,25 160,105 120,140" fill="${BARVY_SVG.vyplnTmava}"/>` +
      // neviditelné hrany
      `<path d="M80 25V105H160M80 105 40 140" ${SKRYTA_HRANA}/>` +
      // viditelné hrany
      `<path d="M40 60H120V140H40ZM40 60 80 25H160L120 60M160 25V105L120 140" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'kvadr',
    name: 'Kvádr',
    category: '3D',
    propertyText: 'Má 8 vrcholů, 12 hran a 6 stěn. Stěny jsou obdélníky, každé dvě protější stěny jsou shodné.',
    imageSrc:
      SVG_ZACATEK +
      `<rect x="20" y="70" width="110" height="70" fill="${BARVY_SVG.vypln}"/>` +
      `<polygon points="20,70 65,30 175,30 130,70" fill="${BARVY_SVG.vyplnSvetla}"/>` +
      `<polygon points="130,70 175,30 175,100 130,140" fill="${BARVY_SVG.vyplnTmava}"/>` +
      `<path d="M65 30V100H175M65 100 20 140" ${SKRYTA_HRANA}/>` +
      `<path d="M20 70H130V140H20ZM20 70 65 30H175L130 70M175 30V100L130 140" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'ctyrboky-jehlan',
    name: 'Čtyřboký jehlan',
    category: '3D',
    propertyText: 'Má 5 vrcholů, 8 hran a 5 stěn. Podstava je čtyřúhelník, boční stěny jsou trojúhelníky.',
    imageSrc:
      SVG_ZACATEK +
      // viditelné boční stěny
      `<polygon points="100,22 30,135 130,135" fill="${BARVY_SVG.vypln}"/>` +
      `<polygon points="100,22 130,135 170,105" fill="${BARVY_SVG.vyplnTmava}"/>` +
      // neviditelné hrany (zadní část podstavy a zadní boční hrana)
      `<path d="M30 135 70 105H170M70 105 100 22" ${SKRYTA_HRANA}/>` +
      // viditelné hrany
      `<path d="M30 135H130L170 105M100 22 30 135M100 22 130 135M100 22 170 105" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'trojboky-hranol',
    name: 'Trojboký hranol',
    category: '3D',
    propertyText: 'Má 6 vrcholů, 9 hran a 5 stěn. Dvě podstavy jsou shodné trojúhelníky, boční stěny jsou obdélníky.',
    imageSrc:
      SVG_ZACATEK +
      // přední boční stěna, pravá boční stěna, horní podstava
      `<rect x="30" y="50" width="90" height="90" fill="${BARVY_SVG.vypln}"/>` +
      `<polygon points="120,140 170,110 170,20 120,50" fill="${BARVY_SVG.vyplnTmava}"/>` +
      `<polygon points="30,50 120,50 170,20" fill="${BARVY_SVG.vyplnSvetla}"/>` +
      // neviditelná hrana dolní podstavy
      `<path d="M30 140 170 110" ${SKRYTA_HRANA}/>` +
      `<path d="M30 50H120V140H30ZM120 50 170 20 30 50M170 20V110L120 140" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'valec',
    name: 'Válec',
    category: '3D',
    propertyText: 'Má dvě shodné rovnoběžné podstavy tvaru kruhu, které spojuje zakřivený plášť. Nemá žádný vrchol.',
    imageSrc:
      SVG_ZACATEK +
      // plášť
      `<path d="M45 32V128A55 15 0 0 0 155 128V32Z" fill="${BARVY_SVG.vypln}"/>` +
      // zadní (neviditelná) polovina dolní podstavy
      `<path d="M45 128A55 15 0 0 1 155 128" ${SKRYTA_HRANA}/>` +
      // obrys pláště a přední část dolní podstavy
      `<path d="M45 32V128A55 15 0 0 0 155 128V32" fill="none" ${HRANA}/>` +
      // horní podstava
      `<ellipse cx="100" cy="32" rx="55" ry="15" fill="${BARVY_SVG.vyplnSvetla}" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'kuzel',
    name: 'Kužel',
    category: '3D',
    propertyText: 'Má jednu podstavu tvaru kruhu a zakřivený plášť, který se sbíhá do jediného vrcholu.',
    imageSrc:
      SVG_ZACATEK +
      `<path d="M100 22 40 128A60 16 0 0 0 160 128Z" fill="${BARVY_SVG.vypln}"/>` +
      // zadní polovina podstavy + výška a poloměr (čárkovaně)
      `<path d="M40 128A60 16 0 0 1 160 128M100 22V128M100 128H160" ${SKRYTA_HRANA}/>` +
      `<circle cx="100" cy="128" r="3.2" fill="${BARVY_SVG.obrys}"/>` +
      `<path d="M100 22 40 128A60 16 0 0 0 160 128Z" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
  {
    id: 'koule',
    name: 'Koule',
    category: '3D',
    propertyText: 'Všechny body jejího povrchu jsou stejně daleko od středu. Nemá žádnou hranu, stěnu ani vrchol.',
    imageSrc:
      SVG_ZACATEK +
      `<circle cx="100" cy="82" r="62" fill="${BARVY_SVG.vypln}"/>` +
      // odlesk pro prostorový dojem
      `<ellipse cx="76" cy="52" rx="17" ry="10" fill="#ffffff" opacity="0.6" transform="rotate(-30 76 52)"/>` +
      // „rovník" – zadní polovina čárkovaně, přední plně
      `<path d="M38 82A62 18 0 0 1 162 82" ${SKRYTA_HRANA}/>` +
      `<path d="M38 82A62 18 0 0 0 162 82" fill="none" stroke="${BARVY_SVG.obrys}" stroke-width="2.6"/>` +
      // střed a poloměr
      `<path d="M100 82 144 38" ${ZNACKA}/>` +
      `<circle cx="100" cy="82" r="3.4" fill="${BARVY_SVG.obrys}"/>` +
      `<circle cx="100" cy="82" r="62" fill="none" ${HRANA}/>` +
      SVG_KONEC,
  },
];

/* =============================================================================
   2) POMOCNÉ FUNKCE (nemají vlastní stav, jen něco spočítají a vrátí)
   ============================================================================= */

/** Zamíchání Fisherovou–Yatesovou metodou – vrací NOVÉ pole, původní nemění. */
function zamichej(pole) {
  const vysledek = pole.slice();              // kopie pole
  for (let i = vysledek.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [vysledek[i], vysledek[j]] = [vysledek[j], vysledek[i]];   // prohození dvou prvků
  }
  return vysledek;
}

/** Převede počet sekund na text ve formátu MM:SS (např. 75 → "01:15"). */
function formatujCas(sekundyCelkem) {
  const s = Math.max(0, Math.floor(sekundyCelkem));
  const minuty = String(Math.floor(s / 60)).padStart(2, '0');
  const sekundy = String(s % 60).padStart(2, '0');
  return `${minuty}:${sekundy}`;
}

/** České skloňování podle počtu: 1 chyba, 2–4 chyby, 5+ chyb. */
function sklonuj(pocet, tvar1, tvar2az4, tvar5) {
  if (pocet === 1) return tvar1;
  if (pocet >= 2 && pocet <= 4) return tvar2az4;
  return tvar5;
}

/** Ošetření textu před vložením do HTML (znaky < > & " by jinak rozbily stránku). */
function osetriHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* =============================================================================
   3) TŘÍDA Shape  (MODEL)
   -----------------------------------------------------------------------------
   Reprezentuje jeden geometrický útvar z databáze.
   ============================================================================= */
class Shape {
  /**
   * @param {{id:string, name:string, category:'2D'|'3D', imageSrc:string, propertyText:string}} data
   */
  constructor({ id, name, category, imageSrc, propertyText }) {
    /** @type {string} jedinečný identifikátor (sdílejí ho všechny 3 karty útvaru) */
    this.id = id;
    /** @type {string} český název útvaru */
    this.name = name;
    /** @type {'2D'|'3D'} kategorie */
    this.category = category;
    /** @type {string} inline SVG kód obrázku */
    this.imageSrc = imageSrc;
    /** @type {string} text s charakteristickou vlastností */
    this.propertyText = propertyText;
  }

  /** Vrátí kopii všech údajů o útvaru (karty pracují s kopií, ne s originálem). */
  getDetails() {
    return {
      id: this.id,
      name: this.name,
      category: this.category,
      imageSrc: this.imageSrc,
      propertyText: this.propertyText,
    };
  }
}

/* =============================================================================
   4) TŘÍDA Card  (VIEW / MODEL)
   -----------------------------------------------------------------------------
   Jedna karta na herní ploše. Drží svůj stav (vybraná / spárovaná) a umí se
   vykreslit a přepínat vizuální stavy. O pravidlech hry nic neví – ty řeší
   GameEngine.
   ============================================================================= */
class Card {
  /**
   * @param {number} cardId    pořadové číslo karty v rámci kola
   * @param {Shape}  utvar     útvar, ke kterému karta patří
   * @param {'NAME'|'IMAGE'|'PROPERTY'} type  úroveň karty
   */
  constructor(cardId, utvar, type) {
    this.cardId = cardId;
    this.shapeId = utvar.id;
    this.type = type;
    this.isMatched = false;
    this.isSelected = false;
    /** @type {HTMLElement|null} prvek karty na stránce (vzniká v render()) */
    this.element = null;

    /** Pomocný atribut: údaje o útvaru potřebné pro vykreslení obsahu. */
    this.udaje = utvar.getDetails();
  }

  /**
   * Vytvoří HTML prvek karty. Karta je <button>, takže funguje
   * myší, dotykem i z klávesnice (Tab + Enter) bez další práce.
   * @returns {HTMLElement}
   */
  render() {
    const prvek = document.createElement('button');
    prvek.type = 'button';
    prvek.className = `karta karta--${TRIDY_TYPU[this.type]}`;
    prvek.dataset.idKarty = String(this.cardId);      // v HTML: data-id-karty="…"
    prvek.setAttribute('aria-pressed', 'false');

    const stitek =
      `<span class="karta__stitek">${IKONY_TYPU[this.type]}<span>${POPISKY_TYPU[this.type]}</span></span>`;

    let obsah = '';
    let popisProCtecky = '';

    switch (this.type) {
      case 'NAME':
        obsah = `<span class="karta__obsah"><span class="karta__text karta__nazev">${osetriHtml(this.udaje.name)}</span></span>`;
        popisProCtecky = `Název: ${this.udaje.name}`;
        break;
      case 'IMAGE':
        // SVG je důvěryhodný obsah z vlastní databáze → vkládá se přímo
        obsah = `<span class="karta__obsah karta__obrazek">${this.udaje.imageSrc}</span>`;
        popisProCtecky = 'Obrázek útvaru';
        break;
      case 'PROPERTY':
        obsah = `<span class="karta__obsah"><span class="karta__text karta__vlastnost">${osetriHtml(this.udaje.propertyText)}</span></span>`;
        popisProCtecky = `Vlastnost: ${this.udaje.propertyText}`;
        break;
      default:
        throw new Error(`Neznámý typ karty: ${this.type}`);
    }

    prvek.innerHTML = stitek + obsah + '<span class="karta__cislo" hidden></span>';
    prvek.setAttribute('aria-label', popisProCtecky);

    // Zabrání vestavěnému přetahování prohlížeče (máme vlastní, viz UIManager)
    prvek.addEventListener('dragstart', (udalost) => udalost.preventDefault());

    this.element = prvek;
    return prvek;
  }

  /** Pomocná metoda: označí kartu jako vybranou (modrý rámeček). */
  oznacJakoVybranou() {
    this.isSelected = true;
    if (!this.element) return;
    this.element.classList.add('je-vybrana');
    this.element.setAttribute('aria-pressed', 'true');
  }

  /**
   * Správná trojice: zelená barva, uzamčení karty.
   * @param {number} [cisloTrojice] pořadí spárované trojice (zobrazí se v kolečku)
   */
  markCorrect(cisloTrojice) {
    this.isMatched = true;
    this.isSelected = false;
    if (!this.element) return;
    const prvek = this.element;
    prvek.classList.remove('je-vybrana', 'je-chyba', 'je-cil');
    prvek.classList.add('je-sparovana');
    prvek.setAttribute('aria-pressed', 'false');
    prvek.disabled = true; // karta je uzamčená – nelze na ni znovu kliknout
    prvek.setAttribute('aria-label', `${prvek.getAttribute('aria-label')} (spárováno)`);

    if (cisloTrojice) {
      const kolecko = prvek.querySelector('.karta__cislo');
      kolecko.textContent = String(cisloTrojice);
      kolecko.hidden = false;
    }
  }

  /** Chybná trojice: krátké červené probliknutí se zatřesením. */
  markError() {
    if (!this.element) return;
    const prvek = this.element;
    prvek.classList.remove('je-chyba');
    void prvek.offsetWidth; // trik: přinutí prohlížeč spustit CSS animaci znovu
    prvek.classList.add('je-chyba');
  }

  /** Vrátí kartu do výchozího stavu (nevybraná, bez barev, odemčená). */
  resetCard() {
    this.isSelected = false;
    this.isMatched = false;
    if (!this.element) return;
    const prvek = this.element;
    prvek.classList.remove('je-vybrana', 'je-chyba', 'je-sparovana', 'je-cil', 'je-tazena');
    prvek.setAttribute('aria-pressed', 'false');
    prvek.disabled = false;
    const kolecko = prvek.querySelector('.karta__cislo');
    if (kolecko) {
      kolecko.hidden = true;
      kolecko.textContent = '';
    }
  }
}

/* =============================================================================
   5) TŘÍDA UIManager  (VIEW)
   -----------------------------------------------------------------------------
   Stará se o vše, co je vidět: statistiky, mřížku karet, modální okna,
   úvodní obrazovku, celou obrazovku a převod gest (klik, přetažení) na volání
   controlleru (GameEngine). Sama o pravidlech hry nerozhoduje.
   ============================================================================= */
class UIManager {
  constructor() {
    // Atributy požadované zadáním
    this.scoreElement = document.getElementById('stat-skore');
    this.errorsElement = document.getElementById('stat-chyby');
    this.timerElement = document.getElementById('stat-cas');

    // Další prvky rozhraní
    this.plochaElement = document.getElementById('plocha');
    this.hlaseniElement = document.getElementById('hlaseni');
    this.oknoNapovedy = document.getElementById('okno-napovedy');
    this.oknoVyhry = document.getElementById('okno-vyhry');
    this.tlacitkaOkruhu = Array.from(document.querySelectorAll('.tlacitko-okruhu'));
    this.tlacitkoRestart = document.getElementById('tl-restart');
    this.tlacitkoNapoveda = document.getElementById('tl-napoveda');
    this.tlacitkoCelaObrazovka = document.getElementById('tl-cela-obrazovka');
    this.popisekCelaObrazovka = document.getElementById('tl-cela-obrazovka-popisek');
    this.tlacitkoNovaHra = document.getElementById('tl-nova-hra');
    this.uvodniObrazovka = document.getElementById('uvodni-obrazovka');
    this.dlazdiceOkruhu = Array.from(document.querySelectorAll('.dlazdice-okruhu'));

    // Vnitřní stav pohledu (podtržítko na začátku = „soukromé“, jen pro tuto třídu)
    this._pocetKaret = 0;
    this._kartaPodlePrvku = new Map();   // HTML prvek → objekt Card
    this._obsluha = { priKliknuti: null, priPusteni: null };
    this._tazeni = null;                 // rozpracované přetahování (nebo null)
    this._ignorovatKlikDo = 0;           // čas, do kdy ignorovat „klik“ po přetažení
    this._posledniFokus = null;          // kam vrátit fokus po zavření okna
    this._casovacZmenyVelikosti = null;

    this._propojGlobalniUdalosti();
  }

  /* ------------------------------------------------------------------------
     Statistiky
     --------------------------------------------------------------------- */

  /**
   * Aktualizuje statistiky v liště.
   * @param {number} score   počet spárovaných trojic
   * @param {number} errors  počet chyb
   * @param {number} [celkem] celkový počet trojic v kole
   */
  updateStats(score, errors, celkem = this._pocetKaret / 3) {
    const textSkore = `${score} / ${celkem}`;
    const textChyb = String(errors);

    if (this.scoreElement.textContent !== textSkore) {
      this.scoreElement.textContent = textSkore;
      this._zvyrazniZmenu(this.scoreElement);
    }
    if (this.errorsElement.textContent !== textChyb) {
      this.errorsElement.textContent = textChyb;
      if (errors > 0) this._zvyrazniZmenu(this.errorsElement);
    }
    this.errorsElement.classList.toggle('ma-chyby', errors > 0);
  }

  /** Zobrazí čas ve formátu MM:SS. */
  aktualizujCas(sekundy) {
    this.timerElement.textContent = formatujCas(sekundy);
  }

  /** Oznámení pro hlasové čtečky (nevidomí uživatelé). */
  oznam(zprava) {
    this.hlaseniElement.textContent = '';
    // krátká prodleva, aby čtečka zachytila i opakovaně stejný text
    window.setTimeout(() => { this.hlaseniElement.textContent = zprava; }, 30);
  }

  /* ------------------------------------------------------------------------
     Úvodní obrazovka (výběr okruhu)
     --------------------------------------------------------------------- */

  /**
   * Zobrazí úvodní obrazovku s výběrem okruhu. Herní plocha je v tu chvíli
   * prázdná, takže žáci nemohou karty vidět dřív, než se spustí časomíra.
   * @param {string|null} [okruhSFokusem] okruh, na který se přesune fokus
   */
  zobrazUvodniObrazovku(okruhSFokusem = null) {
    this.uvodniObrazovka.hidden = false;
    // Fokus jen při návratu z odehrané hry (při prvním načtení by rámeček
    // fokusu vypadal jako předvybraný okruh)
    const dlazdice = this.dlazdiceOkruhu.find((d) => d.dataset.okruh === okruhSFokusem);
    if (dlazdice) window.setTimeout(() => dlazdice.focus({ preventScroll: true }), 30);
  }

  /** Skryje úvodní obrazovku (karty se právě vykreslují). */
  skryjUvodniObrazovku() {
    this.uvodniObrazovka.hidden = true;
  }

  /** Vyprázdní herní plochu (žádné karty nezůstanou ani skryté ve stránce). */
  vycistiPlochu() {
    this._zrusTazeni();
    this._kartaPodlePrvku.clear();
    this._pocetKaret = 0;
    this.plochaElement.innerHTML = '';
  }

  /** Restart má smysl jen během hry – na úvodní obrazovce je neaktivní. */
  povolRestart(povoleno) {
    this.tlacitkoRestart.disabled = !povoleno;
  }

  /** Zvýrazní aktivní okruh v přepínači (null = žádný). */
  nastavAktivniOkruh(okruh) {
    this.tlacitkaOkruhu.forEach((tlacitko) => {
      const aktivni = tlacitko.dataset.okruh === okruh;
      tlacitko.classList.toggle('je-aktivni', aktivni);
      tlacitko.setAttribute('aria-pressed', String(aktivni));
    });
  }

  /* ------------------------------------------------------------------------
     Herní plocha
     --------------------------------------------------------------------- */

  /**
   * Vykreslí karty do mřížky a napojí na ně ovládání.
   * @param {Card[]} karty
   * @param {{priKliknuti:(karta:Card)=>void, priPusteni:(zdroj:Card, cil:Card)=>void}} obsluha
   */
  vykresliPlochu(karty, obsluha) {
    this._zrusTazeni();
    this._obsluha = obsluha;
    this._kartaPodlePrvku.clear();
    this._pocetKaret = karty.length;
    this.plochaElement.innerHTML = '';

    // DocumentFragment = „neviditelná krabice“: karty se vloží do stránky najednou
    const fragment = document.createDocumentFragment();
    karty.forEach((karta, poradi) => {
      const prvek = karta.render();
      prvek.style.setProperty('--poradi', String(poradi)); // postupný nástup karet

      // Klik / dotyk / Enter / mezerník
      prvek.addEventListener('click', () => {
        if (Date.now() < this._ignorovatKlikDo) return;
        if (this._obsluha.priKliknuti) this._obsluha.priKliknuti(karta);
      });

      // Začátek možného přetahování (myš, prst, pero)
      prvek.addEventListener('pointerdown', (udalost) => this._priStiskuUkazatele(udalost, karta));

      this._kartaPodlePrvku.set(prvek, karta);
      fragment.appendChild(prvek);
    });

    this.plochaElement.appendChild(fragment);
    this.prepocitejRozlozeni();
    // Text zmenšíme až po vykreslení, kdy známe skutečné rozměry karet
    window.requestAnimationFrame(() => this.prizpusobVsechnyTexty());
  }

  /**
   * Spočítá ideální počet sloupců a řádků, aby karty byly co největší
   * a vešly se na obrazovku bez posouvání (1024×768 … 4K, na šířku i výšku).
   * Princip: vyzkouší všechny možné počty sloupců a vybere ten nejlepší.
   */
  prepocitejRozlozeni() {
    const pocet = this._pocetKaret;
    if (!pocet) return;

    const plocha = this.plochaElement;
    const styl = window.getComputedStyle(plocha);
    const mezera = parseFloat(styl.columnGap) || 0;
    const odsazeniX = (parseFloat(styl.paddingLeft) || 0) + (parseFloat(styl.paddingRight) || 0);
    const odsazeniY = (parseFloat(styl.paddingTop) || 0) + (parseFloat(styl.paddingBottom) || 0);
    const sirka = plocha.clientWidth - odsazeniX;
    const vyska = plocha.clientHeight - odsazeniY;

    let nejlepsi = { sloupce: Math.min(pocet, 5), hodnoceni: -Infinity };
    for (let sloupce = 1; sloupce <= pocet; sloupce += 1) {
      const radky = Math.ceil(pocet / sloupce);
      const sirkaKarty = (sirka - mezera * (sloupce - 1)) / sloupce;
      const vyskaKarty = (vyska - mezera * (radky - 1)) / radky;
      // velikost karty omezená ideálním poměrem stran
      const hodnoceni = Math.min(sirkaKarty, vyskaKarty / NASTAVENI.POMER_KARTY);
      if (hodnoceni > nejlepsi.hodnoceni) nejlepsi = { sloupce, hodnoceni };
    }

    const sloupce = nejlepsi.sloupce;
    const radky = Math.ceil(pocet / sloupce);
    // Výsledek předáme do CSS přes proměnné --sloupce a --radky
    plocha.style.setProperty('--sloupce', String(sloupce));
    plocha.style.setProperty('--radky', String(radky));
  }

  /** Zmenší písmo všech textových karet tak, aby text nepřetékal. */
  prizpusobVsechnyTexty() {
    this.plochaElement.querySelectorAll('.karta__text').forEach((prvek) => UIManager.prizpusobText(prvek));
  }

  /**
   * Postupně zmenšuje písmo o 6 %, dokud se text nevejde do své karty.
   * „static“ = metoda patří třídě, ne konkrétnímu objektu (volá se UIManager.prizpusobText).
   * @param {HTMLElement} prvek
   */
  static prizpusobText(prvek) {
    prvek.style.fontSize = '';
    const kontejner = prvek.parentElement;
    if (!kontejner || kontejner.clientHeight === 0) return;

    let velikost = parseFloat(window.getComputedStyle(prvek).fontSize);
    let pojistka = 0;   // ochrana proti nekonečnému cyklu
    const pretika = () =>
      prvek.scrollWidth > prvek.clientWidth + 1 || prvek.offsetHeight > kontejner.clientHeight + 1;

    while (pretika() && velikost > NASTAVENI.MIN_PISMO_PX && pojistka < 60) {
      velikost = Math.max(NASTAVENI.MIN_PISMO_PX, velikost * 0.94);
      prvek.style.fontSize = `${velikost.toFixed(1)}px`;
      pojistka += 1;
    }
  }

  /* ------------------------------------------------------------------------
     Přetahování karet (Pointer Events → funguje myší, prstem i perem tabule)
     Průběh: stisk → (pohyb > práh) → vznikne „duch“ karty → puštění nad
     jinou kartou → controller dostane zprávu „karta A puštěna na kartu B“.
     --------------------------------------------------------------------- */

  _priStiskuUkazatele(udalost, karta) {
    if (karta.isMatched) return;
    if (udalost.pointerType === 'mouse' && udalost.button !== 0) return;   // jen levé tlačítko
    if (this._tazeni) this._zrusTazeni();

    const obdelnik = karta.element.getBoundingClientRect();
    this._tazeni = {
      karta,
      idUkazatele: udalost.pointerId,
      startX: udalost.clientX,
      startY: udalost.clientY,
      posunX: udalost.clientX - obdelnik.left,   // kde přesně jsme kartu „chytili“
      posunY: udalost.clientY - obdelnik.top,
      sirka: obdelnik.width,
      vyska: obdelnik.height,
      aktivni: false,      // přetahování začne až po překročení prahu
      duch: null,
      cil: null,
    };
  }

  _priPohybuUkazatele(udalost) {
    const tazeni = this._tazeni;
    if (!tazeni || udalost.pointerId !== tazeni.idUkazatele) return;

    if (!tazeni.aktivni) {
      const vzdalenost = Math.hypot(udalost.clientX - tazeni.startX, udalost.clientY - tazeni.startY);
      if (vzdalenost < NASTAVENI.PRAH_TAZENI_PX) return; // zatím je to jen klik
      this._zacniTazeni(tazeni);
    }

    udalost.preventDefault();
    this._posunDucha(tazeni, udalost.clientX, udalost.clientY);

    const cil = this._najdiCilovouKartu(udalost.clientX, udalost.clientY, tazeni.karta);
    if (cil !== tazeni.cil) {
      if (tazeni.cil) tazeni.cil.element.classList.remove('je-cil');
      if (cil) cil.element.classList.add('je-cil');
      tazeni.cil = cil;
    }
  }

  _priUvolneniUkazatele(udalost) {
    const tazeni = this._tazeni;
    if (!tazeni || udalost.pointerId !== tazeni.idUkazatele) return;

    if (tazeni.aktivni) {
      const { karta: zdroj, cil } = tazeni;
      this._ukonciTazeni(tazeni);
      // Prohlížeč může hned po puštění vyslat ještě „click“ – ten ignorujeme.
      // Krátké okno (80 ms) nezablokuje rychlé následné kliknutí na třetí kartu.
      this._ignorovatKlikDo = Date.now() + 80;
      if (cil && this._obsluha.priPusteni) this._obsluha.priPusteni(zdroj, cil);
    }
    this._tazeni = null;
  }

  _zacniTazeni(tazeni) {
    tazeni.aktivni = true;
    const duch = tazeni.karta.element.cloneNode(true);   // kopie karty i s obsahem
    duch.classList.add('karta-duch');
    duch.classList.remove('je-tazena', 'je-cil');
    duch.setAttribute('aria-hidden', 'true');
    duch.tabIndex = -1;
    duch.style.width = `${tazeni.sirka}px`;
    duch.style.height = `${tazeni.vyska}px`;
    document.body.appendChild(duch);
    tazeni.duch = duch;

    tazeni.karta.element.classList.add('je-tazena');
    document.body.classList.add('probiha-tazeni');
  }

  _posunDucha(tazeni, x, y) {
    if (!tazeni.duch) return;
    const vlevo = x - tazeni.posunX;
    const nahore = y - tazeni.posunY;
    tazeni.duch.style.transform = `translate(${vlevo}px, ${nahore}px) rotate(-2deg) scale(1.03)`;
  }

  /** Najde kartu pod ukazatelem (kromě přetahované a už spárovaných). */
  _najdiCilovouKartu(x, y, zdrojovaKarta) {
    const zasah = document.elementFromPoint(x, y);
    const prvekKarty = zasah ? zasah.closest('.karta') : null;
    if (!prvekKarty || !this.plochaElement.contains(prvekKarty)) return null;
    const karta = this._kartaPodlePrvku.get(prvekKarty);
    if (!karta || karta === zdrojovaKarta || karta.isMatched) return null;
    return karta;
  }

  _ukonciTazeni(tazeni) {
    if (tazeni.duch) tazeni.duch.remove();
    if (tazeni.cil && tazeni.cil.element) tazeni.cil.element.classList.remove('je-cil');
    if (tazeni.karta.element) tazeni.karta.element.classList.remove('je-tazena');
    document.body.classList.remove('probiha-tazeni');
  }

  _zrusTazeni() {
    if (this._tazeni) {
      if (this._tazeni.aktivni) this._ukonciTazeni(this._tazeni);
      this._tazeni = null;
    }
  }

  /* ------------------------------------------------------------------------
     Modální okna
     --------------------------------------------------------------------- */

  /**
   * Zobrazí okno s gratulací a výsledky kola.
   * @param {{sekundy:number, chyby:number, celkem:number}} vysledek
   */
  showWinModal({ sekundy = 0, chyby = 0, celkem = 0 } = {}) {
    const pokusy = celkem + chyby;
    const uspesnost = pokusy > 0 ? Math.round((celkem / pokusy) * 100) : 100;

    let zprava;
    if (chyby === 0) {
      zprava = `Všech ${celkem} ${sklonuj(celkem, 'trojice', 'trojice', 'trojic')} bez jediné chyby – skvělá práce!`;
    } else if (chyby <= 2) {
      zprava = `Výborně! Spároval(a) jsi všech ${celkem} ${sklonuj(celkem, 'trojici', 'trojice', 'trojic')}.`;
    } else {
      zprava = `Dobrá práce! Všech ${celkem} ${sklonuj(celkem, 'trojice', 'trojice', 'trojic')} je hotovo. Zkus příště méně chyb.`;
    }

    document.getElementById('vyhra-text').textContent = zprava;
    document.getElementById('vyhra-cas').textContent = formatujCas(sekundy);
    document.getElementById('vyhra-chyby').textContent = String(chyby);
    document.getElementById('vyhra-uspesnost').textContent = `${uspesnost} %`;

    this._otevriOkno(this.oknoVyhry);
    this.oznam(`Hotovo! Čas ${formatujCas(sekundy)}, ${chyby} ${sklonuj(chyby, 'chyba', 'chyby', 'chyb')}.`);
  }

  skryjOknoVyhry() {
    this._zavriOkno(this.oknoVyhry);
  }

  zobrazNapovedu() {
    this._otevriOkno(this.oknoNapovedy);
  }

  _otevriOkno(okno) {
    if (!okno.hidden) return;
    this._zrusTazeni();
    this._posledniFokus = document.activeElement;
    okno.hidden = false;
    const cilFokusu = okno.querySelector('[data-fokus]') || okno.querySelector('button, a[href]');
    if (cilFokusu) window.setTimeout(() => cilFokusu.focus(), 20);
  }

  _zavriOkno(okno) {
    if (okno.hidden) return;
    okno.hidden = true;
    if (this._posledniFokus && document.contains(this._posledniFokus) && !this._posledniFokus.disabled) {
      this._posledniFokus.focus();
    }
    this._posledniFokus = null;
  }

  /** Vrátí právě otevřené okno, nebo null. */
  _otevreneOkno() {
    return [this.oknoVyhry, this.oknoNapovedy].find((okno) => !okno.hidden) || null;
  }

  /** Udrží fokus klávesnice uvnitř otevřeného okna (Tab nevyskočí ven). */
  _udrzFokusVOkne(udalost, okno) {
    const zameritelne = Array.from(
      okno.querySelectorAll('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
    ).filter((prvek) => prvek.offsetParent !== null);
    if (!zameritelne.length) return;
    const prvni = zameritelne[0];
    const posledni = zameritelne[zameritelne.length - 1];
    if (udalost.shiftKey && document.activeElement === prvni) {
      udalost.preventDefault();
      posledni.focus();
    } else if (!udalost.shiftKey && document.activeElement === posledni) {
      udalost.preventDefault();
      prvni.focus();
    }
  }

  /* ------------------------------------------------------------------------
     Celá obrazovka (Fullscreen API, včetně starších prohlížečů WebKit)
     --------------------------------------------------------------------- */

  static jeCelaObrazovkaPodporovana() {
    const koren = document.documentElement;
    return Boolean(koren.requestFullscreen || koren.webkitRequestFullscreen);
  }

  static jeCelaObrazovka() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  prepniCelouObrazovku() {
    const koren = document.documentElement;
    try {
      if (!UIManager.jeCelaObrazovka()) {
        const zapnout = koren.requestFullscreen || koren.webkitRequestFullscreen;
        const vysledek = zapnout.call(koren);
        if (vysledek && typeof vysledek.catch === 'function') vysledek.catch(() => {});
      } else {
        const vypnout = document.exitFullscreen || document.webkitExitFullscreen;
        const vysledek = vypnout.call(document);
        if (vysledek && typeof vysledek.catch === 'function') vysledek.catch(() => {});
      }
    } catch (chyba) {
      // některá prostředí (např. stránka vložená v rámci) celou obrazovku nepovolují
      console.warn('Celá obrazovka není dostupná:', chyba);
    }
  }

  _aktualizujTlacitkoCeleObrazovky() {
    const zapnuto = UIManager.jeCelaObrazovka();
    this.popisekCelaObrazovka.textContent = zapnuto ? 'Ukončit celou obrazovku' : 'Celá obrazovka';
    this.tlacitkoCelaObrazovka.title = zapnuto ? 'Ukončit celoobrazovkový režim' : 'Celoobrazovkový režim';
  }

  /* ------------------------------------------------------------------------
     Napojení ovládacích prvků a globálních událostí
     --------------------------------------------------------------------- */

  /**
   * Propojí tlačítka lišty a modálních oken s controllerem.
   * UIManager neví, CO se má stát – jen zavolá funkci, kterou dostal.
   * @param {{priVyberuOkruhu:(okruh:string)=>void, priRestartu:()=>void, priNoveHre:()=>void}} reakce
   */
  propojOvladani({ priVyberuOkruhu, priRestartu, priNoveHre }) {
    // Výběr okruhu – dlaždice na úvodní obrazovce i přepínač v liště
    [...this.dlazdiceOkruhu, ...this.tlacitkaOkruhu].forEach((tlacitko) => {
      tlacitko.addEventListener('click', () => priVyberuOkruhu(tlacitko.dataset.okruh));
    });

    this.tlacitkoRestart.addEventListener('click', priRestartu);
    this.tlacitkoNapoveda.addEventListener('click', () => this.zobrazNapovedu());
    this.tlacitkoNovaHra.addEventListener('click', priNoveHre);

    if (UIManager.jeCelaObrazovkaPodporovana()) {
      this.tlacitkoCelaObrazovka.addEventListener('click', () => this.prepniCelouObrazovku());
    } else {
      this.tlacitkoCelaObrazovka.hidden = true; // např. Safari na iPhonu
    }

    // Zavírací prvky (atribut data-zavrit) v obou oknech
    [this.oknoNapovedy, this.oknoVyhry].forEach((okno) => {
      okno.querySelectorAll('[data-zavrit]').forEach((prvek) => {
        prvek.addEventListener('click', () => this._zavriOkno(okno));
      });
    });
  }

  _propojGlobalniUdalosti() {
    // Přetahování – pohyb a puštění sledujeme v celém dokumentu
    document.addEventListener('pointermove', (u) => this._priPohybuUkazatele(u), { passive: false });
    document.addEventListener('pointerup', (u) => this._priUvolneniUkazatele(u));
    document.addEventListener('pointercancel', () => this._zrusTazeni());
    window.addEventListener('blur', () => this._zrusTazeni());

    // Klávesnice: Esc zavře okno, Tab zůstává v okně
    document.addEventListener('keydown', (udalost) => {
      const okno = this._otevreneOkno();
      if (!okno) return;
      if (udalost.key === 'Escape') {
        udalost.preventDefault();
        this._zavriOkno(okno);
      } else if (udalost.key === 'Tab') {
        this._udrzFokusVOkne(udalost, okno);
      }
    });

    // Přepočet mřížky při změně velikosti okna / otočení tabletu / celé obrazovce.
    // „Debounce“: přepočítá se až 120 ms po poslední změně, ne při každém pixelu.
    const prepocitej = () => {
      window.clearTimeout(this._casovacZmenyVelikosti);
      this._casovacZmenyVelikosti = window.setTimeout(() => {
        this.prepocitejRozlozeni();
        this.prizpusobVsechnyTexty();
      }, 120);
    };
    window.addEventListener('resize', prepocitej);
    window.addEventListener('orientationchange', prepocitej);

    const priZmeneCeleObrazovky = () => {
      this._aktualizujTlacitkoCeleObrazovky();
      prepocitej();
    };
    document.addEventListener('fullscreenchange', priZmeneCeleObrazovky);
    document.addEventListener('webkitfullscreenchange', priZmeneCeleObrazovky);
  }

  /** Krátce „poskočí“ číslem ve statistice, aby si žák změny všiml. */
  _zvyrazniZmenu(prvek) {
    prvek.classList.remove('zvyrazneni');
    void prvek.offsetWidth;
    prvek.classList.add('zvyrazneni');
  }
}

/* =============================================================================
   6) TŘÍDA GameEngine  (CONTROLLER)
   -----------------------------------------------------------------------------
   Herní logika podle vývojového diagramu:
     Start → výběr okruhu (úvodní obrazovka) → načtení databáze a zamíchání
     → vykreslení mřížky + START ČASOMÍRY
     → klik na 1., 2. a 3. kartu → checkMatch (stejné shapeId?)
          ANO: zelená + uzamčení trojice → +1 bod
          NE:  červené bliknutí + chyba → odznačení všech 3 karet → další tah
     → všechny trojice spárované? NE: další tah / ANO: stop časomíry
     → zobrazení výsledného skóre a času → Konec
   ============================================================================= */
class GameEngine {
  /**
   * @param {UIManager} rozhrani
   * @param {Shape[]} utvary  celá databáze útvarů
   */
  constructor(rozhrani, utvary) {
    // Atributy požadované zadáním
    this.score = 0;           // počet spárovaných trojic
    this.errors = 0;          // počet chybných pokusů
    this.selectedCards = [];  // aktuálně vybrané karty (max. 3)
    this.allCards = [];       // všechny karty v kole

    // Další stav hry
    this.rozhrani = rozhrani;
    this.utvary = utvary;
    this.okruh = '2D';
    this.pocetTrojic = 0;
    this.jeZamceno = false;   // blokace vstupu během červeného probliknutí
    this.jeDohrano = false;

    // Časomíra – spouští se ve chvíli, kdy se zobrazí karty
    // (dřív je žáci nevidí, takže nemohou řešit „naprázdno“)
    this.casStartu = null;
    this.uplynuloSekund = 0;
    this._idCasovace = null;
    this._cekajiciCasovace = [];
    this._uzSeHralo = false;  // pro fokus na naposledy hraný okruh
  }

  /**
   * Připraví nové kolo pro zvolený okruh: vybere útvary, vytvoří a zamíchá
   * karty, vynuluje statistiky, vykreslí plochu a spustí časomíru.
   * @param {'2D'|'3D'|'MIX'} category
   */
  initGame(category = this.okruh) {
    this._zastavCasomiru();
    this._zrusCekajiciCasovace();

    this.okruh = category;
    this.score = 0;
    this.errors = 0;
    this.selectedCards = [];
    this.jeZamceno = false;
    this.jeDohrano = false;
    this.casStartu = null;
    this.uplynuloSekund = 0;

    // 1) výběr útvarů pro kolo
    const utvaryKola = this._vyberUtvary(category);
    this.pocetTrojic = utvaryKola.length;

    // 2) každý útvar → 3 karty (Název, Obrázek, Vlastnost)
    let dalsiId = 1;
    const karty = [];
    utvaryKola.forEach((utvar) => {
      NASTAVENI.TYPY_KARET.forEach((typ) => {
        karty.push(new Card(dalsiId, utvar, typ));
        dalsiId += 1;
      });
    });

    // 3) zamíchání a vykreslení
    this.allCards = zamichej(karty);
    this._uzSeHralo = true;
    this.rozhrani.skryjOknoVyhry();
    this.rozhrani.skryjUvodniObrazovku();
    this.rozhrani.nastavAktivniOkruh(category);
    this.rozhrani.povolRestart(true);
    this.rozhrani.vykresliPlochu(this.allCards, {
      priKliknuti: (karta) => this.handleCardClick(karta),
      priPusteni: (zdroj, cil) => this.zpracujPusteniKarty(zdroj, cil),
    });
    this.rozhrani.updateStats(this.score, this.errors, this.pocetTrojic);
    this.rozhrani.aktualizujCas(0);

    // 4) karty jsou vidět → časomíra běží od této chvíle
    this._spustCasomiru();
  }

  /**
   * Vrátí hru na úvodní obrazovku s výběrem okruhu (krok „Start“ v diagramu).
   * Plocha se vyprázdní, časomíra se zastaví a vynuluje.
   */
  zobrazVyberOkruhu() {
    this._zastavCasomiru();
    this._zrusCekajiciCasovace();

    this.score = 0;
    this.errors = 0;
    this.selectedCards = [];
    this.allCards = [];
    this.pocetTrojic = 0;
    this.jeZamceno = false;
    this.jeDohrano = false;
    this.casStartu = null;
    this.uplynuloSekund = 0;

    this.rozhrani.skryjOknoVyhry();
    this.rozhrani.vycistiPlochu();
    this.rozhrani.nastavAktivniOkruh(null);
    this.rozhrani.povolRestart(false);
    this.rozhrani.updateStats(0, 0, NASTAVENI.POCET_UTVARU_V_KOLE);
    this.rozhrani.aktualizujCas(0);
    this.rozhrani.zobrazUvodniObrazovku(this._uzSeHralo ? this.okruh : null);
  }

  /**
   * Reakce na kliknutí / dotyk karty.
   * @param {Card} card
   */
  handleCardClick(card) {
    if (this.jeZamceno || this.jeDohrano || card.isMatched) return;

    // Opětovné kliknutí na vybranou kartu → odznačení
    if (card.isSelected) {
      this._zrusVyber(card);
      return;
    }

    this._vyber(card);
  }

  /**
   * Reakce na přetažení karty `zdroj` na kartu `cil` – vybere obě.
   * @param {Card} zdroj
   * @param {Card} cil
   */
  zpracujPusteniKarty(zdroj, cil) {
    if (this.jeZamceno || this.jeDohrano) return;
    if (!zdroj || !cil || zdroj === cil || zdroj.isMatched || cil.isMatched) return;

    if (!zdroj.isSelected) {
      // Pokud by se obě karty nevešly do trojice, začneme výběr znovu
      if (this.selectedCards.length >= 2) this._zrusCelyVyber();
      this._vyber(zdroj);
    }
    if (!cil.isSelected && !this.jeZamceno) {
      this._vyber(cil);
    }
  }

  /**
   * Vyhodnotí 3 vybrané karty – mají všechny stejné shapeId?
   * @returns {boolean} true = správná trojice
   */
  checkMatch() {
    if (this.selectedCards.length !== 3) return false;

    const trojice = this.selectedCards.slice();
    const prvniId = trojice[0].shapeId;
    const jeShoda = trojice.every((karta) => karta.shapeId === prvniId);

    if (jeShoda) {
      // ✔ ANO – zelená, uzamčení, +1 bod
      this.score += 1;
      trojice.forEach((karta) => karta.markCorrect(this.score));
      this.selectedCards = [];
      this.rozhrani.updateStats(this.score, this.errors, this.pocetTrojic);
      this.rozhrani.oznam(`Správně! ${trojice[0].udaje.name}. Spárováno ${this.score} z ${this.pocetTrojic}.`);

      if (this.score === this.pocetTrojic) this._ukonciHru();
    } else {
      // ✘ NE – červené probliknutí, +1 chyba, automatické odznačení
      this.errors += 1;
      this.jeZamceno = true;
      trojice.forEach((karta) => karta.markError());
      this.rozhrani.updateStats(this.score, this.errors, this.pocetTrojic);
      this.rozhrani.oznam('Tyto karty k sobě nepatří. Zkus to znovu.');

      this._pozdeji(() => {
        trojice.forEach((karta) => karta.resetCard());
        this.selectedCards = [];
        this.jeZamceno = false;
      }, NASTAVENI.DOBA_CHYBY_MS);
    }

    return jeShoda;
  }

  /** Restart: nové zamíchání ve stejném okruhu. */
  resetGame() {
    this.initGame(this.okruh);
  }

  /* ------------------------------------------------------------------------
     Pomocné (soukromé) metody
     --------------------------------------------------------------------- */

  _vyber(karta) {
    if (this.selectedCards.length >= 3) return;
    karta.oznacJakoVybranou();
    this.selectedCards.push(karta);
    if (this.selectedCards.length === 3) this.checkMatch();
  }

  _zrusVyber(karta) {
    karta.resetCard();
    this.selectedCards = this.selectedCards.filter((k) => k !== karta);
  }

  _zrusCelyVyber() {
    this.selectedCards.forEach((karta) => karta.resetCard());
    this.selectedCards = [];
  }

  /** Náhodný výběr útvarů podle okruhu (MIX = 2D i 3D zároveň). */
  _vyberUtvary(okruh) {
    const pocet = NASTAVENI.POCET_UTVARU_V_KOLE;
    const rovinne = zamichej(this.utvary.filter((u) => u.category === '2D'));
    const prostorove = zamichej(this.utvary.filter((u) => u.category === '3D'));

    if (okruh === '2D') return rovinne.slice(0, pocet);
    if (okruh === '3D') return prostorove.slice(0, pocet);

    // MIX: přibližně napůl, náhodně ve prospěch 2D nebo 3D
    const polovina = Math.random() < 0.5 ? Math.floor(pocet / 2) : Math.ceil(pocet / 2);
    const pocet2D = Math.min(polovina, rovinne.length);
    const pocet3D = Math.min(pocet - pocet2D, prostorove.length);
    return zamichej([...rovinne.slice(0, pocet2D), ...prostorove.slice(0, pocet3D)]);
  }

  _ukonciHru() {
    this.jeDohrano = true;
    this._zastavCasomiru();
    this._pozdeji(() => {
      this.rozhrani.showWinModal({
        sekundy: this.uplynuloSekund,
        chyby: this.errors,
        celkem: this.pocetTrojic,
      });
    }, NASTAVENI.PRODLEVA_VYHRY_MS);
  }

  _spustCasomiru() {
    if (this._idCasovace !== null || this.jeDohrano) return;
    this.casStartu = Date.now();
    this.uplynuloSekund = 0;
    // každou čtvrtsekundu zkontrolujeme, zda už uběhla další celá sekunda
    this._idCasovace = window.setInterval(() => this._tik(), 250);
  }

  _tik() {
    const sekundy = Math.floor((Date.now() - this.casStartu) / 1000);
    if (sekundy !== this.uplynuloSekund) {
      this.uplynuloSekund = sekundy;
      this.rozhrani.aktualizujCas(sekundy);
    }
  }

  _zastavCasomiru() {
    if (this._idCasovace !== null) {
      this._tik(); // přesný konečný čas
      window.clearInterval(this._idCasovace);
      this._idCasovace = null;
    }
  }

  /** setTimeout, který se při nové hře spolehlivě zruší. */
  _pozdeji(funkce, ms) {
    const id = window.setTimeout(() => {
      this._cekajiciCasovace = this._cekajiciCasovace.filter((t) => t !== id);
      funkce();
    }, ms);
    this._cekajiciCasovace.push(id);
  }

  _zrusCekajiciCasovace() {
    this._cekajiciCasovace.forEach((id) => window.clearTimeout(id));
    this._cekajiciCasovace = [];
  }
}

/* =============================================================================
   7) SPUŠTĚNÍ APLIKACE
   -----------------------------------------------------------------------------
   Tady se všechny části propojí: z databáze vzniknou objekty Shape,
   vytvoří se rozhraní (View) a herní engine (Controller).
   ============================================================================= */
(function spusteni() {
  const start = () => {
    const utvary = DATABAZE_UTVARU.map((zaznam) => new Shape(zaznam));
    const rozhrani = new UIManager();
    const hra = new GameEngine(rozhrani, utvary);

    rozhrani.propojOvladani({
      priVyberuOkruhu: (okruh) => hra.initGame(okruh),
      priRestartu: () => hra.resetGame(),
      priNoveHre: () => hra.zobrazVyberOkruhu(), // zpět na výběr okruhu
    });

    // Podle diagramu: Start → nejdřív výběr okruhu, karty až potom
    hra.zobrazVyberOkruhu();

    // Zpřístupnění pro ladění v konzoli prohlížeče (F12), např. GeoMatch.hra.score
    window.GeoMatch = { hra, rozhrani, utvary, NASTAVENI };
  };

  // Pokud se stránka ještě načítá, počkáme na ni; jinak spustíme hned
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
