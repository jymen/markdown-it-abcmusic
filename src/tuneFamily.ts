/**
 * The tune's tradition, read from its ABC, as AbcMusicStudio reads it (its `src/utils/sounds/session/StyleGuesser.ts`,
 * `guessStyleFromAbc`): only the family is kept here, since all a markdown block uses it for is the title font
 * (`TITLE_FONT_BY_FAMILY`). The order of the tests and every keyword are the app's.
 */

/** Places that make a tune Québécois or Maritime when an origin field names them. */
const QUEBEC_ORIGINS = [
  "québec",
  "quebec",
  "québécois",
  "quebecois",
  "canada",
  "canadien",
  "canadian",
  "acadie",
  "acadien",
  "acadian",
  "gaspésie",
  "gaspesie",
  "montréal",
  "montreal",
  "cape breton",
  "nouveau-brunswick",
  "new brunswick",
  "nova scotia",
];

/** Origin, source, book, discography and history: where a transcriber says a tune comes from. */
const ORIGIN_FIELDS = /^[OSBDH]:\s*(.+)$/gim;

/**
 * True when a title reads as French: an article or preposition as a word, or a
 * French accent. á, í, ó, ú and é are left out on purpose — they are the Irish
 * fada, and "Port na bPúcaí" must stay Irish.
 */
function looksFrench(title: string): boolean {
  return (
    /(^|[\s'’])(le|la|les|du|des|de|d|à|au|aux|chez|sur|un|une)(?=[\s'’]|$)/.test(title) || /[èêëàâçîïôûù]/.test(title)
  );
}

/**
 * Given names that, on a composer of a reel or jig, point to Québec. Only
 * names an Irish or Scottish composer would not carry: no Michel, Paul or
 * plain Louis. A hyphenated given name (Jean-Claude, Marie-Hélène) counts on
 * its own, see looksFrenchComposer.
 */
const FRENCH_GIVEN_NAMES = new Set([
  "jean",
  "pierre",
  "réjean",
  "rejean",
  "gilles",
  "andré",
  "rené",
  "gaston",
  "yves",
  "isidore",
  "philippe",
  "normand",
  "aimé",
  "adélard",
  "adelard",
  "édouard",
  "gérard",
  "lucien",
  "rosaire",
  "wilfrid",
  "fernand",
  "jacques",
  "françois",
  "benoît",
  "sylvain",
  "ti-jean",
  "ovila",
  "omer",
  "honoré",
  "théodore",
  "napoléon",
  "alphonse",
  "jos",
]);

/** True when the C: line names a composer with a French given name (Jean-Claude Mirandette). */
function looksFrenchComposer(composer: string): boolean {
  const given = composer.trim().split(/[\s,]+/)[0] ?? "";
  return /^[a-zàâçéèêëîïôûù]+-[a-zàâçéèêëîïôûù]+$/.test(given) || FRENCH_GIVEN_NAMES.has(given);
}

/**
 * Words that place a tune in the United States when its composer or origin
 * fields carry them: "Traditional Southern Fiddle Folk Song", "O:Kentucky".
 * Whole words only, so "Georgia" (also a country) and "America" inside a
 * longer word are left out.
 */
const AMERICAN_ORIGIN = new RegExp(
  `\\b(${[
    "american",
    "america",
    "usa",
    "u\\.s\\.a",
    "united states",
    "appalachia",
    "appalachian",
    "southern",
    "kentucky",
    "virginia",
    "west virginia",
    "tennessee",
    "carolina",
    "ozarks?",
    "arkansas",
    "missouri",
    "texas",
    "mississippi",
    "alabama",
    "blue ridge",
    "bluegrass",
    "old-time",
    "old time",
    "oldtime",
  ].join("|")})\\b`,
);

/**
 * Old-time and bluegrass standards whose title alone says where they come
 * from. Only titles no Irish, Scottish or Québec tune shares: no "Soldier's
 * Joy", "Fisher's Hornpipe" or "Whiskey Before Breakfast".
 */
