// Which language one thought is written in, so its suggestions can be written in the same one
// (item 158; principles row 7, recognising beats recalling: a next step in a language the person
// did not write in has to be translated before it is recognised).
//
// Simple and deterministic, and conservative: English unless the thought clearly says otherwise.
// Chinese and Japanese go by script (kana means Japanese). The Latin-script languages go by small
// lists of short common words, a few letters only they use, and their abstract-noun endings; a
// language wins only with two or more such hits (one of them more than an article English keeps
// in names), more than any other language and more than twice the English words in the text.
// A tie, a single hit or no signal is English.

export type Lang = "en" | "es" | "fr" | "de" | "pt" | "it" | "nl" | "zh" | "ja";
type Latin = Exclude<Lang, "en" | "zh" | "ja">;

/**
 * Common words of each language. A word that is also everyday English ("die", "per", "con",
 * "son", "no", "on", "an", "so", "also", "plus") is left out, so an English note is never counted
 * as foreign; Dutch keeps "we" and "is", which a Dutch thought needs and an English one cannot
 * win with alone. A word two languages share counts for both.
 */
const WORDS: Record<Latin | "en", string> = {
  en: "the and of to is are we it this that for with be our not but you they at by from if will can do more than have has was what why how should must because so let's would could i my your their its there all an or on in",
  es: "el la los las un una y que de en es del al se lo más pero muy porque como está hay sí ya también cuando esto este esta nosotros nuestro nuestra nadie todo todos para por hasta deberíamos debemos debería tenemos hacer ser así eso tanto",
  fr: "le la les un une des du et est que qui pour dans pas ne nous vous sur avec mais ce cette il elle au aux être très parce qu donc faut devrions devons devrait puisque doit tout tous avant en de",
  de: "der das und ist nicht wir ein eine einen mit zu für auf sie es im den dem von sich auch weil sollten sollte müssen wenn aber oder noch nur mehr schon kein keine über alles bei uns deshalb daher deswegen darum",
  pt: "o os um uma e que de do em para com na mais mas por isso nós você é também porque devemos deveríamos devia precisamos portanto já não está muito",
  it: "il lo la gli le un una e è di che non del della nel sono molto ma anche perché questo questa noi dobbiamo dovremmo dovrebbe bisogna poiché quindi dunque già col ci più tutto tutti",
  nl: "we is de het een en van niet wij dat met voor op te zijn ook maar omdat moeten dit geen nog naar bij wat dus laten zouden",
};
/**
 * Articles and particles that English keeps in names ("Los Angeles", "El Paso", "Van der Berg",
 * "Tour de France"): they count only beside a stronger sign of the language.
 */
const NAME_WORDS = new Set("el la los las le les de del della di da du des den der dem das van het lo il o os do dos".split(" "));
const wordSets = Object.fromEntries(Object.entries(WORDS).map(([lang, words]) => [lang, new Set(words.split(" "))])) as Record<Latin | "en", Set<string>>;

/** Letters (or marks) that only some of these languages use: one hit for each that has any. */
const LETTERS: Partial<Record<Latin, RegExp>> = {
  es: /[ñ¿¡]/u,
  fr: /[œçêëîûÿ]/u,
  de: /[ßäöü]/u,
  pt: /[ãõç]/u,
  it: /[òì]/u,
};

/**
 * Abstract-noun endings, each on a stem of three letters or more (so "mismo" and "jung" are not
 * counted). They are a language hint, and the short-abstract-claim cue reads them.
 */
export const ABSTRACT_ENDINGS: Record<Latin, string> = {
  es: "ción|dad|ismo|eza|ancia|encia|anza",
  fr: "tion|ité|isme|ance|ence",
  de: "ung|heit|keit|ismus|schaft",
  pt: "ção|dade|ismo|ância|ência|eza",
  it: "zione|ità|ismo|anza|enza",
  nl: "heid|isme|teit",
};
const endingOf = Object.fromEntries(
  Object.entries(ABSTRACT_ENDINGS).map(([lang, endings]) => [lang, new RegExp(`^\\p{L}{3,}(?:${endings})$`, "u")]),
) as Record<Latin, RegExp>;

