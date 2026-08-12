# Artifact tolerances

Preservation rules always outrank style rules. A style finding does not authorize changes to facts, technical tokens, structured data, quotations, or uncertainty.

| Artifact | Structure | Commonly valid | Default removals |
| --- | --- | --- | --- |
| Documentation, design, architecture, runbook | Headings and lists when they aid navigation | Passive voice, longer explanations, qualified conclusions | Canned openings, unsupported significance, generic summaries |
| Technical report | Evidence-led sections and explicit unknowns | Repeated identifiers, measurements, uncertainty markers | Unverified causes, promotional framing |
| Pull request | Short paragraph unless a repository template requires sections | Exact implementation terms and user-visible effects | Generated-work narration, generic praise, unnecessary headings |
| Issue update | One direct status span when the supplied evidence fits one span | Symptom, hypothesis, verification state | Repeated labels, root-cause claims without evidence |
| Commit subject | One plain subject | Repository-required prefix or conventional format | Body text, headings, process summaries |
| Review comment | Finding, consequence, correction | File paths, conditions, direct imperative corrections | Praise sandwiches, rhetorical questions, assistant closers |
| Comment or docstring | Invariant, contract, reason, or tradeoff | Required syntax and identifiers | Line-by-line syntax narration |
| Test name | Observable behavior and condition | Framework naming conventions | Generic verbs without the behavior under test |
| Changelog or release note | Precise user- or operator-visible change | Version and configuration identifiers | Marketing claims and unrelated rationale |

Repository templates and explicit user requirements override these defaults.