const AMERICAN_TITLES = [
  "old joe clark",
  "cripple creek",
  "sally goodin",
  "sally goodwin",
  "arkansas travel",
  "angeline the baker",
  "angelina baker",
  "cumberland gap",
  "salt creek",
  "bile them cabbage",
  "bile 'em cabbage",
  "boil them cabbage",
  "turkey in the straw",
  "sally ann",
  "black mountain rag",
  "forked deer",
  "shady grove",
  "cluck old hen",
  "foggy mountain breakdown",
  "ragtime annie",
  "billy in the low",
  "golden slippers",
  "wildwood flower",
  "big sciota",
  "cotton eyed joe",
  "cotton-eyed joe",
  "sourwood mountain",
  "east tennessee blues",
  "old molly hare",
  "sail away ladies",
  "leather britches",
  "chinquapin hunting",
  "liza jane",
  "john hardy",
  "soppin' the gravy",
  "bonaparte crossing the rhine",
  "grey eagle",
  "gray eagle",
  "western country",
  "june apple",
  "elzic's farewell",
  "train 45",
];

/** The tune's 5-string banjo, from the app's part or tab tags (docs/SCORE-PARTS.md). */
const FIVE_STRING_BANJO = /^%abcms:(part\b.*\binstrument=fiveStringBanjo\b|tab\b.*\binstrument=banjo5\b)/m;

/**
 * A three-finger roll written in the banjo's tab: the right hand's thumb,
 * index and middle (`_p`, `_i`, `_m` in an `%abcms:tab` positions line) is
 * Scruggs picking, the bluegrass style.
 */
const SCRUGGS_FINGERING = /^%abcms:tab\s+(?![a-z]+=).*\d_[pim]\b/m;