const LATIN: Latin[] = ["es", "fr", "de", "pt", "it", "nl"];

/** The language of one thought: one of the eight it can tell, or English. */
export function thoughtLanguage(text: string): Lang {
  const t = text.normalize("NFC").toLowerCase();
  // Chinese and Japanese, written without spaces: by script, when it is most of the text.
  const kana = (t.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu) ?? []).length;
  const han = (t.match(/\p{Script=Han}/gu) ?? []).length;
  const latin = (t.match(/\p{Script=Latin}/gu) ?? []).length;
  if (kana + han > 0) return (kana + han) * 2 >= latin ? (kana > 0 ? "ja" : "zh") : "en";
  const words = new Set(t.match(/\p{L}+/gu) ?? []);
  const english = [...words].filter((w) => wordSets.en.has(w)).length;
  const scores = LATIN.map((lang) => {
    const weak = [...words].filter((w) => wordSets[lang].has(w) && NAME_WORDS.has(w)).length;
    const strong =
      [...words].filter((w) => wordSets[lang].has(w) && !NAME_WORDS.has(w)).length +
      (LETTERS[lang]?.test(t) ? 1 : 0) +
      [...words].filter((w) => endingOf[lang].test(w)).length;
    return { lang, score: strong ? strong + weak : 0 };
  }).sort((a, b) => b.score - a.score);
  const [best, next] = scores;
  // Two hits or more, ahead of every other language, and well ahead of the English words.
  return best.score >= 2 && best.score > next.score && best.score > 2 * english ? best.lang : "en";
}

/** A line of at least this many words, or Chinese or Japanese characters, can speak for itself. */
const OWN_LANGUAGE_WORDS = 4;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/**
 * The language of material made of several texts (several cards, a frame's name and what it holds,
 * a record's fields, a dataset's title, columns and values), read as one text so that short
 * pieces add up. Mixed material is English, as unclear material is for one thought (item 180): a
 * line long enough to speak for itself must not read as another language, nor hold English words
 * and none of the material's own.
 */
/** Only the first lines of material are read for its language (item 191): enough to tell it, cheap on a big frame. */
export const MATERIAL_LINES = 60;

export function materialLanguage(texts: readonly string[]): Lang {
  const lines = texts.flatMap((t) => t.split(/\n+/)).map((l) => l.trim()).filter(Boolean).slice(0, MATERIAL_LINES);
  const lang = thoughtLanguage(lines.join("\n"));
  if (lang === "en") return "en";
  const mixed = lines.some((line) => {
    const words = line.normalize("NFC").toLowerCase().match(/\p{L}+/gu) ?? [];
    if (words.length < OWN_LANGUAGE_WORDS && (line.match(new RegExp(CJK, "gu")) ?? []).length < OWN_LANGUAGE_WORDS) return false;
    const own = thoughtLanguage(line);
    if (own !== "en") return own !== lang;
    const ownWords = lang === "zh" || lang === "ja" ? CJK.test(line) : words.some((w) => wordSets[lang].has(w));
    return !ownWords && words.some((w) => wordSets.en.has(w));
  });
  return mixed ? "en" : lang;
}

/**
 * Abstract nouns in Chinese and Japanese (item 181). Written without spaces, so a suffix cannot be
 * told from the end of one word and the start of the next ("天气变化快", the weather changes fast,
 * holds 变化 after 天气): nouns built with 性 or 化 are listed, and only 主义 / 主義 is read as a
 * suffix, on a stem of two characters. A katakana word with さ (シンプルさ) is the Japanese "-ness".
 * Simplified and traditional forms are both listed.
 */
