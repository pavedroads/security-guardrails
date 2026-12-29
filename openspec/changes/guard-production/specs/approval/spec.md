# Spec Delta

## Purpose
The approval service makes sure that two of our own people stand behind every change that goes forward, and that nobody waits for a yes to go back. It asks for the second factor on its own page, sets the check `approval` on GitHub, and signs the permit that production compares. In these scenarios Leila, Sofia and the others stand for real people, except where it says otherwise.

## ADDED Requirements

### Requirement: Every yes is given on our own page with the second factor
Every yes SHALL be given on the approval page, with the second factor that this person registered there. The check `approval` SHALL link to that page, and say who wrote the change, who is asked and why. A yes from anywhere else SHALL count as a comment, also "Approve" on GitHub and the word of an agent. A new second factor SHALL count only after the old one, or one person from Security, has confirmed it, and the very first of all at the console of its machine.

#### Scenario: An agent clicks for its person
- **WHEN** an agent on Yuki's laptop clicks "Approve" on Leila's pull request, with Yuki's sign-in
- **THEN** `approval` still waits

#### Scenario: Somebody else's key
- **WHEN** a thief, signed in as Sofia, registers a second factor of their own and says yes with it
- **THEN** it is refused, because neither Sofia's old key nor Security has confirmed it
- **AND** Sofia is told at once

#### Scenario: Quicker than the machine
- **WHEN** Pave gives Leila the address of the new ask, and Sofia opens it in the same second
- **THEN** the page asks Pave at once and shows the ask, or says that it is not here yet and looks again by itself
- **AND** it calls only that over what has ended

#### Scenario: A yes after a quiet moment
- **WHEN** Sofia reads the page for a while, and then touches their key
- **THEN** the yes arrives, because this machine never closes a quiet connection before the door in front of it does

### Requirement: One touch is for one change
A touch SHALL count once, and for nothing but what the page shows. The page SHALL ask for a finger, a face or a PIN each time, and never open inside another page. The second factor SHALL answer this one page, and no other of ours.

#### Scenario: A trick in a test copy
- **WHEN** the test copy of a pull request shows a page that looks like ours, and Sofia touches their key there
- **THEN** nothing is agreed, because the key does not answer that address

### Requirement: Somebody else reads the last version of every change
A pull request into `main` SHALL pass only when everybody who wrote in it has somebody else who read its last version and said yes. Engineers and approvers of the team and of its buddy team may read, at any time. In Platform and Security, and only there, the roles `platform` and `security` count as approver. Product managers read no code. A new commit, another target branch or another release size SHALL end the yeses given before.

#### Scenario: A team of five
- **GIVEN** Leila opened a pull request in `product-api-refunds`, and `approval` says "Leila wrote it. Sofia, Yuki or Owen can read it."
- **WHEN** Sofia follows the link, reads the change and touches their key
- **THEN** `approval` passes and says "Leila wrote it, Sofia read it."

#### Scenario: Two people mend each other's lines
- **WHEN** Marta and Chloe both sent commits to one pull request in `product-api-payouts`, and both said yes to its last version
- **THEN** `approval` passes, and nobody looks for a third person

#### Scenario: A new commit after the yes
- **WHEN** Leila sends one more commit after Sofia's yes
- **THEN** `approval` waits again, and shows Sofia what is new

### Requirement: Our own check comes first
`approval` SHALL let a change in only when the whole run that calls our shared file is green on the same commit, a repository's own checks included. The run SHALL call it by a version in `build-versions.yaml`, never by a branch. Two lists in `company-specs/release` say whether it is `app.yml`, `tool.yml` or `repository.yml` (`platform-workflows/app-build`), never the change. A run that is missing, skipped or made by another workflow SHALL count as red. So GitHub asks for `approval` only.

#### Scenario: Read, but not clean
- **WHEN** Tom says yes to Mateo's change in `platform-clusters`, and `repository.yml` is red, because it holds a private address
- **THEN** `approval` still waits, and names the red check

