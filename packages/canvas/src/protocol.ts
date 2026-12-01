import { z } from "zod";

const shapeId = z.string().startsWith("shape:");
const position = { x: z.number().finite(), y: z.number().finite() };
export const imageInput = z.object({
  x: position.x.optional().describe("Left edge in canvas coordinates. Leave out x and y to place it (with its caption) beside the person's selection, or in the middle of their view, clear of everything."),
  y: position.y.optional().describe("Top edge in canvas coordinates; give both x and y or neither."),
  src: z
    .string()
    .max(6_000_000)
    .refine(
      (s) =>
        /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(
          s,
        ),
      "Provide a base64 image data URL",
    ),
  width: z.number().positive().max(10000),
  height: z.number().positive().max(10000),
  name: z.string().max(200).default("Image"),
  sourceUrl: z.url().optional(),
  isAnimated: z.boolean().default(false),
  caption: z.string().max(300).optional(),
});
export const annotationInput = z.object({
  targetId: shapeId,
  text: z.string().min(1).max(10000),
  x: z.number().finite().optional(),
  y: z.number().finite().optional(),
  side: z.enum(["under", "beside"]).optional().describe("Without x/y: under the object (default) or beside it, to its right without sliding past the next card; either way the nearest clear spot, never covering anything."),
  inputs: z
    .array(shapeId)
    .max(50)
    .optional()
    .describe("Objects the note was derived from (e.g. the chart whose values it states). Their current versions are recorded; the note shows as stale when one changes."),
  author: z.string().max(100).default("Human"),
});
export const connectionInput = z.object({
  fromId: shapeId,
  toId: shapeId,
  relation: z
    .enum(["reference", "alternative", "derived-from", "feedback"])
    .default("derived-from")
    .describe(
      "What the arrow means. reference: one supports, cites or is evidence for the other (use it for 'supports', with a label); alternative: both are options for the same thing; derived-from (the default): one was made from the other, drawn from the source to what was made; feedback: a comment on the other.",
    ),
  label: z.string().max(200).default(""),
});
export const resolveInput = z.object({
  id: shapeId,
  expectedRevision: z.number().int().nonnegative(),
  status: z.enum(["open", "resolved"]),
});
export const feedbackInput = z.object({
  status: z.enum(["open", "resolved", "all"]).default("all").describe("Which items to return."),
  allPages: z.boolean().default(true).describe("Every page of the board (default) or only the open page."),
  format: z.enum(["json", "markdown"]).default("json").describe("markdown adds a readable `markdown` summary beside the items."),
});
export const replyInput = z.object({
  id: shapeId.describe("Feedback item id from canvas_feedback."),
  text: z.string().min(1).max(10000),
});
export const askStates = ["waiting", "working", "answered", "failed"] as const;
export type AskState = (typeof askStates)[number];
export const asksInput = z.object({
  state: z.enum([...askStates, "all"]).default("waiting").describe("Which asks to return. Waiting asks are the ones nobody has picked up yet."),
  page: z.enum(["all", "current"]).default("all").describe("all (default): asks on every page, each with pageName. current: only the page open in the tab."),
});
export const askStatusInput = z.object({
  id: shapeId.describe("Ask id from canvas_asks."),
  state: z.enum(["working", "failed", "waiting"]).describe("working when you start, failed if you cannot answer, waiting to hand it back."),
  note: z.string().max(200).optional().describe("What you are doing, shown on the ask: 'Reading 2 cards'."),
  error: z.string().max(300).optional().describe("Why it failed, in plain words. Shown on the ask with a Retry button."),
});
/** An answer is one short step, never a finished essay: the caps are part of the contract. */
export const answerInput = z
  .object({
    id: shapeId.describe("Ask id from canvas_asks."),
    text: z.string().min(1).max(700).optional().describe("One short answer, about 60 words (about 120 characters in Chinese or Japanese), in the person's language. One step, then stop."),
    alternatives: z.array(z.string().min(1).max(400)).min(2).max(4).optional().describe("2 to 4 short options placed side by side, when the ask is a choice."),
    question: z.boolean().default(false).describe("True when `text` is a clarifying question back to the human; the ask then stays open."),
    read: z.string().max(200).optional().describe("What you read to answer, shown on the ask."),
    dimensions: z.array(z.string().trim().min(1).max(40)).min(1).max(4).optional().describe("With alternatives: up to 4 short names of what the options differ on (for example \"Cost to us\", \"Risk\"). Each option card then lists them in the same order, so the person compares down a line."),
    values: z.array(z.array(z.string().trim().min(1).max(200)).max(4)).max(4).optional().describe("With dimensions: one row per alternative, in the same order, each with one short value per dimension."),
    arrangements: z
      .array(z.array(z.object({ label: z.string().trim().min(1).max(40), ids: z.array(shapeId).min(1).max(20) })).min(2).max(4))
      .min(1)
      .max(4)
      .optional()
      .describe("Prototype, only in a tab opened with ?prototype=regroup: a way to group the person's objects that picking this answer applies. One arrangement with text, or one per alternative in the same order; each is 2 to 4 groups, each a short label and the IDs of objects on the ask's page that go in it (each object in one group). Picking (P) moves them into one pile per group under a heading with its label; you never move anything yourself."),
  })
  .refine((v) => Boolean(v.text) !== Boolean(v.alternatives), "Give either text or alternatives")
  .superRefine((v, ctx) => {
    if (v.arrangements) {
      const wanted = v.alternatives ? v.alternatives.length : 1;
      if (v.arrangements.length !== wanted) ctx.addIssue({ code: z.ZodIssueCode.custom, message: v.alternatives ? "Give one arrangement per alternative" : "Give one arrangement with text" });
      for (const groups of v.arrangements) {
        const ids = groups.flatMap((g) => g.ids);
        if (new Set(ids).size !== ids.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Put each object in one group of an arrangement" });
      }
    }
    if (!v.dimensions && !v.values) return;
    const fail = (message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, message });
    if (!v.alternatives) return fail("dimensions and values go with alternatives");
    if (!v.dimensions || !v.values) return fail("Give dimensions and values together");
    if (v.values.length !== v.alternatives.length) return fail("Give one row of values per alternative");
    if (v.values.some((row) => row.length !== v.dimensions!.length)) return fail("Give one value per dimension in each row");
  });
