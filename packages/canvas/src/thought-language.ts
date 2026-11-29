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

/** Whether a word of the thought ends like an abstract noun in its language. */
export function hasAbstractEnding(text: string, lang: Lang) {
  if (lang === "en" || lang === "zh" || lang === "ja") return false;
  return (text.normalize("NFC").toLowerCase().match(/\p{L}+/gu) ?? []).some((w) => endingOf[lang].test(w));
}

/** The suggestions, each written in every language the thought can be in. */
export type SuggestionKey = "list" | "number" | "reason" | "proposal" | "abstract" | "missing" | "alternatives" | "holes" | "answer" | "change";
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
  },
};
