// What the approval service signs after a person said yes with their second factor. Nobody calls this without that yes.
import { type Registry, isDigest } from "./registry.ts";
import { PERMIT, type Sign, attach, makeBundle } from "./statement.ts";

export type Key = { sign: Sign; publicKey: () => Promise<string> };
/** The run record in Pave and who said yes. While Pave is down there is no record: then it is `null`, the permit says so, and two people stand in it. */
export type Said = { record: string; approvedBy: string } | { record: null; approvedBy: [string, string] };
/** `cell` is what the person saw: the cell file and its SHA-256. It is kept for whoever looks later. The clusters do not compare it. `rehearsal`: an invented team said yes. */
export type Yes = Said & { app: string; environment: string; image: string; cell?: { path: string; sha256: string }; rehearsal?: true };
/** `blocks`, `closes`: all that this package changes is that these images start nowhere any more, or that these apps no longer reach a partner (`partner/app`). Then one from Security is enough while Pave is down. */
export type Package = (Said | { record: null; approvedBy: string }) & { name: string; cluster: string; image: string; blocks?: string[]; closes?: string[] };
export type Look = { app: string; environment: string; person: string; approvedBy: string; record: string; minutes: number };

const NAME = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/, ORGANISATION = "pavedroads";
const said = ({ record, approvedBy: by }: { record: string | null; approvedBy: string | string[] }): boolean => record === null
  ? Array.isArray(by) && by.length === 2 && by.every(name => typeof name === "string" && name !== "") && by[0] !== by[1]
  : record !== "" && typeof by === "string" && by !== "";

/** Whoever only stops something waits for nobody: a name is enough. What it stops has to stand there, or the package counts as any other. */
const stops = ({ record, approvedBy: by, blocks = [], closes = [] }: Package): boolean => record === null && typeof by === "string" && by !== ""
  && blocks.length + closes.length > 0 && blocks.every(isDigest) && closes.every(pair => pair.split("/").length === 2 && pair.split("/").every(name => NAME.test(name)));

/** An image may start in one place. No end: it counts until Security blocks the image. */
export async function permitImage(store: Registry, key: Key, yes: Yes, now = new Date()): Promise<string> {
  if (!NAME.test(yes.app) || yes.environment !== "production" || !isDigest(yes.image) || !said(yes)) throw new Error("a permit needs app, production, image by digest, record and who said yes. Without a record: two people");
  return sign(store, key, yes.app, yes.image, { ...yes, timestamp: now.toISOString() }, now);
}

/** The signed package of rules and cluster parts may go into one cluster. The cluster stands where the app stands otherwise. */
export async function permitPackage(store: Registry, key: Key, yes: Package, now = new Date()): Promise<string> {
  const { name, ...rest } = yes;
  if (!NAME.test(name) || yes.cluster !== "production" || !isDigest(yes.image) || !(said(yes) || stops(yes))) throw new Error("a permit for a package needs its name, production, its digest, the record and who said yes. Without a record: two people, or one from Security when it only blocks an image or closes a partner");
  return sign(store, key, name, yes.image, { ...rest, timestamp: now.toISOString() }, now);
}

/** One person may look into one app, for an hour at most. It is attached to the tool, and only the newest one counts, so there is one look at a time. */
export async function permitLook(store: Registry, key: Key, tool: string, look: Look, now = new Date()): Promise<string> {
  const { minutes, ...rest } = look;
  if (!NAME.test(look.app) || !NAME.test(look.environment) || !look.person || !look.approvedBy || !look.record || !(minutes > 0 && minutes <= 60)) throw new Error("a look needs app, environment, person, who agreed, record and at most 60 minutes");
  return sign(store, key, "look", tool, { ...rest, image: tool, timestamp: now.toISOString(), end: new Date(now.getTime() + minutes * 60_000).toISOString() }, now);
}

/** A production secret may be opened once, within ten minutes. There is no image to lie beside, so the permit goes to Pave with the answer. */
export async function permitSecret(key: Key, about: { app: string; environment: string; secret: string; sealed: string; record: string; approvedBy: string }, now = new Date()): Promise<object> {
  if (!NAME.test(about.app) || !NAME.test(about.environment) || !about.secret || !isDigest(about.sealed) || !about.record || !about.approvedBy) throw new Error("a permit for a secret needs app, environment, secret, the digest of the sealed value, record and who said yes");
  const predicate = { ...about, timestamp: now.toISOString(), end: new Date(now.getTime() + 10 * 60_000).toISOString() };
  return JSON.parse((await makeBundle({ name: `ghcr.io/${ORGANISATION}/${about.app}`, digest: about.sealed, type: PERMIT, predicate }, key.sign, await key.publicKey())).toString());
}

/** A permit from before the key service was made again, word for word, with the key of today. Its day stays the day of the yes. */
export async function permitAgain(store: Registry, key: Key, app: string, image: string, permit: any, now = new Date()): Promise<string> {
  if (!NAME.test(app) || permit.app !== app || permit.environment !== "production" || !isDigest(image) || permit.image !== image || !said(permit)) throw new Error("only a permit for this app and this image in production is signed again");
  return sign(store, key, app, image, permit, now);
}

async function sign(store: Registry, key: Key, name: string, digest: string, predicate: object, now: Date): Promise<string> {
  const repo = `${ORGANISATION}/${name}`;
  await store.document(repo, digest);                  // not there: the store has to be filled first, and nothing is signed
  const bundle = await makeBundle({ name: `ghcr.io/${repo}`, digest, type: PERMIT, predicate }, key.sign, await key.publicKey());
  return (await attach(store, repo, digest, PERMIT, bundle, now)).digest;
}
