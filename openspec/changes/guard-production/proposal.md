# Proposal

## Why

Nobody should be able to change production alone, and nobody should have to look for a third person. GitHub knows neither our buddy teams nor who really wrote a change, and an agent on a laptop can click its "Approve". So we need rules that a program can read, and a service of Security's own that asks the right people.

## What Changes

- Ten rules, each with a reason and a test, that say no in the same words everywhere. Beside them two lists: the versions of the shared build that count, and the blocked images.
- The approval service: it works out who has to say yes, asks for the second factor on its own page, sets the check `approval` on GitHub, and signs the permit that production compares.
- Going back and stopping take one person, at once.
- A partner is asked for with one command, and a known company is answered the same working day.
- An exception is for one app and one rule, and ends after 30 days at most.

## Capabilities

### New Capabilities

- `rules`: the ten rules and their tests, how they change, the two lists, and the package for the clusters
- `approval`: who has to say yes, the page with the second factor, the check, people and not accounts, rehearsal, the permit, going back and stopping
- `partners`: asking for a company, the answer, one app and one direction, the end, closing
- `exceptions`: asking for time, who agrees, which rules know none, how one ends, who sees it

### Modified Capabilities

None. This is the first change.

## Impact

- Every repository: without the check `approval` nothing gets into `main` (`company-org/github-settings`).
- Every team: a yes is given on one page. "Approve" on GitHub is only a comment.
- It leans on `platform-clusters/approval-machine`, `company-org/people`, `company-org/strong-accounts`, `company-specs/evidence`, `company-specs/run-record` and `security-scanning/ready`.
- `platform-clusters/last-check`, `platform-workflows/app-build`, `platform-cli/releases` and `platform-agents/levels` lean on it.
- By hand, by the owner: bring a key of our GitHub App `approval` into the key service, register the first second factor, give the first yes.