### Requirement: The writer is the person behind the commits
The writer SHALL be the person whose account sent the commits to GitHub, never the name written in them. The approval service SHALL know every account by its number at GitHub, never by its login. What an agent or Pave wrote SHALL count as written by the person who asked for it. Two of us SHALL read what a stranger wrote, and what an agent wrote without being asked. An agent SHALL never be one of the two. A sender without a known number SHALL count as a stranger.

#### Scenario: Another name in the commit
- **WHEN** Leila sends commits that carry Owen's name, and says yes to them
- **THEN** they hear "No. You wrote it. Sofia, Yuki or Owen can read it."

#### Scenario: An old name goes to somebody else
- **GIVEN** Leila changed the name of their account at GitHub, and a stranger took the old one
- **WHEN** each of them sends commits
- **THEN** those of the new name count as Leila's, and two of us have to read those of the old name

#### Scenario: GitHub does not say yet who sent it
- **WHEN** Pave opened a release, and GitHub does not say for ten minutes who sent its commit
- **THEN** nobody can say yes, and nothing passes
- **AND** it goes on by itself as soon as GitHub says it

#### Scenario: More than a thousand pushes to one branch
- **GIVEN** so many pushes went to a branch that we don't look back to the first one
- **WHEN** Owen opens a pull request from it
- **THEN** two of us read it, as if a stranger had written it, and the page says why
- **AND** one that Pave opened says that the same change on a new branch helps

### Requirement: The buddy team steps in when nobody is there
When nobody of the team can give a yes, because they are gone or `away` in the team file, the approval service SHALL ask the buddy team that this team named, for every kind of yes. While an approver of the team is there, the buddy team SHALL not put its apps live. The buddy team of Security is Platform. Platform also SHALL stand in for a buddy team that does not exist yet.

#### Scenario: A team of one
- **GIVEN** Ines is the whole team Merchants, wrote a change in `merchant-app`, and hears "No. Nobody else has read it yet. Yuki can."
- **WHEN** Yuki, from the buddy team Checkout, has read it and said yes
- **THEN** Ines can put it live, and nobody else is needed

#### Scenario: Away
- **GIVEN** Ines marked themselves as `away`
- **WHEN** Leila asks to put `merchant-app` live, with a change that Owen has read
- **THEN** Sofia and Yuki are asked, and the record says why: "Ines is away"

#### Scenario: Somebody of the team is there
- **WHEN** Ravi, from the buddy team Settlement, wants to put `refunds` live
- **THEN** they hear "No. refunds belongs to Checkout. Sofia is there."

### Requirement: Security reads a line that opens, lowers or leaves
A line in `app.yaml` SHALL need the yes of one person from Security who did not write it, when it lets somebody from outside in or do more (`public`, `agents`, `partner/...`), lowers a guard (tier, data, a shorter `keep`), or leaves the path (`custom`). A colleague SHALL read the other lines, if there are any. The approval service SHALL find such a line itself, by comparing the file before and after.

#### Scenario: A door and code in one change
- **GIVEN** Leila's pull request in `product-api-refunds` adds code, and opens `api` to `partner/card-processor`
- **WHEN** Amara has said yes to that line, and Sofia to the rest
- **THEN** `approval` passes and says "Leila wrote it. Amara read the line for the card processor, Sofia read the rest."

### Requirement: Any approver of the team puts it live
A release of an app or a tool SHALL go out with the yes of one approver of the team, also when they wrote or read the change, unless SEC-03 asks for three people. The page SHALL first show every value that will change, and who wrote and who read each change. The approval service SHALL look at every change in it again, and refuse it when one lacks the yes it needed. The first files of a new app need none, if they are exactly our starter code and the answers to `pave app create`.

#### Scenario: An engineer asks
- **GIVEN** Leila wrote `refunds` v1.1.0, Sofia read it, and Leila asked to put it live as R-1077
- **WHEN** Leila tries to give that yes too
- **THEN** they hear "No. You are an engineer. Sofia and Yuki are asked."
- **AND** when Sofia says yes, `approval` passes: "Leila wrote it, Sofia read it. Sofia is an approver, and said yes."