// A listed noun followed by one of these starts a compound that names a thing or a place, not a
// claim: 文化祭 (school festival), 文化宫 (cultural palace), 透明胶带 (sticky tape), 自由行 (a
// self-guided trip), 自由が丘 (a district of Tokyo).
const COMPOUND = "(?![祭宫宮胶膠行丘館馆节節街路区區]|が丘)";
const ABSTRACT_CJK: Record<"zh" | "ja", RegExp> = {
  zh: new RegExp(`(?:价值|價值|质量|質量|品质|品質|自由|信任|透明|公平|文化|战略|戰略|愿景|願景|增长|增長|效率|体验|體驗|创新|創新|责任|責任|重要性|可靠性|灵活性|靈活性|一致性|可用性|安全性|稳定性|穩定性|简单性|簡單性|可持续性|可持續性|多样性|多樣性|必要性|可行性|数字化|數字化|现代化|現代化|自动化|自動化|全球化|个性化|個性化|标准化|標準化)${COMPOUND}|(?<=\\p{Script=Han}{2})(?:主义|主義)`, "u"),
  // A katakana word with さ, the long-vowel mark ー included; not さん (Mr. or Ms.) nor さえ (even).
  ja: new RegExp(`(?:価値|品質|自由|信頼|透明|公平|文化|戦略|ビジョン|成長|効率|体験|革新|責任|重要性|信頼性|柔軟性|一貫性|透明性|安全性|安定性|多様性|必要性|可能性|生産性|利便性|持続可能性|デジタル化|自動化|標準化|グローバル化)${COMPOUND}|(?<=\\p{Script=Han}{2})主義|\\p{Script=Katakana}[\\p{Script=Katakana}ー]{2,}さ(?![んえ])`, "u"),
};
/** A Chinese or Japanese thought of at most this many characters is short. */
export const SHORT_CJK = 10;

/** Whether a word of the thought ends like an abstract noun in its language (or, in Chinese and Japanese, is one). */
export function hasAbstractEnding(text: string, lang: Lang) {
  if (lang === "zh" || lang === "ja") return ABSTRACT_CJK[lang].test(text.normalize("NFC"));
  if (lang === "en") return false;
  return (text.normalize("NFC").toLowerCase().match(/\p{L}+/gu) ?? []).some((w) => endingOf[lang].test(w));
}

/** The suggestions, each written in every language the thought can be in. */
export type SuggestionKey =
  | "list" | "number" | "reason" | "proposal" | "abstract" | "missing" | "alternatives" | "holes" | "answer" | "change"
  // Several objects, a frame, a chart, a dataset and an imported record (item 180).
  | "compare" | "differ" | "common" | "groupCommon" | "groupMissing" | "shows" | "standsOut" | "explain"
  | "dataIn" | "dataChart" | "dataOdd" | "valid" | "defence";
