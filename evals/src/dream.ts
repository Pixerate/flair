import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FATAL_EXIT_CODE, FatalModelError, type Dreamer, type DreamRequest, type DreamResponse } from "./types.ts";

/**
 * Wraps a shell command as a {@link Dreamer}: writes the {@link DreamRequest} JSON on stdin and
 * parses `{ video?: string, images?: string[] }` JSON from stdout. Reuses `<outDir>/dream.json`
 * or `<outDir>/dream.mp4` if already present so repeated A/B runs skip regenerating clips.
 */
export function createCommandDreamer(command: string): Dreamer {
  return {
    name: `command:${command}`,
    async dream(request: DreamRequest): Promise<DreamResponse> {
      mkdirSync(request.outDir, { recursive: true });
      const cachedJson = path.join(request.outDir, "dream.json");
      if (existsSync(cachedJson)) {
        return parseDreamResponse(readFileSync(cachedJson, "utf8"), request.outDir);
      }
      const cachedVideo = path.join(request.outDir, "dream.mp4");
      if (existsSync(cachedVideo)) return { video: cachedVideo };

      const response = await new Promise<DreamResponse>((resolve, reject) => {
        const child = spawn(command, { shell: true, stdio: ["pipe", "pipe", "pipe"] });
        const out: Buffer[] = [];
        const err: Buffer[] = [];
        child.stdout.on("data", (d: Buffer) => out.push(d));
        child.stderr.on("data", (d: Buffer) => err.push(d));
        child.on("error", reject);
        child.on("close", (code) => {
          const stderr = Buffer.concat(err).toString("utf8").trim().slice(0, 2000);
          if (code === FATAL_EXIT_CODE) return reject(new FatalModelError(`dream(${command}): ${stderr}`));
          if (code !== 0) return reject(new Error(`The dream command exited with ${code}: ${stderr}`));
          try {
            resolve(parseDreamResponse(Buffer.concat(out).toString("utf8"), request.outDir));
          } catch (e) {
            reject(e as Error);
          }
        });
        child.stdin.end(JSON.stringify(request));
      });
      writeFileSync(cachedJson, JSON.stringify(response, null, 2));
      return response;
    },
  };
}

export function parseDreamResponse(stdout: string, outDir: string): DreamResponse {
  let raw: unknown;
  try {
    raw = JSON.parse(stdout.trim());
  } catch (e) {
    throw new Error(`The dream command did not print valid JSON: ${(e as Error).message}`);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error('The dream command must print a JSON object with "video" and/or "images".');
  }
  const obj = raw as { video?: unknown; images?: unknown };
  const video = typeof obj.video === "string" && obj.video.trim() ? path.resolve(outDir, obj.video.trim()) : undefined;
  const images = Array.isArray(obj.images)
    ? obj.images.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => path.resolve(outDir, s.trim()))
    : undefined;
  if (!video && !images?.length) {
    throw new Error('The dream command returned neither a "video" path nor non-empty "images".');
  }
  return { ...(video ? { video } : {}), ...(images?.length ? { images } : {}) };
}
