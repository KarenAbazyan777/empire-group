import type { IceServer } from "@empire/protocol";
import { z } from "zod";

/** Tells a browser its own address on the internet. Enough for most home networks. */
const STUN: IceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
const REFRESH_EVERY = 60 * 60 * 1000;

const iceServers = z
  .array(
    z.object({
      urls: z.union([z.string(), z.array(z.string())]),
      username: z.string().optional(),
      credential: z.string().optional(),
    }),
  )
  .min(1);

/**
 * Where two browsers cannot reach each other, as in many mobile networks, a TURN server
 * passes the voice on. Its owner gives the list of servers and passwords at this address.
 */
export function createIceServers(turnUrl?: string) {
  let servers = STUN;
  if (!turnUrl) return { get: () => servers, close: () => {} };

  async function refresh(url: string) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`status ${response.status}`);
      servers = [...STUN, ...iceServers.parse(await response.json())];
    } catch (error) {
      // The voice chat goes on with what it had. The address is a secret, so it is not logged.
      const isStatus = error instanceof Error && error.message.startsWith("status");
      console.error("No list of TURN servers:", isStatus ? error.message : "no valid answer");
    }
  }

  void refresh(turnUrl);
  const timer = setInterval(() => void refresh(turnUrl), REFRESH_EVERY);
  return { get: () => servers, close: () => clearInterval(timer) };
}
