import { describe, expect, it } from "vitest";
import { recordStarters, startersFor } from "../src/ask-rules";
import { datasetWords, suggestionsFor } from "../src/suggest";
import { SUGGESTIONS, materialLanguage } from "../src/thought-language";

// Item 180: suggestions on several objects, a frame, a chart, a dataset or an imported record are
// written in the language of the material (principles row 7), read from what is selected and what
// it holds. Mixed or unclear material stays English.
const card = (text: string) => ({ type: "card", text });
const nb = "\u00a0"; // French puts a no-break space before "?"

describe("several objects are compared in their language", () => {
  it.each([
    ["es", ["Cobrar por asiento en lugar de por equipo", "Un precio fijo para toda la empresa"], ["Compáralos", "¿En qué dimensiones se diferencian?", "¿Qué tienen en común?"]],
    ["fr", ["Facturer par siège plutôt que par équipe", "Un prix fixe pour toute l'entreprise"], ["Compare-les", `Sur quelles dimensions diffèrent-ils${nb}?`, `Qu'ont-ils en commun${nb}?`]],
    ["de", ["Pro Platz abrechnen und nicht pro Team", "Ein fester Preis für die ganze Firma"], ["Vergleiche sie", "In welchen Dimensionen unterscheiden sie sich?", "Was haben sie gemeinsam?"]],
    ["zh", ["按席位收费", "整个公司一个固定价格"], ["比较一下", "它们在哪些维度上不同？", "它们有什么共同点？"]],
    ["ja", ["席ごとに課金する", "会社全体で一つの固定価格にする"], ["比べてください", "どんな観点で違う？", "共通点は？"]],
  ])("%s", (_lang, texts, expected) => {
    expect(startersFor(texts.map(card))).toEqual(expected);
  });

  it("two short words that alone say nothing are read together", () => {
    // Each card is short; together they say Spanish clearly.
    expect(startersFor([card("el precio por asiento"), card("la empresa entera")])[0]).toBe("Compáralos");
  });

  it("English, mixed or unclear material stays English", () => {
    const english = ["Compare these", "What dimensions do these differ on?", "What do they have in common?"];
    expect(startersFor([card("Charge per seat"), card("One flat price for the company")])).toEqual(english);
    expect(startersFor([card("Charge per seat instead of per team"), card("Un precio fijo para toda la empresa")])).toEqual(english);
    expect(startersFor([card("A"), card("B")])).toEqual(english);
    expect(startersFor([card("Cobrar por asiento en lugar de por equipo"), card("Pro Platz abrechnen und nicht pro Team")])).toEqual(english);
    expect(startersFor([card("我们应该按席位收费"), card("We could charge one price for the whole team")])).toEqual(english);
  });
});

describe("a frame is read by its name and what it holds", () => {
  const frame = (name: string, holds: string[]) => ({ type: "frame", text: "", holds: [name, ...holds].join("\n") });
  it.each([
    ["es", frame("Precios", ["Cobrar por asiento en lugar de por equipo", "Un precio fijo para toda la empresa"]), ["¿Qué tienen en común?", "¿Qué falta en este grupo?", "¿Cuál de estos importa más?"]],
    ["de", frame("Preise", ["Pro Platz abrechnen und nicht pro Team", "Ein fester Preis für die ganze Firma"]), ["Was haben sie gemeinsam?", "Was fehlt in dieser Gruppe?", "Was davon ist am wichtigsten?"]],
    ["it", frame("Prezzi", ["Far pagare per ogni posto e non per squadra", "Un prezzo fisso per tutta l'azienda"]), ["Cosa hanno in comune?", "Cosa manca a questo gruppo?", "Quale di questi conta di più?"]],
  ])("%s", (_lang, f, expected) => {
    expect(startersFor([f])).toEqual(expected);
  });

  it("an English frame, or an empty one, keeps its English starters", () => {
    const english = ["What do these have in common?", "What is missing from this group?", "Which of these matters most?"];
    expect(startersFor([frame("Pricing", ["Charge per seat", "One flat price"])])).toEqual(english);
    expect(startersFor([{ type: "frame", text: "" }])).toEqual(english);
  });
});