/** A K: line in the Mixolydian mode: "K:Amix", "K:D Mixolydian". */
const MIXOLYDIAN_KEY = /^K:\s*[A-G][#b]?\s*mix/im;

/**
 * What says a tune is American old-time or bluegrass when its R: names no
 * tradition: its composer or origin, its title, its 5-string banjo, or a
 * Mixolydian tune in 2/4 (the old-time reel's key and meter; an Irish polka is
 * major). Null when none does.
 */
function americanEvidence(
  abc: string,
  title: string,
  composer: string,
  origin: string,
  meter: string,
  rhythm: string,
): { bluegrass: boolean } | null {
  const banjo = FIVE_STRING_BANJO.test(abc);
  const placed = AMERICAN_ORIGIN.test(`${composer} ${origin}`);
  const known = AMERICAN_TITLES.some((name) => title.includes(name));
  const mixolydianTwoFour = rhythm === "" && meter === "2/4" && MIXOLYDIAN_KEY.test(abc);
  if (!(banjo || placed || known || mixolydianTwoFour)) return null;
  return { bluegrass: (banjo && SCRUGGS_FINGERING.test(abc)) || `${composer} ${origin}`.includes("bluegrass") };
}

/** The style a musician picked for the score in AbcMusicStudio (`%abcms:backing family=… style=…`). */
const BACKING_DIRECTIVE = /^[ \t]*%abcms:backing[ \t]+(.*)$/m;
const FAMILY_SETTING = /(?:^|\s)family=(\S+)/;
const STYLE_SETTING = /(?:^|\s)style=(\S+)/;

/** The families the app knows. */
const FAMILIES = new Set(["irish", "scottish", "breton", "canadian", "american", "cajun", "english", "world"]);

function chosenFamily(abc: string): string | null {
  const line = abc.match(BACKING_DIRECTIVE)?.[1];
  if (!line) {
    return null;
  }
  const familyId = line.match(FAMILY_SETTING)?.[1];
  return familyId && STYLE_SETTING.test(line) && FAMILIES.has(familyId) ? familyId : null;
}

const R_FIELD = /^R:\s*(.+)$/im;
const T_FIELD = /^T:\s*(.+)$/im;
const C_FIELD = /^C:\s*(.+)$/im;
const M_FIELD = /^M:\s*(.+)$/im;
const IRELAND = /\b(ireland|irish|éire|eire)\b/;

/** The family of the tune (`irish`, `breton`, `american`…), or `unknown` when nothing says. */
export function tuneFamily(abc: string): string {
  return guessFamily(abc) ?? "unknown";
}

function guessFamily(abc: string): string | null {
  if (!abc) {
    return null;
  }
  const chosen = chosenFamily(abc);
  if (chosen) {
    return chosen;
  }
  const rhythm = (abc.match(R_FIELD)?.[1] ?? "").toLowerCase().trim();
  const title = (abc.match(T_FIELD)?.[1] ?? "").toLowerCase().trim();
  const composer = (abc.match(C_FIELD)?.[1] ?? "").toLowerCase();
  const meter = (abc.match(M_FIELD)?.[1] ?? "").trim();
  const combined = `${rhythm} ${title}`;
  const has = (...words: string[]) => words.some((w) => combined.includes(w));
  const origin = [...abc.matchAll(ORIGIN_FIELDS)].map((m) => (m[1] ?? "").toLowerCase()).join(" ");
  const fromIreland = IRELAND.test(origin);
  const fromQuebec = !fromIreland && QUEBEC_ORIGINS.some((place) => origin.includes(place));
  const reelOrJigMeter = ["4/4", "C", "2/2", "C|", "6/8"].includes(meter);
  const reelOrJig = has("reel", "jig", "gigue") || (rhythm === "" && reelOrJigMeter);
  const frenchDanceTitle = !fromIreland && looksFrench(title) && reelOrJig;
  const frenchComposer = !fromIreland && looksFrenchComposer(composer) && reelOrJig;

  if (
    has(
      "breton",
      "an dro",
      "hanter dro",
      "gavotte",
      "laridé",
      "laride",
      "ridée",
      "ridee",
      "plinn",
      "fisel",
      "passepied",
    )
  ) {
    return "breton";
  }
  if (has("cajun", "zydeco", "juré", "jure", "swamp")) {
    return "cajun";
  }
  if (
    fromQuebec ||
    frenchDanceTitle ||
    frenchComposer ||
    has(
      "québec",
      "quebec",
      "québécois",
      "quebecois",
      "cape breton",
      "gigue",
      "canadien",
      "canadienne",
      "reel de ",
      "reel du ",
      "jig de ",
      "jig du ",
    )
  ) {
    return "canadian";
  }
  if (has("scottish", "scotland", "strathspey", "ceili", "ceilidh") && !has("irish", "ireland")) {
    return "scottish";
  }
  if (has("bluegrass", "old-time", "old time", "oldtime", "appalachian", "blues", "clawhammer")) {
    return "american";
  }
  // A jig meter is left to the Irish reading: old-time has no jig.
  const american =
    fromIreland || meter === "6/8" || meter === "9/8"
      ? null
      : americanEvidence(abc, title, composer, origin, meter, rhythm);
  if (american) {
    return "american";
  }
  if (has("english", "morris", "england")) {
    return "english";
  }
  if (
    has(
      "freylekhs",
      "klezmer",
      "bulgar",
      "balkan",
      "rumba",
      "clave",
      "samba",
      "bossa",
      "baiao",
      "baião",
      "reggae",
      "afrobeat",
      "polska",
      "schottis",
      "schottische",
    )
  ) {
    return "world";
  }
  if (has("slip jig", "slip-jig", "slide", "hornpipe", "mazurka", "barndance", "polka", "jig", "reel", "waltz")) {
    return "irish";
  }
  if (["6/8", "9/8", "3/4", "2/4", "4/4", "C"].includes(meter)) {
    return "irish";
  }
  if (meter === "7/8") {
    return "world";
  }
  return null;
}
