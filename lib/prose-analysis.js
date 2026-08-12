const ARTIFACT_TOLERANCES = {
  changelog: { headings: 0 },
  comment: { headings: 0 },
  commit: { headings: 0 },
  documentation: { headings: Number.POSITIVE_INFINITY },
  issue: { headings: 0 },
  'release-note': { headings: 0 },
  report: { headings: Number.POSITIVE_INFINITY },
  review: { headings: 0 },
  test: { headings: 0 },
};

const SUPPORTED_LANGUAGES = new Set(['auto', 'en', 'zh-CN']);

const ISO_DATE_SOURCE = String.raw`\d{4}-\d{2}-\d{2}`;
const CLOCK_SOURCE = String.raw`\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?`;
const TIME_ZONE_SOURCE = String.raw`(?:Z|UTC|[+-]\d{2}:?\d{2})`;
const TIMESTAMP_ENDPOINT_SOURCE = String.raw`${ISO_DATE_SOURCE}(?:[T ]${CLOCK_SOURCE}(?:\s*${TIME_ZONE_SOURCE})?)?`;
const QUANTITY_UNIT_SOURCE = String.raw`(?:ms|s|sec|seconds?|%|KB|MB|GB|TB|events\/min|req\/s)`;
const QUANTITY_ENDPOINT_SOURCE = String.raw`\d+(?:\.\d+)?\s*[kMGT]?\s*${QUANTITY_UNIT_SOURCE}`;

