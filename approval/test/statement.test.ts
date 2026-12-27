import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, sign as ecdsa, verify } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { PERMIT, type Sign, attach, makeBundle, openBao, pae, signIn } from "../statement.ts";
import { type Fake, fakeRegistry } from "./fake-registry.ts";

const pair = (): { sign: Sign; pub: string } => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  return { sign: async bytes => ecdsa("sha256", bytes, privateKey), pub: publicKey.export({ type: "spki", format: "pem" }) as string };
};
const D = "sha256:" + "a".repeat(64), what = { name: "ghcr.io/pavedroads/refunds", digest: D, type: PERMIT, predicate: { app: "refunds", environment: "production", image: D } };

describe("a statement of ours", () => {
  test("is signed over its type and its text, each with its length", () => {
    assert.equal(pae("http://example.com/HelloWorld", Buffer.from("hello world")).toString(), "DSSEv1 29 http://example.com/HelloWorld 11 hello world");
  });
  test("names the image by its digest, and its signature fits our key and no other", async () => {
    const ours = pair(), bundle = JSON.parse((await makeBundle(what, ours.sign, ours.pub)).toString());
    const envelope = bundle.dsseEnvelope, payload = Buffer.from(envelope.payload, "base64"), statement = JSON.parse(payload.toString());
    assert.deepEqual(statement.subject, [{ name: what.name, digest: { sha256: "a".repeat(64) } }]);
    assert.equal(statement.predicateType, PERMIT);
    const fits = (pub: string): boolean => verify("sha256", pae(envelope.payloadType, payload), createPublicKey(pub), Buffer.from(envelope.signatures[0].sig, "base64"));
    assert.equal(fits(ours.pub), true);
    assert.equal(fits(pair().pub), false);
  });
  test("is not made when the key service signs with another key", async () => {
    await assert.rejects(makeBundle(what, pair().sign, pair().pub), /does not fit our public key/);
  });
  test("is not made for a tag", async () => {
    const ours = pair();
    await assert.rejects(makeBundle({ ...what, digest: "v1.0.0" }, ours.sign, ours.pub), /is not a digest/);
  });
});

describe("a statement in the store", () => {
  let store: Fake;
  before(async () => { store = await fakeRegistry(true); });
  after(() => store.close());
  test("is attached to its image, and the store lists it", async () => {
    const ours = pair(), digest = store.image("pavedroads/refunds", { layers: ["a"] }), bundle = await makeBundle({ ...what, digest }, ours.sign, ours.pub);
    const proof = await attach(store.registry, "pavedroads/refunds", digest, PERMIT, bundle);
    const [found] = await store.registry.attached("pavedroads/refunds", digest);
    assert.equal(found?.digest, proof.digest);
    assert.deepEqual(await store.registry.blob("pavedroads/refunds", proof.json.layers[0].digest), bundle);
  });
  test("is refused for an image that is not there", async () => {
    await assert.rejects(attach(store.registry, "pavedroads/refunds", D, PERMIT, Buffer.from("{}")), /404/);
  });
});

describe("the key service", () => {
  test("is asked for a signature, and never for the key", async () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" }), asked: string[] = [];
    const server = createServer((ask, answer) => {
      asked.push(`${ask.method} ${ask.url} ${ask.headers["x-vault-token"]}`);
      let text = "";
      ask.on("data", piece => { text += piece; }).on("end", () => {
        const body = text && JSON.parse(text);
        if (body) assert.equal(body.marshaling_algorithm, "asn1");
        const data = body ? { signature: "vault:v1:" + ecdsa("sha256", Buffer.from(body.input, "base64"), privateKey).toString("base64") }
          : { latest_version: 1, keys: { 1: { public_key: publicKey.export({ type: "spki", format: "pem" }) } } };
        answer.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ data }));
      });
    });
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
    try {
      const key = openBao(`http://127.0.0.1:${(server.address() as { port: number }).port}`, "permit", async () => "a-token");
      await makeBundle(what, key.sign, await key.publicKey());
      assert.deepEqual(asked, ["GET /v1/transit/keys/permit a-token", "POST /v1/transit/sign/permit/sha2-256 a-token"]);
    } finally { server.closeAllConnections(); server.close(); }
  });
  test("lets us in with a password from a file, and is not asked again while the pass counts", async () => {
    const folder = mkdtempSync(join(tmpdir(), "key-service-")), file = join(folder, "password"), asked: string[] = [];
    const server = createServer((ask, answer) => {
      let text = "";
      ask.on("data", piece => { text += piece; }).on("end", () => {
        asked.push(`${ask.method} ${ask.url}`);
        const right = JSON.parse(text).password === "right";
        answer.writeHead(right ? 200 : 400).end(JSON.stringify(right ? { auth: { client_token: "a-pass", lease_duration: 1200 } } : { errors: ["no"] }));
      });
    });
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done));
    try {
      const at = `http://127.0.0.1:${(server.address() as { port: number }).port}`, pass = signIn(at, "approval", file);
      writeFileSync(file, "wrong\n");
      await assert.rejects(pass(), /does not let approval in: 400/);
      writeFileSync(file, "right\n");
      assert.equal(await pass(), "a-pass");
      assert.equal(await pass(), "a-pass");
      assert.deepEqual(asked, ["POST /v1/auth/userpass/login/approval", "POST /v1/auth/userpass/login/approval"]);
    } finally { server.closeAllConnections(); server.close(); rmSync(folder, { recursive: true }); }
  });
});
