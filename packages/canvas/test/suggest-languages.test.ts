import { describe, expect, it } from "vitest";
import { startersFor, starters as englishStarters, textCue } from "../src/ask-rules";
import { suggestSize, suggestionsFor } from "../src/suggest";

// Item 158: a thought's suggestions are written in the language the thought is written in
// (principles row 7). Fixed texts, one per language; English otherwise.
const card = (text: string) => ({ type: "card", text });
const nb = " "; // French puts a no-break space before "?"

describe("a thought's cue and next steps are in its own language", () => {
  it.each([
    // [language, thought, cue, first usual step, second usual step]
    ["es", "Deberíamos lanzar en marzo porque empieza la temporada", "¿Cuál es la objeción más fuerte?", "¿Qué falta?", "Dame alternativas"],
    ["es", "Tenemos que quitar el plan gratis", "¿Qué haría que esto fuera un error?", "¿Qué falta?", "Dame alternativas"],
    ["fr", "Il faut supprimer le plan gratuit pour les équipes", `Qu'est-ce qui rendrait cela faux${nb}?`, `Que manque-t-il${nb}?`, "Propose-moi des alternatives"],
    ["fr", "Nous lançons en mars parce que la saison commence", `Quelle est l'objection la plus forte${nb}?`, `Que manque-t-il${nb}?`, "Propose-moi des alternatives"],
    ["de", "Wir sollten den kostenlosen Plan streichen", "Was würde das widerlegen?", "Was fehlt?", "Gib mir Alternativen"],
    ["de", "Wir starten im März, weil die Saison beginnt", "Was ist der stärkste Einwand?", "Was fehlt?", "Gib mir Alternativen"],
    ["pt", "Devemos lançar em março porque a temporada começa", "Qual é a objeção mais forte?", "O que falta?", "Dê alternativas"],
    ["it", "Dovremmo eliminare il piano gratuito per tutti", "Cosa lo renderebbe sbagliato?", "Cosa manca?", "Dammi delle alternative"],
    ["nl", "We moeten het gratis plan schrappen voor de teams", "Wat zou dit onjuist maken?", "Wat ontbreekt er?", "Geef me alternatieven"],
    ["zh", "按席位收费，因为成本随团队增长", "最有力的反对意见是什么？", "缺了什么？", "给我几个替代方案"],
    ["ja", "無料プランはやめるべきだ", "どうなればこれは間違いになる？", "何が足りない？", "別の案をください"],
  ])("%s: %s", (_lang, text, cue, first, second) => {
    expect(textCue(text)).toBe(cue);
    expect(startersFor([card(text)])).toEqual([cue, first, second]);
  });

  it("numbers and lists are asked about in the thought's language", () => {
    expect(textCue("La tasa de abandono es del 4% al mes")).toBe("¿De dónde sale este número?");
    expect(textCue("Die Abwanderung liegt bei 4 % im Monat")).toBe("Woher kommt diese Zahl?");
    expect(textCue("Le prix\nLes délais\nLa qualité du support")).toBe(`Lequel de ces points compte le plus${nb}?`);
    expect(textCue("流失率每月是4%")).toBe("这个数字从哪里来？");
    expect(textCue("解約率は月に4%です")).toBe("この数字の根拠は？");
  });

  it("a plain thought gets the usual next steps in its language", () => {
    expect(startersFor([card("Cobrar por asiento en lugar de por equipo")])).toEqual(["¿Qué falta?", "Dame alternativas", "Busca los puntos débiles"]);
    expect(startersFor([card("Ein Preis für das ganze Team und nicht pro Platz")])).toEqual(["Was fehlt?", "Gib mir Alternativen", "Such die Schwachstellen"]);
  });

  it("a question is answered in its language, a full-width question mark included", () => {
    expect(startersFor([card("¿Deberíamos cobrar por asiento?")])).toEqual(["Responde a esto", "¿Qué cambiaría la respuesta?", "Dame alternativas"]);
    expect(startersFor([card("Sollten wir pro Platz abrechnen?")])).toEqual(["Beantworte das", "Was würde die Antwort ändern?", "Gib mir Alternativen"]);
    expect(startersFor([card("我们应该按席位收费吗？")])).toEqual(["回答这个问题", "什么会改变答案？", "给我几个替代方案"]);
  });

  it("the person's suggestions on the board follow (at most two)", () => {
    const sel = [{ type: "card", text: "Deberíamos lanzar en marzo porque empieza la temporada", byPerson: true }];
    expect(suggestionsFor(sel)).toEqual(["¿Cuál es la objeción más fuerte?", "¿Qué falta?"]);
  });
});

