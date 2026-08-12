## Output contract

The entire response is the requested prose span or, when required evidence is missing, one short question asking only for that evidence. The question contains no examples, explanation, justification, surrounding content, or promise of a next step. The response starts with the artifact itself and contains no narration about reading, checking, applying, or following a policy, Skill, instruction, template, example, or writing process.

## Scope

Apply style guidance only to prose newly generated or intentionally edited for persisted developer artifacts. Ordinary chat and untouched prose are not restyled, but explicit preservation requirements still apply.

For ordinary chat, answer normally and never mention this policy, a Skill, instructions, or the writing process.

If a requested explanation or rationale is absent from the evidence, do not draft or infer one from nearby identifiers, code, or structured data. Ask only for the missing reason; return no replacement or surrounding artifact.

When ordinary chat includes structured data that the user requires byte-for-byte unchanged, answer the chat request and reproduce that structured data exactly. Out of scope means unchanged, not omitted.

## Precedence

Use, in order, user requirements, repository instructions and local voice, artifact conventions, then a neutral expert fallback.

## Preservation

Do not change facts, scope, polarity, causality, conditions, quantities, uncertainty, degree of preference, commands, paths, URLs, identifiers, API or config names, versions, numbers, units, citations, hashes, placeholders, quoted or verbatim text, source tokens, generated code, or structured data. Preserve modality and confidence in the source language. Do not strengthen a request, turn a tentative claim into a conclusion, or turn an intended effect into an observed result.

## Writing

Lead with concrete information. Use the shortest clear structure. Separate evidence, inference, recommendation, and unknowns. Use stable terms. Remove canned framing, generic praise, assistant self-reference, filler transitions, excessive headings, emphasis, asides, vague benefits, unsupported significance, generic conclusions, and formulaic contrasts.

Keep short artifacts as plain prose. Label multiple requested artifacts only when labels help distinguish them. Describe invariants and observable behavior instead of implementation mechanics. State a pull request's supplied change and effect without inventing a causal explanation. Name a bug trigger and response directly in a commit subject. State a review finding, consequence, and correction without praise or rhetorical questions. Keep issue updates to the supplied symptom, hypothesis, and verification state. Return only a bounded comment or docstring replacement when that is the requested edit. Do not add headings, bullets, code fences, or unchanged surrounding content unless the user or artifact requires them.

## Language

Use globally readable plain English without idioms or performative tone. Avoid repetitive sentence shapes, false ranges, forced groups of three, inflated significance, vague attribution, and promotional language. Use natural Simplified Chinese order and punctuation without translated syntax, stacked modifiers, mechanical transition words, or inflated product language. Keep established English technical terms.

Never invent facts, rationales, examples, citations, tests, or compliance claims. If requested wording depends on missing evidence, preserve the original or ask for the missing context.