describe("a chart and a dataset are read by their title, columns and values", () => {
  it("a Portuguese chart and dataset", () => {
    const holds = "Pedidos por região\nregião\nreceita\nNorte\nSul\nos clientes do norte compram mais";
    expect(startersFor([{ type: "chart", text: "", holds }])).toEqual(["O que isto mostra?", "O que se destaca aqui?", "O que poderia explicar isto?"]);
    expect(startersFor([{ type: "dataset", text: "", holds }])).toEqual(["O que há nestes dados?", "O que valeria a pena pôr em um gráfico?", "O que parece estranho aqui?"]);
  });
  it("an English or a numbers-only dataset stays English", () => {
    expect(startersFor([{ type: "dataset", text: "", holds: "Orders\nregion\nrevenue\nNorth\nSouth" }])).toEqual(["What is in this data?", "What would be worth charting?", "What looks odd here?"]);
    expect(startersFor([{ type: "chart", text: "", holds: "12\n40\n7" }])).toEqual(["What does this show?", "What stands out here?", "What could explain this?"]);
  });
});

describe("an imported record is judged in its language", () => {
  it("a French record", () => {
    const sel = [{ type: "frame", text: "", holds: "Le délai de réponse est trop long\nNous avons ajouté une équipe de nuit pour les clients" }];
    expect(startersFor(sel, true)).toEqual([fr("Ce point est-il valable"), fr("La défense suffit-elle"), "Cherche les failles"]);
  });
  it("an English record keeps the English starters", () => {
    expect(startersFor([{ type: "frame", text: "", holds: "The response time is too long\nWe added a night shift" }], true)).toEqual(recordStarters);
  });
});

describe("the suggestions on the board follow, at most two", () => {
  it("two Spanish cards of the person's", () => {
    const sel = ["Cobrar por asiento en lugar de por equipo", "Un precio fijo para toda la empresa"].map((text) => ({ type: "card", text, byPerson: true }));
    expect(suggestionsFor(sel)).toEqual(["Compáralos", "¿En qué dimensiones se diferencian?"]);
  });
});

describe("every language has every starter", () => {
  it("no starter is missing or left in English by mistake", () => {
    for (const [lang, say] of Object.entries(SUGGESTIONS)) {
      expect(Object.keys(say).sort()).toEqual(Object.keys(SUGGESTIONS.en).sort());
      if (lang === "en") continue;
      for (const [key, text] of Object.entries(say)) expect(text, `${lang}.${key}`).not.toBe(SUGGESTIONS.en[key as keyof typeof say]);
    }
  });
  it("materialLanguage reads several texts as one", () => {
    expect(materialLanguage(["el precio por asiento", "la empresa entera"])).toBe("es");
    expect(materialLanguage([])).toBe("en");
  });
});

function fr(q: string) {
  return `${q}${nb}?`;
}

describe("review fixes", () => {
  it("one card of several lines keeps its cue and next steps in one language", () => {
    const text = "Deberíamos bajar el precio porque nadie la paga y todos se van\ncheck with team today";
    const out = startersFor([card(text)]);
    expect(out).toEqual(["¿Cuál de estos importa más?", "¿Qué falta?", "Dame alternativas"]);
  });

  it("an English dataset of Spanish place names stays English: short values are names, not words", () => {
    const data = {
      title: "Office sales",
      columns: [{ name: "city" }, { name: "country" }, { name: "revenue" }],
      rows: [{ city: "Asunción", country: "Paraguay", revenue: 4 }, { city: "Logroño", country: "Spain", revenue: 3 }, { city: "Austin", country: "USA", revenue: 9 }],
    };
    const holds = datasetWords(data).join("\n");
    expect(holds).not.toContain("Asunción");
    expect(startersFor([{ type: "dataset", text: "", holds }])[0]).toBe("What is in this data?");
    expect(startersFor([{ type: "chart", text: "", holds }])[0]).toBe("What does this show?");
  });

  it("a dataset's prose values still count", () => {
    const data = {
      title: "Comentarios",
      columns: [{ name: "comentario" }],
      rows: [{ comentario: "los clientes del norte compran más que los del sur" }, { comentario: "el precio nos parece demasiado alto para el equipo" }],
    };
    expect(startersFor([{ type: "dataset", text: "", holds: datasetWords(data).join("\n") }])[0]).toBe("¿Qué hay en estos datos?");
  });
});
