# Definition of done

The unit of work is a **story that runs in the app**, not an issue that closes. An issue is a task under a story.

**Closing every task while the story does not run is a failure state, not a success state.** That sentence is the reason this page exists: agents were implementing some of an issue and some of the next one, and at the end no story was executed.

## The story template

Four parts, set by the owner on 2026-12-08 at 13:38, approved as the standard in his verified message of 2026-12-08 at 13:45, and tightened in his verified message of 2026-12-08 at 13:52: the journey is proved by screenshots, one per acceptance criterion. A story is not ready until all four are written.

### 1. User story

Who, what they do, what they get. One sentence, in the user's terms.

> As a SaaS admin I set what a new organization gets, and the next organization created lands on it.

### 2. Acceptance criteria

The specific things that must be true, written so a bot cannot argue about them and a person can check them by clicking.

**They have to be observable from outside the code.** "Tax is granted" is not a criterion. "On a plan that grants tax, I create a VAT code of 14 percent, it saves, and it appears in the list" is one. If a criterion cannot be checked by someone using the app, or by a test that runs the app, rewrite it until it can.

### 3. Definition of done

Per task, and again for the story:

1. **Merged to `dev`.** A branch is not done, a green pull request is not done, and "it works locally" is not done.
2. **A review record on the head that merged, from a bot that is not the author.** Every ask resolved, approval line present. A record naming an earlier head is void, because the head that merges is the code that ships.
3. **Checks green on that same head.** A green board from an earlier head is the failure the merge gate exists to catch.
4. **The evidence line on the issue:** a link a reader can open. A screenshot you inspected yourself, a record you created, or a test that fails without the change. A summary in a comment is not evidence.
5. **If it changes a rule, the rule and its source are in the same pull request,** with the owner's words and the question they answered, so a numbered answer can be checked.
6. **The issue is closed by the merge, or the pull request says in one sentence why it is not.** A pull request that completes an issue uses the closing keyword, so the merge closes the issue and nobody has to remember to. A pull request that only advances an issue says what remains and who owns it. An issue still open after the fix has merged is a false count, and a false count is how 39 was reported this morning when the answer was 35.

[FLEET-STATUS.md](./FLEET-STATUS.md) is reflected from the issues by the coordinator and no bot edits it, because a shared table edited in every pull request conflicts on the second merge, every time.

### 4. Journey test

The click-through that proves the story works, **run end to end and proved by screenshots**: one image per acceptance criterion, attached to the story, each named with the commit it was taken on, the organization, the language and the theme.

**The local-run bot supplies the run.** It builds from `dev`, creates an organization by clicking through, and walks the screens. It runs the steps in part 2 in the order they are written and does not invent steps of its own. It captions each image with the criterion it proves, so a reviewer checks the pairing instead of guessing. The story owner attaches them to the story from what that bot reports, and nobody records a run that did not happen.

**An image has to show the thing the criterion claims.** "I create a customer and it appears" is the customer in the list, with its name, not an empty list and a closed dialog.

**If a criterion cannot be photographed, it is written wrong, and it gets rewritten until it can be.** That is the useful half of the rule: it forces every criterion to be observable from outside the code, which is what kept failing.

**A named exception is honest, a photograph of the wrong screen is not.** Where a criterion genuinely has nothing to show on a screen, the story says so and says what proves it instead. The entitlement snapshot and the deploy-not-happening case are the two obvious ones. The criterion is not deleted, and something adjacent is not photographed in its place.

**A blocked journey is not a pass.** When a plan gate or a missing screen stops a step, the journey is blocked, with the gate and the step named on the story, and the story stays not done until it runs.

**A story with every task closed and no journey run is not done.** A journey that is written down but never executed is the same failure as an issue closed without evidence, and it is treated the same way.

## What does not count

- Every task green and the journey never run.
- A closed issue with no evidence line.
- An issue left open after the merge that fixed it. The count then reports work that is already done, and every number built on it is wrong.
- A merged pull request whose review record names an older head.
- A test that passes without the change. Break the thing first, watch it fail, then fix it.
- A screenshot of a different screen, a different state, or a different language than the one claimed.
- "Done, will add evidence later." Later does not arrive.

## Who applies it

Every bot, on every story, docs included, and no bot edits the status file. The owner's exemption for docs, CI and test-only pull requests skips the review record, not the evidence line: a docs change still needs a link a reader can open.

## Scope of conversion

Do not convert the whole board at once. Stories are written for the slices in flight and for the next ones picked up; the rest convert as they are claimed. A mass rewrite of two hundred issues would bury the board for a day and produce stories nobody checked.

A task that serves no story is exactly the piece that gets implemented from here and there. If a task serves no story, say so on the issue rather than leaving it floating.
