// Item 165: the resident agent sees the images an ask is about (principles row 4, "we think with
// our eyes"). The pure parts: which images an ask gives, which of them the model can read, how they
// are sent, how the prompt says which picture is which, and how the streamed reply is read.
import { describe, expect, it } from "vitest";
import {
  buildPrompt,
  imageBlock,
  imagesGiven,
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  readingNote,
  streamResult,
  systemPrompt,
  userMessage,
  type AskForPrompt,
} from "../tools/resident-prompt";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const img = (id: string, text = "image sketch.png, 400 × 300") => ({ id, type: "image", author: "Human", text });
const card = (id: string, text: string) => ({ id, type: "card", author: "Human", text });

describe("which images an ask gives", () => {
  it("takes images from targets, a selected frame's contents, the frame, pinned and the group, in that order, once each", () => {
    const ask: AskForPrompt = {
      question: "What's wrong with this layout?",
      targets: [img("shape:t"), card("shape:c", "Layout"), { id: "shape:f", type: "frame", author: "Human", text: "(Sketches, no text)", inside: [img("shape:in"), card("shape:x", "note")] }],
      frame: { name: "Board", objects: [img("shape:fr"), img("shape:t")] },
      pinned: [img("shape:pin")],
      cluster: [{ ...img("shape:cl"), relation: "right of" }],
    };
    expect(imagesGiven(ask)).toEqual(["shape:t", "shape:in", "shape:fr"]);
    expect(MAX_IMAGES).toBe(3);
    expect(imagesGiven(ask, 10)).toEqual(["shape:t", "shape:in", "shape:fr", "shape:pin", "shape:cl"]);
  });
  it("gives none for an ask about words only, or a video", () => {
    expect(imagesGiven({ question: "Why?", targets: [card("shape:a", "Price"), { id: "shape:v", type: "video", author: "Human", text: "video clip.mp4" }] })).toEqual([]);
  });
});

describe("which images the model can read", () => {
  it("reads PNG, JPEG, GIF and WebP data URLs as base64 image blocks", () => {
    expect(imageBlock(`data:image/png;base64,${PNG}`)).toEqual({ type: "image", source: { type: "base64", media_type: "image/png", data: PNG } });
    for (const t of ["image/jpeg", "image/gif", "image/webp"]) expect(imageBlock(`data:${t};base64,${PNG}`)?.source.media_type).toBe(t);
  });
  it("skips SVG, other formats, links, browser-only asset ids and anything malformed", () => {
    for (const src of [`data:image/svg+xml;base64,${PNG}`, `data:image/bmp;base64,${PNG}`, "https://example.com/a.png", "asset:abc", `data:image/png,${PNG}`, "data:image/png;base64,not base64!", "", undefined, 42])
      expect(imageBlock(src)).toBeUndefined();
  });
  it("skips an image too large for the model, by its decoded size", () => {
    const big = "A".repeat(Math.ceil((MAX_IMAGE_BYTES + 3) / 3) * 4);
    expect(imageBlock(`data:image/png;base64,${big}`)).toBeUndefined();
    const fits = "A".repeat(Math.floor(MAX_IMAGE_BYTES / 3) * 4);
    expect(imageBlock(`data:image/png;base64,${fits}`)).toBeDefined();
  });
});

describe("how they are sent", () => {
  it("is one stream-json user message: the pictures, then the prompt", () => {
    const block = imageBlock(`data:image/png;base64,${PNG}`)!;
    const line = userMessage("the prompt", [block]);
    expect(line.endsWith("\n")).toBe(true);
    expect(JSON.parse(line)).toEqual({ type: "user", message: { role: "user", content: [block, { type: "text", text: "the prompt" }] } });
  });
  it("the prompt says which picture is which, and only for pictures attached", () => {
    const ask: AskForPrompt = { question: "Which reads better?", targets: [img("shape:a", "image a.png, 400 × 300"), img("shape:b", "image b.svg, 400 × 300")] };
    const prompt = buildPrompt(ask, ["shape:a"]);
    expect(prompt).toContain('"""image a.png, 400 × 300""" (attached as picture 1)');
    expect(prompt).not.toContain("picture 2");
    expect(prompt).toContain("1 picture is attached");
    // Without pictures the prompt is exactly as before.
    expect(buildPrompt(ask, [])).toBe(buildPrompt(ask));
    expect(buildPrompt(ask)).not.toContain("attached");
  });
  it("the system prompt says attached pictures are the images named, and the status says it looks at them", () => {
    expect(systemPrompt).toMatch(/picture/i);
    const ask: AskForPrompt = { question: "Which?", targets: [img("shape:a"), img("shape:b")] };
    expect(readingNote(ask, 2)).toBe("reading 2 objects and looking at 2 pictures");
    expect(readingNote(ask, 1)).toBe("reading 2 objects and looking at 1 picture");
    expect(readingNote(ask)).toBe("reading 2 objects");
  });
});

describe("reading the streamed reply", () => {
  it("takes the result line's text", () => {
    const out = [
      JSON.stringify({ type: "system", subtype: "init" }),
      JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: "draft" }] } }),
      JSON.stringify({ type: "result", subtype: "success", is_error: false, result: '{"kind":"answer","text":"The title is too small."}' }),
      "",
    ].join("\n");
    expect(streamResult(out)).toBe('{"kind":"answer","text":"The title is too small."}');
  });
  it("throws on an error result or no result", () => {
    expect(() => streamResult(JSON.stringify({ type: "result", is_error: true, result: "Credit balance too low" }))).toThrow("Credit balance too low");
    expect(() => streamResult("not json\n")).toThrow();
  });
});
