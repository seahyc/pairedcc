import { describe, expect, it } from "vitest";
import { startersFor, textCue } from "../src/ask-rules";

// Item 181: a short abstract claim written in Chinese or Japanese asks for a concrete example in
// that language (principles row 5, concrete before abstract; row 7, "the abstract-claim cue does
// not read Chinese or Japanese"). Chinese and Japanese are written without spaces, so "short" is
// counted in characters and an abstract noun is one of a list (nouns made with 性 and 化 among
// them), 主义 / 主義 on a two-character stem, or a katakana word with さ.
const ZH = "给我一个具体的例子", JA = "具体例をください";

describe("a short abstract claim in Chinese or Japanese asks for an example", () => {
  it.each([
    ["zh", "简单性最重要", ZH],
    ["zh", "信任和透明", ZH],
    ["zh", "质量第一", ZH],
    ["zh", "数字化是未来", ZH],
    ["zh", "價值觀很重要", ZH], // traditional characters, answered in simplified
    ["ja", "シンプルさが大事", JA],
    ["ja", "信頼と透明性", JA],
    ["ja", "品質がすべて", JA],
    ["ja", "成長より効率", JA],
  ])("%s: %s", (_lang, text, cue) => {
    expect(textCue(text)).toBe(cue);
    expect(startersFor([{ type: "card", text }])[0]).toBe(cue);
  });
});

describe("what is not a short abstract claim stays as it was", () => {
  it("a long thought, a concrete one, or one with a reason or a number", () => {
    // Long: a whole sentence about a case is not a bare claim.
    expect(textCue("简单性很重要，因为新用户第一次打开的时候看不懂我们的设置页面")).toBe("最有力的反对意见是什么？");
    expect(textCue("新用户第一次打开的时候看不懂我们设置页面里的那么多选项和按钮")).toBeUndefined();
    // Concrete: no abstract noun.
    expect(textCue("周一发布演示")).toBeUndefined();
    expect(textCue("月曜日にデモを出す")).toBeUndefined();
    // 女性 (woman) and 变化 (change) end in 性 and 化 but are not abstract claims.
    expect(textCue("女性用户多")).toBeUndefined();
    expect(textCue("天气变化快")).toBeUndefined();
    // A number comes first.
    expect(textCue("质量提高了20%")).toBe("这个数字从哪里来？");
  });

  it("names, places and compounds that hold an abstract noun are not claims (review of #241)", () => {
    for (const text of ["スミスさんが来た", "ジョンさんに会う", "マリアさんへ電話", "テレビさえあれば", "明日は文化祭", "自由が丘に行く", "买透明胶带", "文化宫见", "自由行去泰国"]) expect(textCue(text), text).toBeUndefined();
  });

  it("a katakana word with a long vowel mark still takes さ", () => {
    expect(textCue("スピーディーさが大事")).toBe(JA);
    expect(textCue("クリーンさが大事")).toBe(JA);
  });

  it("English and the other languages are untouched", () => {
    expect(textCue("Simplicity matters")).toBe("Give me a concrete example");
    expect(textCue("Ship the demo on Monday")).toBeUndefined();
    expect(textCue("La simplicidad importa")).toBe("Dame un ejemplo concreto");
  });
});
