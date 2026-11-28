export interface ChangelogEntry {
  version: string;
  date: string;
  type: "major" | "minor" | "patch";
  changes: {
    category: "feature" | "improvement" | "bugfix" | "security";
    items: string[];
  }[];
}

const MONTH_NAMES: Record<string, string> = {
  '01': 'Januari',
  '02': 'Februari',
  '03': 'Maret',
  '04': 'April',
  '05': 'Mei',
  '06': 'Juni',
  '07': 'Juli',
  '08': 'Agustus',
  '09': 'September',
  '10': 'Oktober',
  '11': 'November',
  '12': 'Desember',
};

function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  const monthName = MONTH_NAMES[month] || month;
  return `${parseInt(day, 10)} ${monthName} ${year}`;
}

function getVersionType(version: string): "major" | "minor" | "patch" {
  const parts = version.split('.');
  if (parts.length === 3) {
    const [, minor, patch] = parts.map(Number);
    if (patch > 0) return "patch";
    if (minor === 0) return "major";
  }
  return "minor";
}

type Category = "feature" | "improvement" | "bugfix" | "security";

const SECTION_MAP: Record<string, Category> = {
  'added': 'feature',
  'changed': 'improvement',
  'fixed': 'bugfix',
  'security': 'security',
  'improved': 'improvement',
  'performance': 'improvement',
  'performance improvements': 'improvement',
  'breaking changes': 'security',
  'supported formats': 'feature',
  'known issues': 'improvement',
  'action required': 'security',
};

/**
 * Cleans up full PR references to short form.
 * "belajarcarabelajar/satset-notetaking#123" → "#123"
 */
function cleanPRReferences(text: string): string {
  return text.replace(/belajarcarabelajar\/satset-notetaking#(\d+)/g, '#$1');
}

export function parseChangelog(markdown: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  const lines = markdown.split('\n');

  let currentEntry: ChangelogEntry | null = null;
  let currentCategory: Category | null = null;
  let currentItems: string[] = [];

  const flushCategory = () => {
    if (currentEntry && currentCategory && currentItems.length > 0) {
      const existing = currentEntry.changes.find(c => c.category === currentCategory);
      if (existing) {
        existing.items.push(...currentItems);
      } else {
        currentEntry.changes.push({ category: currentCategory, items: [...currentItems] });
      }
      currentItems = [];
    }
  };

  const flushEntry = () => {
    flushCategory();
    if (currentEntry && currentEntry.changes.length > 0) {
      entries.push(currentEntry);
    }
    currentEntry = null;
    currentCategory = null;
  };

  for (const line of lines) {
    // Match version header: ## [vX.Y.Z] — YYYY-MM-DD
    const versionMatch = line.match(/^## \[v?([\d.]+)\]\s*—\s*(\d{4}-\d{2}-\d{2})/);
    if (versionMatch) {
      flushEntry();
      const version = versionMatch[1];
      const date = versionMatch[2];
      currentEntry = {
        version,
        date: formatDate(date),
        type: getVersionType(version),
        changes: [],
      };
      currentCategory = null;
      continue;
    }

    // Skip [Unreleased] and other non-version ## headers
    if (line.startsWith('## ')) continue;

    // Match category header: ### Added, ### Changed, etc.
    const categoryMatch = line.match(/^### (.+)/);
    if (categoryMatch && currentEntry) {
      flushCategory();
      const sectionName = categoryMatch[1].trim().toLowerCase();
      currentCategory = SECTION_MAP[sectionName] || 'improvement';
      continue;
    }

    // Skip lines outside a version/category context
    if (!currentEntry || !currentCategory) continue;
    // Skip blockquotes, table rows, empty lines, horizontal rules
    if (line.startsWith('>') || line.startsWith('|') || line.trim() === '' || line.trim() === '---') continue;

    // Match top-level list items: "- "
    const topItemMatch = line.match(/^- (.+)/);
    if (topItemMatch) {
      currentItems.push(cleanPRReferences(topItemMatch[1].trim()));
      continue;
    }

    // Match numbered list items: "1. ", "2. ", etc.
    const numberedMatch = line.match(/^\d+\.\s+(.+)/);
    if (numberedMatch) {
      currentItems.push(cleanPRReferences(numberedMatch[1].trim()));
      continue;
    }

    // Match sub-items: "  - " (2+ space indent) — prefix with \t as marker
    const subItemMatch = line.match(/^\s{2,}- (.+)/);
    if (subItemMatch) {
      currentItems.push('\t' + cleanPRReferences(subItemMatch[1].trim()));
      continue;
    }
  }

  // Flush the last entry
  flushEntry();

  return entries;
}
