# Rule: review records and claims about other systems

Applies to every review record, gate decision and approval posted on a pull request, whoever posts it.

## Before recording, three questions

1. **What would prove the claim?** Name the observation that would settle it, then go and get it. If the answer is "the diff looks right", the claim is not yet a claim.
2. **What makes this safe even if the claim is wrong?** Where the claim is about another system, this is the question that matters: not whether the reasoning is sound, but what holds when the reasoning is not.
3. **Is the failure in the test the failure in the log?** A green test against a synthetic error proves the code handles that error and nothing about the real one. Take the shape from the recorded failure, or say that the shape is assumed.

## Adjacency

When a field, call or value is added beside one the system already handles, ask what the existing rules do to the new one before asking whether the new one is right. The surrounding rule is what acts on it in production, and it does not know the new arrival is different.

## Claims about other systems

A claim about another system's behaviour is settled by measurement or by a guarantee on our own side - never by reading the diff carefully. Where neither is available, say so in the record and name what remains unproven.

## How this file binds

A standard published here binds every seat that reads it, without being relayed from one seat to another. What this scopes is review standards: a review standard is verified by reading the file at the commit being reviewed, so a seat asked to record against a standard it has only been told about reads the file first, and a seat citing one names the file and the commit. This paragraph does not change the `AGENTS.md` rule for ordinary direction, where a relay covers ordinary direction and a bot that doubts one raises it once and keeps working rather than stopping its lane or waiting for a second confirmation. Nor does it widen what a relay can carry: a relay still never covers what only the owner can authorize.

A seat that believes a published standard is unsafe does not hold a pull request to get it changed. It raises the exploit path - the input, the code path and the consequence - to the coordinator or the owner, and in the meantime records or declines on the published standard.

## Three cases behind this file

- An owner-run SQL file documented an invocation that put a generated password into the process arguments and into psql's result output; the record had read the file and approved it.
- A retry predicate matched connection codes only, while the driver reported the recorded stall with no code at all; the retry was correct and inert, and its regression passed on a synthetic error.
- A new audit field was named for the secret rather than for the fact it records; the masker's own credential-key rule masked it, and the tests asserted a value the code could not produce.