#### Scenario: A change that nobody else has read
- **WHEN** Sofia puts a release live, and one commit in it came into `main` without a yes
- **THEN** no permit is signed, and the page names that commit and who can read it now

#### Scenario: The first version of an app
- **GIVEN** Ravi made `fees` with `pave app create`, and nobody has read its first files
- **WHEN** Marta puts v1.0.0 live
- **THEN** it goes out, but not when one line in them is neither our starter code nor an answer of Ravi's

### Requirement: Nobody gives a right to themselves
Whoever asks for a right SHALL need the yes of somebody else who may give it. A new account, approver or team needs one person from Security. The buddy of a new team hears of it, and nothing waits. A colleague or an app that changes team, or a team that changes its buddy, needs an approver of each team. Whoever is an approver in both asks Security. Who agrees to anything else, from a budget to the end of an app, SHALL stand in one table (`design.md`), each row with a test.

#### Scenario: Owen becomes an approver
- **WHEN** Sofia asks that Owen becomes an approver of Checkout
- **THEN** Amara and Daniel are asked, and a yes from Sofia, Yuki or Owen does not count

#### Scenario: A new team
- **WHEN** Sofia asks for the team Checkout, with themselves as lead and Settlement as buddy team
- **THEN** one person from Security is asked, and nobody else
- **AND** Settlement hears of it

### Requirement: Nobody takes the name of an app
An app has one name for good, and only `company-org/repositories.yaml` says which repository is its own. A new line of Pave SHALL pass without a yes when no app has or had that name. A line that gets a new name, or says or no longer says what it was called before (`was`), SHALL need one person from Security. A new name SHALL say the one before, and keep the type and the app. No yes SHALL let in a line that takes the name or the history of another app, and none SHALL let the line of an app go.

#### Scenario: A new app needs no yes
- **WHEN** Pave brings the line `product-api-loyalty: merchants`, and no app is or was called `loyalty`
- **THEN** it passes, and nobody is asked

#### Scenario: A repository gets its new name
- **WHEN** the line of `refunds` gives its repository another name and says with `was` how it was called until then, by hand or by Pave
- **THEN** one person from Security is asked
- **AND** when `was` goes with the next change, every image and every yes from before counts on

#### Scenario: A line that wants the history of another app
- **WHEN** somebody brings the line `product-api-evil: {team: merchants, was: payments}`
- **THEN** nobody can agree to it, because the images and the history of `payments` would then count for `evil`

#### Scenario: Two lines for one app
- **WHEN** two changes come into `company-org` in the same moment, one with `product-api-loyalty` and one with `product-web-loyalty`
- **THEN** the last list without a mistake counts, and everything else goes on
- **AND** whoever takes one of the two lines out again needs one person from Security, and nobody else

### Requirement: Practice follows from the name of the app
An app for practice SHALL have a name of its own that begins with `practice-`, and stand in `company-org/repositories.yaml`. What a repository is called SHALL say nothing about it.

#### Scenario: A repository that only looks like practice
- **GIVEN** there is a repository `practice-evil`, and no line in `company-org` for it
- **WHEN** somebody opens a pull request there
- **THEN** somebody else has to read it, as everywhere

### Requirement: An app keeps its yeses when its repository gets another name
What the approval service writes down SHALL stand under the name of the app. When its repository gets another name, every yes, every no and every commit that came through here SHALL count on, and nobody SHALL be asked twice. An address with the old name SHALL lead on to the new one. A touch for the text with the old name SHALL count for the same commit, and for nothing else.

#### Scenario: A yes from before the new name
- **GIVEN** Sofia said yes to Leila's pull request for `refunds`, and it is not merged yet
- **WHEN** the repository of `refunds` gets another name
- **THEN** `approval` still passes, and nobody is asked again

#### Scenario: A page that was open while the name changed
- **GIVEN** Sofia reads a change, on a page that names the repository as it is called at that moment
- **WHEN** the repository gets another name, and Sofia touches their key after that
- **THEN** the yes counts for this change