const RULES = [
  {
    id: 'generic-praise',
    category: 'framing',
    severity: 'warning',
    languages: ['en'],
    pattern:
      /\b(?:nice|great|excellent|solid)\s+(?:work|job|cleanup|approach|implementation)(?:\s+overall)?\b/gi,
    message: 'Remove generic praise and state the finding or change directly.',
  },
  {
    id: 'canned-framing',
    category: 'framing',
    severity: 'warning',
    languages: ['en'],
    pattern:
      /\b(?:here(?:'s| is) (?:what|the thing)|it is (?:important|worth|crucial) to note|in today'?s (?:world|landscape)|let(?:'s| us) dive in)\b/gi,
    message: 'Replace canned framing with concrete information.',
  },
  {
    id: 'chatbot-closer',
    category: 'framing',
    severity: 'warning',
    languages: ['en'],
    pattern: /\b(?:let me know if|feel free to|i hope this helps)\b/gi,
    message: 'Remove the generic assistant closing.',
  },
  {
    id: 'generic-conclusion',
    category: 'structure',
    severity: 'suggestion',
    languages: ['en'],
    pattern: /\b(?:in conclusion|to summarize|all in all)\b/gi,
    message: 'End with the final concrete point instead of a generic conclusion marker.',
  },
  {
    id: 'inflated-significance',
    category: 'claims',
    severity: 'warning',
    languages: ['en'],
    pattern:
      /\b(?:pivotal|groundbreaking|transformative|a testament to|underscores? the importance of|marks? a significant milestone)\b/gi,
    message: 'Replace unsupported significance language with the observed effect.',
  },
  {
    id: 'formulaic-contrast',
    category: 'structure',
    severity: 'suggestion',
    languages: ['en'],
    pattern: /\bnot (?:just|only)\b[^.!?\n]{1,120}\bbut (?:also )?\b/gi,
    message: 'Use a direct statement instead of a formulaic contrast when meaning is unchanged.',
  },
  {
    id: 'zh-canned-framing',
    category: 'framing',
    severity: 'warning',
    languages: ['zh-CN'],
    pattern: /值得注意的是|需要强调的是|毋庸置疑|众所周知/g,
    message: '删除套话，直接陈述事实。',
  },
  {
    id: 'zh-inflated-language',
    category: 'claims',
    severity: 'warning',
    languages: ['zh-CN'],
    pattern: /赋能|格局|生态/g,
    message: '用具体变化替代空泛或夸大的产品措辞。',
  },
  {
    id: 'zh-translated-syntax',
    category: 'language',
    severity: 'suggestion',
    languages: ['zh-CN'],
    pattern: /通过[^。！？\n]{1,80}来(?:实现|完成|确保|达到)/g,
    message: '改用自然中文语序，避免机械的“通过……来……”结构。',
  },
];

const PROTECTED_PATTERNS = [
  { kind: 'fenced-code', pattern: /```[\s\S]*?```/g },
  { kind: 'structured-data', collect: collectStructuredData },
  { kind: 'inline-code', pattern: /`[^`\r\n]+`/g },
  { kind: 'url', collect: collectUrls },
  { kind: 'file-path', collect: collectFilePaths },
  {
    kind: 'timestamp',
    pattern: new RegExp(
      String.raw`\b${TIMESTAMP_ENDPOINT_SOURCE}\s*(?:[-–—]|to)\s*${TIMESTAMP_ENDPOINT_SOURCE}\b`,
      'gi',
    ),
  },
  {
    kind: 'timestamp',
    pattern: new RegExp(
      String.raw`\b${ISO_DATE_SOURCE}(?:[T ]${CLOCK_SOURCE}(?:\s*[-–—]\s*${CLOCK_SOURCE})?(?:\s*${TIME_ZONE_SOURCE})?)?\b`,
      'g',
    ),
  },
  {
    kind: 'timestamp',
    pattern:
      /\b\d{2}:\d{2}(?::\d{2})?\s*[-–—]\s*\d{2}:\d{2}(?::\d{2})?(?:\s*(?:Z|UTC|[+-]\d{2}:?\d{2}))?\b/g,
  },
  {
    kind: 'identifier',
    pattern:
      /(?<![A-Za-z0-9_-])(?=[A-Za-z0-9_-]*\d)[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)+\b/g,
  },
  {
    kind: 'version-range',
    pattern:
      /\bv?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?\s+(?:to|through|[-–—])\s+v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?\b/gi,
  },
  { kind: 'version', pattern: /\bv?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?\b/g },
  {
    kind: 'quantity',
    pattern: new RegExp(
      String.raw`\b${QUANTITY_ENDPOINT_SOURCE}\s*[-–—]\s*${QUANTITY_ENDPOINT_SOURCE}\b`,
      'gi',
    ),
  },
  {
    kind: 'quantity',
    pattern: new RegExp(
      String.raw`\b\d+(?:\.\d+)?(?:\s*[-–—]\s*\d+(?:\.\d+)?)?\s*[kMGT]?\s*${QUANTITY_UNIT_SOURCE}\b`,
      'gi',
    ),
  },
  { kind: 'placeholder', pattern: /\$\{[^}]+\}|\{\{[^}]+\}\}/g },
  {
    kind: 'hash',
    pattern:
      /\b(?:[a-f0-9]{40}|[a-f0-9]{64}|(?=[a-f0-9]{7,39}\b)(?=[a-f0-9]*[a-f])(?=[a-f0-9]*\d)[a-f0-9]{7,39})\b/gi,
  },
  {
    kind: 'identifier',
    pattern: /\b[A-Za-z_$][\w$]*\(\)|\b[a-z]+(?:[A-Z][A-Za-z0-9]*)+\b/g,
  },
  {
    kind: 'modality',
    pattern:
      /\b(?:not yet (?:run|tested|verified|validated|reproduced|confirmed)(?:\s+(?:in|on|against|with)\s+[^.!?\n]{1,60})?|no [^.!?\n]{1,80} (?:has|have) been (?:confirmed|observed|verified)|(?:has|have) not (?:finished|completed|been (?:tested|verified|validated|confirmed|reproduced))|likely|unlikely|may|might|could|appears?|suspected|tentative)\b|当前倾向|当前怀疑|可能|尚未|还没有|暂未|未验证|未复现|未确认|仍未解决/gi,
  },
  { kind: 'number', pattern: /\b\d+(?:\.\d+)?\b/g },
];

function collectJsonLines(text) {
  const matches = [];
  const pattern = /^[ \t]*((?:\{[^\r\n]*\}|\[[^\r\n]*\]))[ \t]*$/gm;
  for (const match of text.matchAll(pattern)) {
    try {
      JSON.parse(match[1]);
      matches.push({
        span: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    } catch {
      // A prose line that only resembles JSON is not protected as structured data.
    }
  }
  return matches;
}

function collectUrls(text) {
  const matches = [];
  const pattern = /https?:\/\/[^\s<>"']+/g;

  for (const match of text.matchAll(pattern)) {
    // Conventional prose delimiters are excluded; `!` remains valid URL path content.
    let span = match[0].replace(/[.,;?]+$/, '');
    for (const [open, close] of [
      ['(', ')'],
      ['[', ']'],
      ['{', '}'],
    ]) {
      while (
        [...span].filter((character) => character === close).length >
          [...span].filter((character) => character === open).length
      ) {
        const closeIndex = span.lastIndexOf(close);
        const suffix = span.slice(closeIndex + 1);
        if (!/^[.,;!?]*$/.test(suffix)) {
          break;
        }
        span = span.slice(0, closeIndex);
      }
    }
    matches.push({
      span,
      start: match.index,
      end: match.index + span.length,
    });
  }

  return matches;
}

function collectFilePaths(text) {
  const matches = [];
  const patterns = [
    /\b[A-Za-z]:[\\/](?:[^\\/:*?"<>|\r\n]+[\\/])*?[^\\/:*?"<>|\r\n]+?\.[A-Za-z0-9]+(?![\\/])/g,
    /(?:\b[A-Za-z]:[\\/]|(?<![\w:])\/)(?:[A-Za-z0-9_.-]+[\\/])*[A-Za-z0-9_.-]+|(?:\.\.?[\\/])(?:[A-Za-z0-9_.-]+[\\/])*[A-Za-z0-9_.-]+|(?:[A-Za-z0-9_.-]+[\\/])+[A-Za-z0-9_.-]+\.[A-Za-z0-9]+/g,
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const span = match[0].replace(/[.,;!]+$/, '');
      matches.push({
        span,
        start: match.index,
        end: match.index + span.length,
      });
    }
  }

  return matches.sort((left, right) => left.start - right.start || right.end - left.end);
}

function collectYamlFields(text) {
  const lines = [];
  let start = 0;
  while (start <= text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline;
    const line = text.slice(start, end).replace(/\r$/, '');
    lines.push({
      line,
      start,
      end: start + line.length,
      yaml: /^[ \t]*[A-Za-z_][A-Za-z0-9_.-]*:[ \t]*.+$/.test(line),
    });
    if (newline === -1) {
      break;
    }
    start = newline + 1;
  }

  const matches = [];
  for (let index = 0; index < lines.length; ) {
    if (!lines[index].yaml) {
      index += 1;
      continue;
    }
    let end = index + 1;
    while (end < lines.length && lines[end].yaml) {
      end += 1;
    }
    if (end - index >= 2) {
      for (const entry of lines.slice(index, end)) {
        matches.push({
          span: entry.line,
          start: entry.start,
          end: entry.end,
        });
      }
    }
    index = end;
  }
  return matches;
}

function collectStructuredData(text) {
  return [...collectJsonLines(text), ...collectYamlFields(text)].sort(
    (left, right) => left.start - right.start,
  );
}

function rangesOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

function collectProtectedSpans(text) {
  const spans = [];

  for (const definition of PROTECTED_PATTERNS) {
    const matches = definition.collect
      ? definition.collect(text)
      : [...text.matchAll(definition.pattern)].map((match) => ({
          span: match[0],
          start: match.index,
          end: match.index + match[0].length,
        }));

    for (const match of matches) {
      if (spans.some((existing) => rangesOverlap(existing, match))) {
        continue;
      }
      spans.push({ kind: definition.kind, ...match });
    }
  }

  return spans;
}

function maskProtectedText(text) {
  const characters = text.split('');
  for (const { start, end } of collectProtectedSpans(text)) {
    for (let index = start; index < end; index += 1) {
      if (characters[index] !== '\n' && characters[index] !== '\r') {
        characters[index] = ' ';
      }
    }
  }
  return characters.join('');
}

function detectLanguage(text, requested) {
  if (requested && requested !== 'auto') {
    return requested;
  }
  return /[\u3400-\u9fff]/.test(text) ? 'zh-CN' : 'en';
}

function validateAnalysisOptions(options = {}) {
  if (
    options.artifact !== undefined &&
    !Object.prototype.hasOwnProperty.call(ARTIFACT_TOLERANCES, options.artifact)
  ) {
    throw new RangeError(`Unsupported artifact: ${options.artifact}`);
  }
  if (options.language !== undefined && !SUPPORTED_LANGUAGES.has(options.language)) {
    throw new RangeError(`Unsupported language: ${options.language}`);
  }
}

function createIssue(rule, match) {
  return {
    id: rule.id,
    category: rule.category,
    severity: rule.severity,
    message: rule.message,
    match: match[0],
    start: match.index,
    end: match.index + match[0].length,
  };
}

function analyzeProse(text, options = {}) {
  validateAnalysisOptions(options);
  const artifact = options.artifact ?? 'documentation';
  const language = detectLanguage(text, options.language ?? 'auto');
  const masked = maskProtectedText(text);
  const issues = [];

  for (const rule of RULES) {
    if (!rule.languages.includes(language)) {
      continue;
    }
    for (const match of masked.matchAll(rule.pattern)) {
      issues.push(createIssue(rule, match));
    }
  }

  const headingLimit = ARTIFACT_TOLERANCES[artifact]?.headings ?? 0;
  const headings = [...masked.matchAll(/^#{1,6}\s+.+$/gm)];
  if (headings.length > headingLimit) {
    for (const match of headings.slice(headingLimit)) {
      issues.push(
        createIssue(
          {
            id: 'unexpected-heading',
            category: 'formatting',
            severity: 'warning',
            message: `Headings are not expected in a ${artifact} artifact.`,
          },
          match,
        ),
      );
    }
  }

  issues.sort((left, right) => left.start - right.start);

  return {
    label: 'style-residuals',
    authorshipClaim: false,
    artifact,
    language,
    issues,
  };
}

function countOccurrences(text, value) {
  let count = 0;
  let offset = 0;
  while ((offset = text.indexOf(value, offset)) !== -1) {
    count += 1;
    offset += value.length;
  }
  return count;
}

function validatePreservation(source, output, options = {}) {
  const explicitProtected = options.protected === undefined ? [] : options.protected;
  if (
    !Array.isArray(explicitProtected) ||
    explicitProtected.some((value) => typeof value !== 'string' || value.length === 0)
  ) {
    throw new TypeError('protected must be an array of non-empty strings.');
  }

  const protectedSpans = collectProtectedSpans(source);
  for (const value of explicitProtected) {
    const start = source.indexOf(value);
    if (start !== -1 && !protectedSpans.some((entry) => entry.span === value)) {
      protectedSpans.push({
        kind: 'explicit',
        span: value,
        start,
        end: start + value.length,
      });
    }
  }

  const issues = [];
  const seen = new Set();
  for (const { kind, span } of protectedSpans) {
    const key = `${kind}\0${span}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const expectedCount = countOccurrences(source, span);
    const actualCount = countOccurrences(output, span);
    if (actualCount < expectedCount) {
      issues.push({
        type: 'missing-protected-span',
        kind,
        span,
        expectedCount,
        actualCount,
      });
    }
  }

  return {
    ok: issues.length === 0,
    issues,
  };
}

module.exports = {
  ARTIFACT_TOLERANCES,
  RULES,
  analyzeProse,
  collectProtectedSpans,
  validateAnalysisOptions,
  validatePreservation,
};
