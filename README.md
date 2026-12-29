# security-guardrails

Ten rules with a test each, and the approval service. What it promises, and how far it is: [the spec](openspec/changes/guard-production/proposal.md), [how it is built](openspec/changes/guard-production/design.md), and [what is done and what is not](openspec/changes/guard-production/tasks.md).

The rules are files. The yes is given by a person, with a second factor, on a machine of its own.

![The ten rules of Security, and the six places where they are checked: at your pull request, in staging, before a release, at each start, while a program runs, and every day. Most of them say no long before production. For two of them nobody can ask for an exception.](docs/drawings/ten-rules.png)

*Its source is [ten-rules.drawio](docs/drawings/ten-rules.drawio), and [this is how to change it](https://pavedroads.github.io/company-handbook/do/change-a-drawing/).*

**Not there yet:** the yes of a real person to a version for production. So far invented people say that one, with keys for trying, and each of them is called a rehearsal. On 28 December 2026 the owner of this organisation gave the first three real yeses, to other changes. GitHub asks for our check in the five apps, in `company-specs` and in `platform-deployments`, and not yet in the other repositories. The clusters take nothing from our versions yet: they read `blocked.yaml` from `main`. And no program looks at SEC-05, SEC-06 and SEC-07 every day yet.

This repository belongs to Security. It is one of several that make up [Paved Roads](https://github.com/pavedroads), a small and complete example of a developer platform. Licence: [MIT](LICENSE).

## What is here

| Folder or file | What it holds |
|---|---|
| `rules/` | ten cards, one for each rule: why, the limits that programs read, where it is checked |
| `tests/` | for each rule the cases that every place has to answer the same way |
| `partners/` | which other company may be called by which app, with which data, until when |
| `exceptions/` | which app may wait with which rule, for 30 days at most |
| `build-versions.yaml` | the versions of the shared build whose signature counts |
| `blocked.yaml` | images that start nowhere |
| `check/` | looks at all of these files |
| `approval/` | the approval service: its page, the check `approval` on GitHub, the permits, and the look at everything from outside |

## Who says yes

![A new version of an app goes to production. Pave opens a pull request, an approver says yes on the page of the approval machine, and that machine signs a permit and sets a check on GitHub. GitHub merges only with the check, and production starts the app only with the permit.](docs/drawings/one-yes.png)

*Its source is [one-yes.drawio](docs/drawings/one-yes.drawio), and [this is how to change it](https://pavedroads.github.io/company-handbook/do/change-a-drawing/).*

The approval service runs on a machine of its own. It reads each open pull request from GitHub, works out who has to say yes, and sets the check `approval`. The link in the check leads to its page. There a person sees what will change, and answers with a passkey. The key signs exactly the lines on the page. "Approve" on GitHub counts as a comment. Whoever comes back later finds at the same address what a yes was given to, who gave it and when.

An app keeps one name for good, such as `refunds`. Its repository is called `product-<type>-<app>`, such as `product-api-refunds`, and keeps that name for good too. `repositories.yaml` in `company-org` says which belongs to which. An address on that page with the name of an app leads on to its repository.

| File in `approval/` | What it does |
|---|---|
| `judge.ts`, `table.ts`, `app-file.ts`, `cell-file.ts`, `company.ts` | who has to say yes to what, and why. They only think: no network, no clock. `company.ts` also makes the one list of our apps out of `company-org`: the name of each, and what its repository is called |
| `requests.ts`, `world.ts`, `github.ts` | what GitHub knows about a pull request, about our people and about our lists |
| `desk.ts` | the rounds: look, ask the judge, set the check, tell Pave |
| `production.ts`, `tool.ts`, `proofs.ts`, `permit.ts`, `statement.ts` | what we look at before production, or before a new version of one of our tools, and the signed permit |
| `again.ts` | for the day on which the key service is made again: signs every permit for production once more with the new key |
| `keep.ts` | what this machine remembers: every yes with the text that was signed, and what it let in. An app stands there under its one name |
| `asks.ts`, `look-answer.ts`, `calls.ts` | asks that are no pull request, and the calls to Pave |
| `hurry.ts`, `hurry-page.ts`, `hurry-words.ts`, `hurry.js`, `hurry.css` | a bad hour: "that was not me", put somebody out, block an image, pause an agent. It knows who is out, and sends the sign-in the whole list after each change, by the number of each account. It calls Platform when the sign-in has not done it after a minute |
| `server.ts`, `page.ts`, `page.js`, `page.css`, `sheet.ts`, `partner-file.ts` | the page, and the lines that a key signs |
| `clock.ts` | no permit is signed while our clock and GitHub's stand two minutes apart |
| `visitors.ts`, `passkeys.ts`, `first-key.ts`, `stand-in-key.ts`, `rehearse.ts` | sign-in, passkeys, and the played yes of an invented person |
| `new-keys.ts` | tells the owner of an account at once when somebody made a new passkey for it |
| `outside.ts` | once a minute: does everything open, which alarms ring, do figures and heartbeat arrive. What is not well is one issue. It closes by itself when it is over, with the time it took. A look into production is one too, named `look`, for whoever is on call |
| `from-outside.ts` | tells Security and Platform when somebody used the emergency key, or tried one that is none |
| `nobody-looks.ts` | runs on GitHub, on a timer: an alarm when `outside.ts` itself has stopped |
| `counter.ts` | where `outside.ts` asks for its token of GitHub. It runs as a user of its own without a password, gets a token for the issues of one repository, and hears what came past us, which commit of `company-org` counts and which looks are open. Nothing else |
| `key-service/` | OpenBao on that machine. It signs with three keys and gives none away. New keys are made in a second one beside it, so the page goes on |
| `up`, `send` | bring it onto its machine |
| `copies/`, `registry.ts`, `proofs.ts`, `trusted_root.json` | files that another repository of ours owns. `copies/COPIES` says which one, and a test compares them |

On that machine:

```sh
approval/send ./machine ssh approval   # from your own computer: packs this folder and installs it there
journalctl -u approval                 # what it did
# The very first passkey of all, with two people present, or one while there is only one: the first line shows its number, the second one confirms it
sudo -u approval /opt/node/bin/node /opt/approval/now/first-key.ts /var/lib/approval/approval.db ACCOUNT
sudo -u approval /opt/node/bin/node /opt/approval/now/first-key.ts /var/lib/approval/approval.db ACCOUNT NUMBER
```

The first day, in this order:
1. Make the first real passkey on <http://approve.pavedroads.localhost:7080/keys>, and confirm it with the two lines above. Each of them says what comes next. From then on, what is on main in `company-org` and `security-guardrails` counts only when it came through here. This step was done on 28 December 2026.
2. In `settings/rules/where.yaml` of `company-org`, take one repository after the other out of the list at `approval`: first one that nobody needs that day, `security-guardrails` and `company-org` last. From then on GitHub merges nothing there without our check. The first one was `company-specs`, on 28 December 2026.

Each change in each repository has that check already (`"everywhere": true` in `approval/settings.json`). It stays on: a rule that asks for a check that never comes shuts a repository for everybody.

**While one real person builds this alone, their own work needs no key.** `"aloneWithoutKey": true` in `approval/settings.json` has said so since 28 December 2026. What they alone wrote in one of our own repositories passes as soon as our own check is green, and `approval` says why. The apps and the wikis of the teams are not meant. It still comes through a pull request, and it is written down like any other. An agent that works with this person's own sign-in counts as this person, because GitHub can't tell the two apart.

What needed a yes with a key before still needs it:

- a release, and a new version of a tool
- a file below `apps/` in `platform-deployments` that a person wrote by hand
- whatever somebody else wrote, or a robot, or one of our own agents that comes through Pave
- a commit on `main` that came without a pull request, or before `approval` had let it in

It ends by itself on the day a second real person counts. Make that person an owner in `strong-accounts.yaml` first. Otherwise nobody can say yes to what the first one wrote. With only two, a change of what guards everybody has nobody for its second reader. Who that is has to be settled [before the second one comes](openspec/changes/guard-production/design.md#open-questions). To end it sooner, write `false` there, and bring the new version onto the machine.

## See a block work, once

With the practice image, which no app uses. It takes ten minutes, and it is best done on the first day. You need your passkey, and the computer of the demo.

1. Open <http://approve.pavedroads.localhost:7080/hurry/block>. Below "Another one", put in this line and press "Look at it":
   `sha256:908e2a377fdd1503c794961f165a3327c3b59116766dd42c7727846284754df1`
2. Say why, for example "A try". Press the button and touch your key. The next page shows line by line what is done. Pave brings the line into `blocked.yaml`, and nobody is asked a second time.
3. Ask each cluster whether it would start this image. The command only asks, and starts nothing:
   ```sh
   cd ~/pavedroads/machine
   ./machine ssh clusters /srv/clusters/blocked/ask sha256:908e2a377fdd1503c794961f165a3327c3b59116766dd42c7727846284754df1
   ```
   Before the block each cluster says `it is not blocked here`. Five minutes after it at the latest, each one says `refuses it. Ask why with: pave why`, and the number of your block.
4. On the page of the block, press "Take the block from the image 908e2a377fdd". Two people do that. While there is only one real person, one is enough.
5. When that page says "the line is off the list", take it back in the clusters too, and ask them again as in 3. Now each one says `it is not blocked here`:
   ```sh
   ./machine ssh clusters /srv/clusters/blocked/lift sha256:908e2a377fdd1503c794961f165a3327c3b59116766dd42c7727846284754df1
   ```

## Try it in five minutes

With Node 26: `npm ci`, then `npm run check`. Write `people: 1` into `rules/sec-03.yaml` and run it again: it says no, and why. `npm test` runs every test. It also needs GitHub's program [`gh`](https://cli.github.com), 2.72 or newer, without a sign-in. Debian and Ubuntu bring an older one. With `CHROME=/path/to/a/chromium` a real browser also makes a passkey on our page and says yes with it.

A change here needs the yes of one person from Security who did not write it. For `approval/`, `check/`, `.github/` and the package files it needs a second reader too. While one real person builds this alone, [their own work needs none](#who-says-yes).