#### Scenario: In the minute in between
- **WHEN** `company-org` says the new name already and GitHub does not have it yet, or the other way round
- **THEN** no check says no, no alarm rings, and no yes is lost
- **AND** the page says at most that the change is not here yet, and looks again by itself
- **AND** when the new name came into `company-org` past us, it says that Security has to look at that first

### Requirement: Only what came through here counts
The files on `main` of `company-org` and `security-guardrails` SHALL decide who may say yes, never those in the pull request. A commit there that the approval service did not let in SHALL call Security, and count for nothing until they have said yes to it on the page. One in `platform-deployments` SHALL call Security too. While Security is invented, it SHALL call an owner. Whom it calls SHALL come from the files that count.

#### Scenario: An owner for three minutes
- **WHEN** a thief with an owner's sign-in switches the rule of `company-org` off, pushes the line `evil: approver`, and switches it on again
- **THEN** within two minutes Amara and Daniel are called, and a yes from `evil` counts for nothing

#### Scenario: A merge a moment ago
- **WHEN** a change that has its yes was merged seconds ago, and GitHub does not find its pull request by the commit yet
- **THEN** the commit counts, and nobody is called

#### Scenario: GitHub falls silent
- **GIVEN** a commit in `platform-deployments` came past us, and Security was called
- **WHEN** GitHub does not answer for an hour
- **THEN** nobody says that it is over

#### Scenario: GitHub falls silent just after a yes
- **GIVEN** a commit in `company-org` came past us, and Security was called
- **WHEN** Amara says yes to it, and GitHub does not answer in that second
- **THEN** the yes is kept, and the commit counts as soon as GitHub answers again
- **AND** nobody touches a key twice

#### Scenario: A commit that names another owner
- **WHEN** a commit in `company-org` that came past us makes `evil` the owner in place of the real one
- **THEN** the alarm calls the owner from the files before it, and never `evil`

#### Scenario: Nobody can say in that minute whom to call
- **WHEN** nobody can read the files that count in the minute in which such an alarm opens
- **THEN** the alarm waits for the next look, one minute later, and then calls the right ones
- **AND** when there is no answer again, it opens all the same

#### Scenario: A commit without a file
- **WHEN** somebody pushes a commit that changes no file straight to `main` of `company-org`
- **THEN** it waits for a yes like any other, and its page says "No file changes in it"

#### Scenario: Somebody moves main
- **WHEN** a forced push takes `main` of `company-org` away from the last commit that came through here
- **THEN** Security is called, the files from before count, and the page names that last commit
- **AND** nobody is asked for a yes, because the newest commit does not show what else is new there, and what is gone
- **AND** it is over when `main` is back at that commit, and stays one alarm until then, whatever comes on top of it or whether GitHub answers

### Requirement: A robot's version lines need one approver
When every commit comes from Dependabot or `upkeep` and only version lines changed, one approver SHALL be enough. At level 3 Pave may then merge without a person, but never a new major version, a new maker or the end of a base. The approval service SHALL decide this itself, from the changed lines. Two of us SHALL read a robot's change in `company-org`, `platform-workflows`, `security-guardrails`, `platform-clusters` and `platform-agents`, and any line that is no version.

#### Scenario: A new version in payments
- **WHEN** Dependabot changed one version line in `product-api-payments` and nothing else, and Yuki says yes
- **THEN** `approval` passes with this one approver, and says "only version lines"
- **AND** the same change in `platform-clusters` waits for a second one of us

### Requirement: Two others read what guards everybody
A change of the shared build, of a workflow in `platform-images` that signs, of the approval service, of the programs in `company-org`, or of anything these run SHALL be read by two people who did not write it, one of them from Security. A robot's version line is no exception.

#### Scenario: Tom changes the shared build
- **WHEN** Tom changes `app.yml` in `platform-workflows`, and Daniel has read it and said yes
- **THEN** `approval` waits for one more reader, such as Elin or Amara

