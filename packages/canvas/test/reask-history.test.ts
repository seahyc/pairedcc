import { describe, expect, it } from "vitest";
import { earlierRounds } from "../src/ask-rules";

// Item 289: a question sent again gives the agent what it already answered, oldest first, with
// the words each round answered when the person has since reworded the question.
const answer = (id: string, answeredAt: number, x: number, y: number, answered = "Should we move the offsite to March?") => ({ id, answeredAt, x, y, answered });

describe("earlierRounds", () => {
  it("gives the card's answers from before this sending, oldest first, in reading order within a round", () => {
    const rounds = earlierRounds(
      [answer("c", 100, 930, 463), answer("a", 100, 390, 463), answer("b", 100, 660, 463)],
      { askedAt: 200, question: "Should we move the offsite to March?" },
    );
    expect(rounds).toEqual([{ answer: "a" }, { answer: "b" }, { answer: "c" }]);
  });
  it("leaves out answers to this sending, so an answered ask does not repeat its own answer as history", () => {
    expect(earlierRounds([answer("a", 300, 0, 0), answer("old", 100, 0, 200)], { askedAt: 200, question: "Should we move the offsite to March?" })).toEqual([{ answer: "old" }]);
  });
  it("orders rounds by when they were answered, wherever they sit", () => {
    const rounds = earlierRounds([answer("second", 150, 0, 0), answer("first", 100, 0, 500)], { askedAt: 200, question: "Should we move the offsite to March?" });
    expect(rounds).toEqual([{ answer: "first" }, { answer: "second" }]);
  });
  it("says the words a round answered when the question has been reworded since", () => {
    const rounds = earlierRounds(
      [answer("a", 100, 0, 0, "Offsite in March?"), answer("b", 100, 300, 0, "Offsite in March?"), answer("c", 150, 0, 200, "Offsite in March or May?")],
      { askedAt: 200, question: "Should we move the offsite to May?" },
    );
    expect(rounds).toEqual([{ asked: "Offsite in March?" }, { answer: "a" }, { answer: "b" }, { asked: "Offsite in March or May?" }, { answer: "c" }]);
  });
  it("gives nothing for a card never answered, and needs no answered time to place an old answer first", () => {
    expect(earlierRounds([], { askedAt: 200, question: "Why?" })).toEqual([]);
    expect(earlierRounds([{ id: "x", x: 0, y: 0 }, answer("y", 100, 0, 0)], { askedAt: 200, question: "Should we move the offsite to March?" })).toEqual([{ answer: "x" }, { answer: "y" }]);
  });
});
