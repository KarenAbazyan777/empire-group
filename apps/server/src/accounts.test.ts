import type { Database } from "@empire/db";
import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { expect, it, vi } from "vitest";
import { createAccounts } from "./accounts";

const SITE = "https://example.com";

/** A database that only knows the public keys. */
async function setUp() {
  const { publicKey, privateKey } = await generateKeyPair("EdDSA", { crv: "Ed25519" });
  const rows = [{ kid: "key-1", key: JSON.stringify(await exportJWK(publicKey)) }];
  const from = vi.fn(async () => rows);
  const accounts = createAccounts({ select: () => ({ from }) } as unknown as Database, [SITE]);
  const sign = (key = privateKey, site = SITE, expires = "15m", kid = "key-1") =>
    new SignJWT({})
      .setProtectedHeader({ alg: "EdDSA", kid })
      .setSubject("anna")
      .setIssuer(site)
      .setAudience(site)
      .setIssuedAt()
      .setExpirationTime(expires)
      .sign(key);
  return { accounts, sign, from };
}

it("recognizes a player by the token of the web app", async () => {
  const { accounts, sign, from } = await setUp();
  expect(await accounts.identify(await sign())).toBe("anna");
  expect(await accounts.identify(await sign())).toBe("anna");
  expect(from).toHaveBeenCalledTimes(1);
});

it("does not believe a wrong key, another site, an old token or nonsense", async () => {
  const { accounts, sign, from } = await setUp();
  const other = await generateKeyPair("EdDSA", { crv: "Ed25519" });
  expect(await accounts.identify(await sign(other.privateKey))).toBeNull();
  expect(await accounts.identify(await sign(undefined, "https://evil.example"))).toBeNull();
  expect(await accounts.identify(await sign(undefined, SITE, "-1m"))).toBeNull();
  expect(await accounts.identify("nonsense")).toBeNull();
  expect(await accounts.identify(await sign(undefined, SITE, "15m", "key-2"))).toBeNull();
  // Wrong tokens do not make it read the database again and again.
  expect(from).toHaveBeenCalledTimes(1);
});
