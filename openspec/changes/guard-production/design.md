# Design

## Context

Security owns this repository, and in it the code of the approval service: the program behind the page where people say yes. It runs on a machine of its own, with a key service beside it (`platform-clusters/approval-machine`).

![A new version of an app goes to production. Pave opens a pull request, an approver says yes on the page of the approval machine, and that machine signs a permit and sets a check on GitHub. GitHub merges only with the check, and production starts the app only with the permit.](../../../docs/drawings/one-yes.png)

## Goals / Non-Goals

**Goals:** nobody changes production alone, and nobody has to find a third person. A break-in at Pave or GitHub gives nobody a yes.

**Non-Goals:** who is ready to read a change: the lead says so, and no machine checks it. The form of our files (`company-specs/rule-card`, `company-specs/partner-and-exception`).

## Decisions

**One small program,** in TypeScript on Node 26, with few packages of others. It asks GitHub for news every minute, and Pave's API only for what is no pull request, such as a look inside.

**Two proofs for one yes.** The company sign-in says who somebody is. The yes needs a passkey of the same person, which the approval service keeps itself, so whoever breaks the sign-in still can't say yes. It is registered for the full name `approve.pavedroads.localhost`, and signs the digest of what the page shows. Looked at: GitHub's own approval, which an agent can click, and its environments, which know no buddy team.

**GitHub takes the check only from our App,** because a workflow can fake one by its name (tried). Neutral lets a change in without calling it a success (tried).

**An issue proves nothing,** because anybody may open one in a public repository, Apps too (tried). Our programs believe only an App of ours. This one opens every alarm (`platform-clusters/alarms`), and reads a no in `security-scanning-results` itself.

**Who agrees to anything else is one table,** and each row has a test.

| What | Who agrees |
|---|---|
| production secret, extra run, look inside | another one who works on the code |
| end of an app, a database or files | two, one of them an approver |
| a release that goes on with too few calls to judge it | two, one of them an approver |
| rest of a team file, with the number of whoever leaves us | an approver of the team or its buddy |
| end of a team | the buddy team |
| partner, exception, rule, accepted build version, more trust for an agent, who plays whom, a new name on the rota, another name for the repository of an app, rest of `company-org` | one from Security who did not ask |
| less trust for an agent | one alone, of a team that uses it or of Security |
| two people swap weeks on the rota | the other one of them |
| path, image file | another one from Platform; for a new image or signer one from Security |
| package for the clusters | an approver of Platform or Security; while Pave is down two, one from Security |
| package that only blocks an image or closes a partner | one from Security |
| a guest; no "ready", or no 30 minutes in staging | two named people, one from Security |
| a file in `platform-deployments` while Pave is down | both owners |
| a new version of the approval service | one from Security and one from Platform, at its console |

Only these pass without a yes from anybody else, and only when Pave opened them: development and staging, yourself as away, a new app inside the budget (its line in `company-org` holds the team and nothing else, and nobody has had its name), going back, stopping and starting again (`platform-cli/apps`), a package that only opens a partner, and the copy of `dependabot.yml`. The end of an app is asked once: after the yes to it, its files go and its line in `company-org` changes under the same record. An app whose name begins with `practice-` also passes when one of us opened it, because people learn there alone. The app's name in `company-org` counts, never what a repository is called. It does not pass when it opens to the outside (`public`, `agents`, a partner), calls a real partner or brings a new image into production. A robot's version lines pass at level 3.

**An app has one name, and its repository another one.** `company-org/repositories.yaml` ties the two together, and `company.ts` makes the one list out of it that everything here asks. Which names a repository had before follows from the name of today, by one rule in `company-specs` (`namesOf`), so `company-org` need not say it for good. What this machine writes down stands under the app's name. So when a repository gets another name, no row changes, and there is no move that could stop halfway. The text that somebody signs names the repository. After a new name there is such a text for each name, and a touch for any of them counts. Looked at: only the new text, but then every open yes is asked again. A version from before a new name does not know the text of today, and it takes some of our own repositories for something else. So after a new name nobody goes back behind it, and a mistake is mended forward.

