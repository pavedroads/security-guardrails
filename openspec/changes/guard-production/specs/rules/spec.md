# Spec Delta

## Purpose
How the ten rules are tested, how they change, and what goes into the clusters. A rule's card stands in `company-specs/rule-card`.

## ADDED Requirements

### Requirement: Ten rules, each with a test
Each rule SHALL have a card and a test. SEC-01 only images that carry our signature. 02 a parts list for every image. 03 two people behind every change. 04 no serious flaw past its limit. 05 production kept apart. 06 closed, unless a line opens it. 07 no root, no extra powers. 08 every decision kept, never edited. 09 special access ends by itself. 10 an approved base, or our own copy.

#### Scenario: The auditor asks for proof
- **WHEN** the auditor asks how we know that SEC-07 works
- **THEN** Amara shows last night's test: a program with root was refused, the same one without root passed

### Requirement: The same answer in every place
Every place on a rule's card SHALL give the same answer to the same cases, or the new version SHALL not go out. SEC-02 and SEC-04 SHALL count in staging, at the release and every day. On a pull request GitHub's own check of new packages warns, and holds nothing up.

#### Scenario: One place is too kind
- **WHEN** the daily check lets a program with root pass that the cluster refuses
- **THEN** no package is made, and the test names the place

### Requirement: A stricter rule warns before it blocks
The rule on `main` SHALL count, never the one in a pull request. A stricter one SHALL tell each owner what breaks it, and only warn until its day (`blocksFrom`), at least 30 days later, or sooner when attackers already use the hole. Before the yes to a package that begins to block in production, the page SHALL name every app that would not start again.

#### Scenario: Not ready on the day
- **WHEN** Amara opens the page for the package on 1 March, the day the new SEC-07 blocks, and `payouts` still breaks it
- **THEN** it says that `payouts` would not start again

### Requirement: Two lists stand beside the rules
`build-versions.yaml` SHALL name the versions of `app.yml`, `tool.yml` and `repository.yml` that count. `blocked.yaml` SHALL name the images that nobody may start or build on, by digest and run record, never with the flaw. Our scanner, the shared build and the clusters SHALL follow both. Security adds a version after comparing its commit with `main` of `platform-workflows`.

#### Scenario: A version nobody has added
- **WHEN** a version that is not on the list signs an image of `refunds`
- **THEN** the image gets no "ready", and starts in no cluster

### Requirement: The clusters get all of it in one package
What the clusters check SHALL reach them in one signed package (`platform-clusters/delivery`): every card, both lists, the signers and keys that count, every partner with its addresses, and every open exception. Without all ten cards none SHALL be made. A package that only blocks an image, or opens or closes a partner, SHALL take that one file from `main`, and leave the rest as it was.

#### Scenario: A rule that got lost
- **WHEN** a change leaves out the card of SEC-07
- **THEN** no package is made, and the clusters keep the rules they have

#### Scenario: A block while something else waits
- **WHEN** Daniel blocks an image of `payouts`, while a stricter SEC-07 is merged and waits for its yes
- **THEN** the clusters get the longer list, and SEC-07 as it was

### Requirement: The README opens with the ten rules
The README SHALL open with a drawing of every rule, of the places where each one is checked, and of the rules that know no exception. It SHALL say the same as the cards.

#### Scenario: A rule is checked in one more place
- **WHEN** somebody adds `start` to `checked` on the card of SEC-04, and leaves the drawing as it was
- **THEN** the test fails, and names the rule and its places

#### Scenario: Leila wants to know what comes next
- **WHEN** SEC-04 said no in staging, and Leila opens the README
- **THEN** the drawing shows that the same rule looks again before the release, and every day
