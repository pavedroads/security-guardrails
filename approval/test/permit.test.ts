import assert from "node:assert/strict";
import { generateKeyPairSync, sign as ecdsa } from "node:crypto";
import { after, before, describe, test } from "node:test";
import { type Key, permitImage, permitLook, permitPackage } from "../permit.ts";
import { type Fake, fakeRegistry } from "./fake-registry.ts";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
let store: Fake, image: string, tool: string, parts: string, signed = 0;
const key: Key = { sign: async bytes => { signed++; return ecdsa("sha256", bytes, privateKey); }, publicKey: async () => publicKey.export({ type: "spki", format: "pem" }) as string };
before(async () => { store = await fakeRegistry(true); image = store.image("pavedroads/refunds", { layers: ["a"] }); tool = store.image("pavedroads/look", { layers: ["b"] }); parts = store.image("pavedroads/platform-clusters", { layers: ["c"] }); });
after(() => store.close());
const said = async (repo: string, digest: string, proof: string): Promise<any> => {
  const doc = await store.registry.document(repo, proof);
  assert.equal(doc.json.subject.digest, digest);
  return JSON.parse(Buffer.from(JSON.parse((await store.registry.blob(repo, doc.json.layers[0].digest)).toString()).dsseEnvelope.payload, "base64").toString()).predicate;
};
const now = new Date("2026-12-25T10:00:00Z"), yes = { app: "refunds", environment: "production", record: "R-1042", approvedBy: "sofia" };

describe("a permit", () => {
  test("names the app, the place, the image and who said yes", async () => {
    assert.deepEqual(await said("pavedroads/refunds", image, await permitImage(store.registry, key, { ...yes, image }, now)), { ...yes, image, timestamp: "2026-12-25T10:00:00.000Z" });
  });
  test("of an invented team carries the word rehearsal", async () => {
    assert.equal((await said("pavedroads/refunds", image, await permitImage(store.registry, key, { ...yes, image, rehearsal: true }, now))).rehearsal, true);
  });
  test("for the package of the clusters names the cluster, and no app", async () => {
    const it = await said("pavedroads/platform-clusters", parts, await permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, record: "R-1050", approvedBy: "amara" }, now));
    assert.deepEqual(it, { cluster: "production", image: parts, record: "R-1050", approvedBy: "amara", timestamp: "2026-12-25T10:00:00.000Z" });
  });
  test("without a record says so, and names two people", async () => {
    const it = await said("pavedroads/platform-clusters", parts, await permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, record: null, approvedBy: ["amara", "elin"] }, now));
    assert.deepEqual(it, { cluster: "production", image: parts, record: null, approvedBy: ["amara", "elin"], timestamp: "2026-12-25T10:00:00.000Z" });
  });
  for (const [what, by] of [["one person", "amara"], ["the same person twice", ["amara", "amara"]], ["a list of one", ["amara"]], ["an empty second name", ["amara", ""]]] as [string, any][])
    test(`without a record is not signed for ${what}`, async () => { const n = signed; await assert.rejects(permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, record: null, approvedBy: by }, now), /two people/); assert.equal(signed, n); });
  test("while Pave is down needs one name for a package that only blocks an image, and says which one", async () => {
    const blocks = [`sha256:${"0".repeat(64)}`], it = await said("pavedroads/platform-clusters", parts, await permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, blocks, record: null, approvedBy: "daniel-cho" }, now));
    assert.deepEqual(it, { cluster: "production", image: parts, blocks, record: null, approvedBy: "daniel-cho", timestamp: "2026-12-25T10:00:00.000Z" });
    assert.equal((await said("pavedroads/platform-clusters", parts, await permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, closes: ["identity-check/refunds"], record: null, approvedBy: "daniel-cho" }, now))).approvedBy, "daniel-cho");
  });
  for (const [what, only] of [["blocks nothing", { blocks: [] }], ["blocks a tag", { blocks: ["v1.0.0"] }], ["closes something that is no way to a partner", { closes: ["identity-check"] }]] as [string, object][])
    test(`without a record is not signed for one person when it ${what}`, async () => { const n = signed; await assert.rejects(permitPackage(store.registry, key, { name: "platform-clusters", cluster: "production", image: parts, ...only, record: null, approvedBy: "daniel-cho" }, now), /two people/); assert.equal(signed, n); });
  test("with a record needs one name, not a list", async () => { const n = signed; await assert.rejects(permitImage(store.registry, key, { ...yes, image, approvedBy: ["amara", "elin"] as any }, now)); assert.equal(signed, n); });
  test("for a look ends after its minutes", async () => {
    const it = await said("pavedroads/look", tool, await permitLook(store.registry, key, tool, { app: "refunds", environment: "production", person: "yuki", approvedBy: "sofia", record: "R-1043", minutes: 30 }, now));
    assert.equal(it.end, "2026-12-25T10:30:00.000Z");
    assert.equal(it.image, tool);
  });
  const before = (): number => signed;
  for (const [what, wrong] of [["another place", { environment: "staging" }], ["a tag", { image: "v1.0.0" }], ["nobody's yes", { approvedBy: "" }], ["an image that is not in the store", { image: "sha256:" + "f".repeat(64) }]] as [string, object][])
    test(`is not signed for ${what}`, async () => { const n = before(); await assert.rejects(permitImage(store.registry, key, { ...yes, image, ...wrong }, now)); assert.equal(signed, n); });
  test("is not signed for a look of two hours", async () => { const n = before(); await assert.rejects(permitLook(store.registry, key, tool, { app: "refunds", environment: "production", person: "yuki", approvedBy: "sofia", record: "R-1", minutes: 120 }, now)); assert.equal(signed, n); });
});