### Requirement: People are counted, never accounts
People SHALL be counted from `company-org/accounts.yaml`: two accounts of one person as one, and one that has never signed in as nobody. In an invented team the rule SHALL run as a rehearsal: as for real between its invented people and the accounts that play them, but it ends as neutral, with the word "rehearsal". A played yes SHALL let in only what one of us wrote for the apps and wikis of invented teams. For all else, and for a right of a real account, a real person SHALL say yes too.

#### Scenario: Two accounts of one person
- **WHEN** Leila says yes to their own change with a second account
- **THEN** they hear "No. Both accounts are Leila."

#### Scenario: A rehearsal
- **GIVEN** in an invented Checkout one real account plays Leila, and another one plays Sofia
- **WHEN** the first opens a pull request, and the second says yes to it
- **THEN** `approval` waited for that yes, and ends as neutral with the word "rehearsal"

#### Scenario: Two stand-in keys get out
- **WHEN** a thief with the stand-in keys of an invented Elin and Daniel says yes to a change in `platform-workflows`
- **THEN** `approval` waits until a real person has said yes

### Requirement: One real person alone is not held up
Real people are the owners in `company-org/strong-accounts.yaml`, who count for Platform and Security while these teams are invented, and everybody in a team that is not invented, once they have signed in. While one alone counts, one touch of theirs SHALL be enough, also for their own change, and `approval` ends as neutral with the note "no second person". This SHALL end for good when a second one counts. A change that leaves one alone again SHALL need two yeses, and whoever leaves may give one.

#### Scenario: Alone
- **GIVEN** one owner is the only real person, all five teams are invented, and `aloneWithoutKey` is off
- **WHEN** they open a pull request in `company-handbook`, and touch their key on our page
- **THEN** `approval` ends as neutral with "no second person", and they can merge
- **AND** an agent with their GitHub sign-in can't, because it has no touch

#### Scenario: Fewer real people
- **WHEN** two real people count, and a change takes one of them out of the files
- **THEN** `approval` waits until both have said yes
- **AND** only then the other one is alone again, and not held up

### Requirement: While one person builds alone, their own work needs no key
While one real person alone counts and `aloneWithoutKey` is on, a pull request in our own repositories (no app, no wiki of a team) SHALL pass without a touch when nobody else wrote in it and our own check is green. `approval` SHALL end as neutral and say why. A release, a version of a tool, a file below `apps/`, what Pave, a robot, an agent or somebody else sent, and a commit that `approval` had not let in SHALL need the same yes as before. A version's page SHALL name the changes without a key.

#### Scenario: They change our lists
- **GIVEN** one owner is the only real person, and has a passkey that counts
- **WHEN** they open a pull request in `company-org`, and our own check is green
- **THEN** `approval` ends as neutral with "No yes is needed while one person builds this. No second person."
- **AND** after the merge the change counts, and no alarm rings

#### Scenario: Straight to main
- **WHEN** a commit of theirs comes into `main` of `company-org` without a pull request
- **THEN** the alarm rings, and neither this commit nor what follows it counts
- **AND** that ends with a yes with a key, or when `main` is put back to where it was

#### Scenario: A version with both kinds of changes
- **GIVEN** since the last version of a tool one change went in without a key, and another one came past us
- **WHEN** they open the page of the next version
- **THEN** it names the one without a key, and says that nobody else has read either of the two

#### Scenario: An agent with their sign-in
- **WHEN** an agent works with this person's own sign-in at GitHub, and not through Pave
- **THEN** it counts as this person, because GitHub can't tell the two apart

#### Scenario: The second person comes
- **WHEN** a second real person makes a passkey, and it counts
- **THEN** each open change waits for somebody who did not write it, and nobody had to switch anything
- **AND** that holds from this moment on, also while GitHub is silent

### Requirement: The permit names the app, the environment and the image
After the yes to production, the approval service SHALL sign a permit (`company-specs/evidence`) for this app, environment and image. First it SHALL itself read the pull request, the proofs and any no of our scanner, never from Pave. A look inside and a new secret SHALL each need a short one. For a secret the page SHALL show the app, the secret, who typed it and the first 16 letters of the sealed value's digest, for both to compare. That permit goes to Pave with the answer, never into our store.

