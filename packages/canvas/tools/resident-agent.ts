// The resident agent: waits for asks made on an open canvas and answers each one with the
// locally installed Claude Code CLI.
//
//   pnpm --filter @pairedcc/canvas agent                         asks from this computer
//   PAIRED_URL=https://paired.cc PAIRED_RESIDENT_SECRET_FILE=… pnpm --filter @pairedcc/canvas agent
//                                                                asks from allowlisted accounts on the hosted site
//
// It uses the same HTTP operations as any external agent (asks/wait, ask_status, answer),
// so nothing here is special-cased in the canvas. The model sees only what the ask shows
// as its context: the question, the selected objects and the frame they sit in, and the
// pictures of up to three images the ask gives (item 167), fetched with `get`, one of them a
// picture of any pen marks it gives drawn with its other objects (item 168 b), from `screenshot`.
//
//   PAIRED_URL           canvas server (default http://localhost:5183). Anything but loopback
//                        must be https and needs the server's resident secret.
//   PAIRED_RESIDENT_SECRET_FILE  file holding that secret (or PAIRED_RESIDENT_SECRET)
//   PAIRED_AGENT_NAME    name shown on the board (default Claude)
//   PAIRED_AGENT_MODEL   model alias passed to `claude --model` (default sonnet)
//   PAIRED_CLAUDE_BIN    path to the claude binary (default: found on PATH or in ~/.local/bin)

import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { buildPrompt, choosePictures, explainFailure, imageBlock, imagesGiven, MAX_IMAGES, parseReply, sketchGiven, readingNote, streamResult, systemPrompt, userMessage, type AskForPrompt, type ImageBlock } from "./resident-prompt";

const base = process.env.PAIRED_URL ?? "http://localhost:5183";
const secretFile = process.env.PAIRED_RESIDENT_SECRET_FILE;
const secret = (secretFile ? readFileSync(secretFile, "utf8") : (process.env.PAIRED_RESIDENT_SECRET ?? "")).trim();
const local = ["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname);
// The secret is only ever sent to a loopback server or over TLS.
if (!local && (new URL(base).protocol !== "https:" || !secret))
  throw new Error("A PAIRED_URL that is not loopback must be https and needs PAIRED_RESIDENT_SECRET_FILE");
const headers = { "content-type": "application/json", ...(secret ? { authorization: `Bearer ${secret}` } : {}) };
const agent = process.env.PAIRED_AGENT_NAME ?? "Claude";
const model = process.env.PAIRED_AGENT_MODEL ?? "sonnet";
const once = process.argv.includes("--once");
const log = (...parts: unknown[]) => console.log(new Date().toISOString(), ...parts);

function findClaude() {
  const candidates = [
    process.env.PAIRED_CLAUDE_BIN,
    ...(process.env.PATH ?? "").split(":").map((dir) => join(dir, "claude")),
    join(homedir(), ".local/bin/claude"),
    "/opt/homebrew/bin/claude",
    "/usr/local/bin/claude",
  ];
  return candidates.find((path): path is string => Boolean(path) && existsSync(path!));
}
const claudeBin = findClaude();
// An empty working directory: the model gets no project files, instructions or memory.
const workdir = mkdtempSync(join(tmpdir(), "paired-agent-"));

async function command(sessionId: string, op: string, input: unknown) {
  const response = await fetch(`${base}/api/canvas/command`, {
    method: "POST",
    headers,
    body: JSON.stringify({ requestId: randomUUID(), sessionId, actor: agent, command: { op, input } }),
    signal: AbortSignal.timeout(20000),
  });
  const body = (await response.json()) as { ok?: boolean; result?: unknown; error?: string };
  if (!response.ok || !body.ok) throw new Error(body.error ?? `Canvas returned ${response.status}`);
  return body.result;
}

/**
 * Run Claude Code headlessly: no tools, no MCP servers, no settings, one turn. With pictures the
 * prompt and pictures go in as one stream-json message on stdin; without, the call is as it was.
 */
function askClaude(prompt: string, images: readonly ImageBlock[] = []) {
  return new Promise<string>((resolve, reject) => {
    if (!claudeBin) return reject(new Error("Claude Code is not installed here (no `claude` on PATH)"));
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^CLAUDE(_CODE|CODE)/.test(key)));
    const child = spawn(
      claudeBin,
      [
        ...(images.length ? ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose"] : ["-p", prompt]),
        "--model", model,
        "--system-prompt", systemPrompt,
        "--tools", "",
        "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}',
        "--setting-sources", "",
        "--no-session-persistence",
        "--disable-slash-commands",
        ...(images.length ? [] : ["--output-format", "json"]),
      ],
      { cwd: workdir, env, stdio: [images.length ? "pipe" : "ignore", "pipe", "pipe"] },
    );
    if (images.length) {
      child.stdin!.on("error", () => undefined);
      child.stdin!.end(userMessage(prompt, images));
    }
    let out = "", err = "";
    child.stdout!.on("data", (chunk) => (out += chunk));
    child.stderr!.on("data", (chunk) => (err += chunk));
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("Claude took longer than 90 seconds"));
    }, 90_000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      try {
        if (images.length) return resolve(streamResult(out));
        const parsed = JSON.parse(out) as { result?: string; is_error?: boolean };
        if (parsed.is_error || typeof parsed.result !== "string") throw new Error(parsed.result || "Claude returned an error");
        resolve(parsed.result);
      } catch (error) {
        const detail = (err || out).trim().split("\n").pop()?.slice(0, 200);
        reject(new Error(code ? `Claude exited with ${code}${detail ? `: ${detail}` : ""}` : error instanceof Error ? error.message : "Unreadable reply from Claude"));
      }
    });
  });
}

