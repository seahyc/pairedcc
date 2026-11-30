import { describe, expect, it } from "vitest";
import { answerTexts, capWords } from "../src/ask-rules";
import { systemPrompt } from "../tools/resident-prompt";

// Item 186: Chinese and Japanese have no spaces between words, so an answer written in
// them was one "word" and never cut. Two characters count as one word.
const zh = "我们可以先在一个城市试行按席位收费，看看团队规模和续约率有什么变化，然后再决定是否推广。".repeat(10);

describe("the answer cap counts Chinese and Japanese characters", () => {
  it("cuts a long Chinese answer at 2 characters a word", () => {
    const cut = capWords(zh, 90);
    expect(cut.endsWith("…")).toBe(true);
    const han = (cut.match(/\p{Script=Han}/gu) ?? []).length;
    expect(han).toBe(180); // punctuation is free
    expect(capWords("한국어는 띄어쓰기를 합니다", 2)).toBe("한국어는 띄어쓰기를…"); // Korean has spaces
    expect(zh.startsWith(cut.slice(0, -1))).toBe(true); // cut at a character, nothing joined or spaced
  });

  it("leaves a short Chinese or Japanese answer whole", () => {
    expect(capWords("先在一个城市试行。", 90)).toBe("先在一个城市试行。");
    expect(capWords("まず一つの都市で試してみましょう。", 90)).toBe("まず一つの都市で試してみましょう。");
  });

  it("counts mixed text by both", () => {
    const mixed = `${"Seat pricing ".repeat(40)}${"按席位收费".repeat(20)}`; // 80 words + 100 characters
    const cut = capWords(mixed, 90);
    expect(cut.endsWith("…")).toBe(true);
    expect((cut.match(/\p{Script=Han}/gu) ?? []).length).toBe(20);
  });

  it("cuts English exactly as before", () => {
    const long = Array.from({ length: 120 }, (_, i) => `w${i}`).join(" ");
    expect(capWords(long, 90)).toBe(`${long.split(" ").slice(0, 90).join(" ")}…`);
    expect(capWords("  short answer \n", 90)).toBe("short answer");
  });

  it("an option's headline is cut too", () => {
    const [a] = answerTexts({ alternatives: [zh, "B"] });
    expect(a.length).toBeLessThan(140);
  });
});

describe("the resident agent answers in the person's language", () => {
  it("is told to, with a length in characters for scripts without spaces", () => {
    expect(systemPrompt).toMatch(/language the person wrote in/);
    expect(systemPrompt).toMatch(/120 characters/);
  });
});
