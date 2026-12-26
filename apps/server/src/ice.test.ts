import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { createIceServers } from "./ice";

let close: (() => void)[] = [];
afterEach(() => {
  for (const each of close) each();
  close = [];
  vi.restoreAllMocks();
});

async function answerWith(status: number, body: unknown) {
  const http = createServer((_, response) => response.writeHead(status).end(JSON.stringify(body)));
  await new Promise<void>((resolve) => http.listen(0, resolve));
  const ice = createIceServers(`http://localhost:${(http.address() as AddressInfo).port}/?apiKey=secret`);
  close.push(() => http.close(), ice.close);
  return ice;
}

it("adds the TURN servers to the free ones", async () => {
  const turn = { urls: "turn:example.com:443", username: "anna", credential: "1234" };
  const ice = await answerWith(200, [turn]);
  await vi.waitFor(() => expect(ice.get()).toHaveLength(2));
  expect(ice.get()[1]).toEqual(turn);
});

it.each([
  [401, { error: "Invalid API Key" }],
  [200, { error: "Something else" }],
])("goes on without them after a wrong answer, and keeps the secret", async (status, body) => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const ice = await answerWith(status, body);
  await vi.waitFor(() => expect(log).toHaveBeenCalled());
  expect(ice.get()).toHaveLength(1);
  expect(log.mock.calls.join()).not.toContain("secret");
});