/**
 * The pictures of the images the ask gives that the model can read (item 167). An image that
 * cannot be fetched, or is in a format or size the model does not take, is given by its
 * description alone, as before.
 */
async function picturesFor(sessionId: string, ask: AskForPrompt & { id: string }): Promise<{ id: string | string[]; block: ImageBlock }[]> {
  // Pen marks the ask gives take one picture, drawn with the person's question card, what the marks
  // are drawn over and the other objects the ask gives (item 168 b); it takes the last slot only
  // when it was drawn (item 173 b). An ask on a page that is not open gets no pictures: `get` and
  // `screenshot` look on the open page only, so the model has the words alone, as before.
  const sketch = sketchGiven(ask);
  const images = await Promise.all(
    imagesGiven(ask, MAX_IMAGES).map(async (id) => {
      const got = (await command(sessionId, "get", { id, includeAsset: true }).catch(() => undefined)) as { asset?: { props?: { src?: unknown } } } | undefined;
      const block = imageBlock(got?.asset?.props?.src);
      return block ? [{ id, block }] : [];
    }),
  );
  const drawn = sketch
    ? ((await command(sessionId, "screenshot", { ids: [...sketch.marks, ask.id, ...sketch.with] }).catch(() => undefined)) as { data?: unknown } | undefined)
    : undefined;
  const sketchBlock = typeof drawn?.data === "string" ? imageBlock(`data:image/png;base64,${drawn.data}`) : undefined;
  return choosePictures<{ id: string | string[]; block: ImageBlock }>(images.flat(), sketch && sketchBlock ? { id: sketch.marks, block: sketchBlock } : undefined);
}

/** A failure of the model itself, as against the canvas refusing an answer. */
class ModelFailure extends Error {}

/** Ask the model, once more if its sign-in failed: a renewed sign-in works on the second try. */
async function askModel(prompt: string, images: readonly ImageBlock[]) {
  for (let tries = 1; ; tries++) {
    try {
      return await askClaude(prompt, images);
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error);
      const { say, retry } = explainFailure(raw, agent);
      log(`model failed (try ${tries}): ${raw.slice(0, 400)}`);
      if (!retry || tries > 1) throw new ModelFailure(say);
      await new Promise((done) => setTimeout(done, 1500));
    }
  }
}

async function answer(sessionId: string, ask: AskForPrompt & { id: string }) {
  const started = Date.now();
  try {
    const pictures = await picturesFor(sessionId, ask);
    await command(sessionId, "ask_status", { id: ask.id, state: "working", note: readingNote(ask, pictures.length) });
    const reply = parseReply(await askModel(buildPrompt(ask, pictures.map((p) => p.id)), pictures.map((p) => p.block)));
    await command(sessionId, "answer", {
      id: ask.id,
      read: reply.read,
      ...(reply.kind === "alternatives" ? { alternatives: reply.alternatives!.map((a) => a.slice(0, 400)), ...(reply.dimensions ? { dimensions: reply.dimensions, values: reply.values } : {}) } : { text: reply.text!.slice(0, 700), question: reply.kind === "question" }),
    });
    log(`answered ${ask.id} (${reply.kind}) in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } catch (error) {
    const message = (error instanceof Error ? error.message : "Could not answer").slice(0, 280);
    log(`failed ${ask.id}: ${message}`);
    await command(sessionId, "ask_status", { id: ask.id, state: "failed", error: message }).catch(() => undefined);
  }
}

log(`${agent} is listening for asks at ${base} (model ${model}, claude ${claudeBin ?? "NOT FOUND"})`);
let warned = false;
for (;;) {
  try {
    const response = await fetch(`${base}/api/canvas/asks/wait`, {
      method: "POST",
      headers,
      body: JSON.stringify({ agent, waitMs: 25000 }),
      signal: AbortSignal.timeout(40000),
    });
    if (response.status === 401) throw new Error("the server refused the resident secret");
    if (response.status === 404 && !local) throw new Error("the resident agent is not enabled on that server");
    if (!response.ok) throw new Error(`Canvas returned ${response.status}`);
    const body = (await response.json()) as { sessionId?: string; ask: (AskForPrompt & { id: string }) | null };
    warned = false;
    if (body.ask && body.sessionId) {
      // Answer in the background and go straight back to listening.
      const work = answer(body.sessionId, body.ask);
      if (once) {
        await work;
        break;
      }
    }
  } catch (error) {
    if (!warned) log(`canvas not reachable (${error instanceof Error ? error.message : error}); retrying`);
    warned = true;
    await new Promise((done) => setTimeout(done, 3000));
  }
}