#### Scenario: "Ready" is too old
- **WHEN** Sofia says yes, and the scanner said "ready" for this image 49 hours ago
- **THEN** no permit is signed, and the page says that the scanner has to look again

#### Scenario: Pave says one thing and hands over another
- **GIVEN** somebody broke into Pave, and a request says v1.1.0 while its pull request names a strange image
- **WHEN** Sofia opens the page
- **THEN** it shows the image from the pull request, says that it is not v1.1.0, and signs nothing

### Requirement: An image belongs to the app whose repository built it
An image SHALL count for an app only when its build record names the repository of this app, by the name of today or by one that this repository had before, and GitHub's number of the repository is the right one. This holds in development and staging too. No other name SHALL count, also none that looks like it. The page SHALL say which repository the image really came from.

#### Scenario: An image from before the new name
- **GIVEN** `refunds` v1.1.0 was built when its repository had another name
- **WHEN** Sofia puts it live
- **THEN** it goes out, and the page says how the repository was called when it was built

#### Scenario: An image of another repository
- **GIVEN** somebody who may write in `product-api-payouts` brought an image of theirs to the place where the images of `refunds` lie
- **WHEN** a request names it for `refunds`, in any environment
- **THEN** `approval` waits, and says where the images of `refunds` have to come from

#### Scenario: Somebody takes the old name
- **GIVEN** the repository of `refunds` had another name before, and a thief has an owner's sign-in
- **WHEN** the thief makes a new repository with that name, and our shared build signs an image from there
- **THEN** it counts for nothing, because GitHub gives a number to a repository only once
- **AND** while GitHub has both names, `approval` holds every new image of `refunds` up until Security has looked

### Requirement: A package needs a permit too
A package of rules and cluster parts SHALL need a permit too, after the yes of an approver of Platform or Security. While Pave is down, two people SHALL agree to its digest, one of them from Security. One from Security alone SHALL be enough when it only blocks an image or closes a partner.

#### Scenario: Pave is down
- **WHEN** Pave is down, and Elin and Daniel say yes to the signed package that mends it, which has no version
- **THEN** the permit names its digest and both people, says that there is no run record yet, and the clusters can take it
- **AND** Daniel alone is enough for a package that only blocks an image

### Requirement: Whoever is on call hears of a look inside
For each permit for a look into production there SHALL be one issue in the app's repository within two minutes: the app, until when, the number of the run record, and who is on call. This machine signed the permit, so it SHALL come from here, and never from Pave. The issue names neither the person nor the reason, because strangers read it too, and it closes by itself when the look is over.

#### Scenario: A look inside at night
- **GIVEN** Yuki may look into `refunds` for an hour, and Sofia said yes at 02:14
- **WHEN** somebody has broken into Pave, and it tells nobody
- **THEN** Chloe, who is on call, has an issue at 02:16 at the latest. It says until when, how to find out who it is, and how to put them out

### Requirement: Going back and stopping wait for nobody
One engineer or approver of the team, or whoever is on call, SHALL be able to stop an app or go back to one of its last two healthy versions: alone, at once, with the second factor. A release that goes back by itself needs nobody. The service SHALL see this from the files, not from Pave. One person from Security can pause any app, put anybody out, and block an image or one day of a base. What is blocked gets no permit, and nobody goes back to it. Lifting a block takes two, one from Security.

#### Scenario: Back at 03:12
- **GIVEN** `refunds` v1.2.0 gets worse at night, and Chloe from Settlement is on call
- **WHEN** Chloe goes back to v1.1.0 with the second factor
- **THEN** `approval` asks nobody for a yes, and the permit of v1.1.0 still counts
- **AND** a "Request changes" that somebody clicks on GitHub holds nothing up