const fr = (q: string) => `${q} ?`; // French puts a no-break space before "?"
export const SUGGESTIONS: Record<Lang, Record<SuggestionKey, string>> = {
  en: {
    list: "Which of these matters most?",
    number: "Where does this number come from?",
    reason: "What's the strongest objection?",
    proposal: "What would make this wrong?",
    abstract: "Give me a concrete example",
    missing: "What's missing?",
    alternatives: "Give me alternatives",
    holes: "Poke holes in this",
    answer: "Answer this",
    change: "What would change the answer?",
    compare: "Compare these",
    differ: "What dimensions do these differ on?",
    common: "What do they have in common?",
    groupCommon: "What do these have in common?",
    groupMissing: "What is missing from this group?",
    shows: "What does this show?",
    standsOut: "What stands out here?",
    explain: "What could explain this?",
    dataIn: "What is in this data?",
    dataChart: "What would be worth charting?",
    dataOdd: "What looks odd here?",
    valid: "Is this point valid?",
    defence: "Is the defence enough?",
  },
  es: {
    list: "¿Cuál de estos importa más?",
    number: "¿De dónde sale este número?",
    reason: "¿Cuál es la objeción más fuerte?",
    proposal: "¿Qué haría que esto fuera un error?",
    abstract: "Dame un ejemplo concreto",
    missing: "¿Qué falta?",
    alternatives: "Dame alternativas",
    holes: "Busca los puntos débiles",
    answer: "Responde a esto",
    change: "¿Qué cambiaría la respuesta?",
    compare: "Compáralos",
    differ: "¿En qué dimensiones se diferencian?",
    common: "¿Qué tienen en común?",
    groupCommon: "¿Qué tienen en común?",
    groupMissing: "¿Qué falta en este grupo?",
    shows: "¿Qué muestra esto?",
    standsOut: "¿Qué destaca aquí?",
    explain: "¿Qué podría explicar esto?",
    dataIn: "¿Qué hay en estos datos?",
    dataChart: "¿Qué valdría la pena graficar?",
    dataOdd: "¿Qué parece raro aquí?",
    valid: "¿Es válido este punto?",
    defence: "¿Es suficiente la defensa?",
  },
  fr: {
    list: fr("Lequel de ces points compte le plus"),
    number: fr("D'où vient ce chiffre"),
    reason: fr("Quelle est l'objection la plus forte"),
    proposal: fr("Qu'est-ce qui rendrait cela faux"),
    abstract: "Donne-moi un exemple concret",
    missing: fr("Que manque-t-il"),
    alternatives: "Propose-moi des alternatives",
    holes: "Cherche les failles",
    answer: "Réponds à ceci",
    change: fr("Qu'est-ce qui changerait la réponse"),
    compare: "Compare-les",
    differ: fr("Sur quelles dimensions diffèrent-ils"),
    common: fr("Qu'ont-ils en commun"),
    groupCommon: fr("Qu'ont-ils en commun"),
    groupMissing: fr("Que manque-t-il à ce groupe"),
    shows: fr("Que montre ceci"),
    standsOut: fr("Qu'est-ce qui ressort ici"),
    explain: fr("Qu'est-ce qui pourrait l'expliquer"),
    dataIn: fr("Que contiennent ces données"),
    dataChart: fr("Qu'est-ce qui mériterait un graphique"),
    dataOdd: fr("Qu'est-ce qui semble étrange ici"),
    valid: fr("Ce point est-il valable"),
    defence: fr("La défense suffit-elle"),
  },
  de: {
    list: "Was davon ist am wichtigsten?",
    number: "Woher kommt diese Zahl?",
    reason: "Was ist der stärkste Einwand?",
    proposal: "Was würde das widerlegen?",
    abstract: "Gib mir ein konkretes Beispiel",
    missing: "Was fehlt?",
    alternatives: "Gib mir Alternativen",
    holes: "Such die Schwachstellen",
    answer: "Beantworte das",
    change: "Was würde die Antwort ändern?",
    compare: "Vergleiche sie",
    differ: "In welchen Dimensionen unterscheiden sie sich?",
    common: "Was haben sie gemeinsam?",
    groupCommon: "Was haben sie gemeinsam?",
    groupMissing: "Was fehlt in dieser Gruppe?",
    shows: "Was zeigt das?",
    standsOut: "Was fällt hier auf?",
    explain: "Was könnte das erklären?",
    dataIn: "Was steckt in diesen Daten?",
    dataChart: "Was wäre ein Diagramm wert?",
    dataOdd: "Was wirkt hier seltsam?",
    valid: "Ist dieser Punkt stichhaltig?",
    defence: "Reicht die Verteidigung aus?",
  },
  pt: {
    list: "Qual destes importa mais?",
    number: "De onde vem esse número?",
    reason: "Qual é a objeção mais forte?",
    proposal: "O que tornaria isso errado?",
    abstract: "Dê um exemplo concreto",
    missing: "O que falta?",
    alternatives: "Dê alternativas",
    holes: "Aponte os pontos fracos",
    answer: "Responda a isso",
    change: "O que mudaria a resposta?",
    compare: "Compare-os",
    differ: "Em que dimensões eles diferem?",
    common: "O que eles têm em comum?",
    groupCommon: "O que eles têm em comum?",
    groupMissing: "O que falta neste grupo?",
    shows: "O que isto mostra?",
    standsOut: "O que se destaca aqui?",
    explain: "O que poderia explicar isto?",
    dataIn: "O que há nestes dados?",
    dataChart: "O que valeria a pena pôr em um gráfico?",
    dataOdd: "O que parece estranho aqui?",
    valid: "Este ponto é válido?",
    defence: "A defesa é suficiente?",
  },
  it: {
    list: "Quale di questi conta di più?",
    number: "Da dove viene questo numero?",
    reason: "Qual è l'obiezione più forte?",
    proposal: "Cosa lo renderebbe sbagliato?",
    abstract: "Dammi un esempio concreto",
    missing: "Cosa manca?",
    alternatives: "Dammi delle alternative",
    holes: "Trova i punti deboli",
    answer: "Rispondi a questo",
    change: "Cosa cambierebbe la risposta?",
    compare: "Confrontali",
    differ: "In quali dimensioni differiscono?",
    common: "Cosa hanno in comune?",
    groupCommon: "Cosa hanno in comune?",
    groupMissing: "Cosa manca a questo gruppo?",
    shows: "Cosa mostra questo?",
    standsOut: "Cosa salta all'occhio qui?",
    explain: "Cosa potrebbe spiegarlo?",
    dataIn: "Cosa c'è in questi dati?",
    dataChart: "Cosa converrebbe mettere in un grafico?",
    dataOdd: "Cosa sembra strano qui?",
    valid: "Questo punto è valido?",
    defence: "La difesa basta?",
  },
  nl: {
    list: "Wat hiervan is het belangrijkst?",
    number: "Waar komt dit getal vandaan?",
    reason: "Wat is het sterkste tegenargument?",
    proposal: "Wat zou dit onjuist maken?",
    abstract: "Geef me een concreet voorbeeld",
    missing: "Wat ontbreekt er?",
    alternatives: "Geef me alternatieven",
    holes: "Zoek de zwakke plekken",
    answer: "Beantwoord dit",
    change: "Wat zou het antwoord veranderen?",
    compare: "Vergelijk ze",
    differ: "Op welke dimensies verschillen ze?",
    common: "Wat hebben ze gemeen?",
    groupCommon: "Wat hebben ze gemeen?",
    groupMissing: "Wat ontbreekt er in deze groep?",
    shows: "Wat laat dit zien?",
    standsOut: "Wat valt hier op?",
    explain: "Wat zou dit kunnen verklaren?",
    dataIn: "Wat zit er in deze data?",
    dataChart: "Wat is het waard om in een grafiek te zetten?",
    dataOdd: "Wat lijkt hier vreemd?",
    valid: "Klopt dit punt?",
    defence: "Is de verdediging genoeg?",
  },
  zh: {
    list: "这些里哪个最重要？",
    number: "这个数字从哪里来？",
    reason: "最有力的反对意见是什么？",
    proposal: "什么会证明这是错的？",
    abstract: "给我一个具体的例子",
    missing: "缺了什么？",
    alternatives: "给我几个替代方案",
    holes: "找找漏洞",
    answer: "回答这个问题",
    change: "什么会改变答案？",
    compare: "比较一下",
    differ: "它们在哪些维度上不同？",
    common: "它们有什么共同点？",
    groupCommon: "它们有什么共同点？",
    groupMissing: "这一组还缺了什么？",
    shows: "这显示了什么？",
    standsOut: "这里有什么突出的？",
    explain: "什么能解释这一点？",
    dataIn: "这些数据里有什么？",
    dataChart: "什么值得画成图表？",
    dataOdd: "这里有什么看起来不对劲？",
    valid: "这个观点成立吗？",
    defence: "这个辩护够不够？",
  },
  ja: {
    list: "この中で一番大事なのはどれ？",
    number: "この数字の根拠は？",
    reason: "一番強い反論は？",
    proposal: "どうなればこれは間違いになる？",
    abstract: "具体例をください",
    missing: "何が足りない？",
    alternatives: "別の案をください",
    holes: "穴を探して",
    answer: "これに答えて",
    change: "何が変われば答えが変わる？",
    compare: "比べてください",
    differ: "どんな観点で違う？",
    common: "共通点は？",
    groupCommon: "共通点は？",
    groupMissing: "このグループに足りないものは？",
    shows: "これは何を示している？",
    standsOut: "ここで目立つのは？",
    explain: "何がこれを説明できる？",
    dataIn: "このデータには何がある？",
    dataChart: "何をグラフにする価値がある？",
    dataOdd: "ここでおかしく見えるのは？",
    valid: "この指摘は妥当？",
    defence: "この反論で十分？",
  },
};
