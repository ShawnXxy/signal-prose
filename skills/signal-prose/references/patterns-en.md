# English pattern reference

Use these patterns as editing signals, not evidence of authorship. Preserve source facts and repository conventions before changing style.

## Deterministic signals

| Rule | Signal | Default treatment |
| --- | --- | --- |
| `generic-praise` | Praise that delays a review finding or requested change | Remove it from reviews and short workflow artifacts. |
| `canned-framing` | Stock introductions that announce the response instead of giving information | Start with the concrete point. |
| `chatbot-closer` | Generic offers for further help | Omit them from persisted artifacts. |
| `generic-conclusion` | Conclusion markers that repeat an immediately preceding point | Keep the final concrete statement. |
| `inflated-significance` | Importance or transformation claims unsupported by supplied evidence | State the observed change or effect. |
| `formulaic-contrast` | Repeated contrast templates used for emphasis rather than meaning | Prefer one direct claim when scope and polarity remain unchanged. |
| `unexpected-heading` | A heading inside an artifact that should remain a single plain span | Remove the heading, not the requested content. |

## Contextual signals

These require semantic judgment and remain outside deterministic enforcement:

- vague attribution without an identifiable source;
- significance claims that exceed the evidence;
- false ranges that present unrelated endpoints as a spectrum;
- repeated sentence shapes or uniform paragraph endings;
- synonym cycling that changes stable technical terms;
- restating a diff instead of explaining its consequence;
- unsupported causal links;
- generic challenge, future-work, or conclusion sections; and
- voice changes not supported by a user sample or nearby repository artifact.

Do not ban passive voice, adverbs, headings, bullets, em dashes, contractions, or groups of three. Flag them only when their frequency or placement conflicts with the target artifact or repository voice.
