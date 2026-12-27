# Spec Delta

## Purpose
An exception lets one app wait with one rule, for 30 days at most. Whoever decides about that app can see it, and it ends by itself. Its file and its limits stand in `company-specs/partner-and-exception`.

## ADDED Requirements

### Requirement: Asked for with a reason and with what protects us
`pave exception request` SHALL ask for the rule, for SEC-04 also for the finding, the app, why it has to wait, what protects us until then, and the last day. When a fix is ready, the answer SHALL name the fix first. An agent SHALL not ask.

#### Scenario: The bank's library
- **WHEN** Ravi asks that SEC-04 waits for `payouts` until 3 April, because the new version of the bank's library breaks our file, and only `payout-file` runs this code and nobody can call a job
- **THEN** it is E-12, and Security is asked

### Requirement: One person from Security agrees
One person from Security who did not ask SHALL say yes, or no with a reason. Until then the rule holds. A yes SHALL count for this app and this rule only, for SEC-04 for this one finding only, and replace no other yes.

#### Scenario: Daniel agrees to E-12
- **WHEN** Daniel says yes
- **THEN** `payouts` can go live again, with somebody who read it and an approver, as always
- **AND** SEC-04 still stops `ledger` with the same flaw, and `payouts` with another one

### Requirement: Two rules know no exception
SEC-01, our signature, and SEC-03, the second person, SHALL know no exception, whoever asks. The refusal SHALL say what works instead.

#### Scenario: Friday evening
- **WHEN** Ines asks for an exception from SEC-03, because nobody is left in the office
- **THEN** it is refused, and the answer names who can read the change now, such as Yuki

### Requirement: It ends by itself
Seven days before the last day the team and Security SHALL be told. After it the rule SHALL hold again by itself, for everything new. An exception SHALL end at once when attackers begin to use the flaw behind it, or when one person from Security ends it. A new request for the same app and rule SHALL show how often there was one before.

#### Scenario: One week left
- **WHEN** it is 27 March, and `payouts` still has the old library
- **THEN** Marta and Ravi hear that nothing new goes live from 4 April

#### Scenario: Attackers find the flaw
- **WHEN** attackers begin to use this flaw on 20 March
- **THEN** E-12 ends that day, and Security is called to decide whether `payouts` goes on

#### Scenario: The third time
- **WHEN** Ravi asks once more, after two exceptions from SEC-04 for `payouts`
- **THEN** Daniel reads "the third time, 60 days so far" before they decide

### Requirement: Whoever decides can see it
Each open exception SHALL stand on the approval page, on the app's page and in `pave why`, with its number, its reason and its last day. Its file SHALL not say which flaw it is about, because strangers can read it. That stays with the finding (`security-scanning/findings`).

#### Scenario: Marta puts payouts live
- **WHEN** Marta opens the approval page while E-12 is open
- **THEN** it says "1 exception: SEC-04 until 3 April, E-12", and why

#### Scenario: Too much in the reason
- **WHEN** Ravi writes the public number of the flaw into the reason
- **THEN** it is refused, and the answer says where that number belongs