**In the minute between the two names** GitHub gives a token only for the name that it has. So `github.ts` asks for the new one first and then for the one before, and a name that GitHub does not know is no refusal.

**A name can be given away, a number never.** GitHub leads an old name on only until somebody makes a new repository with it. So whether a branch is ours follows from GitHub's number of the repository. For an image the name and the number have to be right, and the certificate of its build holds both. The same goes for accounts. A login changes with the name of an App or with a person's own wish, and then somebody else can have the old one. So robots are known by the numbers in `company-specs` (`robots`), and people by the numbers in `company-org/accounts.yaml`. Looked at: the number of the App itself, but GitHub shows it on some issues and not on others, and never on a commit.

**Permits go into our own store,** because GitHub's registry takes nothing from an App. Only the one for a secret goes to Pave, with the answer. The store only takes additions. Which commit came through here last, and whether a second real person has ever counted, stands only in the memory of this machine (`approval.db`).

**A moved `main` asks for no yes.** After a forced push the newest commit can look harmless while an evil one lies below it. Its page would show the newest one only. So nobody is asked, and it is over when `main` is back where it was. Looked at: a yes for the newest commit, and it was tried. It let in a line that made somebody else the owner, and nobody had seen that line.

**Alone, and no key for one's own work.** One person builds all of this so far. A touch of theirs on their own change adds no second pair of eyes. It only shows that they were there, and it holds up every step while they are away. So the owner decided on 28 December 2026: what they alone wrote in our own repositories passes without it. A release keeps its yes. The setting comes with the program (`approval/settings.json`), so no commit alone can switch it on. Looked at: taking their passkey away. Then nobody real could say yes to anything, and the four repositories that ask for a yes would wait for good.

**One card, one list of cases, three programs.** The command checks files, Kyverno stands in the cluster, our scanner and a small program make the daily round. Looked at: one language for all, but then the command needs a cluster.

![The ten rules of Security, and the six places where they are checked: at your pull request, in staging, before a release, at each start, while a program runs, and every day. Most of them say no long before production. For two of them nobody can ask for an exception.](../../../docs/drawings/ten-rules.png)

## Risks / Trade-offs

- [Whoever holds the approval machine holds every yes] → Two people open it, and each signature is compared with the run records.
- [It is down, or the sign-in is, so nothing gets into any `main`] → One person goes back or stops by hand (`platform-clusters/delivery`).
- [A writer touches no key, so an approver with a colleague's laptop can be both people] → We chose fewer steps. `touches: 2` in the card of SEC-03 asks the writer too.
- [While one person builds alone, whoever has their sign-in at GitHub can change our lists and rules, and the types and partners that the clusters fetch from `main`. So can an agent that works with it] → A release still needs a key. Each change comes through a pull request and is written down, and the setting ends with the second real person.
- [Without a certificate a program on a laptop can answer in place of our page] → Everybody named hears of each yes at once. Before a second real person comes, the page gets a certificate.

## Not tried yet

- What a red `approval`, set by hand, holds up. (That a green one set by hand lets nothing in was seen on 25 December.)
- Who sent a commit: from a fork, for a suggestion taken on GitHub's page, and after a forced push by a second person. After a forced push by the writer our check named the right one, on 27 December 2026.
- A passkey of each kind, one in a laptop and one in a phone, also through SSH. (The first real one works on `approve.pavedroads.localhost:7080` without a certificate. Seen on 28 December 2026.)

## Open Questions

- One of two real people is gone without a last yes, and the other can't lower the number alone. Does the owner want a way out?
- Two real people count, and one of them changes what guards everybody (`approval/`, `check/`, the shared build). That needs two readers who did not write it, and there is only one. Who is the third? It has to be settled before the second person comes.