export type AnswerInput = z.infer<typeof answerInput>;
export const commandSchema = z.object({
  op: z.enum([
    "read",
    "get",
    "create",
    "update",
    "image",
    "connect",
    "annotate",
    "resolve",
    "remove",
    "select",
    "focus",
    "page",
    "screenshot",
    "scene",
    "arrange",
    "duplicate",
    "group",
    "feedback",
    "reply",
    "asks",
    "ask_status",
    "answer",
    "learn",
    "overview",
    "runs",
    "undo_run",
    "dataset",
    "chart",
    "chart_state",
    "cell",
    "converge",
    "import",
  ]),
  input: z.record(z.string(), z.unknown()).optional(),
});
export const envelopeSchema = z.object({
  sessionId: z.string().max(100).optional(),
  requestId: z.string().min(1).max(100),
  actor: z.string().min(1).max(100).default("External agent"),
  /** "mcp" when an MCP client (a chat agent the person talks to) sent it; absent for scripts. */
  via: z.literal("mcp").optional(),
  command: commandSchema,
});
export const clientHelloSchema = z.object({
  sessionId: z.string().min(1).max(100),
  title: z.string().max(200),
});
/** A tab announcing an ask for whichever agent is listening. The ask itself is opaque to the relay. */
export const askAnnounceSchema = z.object({
  sessionId: z.string().min(1).max(100),
  ask: z.looseObject({ id: z.string().min(1).max(100), attempt: z.number().int().nonnegative() }),
});
export const askWaitSchema = z.object({
  agent: z.string().min(1).max(100).default("Agent"),
  waitMs: z.number().int().min(0).max(30000).default(25000),
});
export const responseSchema = z.discriminatedUnion("ok", [
  z.object({ id: z.string(), ok: z.literal(true), result: z.unknown() }),
  z.object({ id: z.string(), ok: z.literal(false), error: z.string() }),
]);
export type CanvasCommand = z.infer<typeof commandSchema>;
export type CommandEnvelope = z.infer<typeof envelopeSchema>;
export type CommandResponse = z.infer<typeof responseSchema>;