describe("a short abstract claim is read in the Romance and Germanic languages", () => {
  it.each([
    ["es", "La simplicidad importa", "Dame un ejemplo concreto"],
    ["es", "La libertad y la confianza", "Dame un ejemplo concreto"],
    ["fr", "La simplicité avant tout", "Donne-moi un exemple concret"],
    ["fr", "La communication est la clé", "Donne-moi un exemple concret"],
    ["de", "Die Freiheit ist wichtig", "Gib mir ein konkretes Beispiel"],
    ["de", "Zuverlässigkeit über alles", "Gib mir ein konkretes Beispiel"],
    ["pt", "A qualidade é o que importa", "Dê um exemplo concreto"],
    ["it", "La semplicità è tutto", "Dammi un esempio concreto"],
    ["nl", "Eenvoud en duidelijkheid zijn het belangrijkst", "Geef me een concreet voorbeeld"],
  ])("%s: %s", (_lang, text, cue) => expect(textCue(text)).toBe(cue));

  it("a long thought is not a short claim, in any language", () => {
    expect(textCue("La simplicidad importa cuando el equipo crece y hay más clientes nuevos")).toBeUndefined();
  });
});

describe("English otherwise", () => {
  it("short English notes never change language, even with a foreign-looking word", () => {
    for (const text of [
      "Charge per seat",
      "El Salvador office opening",
      "La Liga sponsorship",
      "Café meetups",
      "Young teams matter",
      "Weilheim office opening",
      "Die Hard night",
      "Ship the demo on Monday",
      "Pasta night",
      "Los Angeles and Las Vegas",
      "El Paso de Robles",
      "Cirque du Soleil tickets",
      "Van der Berg deal",
      "We ship it on Monday",
      "Is the onboarding too long",
    ]) {
      expect(textCue(text), text).toBeUndefined();
      expect(startersFor([card(text)]), text).toEqual(englishStarters);
    }
    expect(textCue("We should drop the free plan")).toBe("What would make this wrong?");
    expect(textCue("Simplicity matters")).toBe("Give me a concrete example");
    expect(startersFor([card("Should we charge per seat?")])[0]).toBe("Answer this");
  });

  it("mixed or undetectable text stays English", () => {
    // An English sentence quoting a little Spanish.
    expect(textCue("We should say hasta la vista to the free plan")).toBe("What would make this wrong?");
    // One Spanish word and nothing else to go on.
    expect(startersFor([card("Libertad")])).toEqual(englishStarters);
    // Mostly English with two Chinese characters.
    expect(textCue("We should ship it 因为")).toBe("What's the strongest objection?");
    // Numbers alone.
    expect(textCue("42")).toBe("Where does this number come from?");
  });

  it("several objects and records are in their language too (item 180), an empty frame in English", () => {
    expect(startersFor([card("Deberíamos subir el precio"), card("Deberíamos bajar el precio")])[0]).toBe("Compáralos");
    expect(startersFor([{ type: "frame", text: "" }])[0]).toBe("What do these have in common?");
    expect(startersFor([card("Deberíamos subir el precio")], true)[0]).toBe("¿Es válido este punto?");
  });
});

describe("room for wide characters", () => {
  it("a Chinese or Japanese suggestion gets the width its characters take", () => {
    // Each of these characters is about twice as wide as a Latin letter.
    expect(suggestSize(["最有力的反对意见是什么？"]).w).toBeGreaterThan(suggestSize(["abcdefghijkl"]).w * 1.6);
  });
});