#### Scenario: The sign-in is silent while somebody has to go
- **GIVEN** Amara puts Owen out, and the sign-in does not answer
- **WHEN** Amara looks at the page after a minute
- **THEN** it says that Owen is out here and that their sign-in is still open, since when, and how Platform closes it by hand
- **AND** an issue has called Platform: from Pave while the list waits at the sign-in, and else from the approval service
- **AND** the list of everybody who is out goes there again until the sign-in has shut them

#### Scenario: A real person is let in again
- **GIVEN** their line and their number left `company-org` when Security put them out
- **WHEN** two people let them in again
- **THEN** Pave opens the change that writes back what went, as it stood, and one person from Security reads it
- **AND** the page says "in again" only when the line stands on `main` and the sign-in is open

#### Scenario: Whoever is out takes another name on GitHub
- **GIVEN** Security put somebody out, and nobody has let them in again
- **WHEN** their account gets another name on GitHub, and that name comes into `accounts.yaml`
- **THEN** they stay out, because the number of the account is the same
- **AND** when two people let them in again, they come in under the new name

#### Scenario: That was not me
- **GIVEN** Pave told Sofia that they had just put `refunds` live
- **WHEN** Sofia answers "that was not me"
- **THEN** the release stops (`platform-cli/requests-and-records`), and every yes of theirs that was not used yet is asked again
- **AND** the image is blocked until Security has read it, because a permit can't be taken back
- **AND** Sofia's second factor counts again only when one person from Security has confirmed it

### Requirement: One list says who is out
The approval service SHALL be the one that knows who is out. After each change it SHALL send the sign-in the whole list, signed, with a number that only grows, and with the numbers of the lists before it. A real account stands there by its number on GitHub, or as `github.NAME` while nobody knows the number. An invented person stands there by the name.

#### Scenario: Somebody else gets the name of whoever is out
- **GIVEN** Security put somebody out, and their account has another name on GitHub by now
- **WHEN** the old name comes into `accounts.yaml` with the number of somebody else
- **THEN** the new one comes in, and keeps their passkeys and their yeses
- **AND** the first one stays out, with every account of theirs

#### Scenario: A second account comes later
- **GIVEN** Security put somebody out
- **WHEN** another account of the same person comes into `accounts.yaml`
- **THEN** it is out too, until two people let them in again
- **AND** when the word that joined the two was a mistake and goes, the other account is in again, and Security confirms the passkey that it had

#### Scenario: The line has gone already
- **GIVEN** somebody's line has left `company-org`, and nobody put them out
- **WHEN** Security puts out the name that they had last
- **THEN** the account that had this name is out, whatever name it gets later

#### Scenario: Somebody with two accounts says that it was not them
- **WHEN** they say so with one of the two
- **THEN** every sign-in, every open yes and every passkey of both ends, also what stands under a name of before

### Requirement: The sign-in follows the list
The sign-in SHALL read the list before it opens an account, and open nobody new while it can't. An older list SHALL never replace a newer one. What somebody wrote there by hand SHALL stay until somebody takes it away by hand.

#### Scenario: The approval service has forgotten somebody
- **GIVEN** the memory of the approval service comes back from a copy, and Security put somebody out after that copy was made
- **WHEN** the next list reaches the sign-in
- **THEN** the sign-in sees that this list does not know the one before it
- **AND** they stay out by a line by hand, and the log of the sign-in says so until somebody looks at it

#### Scenario: A list comes late
- **GIVEN** Security put Owen out, two people let Owen in again, and Security put Owen out once more
- **WHEN** the list of the time in between reaches the sign-in last
- **THEN** the sign-in refuses it, and Owen stays out

### Requirement: The README shows the way of a yes
Below "Who says yes" the README SHALL show a drawing of how one yes to production becomes a permit and the check `approval`, and which two locks look at them. Each box that stands for a file SHALL lead to it.

#### Scenario: The desk moves
- **WHEN** somebody gives `approval/desk.ts` another name, and leaves the drawing as it was
- **THEN** the check of the pull request is red, and names the file that is gone

#### Scenario: Somebody new in Security
- **WHEN** somebody opens the README for the first time, and is asked what stops an image that nobody said yes to
- **THEN** they name both locks from the drawing
