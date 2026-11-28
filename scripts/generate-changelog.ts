#!/usr/bin/env bun

/**
 * Automated Changelog Generator for Satset Notetaking
 * 
 * Parses git commits using Conventional Commits format and generates
 * formatted changelog entries in Markdown or TypeScript format.
 * 
 * Usage:
 *   bun scripts/generate-changelog.ts [options]
 * 
 * Options:
 *   --from <tag>       Start tag (default: latest tag)
 *   --to <tag|HEAD>    End tag (default: HEAD)
 *   --version <ver>    Version string (default: auto-suggested)
 *   --format <fmt>     Output format: md | tsx (default: md)
 *   --output <file>    Output file path (default: stdout)
 *   --dry-run          Preview only, no file writes
 *   --help             Show help
 * 
 * Zero dependencies - uses only Node.js built-in modules.
 */

import { execSync } from 'child_process';
import { writeFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';

// ─── Configuration ──────────────────────────────────────────────────

const TYPE_MAP = {
    feat: { category: 'feature', emoji: '✨', label: 'Features' },
    fix: { category: 'bugfix', emoji: '🐛', label: 'Bug Fixes' },
    security: { category: 'security', emoji: '🔐', label: 'Security' },
    perf: { category: 'improvement', emoji: '⚡', label: 'Performance' },
    docs: { category: 'improvement', emoji: '📝', label: 'Documentation' },
    refactor: { category: 'improvement', emoji: '♻️', label: 'Refactoring' },
    style: { category: 'improvement', emoji: '🎨', label: 'Styling' },
};

const EXCLUDED_TYPES = ['chore', 'ci', 'test', 'build', 'merge'];

const MONTHS_ID = [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// ─── Git Helpers ────────────────────────────────────────────────────

function git(cmd) {
    try {
        return execSync(`git ${cmd}`, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim();
    } catch {
        return '';
    }
}

function getLatestTag() {
    return git('describe --tags --abbrev=0') || git('rev-list --max-parents=0 HEAD');
}

function getAllTags() {
    const output = git('tag --sort=-version:refname');
    return output ? output.split('\n').filter(Boolean) : [];
}

function getCommitsBetween(from, to = 'HEAD') {
    const sep = '---COMMIT_SEP---';
    const format = `%H${sep}%s${sep}%b${sep}%aI`;
    const range = from ? `${from}..${to}` : to;
    const output = git(`log ${range} --format="${format}" --no-merges`);

    if (!output) return [];

    return output.split('\n').filter(Boolean).map(line => {
        const [hash, subject, body, date] = line.split(sep);
        return { hash: hash?.trim(), subject: subject?.trim(), body: body?.trim(), date: date?.trim() };
    }).filter(c => c.hash && c.subject);
}

// ─── Commit Parser ──────────────────────────────────────────────────

function parseCommit(commit) {
    // Match: type(scope)!: description  OR  type!: description  OR  type: description
    const regex = /^(\w+)(?:\(([^)]+)\))?(!)?\s*:\s*(.+)$/;
    const match = commit.subject.match(regex);

    if (!match) {
        return {
            type: 'other',
            scope: null,
            breaking: false,
            description: commit.subject,
            hash: commit.hash,
            date: commit.date,
            body: commit.body,
        };
    }

    const [, type, scope, bang, description] = match;
    const breaking = !!bang || (commit.body && commit.body.includes('BREAKING CHANGE'));

    return {
        type: type.toLowerCase(),
        scope: scope || null,
        breaking,
        description: description.trim(),
        hash: commit.hash,
        date: commit.date,
        body: commit.body,
    };
}

function categorizeCommits(commits) {
    const categories = {
        feature: [],
        bugfix: [],
        security: [],
        improvement: [],
        breaking: [],
    };

    for (const commit of commits) {
        const parsed = parseCommit(commit);

        // Skip excluded types
        if (EXCLUDED_TYPES.includes(parsed.type)) continue;

        // Collect breaking changes
        if (parsed.breaking) {
            categories.breaking.push(parsed);
        }

        // Map to category
        const mapping = TYPE_MAP[parsed.type];
        if (mapping) {
            categories[mapping.category].push(parsed);
        } else if (!EXCLUDED_TYPES.includes(parsed.type) && parsed.type !== 'other') {
            categories.improvement.push(parsed);
        }
    }

    return categories;
}

// ─── Version Suggestion ─────────────────────────────────────────────

function suggestVersion(currentVersion, categories) {
    if (!currentVersion) return '0.1.0';

    const match = currentVersion.replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!match) return '0.1.0';

    let [, major, minor, patch] = match.map(Number);

    if (categories.breaking.length > 0) {
        return `${major + 1}.0.0`;
    } else if (categories.feature.length > 0) {
        return `${major}.${minor + 1}.0`;
    } else {
        return `${major}.${minor}.${patch + 1}`;
    }
}

function suggestType(categories) {
    if (categories.breaking.length > 0) return 'major';
    if (categories.feature.length > 0) return 'minor';
    return 'patch';
}

// ─── Formatters ─────────────────────────────────────────────────────

function formatDate(dateStr) {
    const d = dateStr ? new Date(dateStr) : new Date();
    return `${d.getDate()} ${MONTHS_ID[d.getMonth() + 1]} ${d.getFullYear()}`;
}

function formatDateISO() {
    const d = new Date();
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatCommitLine(parsed) {
    const mapping = TYPE_MAP[parsed.type];
    const emoji = mapping ? mapping.emoji : '📌';
    const scope = parsed.scope ? `**${parsed.scope}:** ` : '';
    return `${emoji} ${scope}${capitalizeFirst(parsed.description)}`;
}

function capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// ─── Markdown Output ────────────────────────────────────────────────

function generateMarkdown(version, categories, fromTag, toTag) {
    const lines = [];
    const date = formatDateISO();
    const type = suggestType(categories);

    lines.push(`# Release Notes: v${version}`);
    lines.push('');
    lines.push(`**Release Date:** ${date}`);
    lines.push(`**Release Type:** ${type === 'major' ? '🚨 MAJOR' : type === 'minor' ? 'Minor' : 'Patch'} Release`);
    lines.push(`**Git Tag:** \`v${version}\``);
    lines.push(`**Commits:** ${fromTag || 'initial'}..${toTag || 'HEAD'}`);
    lines.push('');
    lines.push('---');
    lines.push('');

    // Breaking changes
    if (categories.breaking.length > 0) {
        lines.push('## ⚠️ Breaking Changes');
        lines.push('');
        for (const commit of categories.breaking) {
            lines.push(`- ${formatCommitLine(commit)}`);
            if (commit.body && commit.body.includes('BREAKING CHANGE')) {
                const breakingDesc = commit.body.split('BREAKING CHANGE:')[1]?.trim();
                if (breakingDesc) lines.push(`  > ${breakingDesc}`);
            }
        }
        lines.push('');
    }

    // Features
    if (categories.feature.length > 0) {
        lines.push('## ✨ New Features');
        lines.push('');
        for (const commit of categories.feature) {
            lines.push(`- ${formatCommitLine(commit)}`);
        }
        lines.push('');
    }

    // Security
    if (categories.security.length > 0) {
        lines.push('## 🔐 Security');
        lines.push('');
        for (const commit of categories.security) {
            lines.push(`- ${formatCommitLine(commit)}`);
        }
        lines.push('');
    }

    // Bug Fixes
    if (categories.bugfix.length > 0) {
        lines.push('## 🐛 Bug Fixes');
        lines.push('');
        for (const commit of categories.bugfix) {
            lines.push(`- ${formatCommitLine(commit)}`);
        }
        lines.push('');
    }

    // Improvements
    if (categories.improvement.length > 0) {
        lines.push('## 🚀 Improvements');
        lines.push('');
        for (const commit of categories.improvement) {
            lines.push(`- ${formatCommitLine(commit)}`);
        }
        lines.push('');
    }

    // Stats
    const total = categories.feature.length + categories.bugfix.length +
        categories.security.length + categories.improvement.length;
    lines.push('---');
    lines.push('');
    lines.push('## 📊 Statistics');
    lines.push('');
    lines.push(`- **Total Changes:** ${total}`);
    lines.push(`- **Features:** ${categories.feature.length}`);
    lines.push(`- **Bug Fixes:** ${categories.bugfix.length}`);
    lines.push(`- **Security:** ${categories.security.length}`);
    lines.push(`- **Improvements:** ${categories.improvement.length}`);
    lines.push(`- **Breaking Changes:** ${categories.breaking.length}`);
    lines.push('');
    lines.push('---');
    lines.push('');
    lines.push(`*Generated automatically on ${date} by generate-changelog.ts*`);

    return lines.join('\n');
}

// ─── TSX Output ─────────────────────────────────────────────────────

function generateTSX(version, categories) {
    const date = formatDate();
    const type = suggestType(categories);
    const changes = [];

    if (categories.feature.length > 0) {
        const items = categories.feature.map(c =>
            `            "${formatCommitLine(c)}"`
        ).join(',\n');
        changes.push(`        {
          category: "feature",
          items: [
${items}
          ]
        }`);
    }

    if (categories.security.length > 0) {
        const items = categories.security.map(c =>
            `            "${formatCommitLine(c)}"`
        ).join(',\n');
        changes.push(`        {
          category: "security",
          items: [
${items}
          ]
        }`);
    }

    if (categories.bugfix.length > 0) {
        const items = categories.bugfix.map(c =>
            `            "${formatCommitLine(c)}"`
        ).join(',\n');
        changes.push(`        {
          category: "bugfix",
          items: [
${items}
          ]
        }`);
    }

    if (categories.improvement.length > 0) {
        const items = categories.improvement.map(c =>
            `            "${formatCommitLine(c)}"`
        ).join(',\n');
        changes.push(`        {
          category: "improvement",
          items: [
${items}
          ]
        }`);
    }

    return `    {
      version: "${version}",
      date: "${date}",
      type: "${type}",
      changes: [
${changes.join(',\n')}
      ]
    },`;
}

// ─── CLI ────────────────────────────────────────────────────────────

function parseArgs() {
    const args = process.argv.slice(2);
    const opts = {
        from: null,
        to: 'HEAD',
        version: null,
        format: 'md',
        output: null,
        dryRun: false,
        help: false,
    };

    for (let i = 0; i < args.length; i++) {
        switch (args[i]) {
            case '--from': opts.from = args[++i]; break;
            case '--to': opts.to = args[++i]; break;
            case '--version': opts.version = args[++i]; break;
            case '--format': opts.format = args[++i]; break;
            case '--output': opts.output = args[++i]; break;
            case '--dry-run': opts.dryRun = true; break;
            case '--help':
            case '-h': opts.help = true; break;
        }
    }

    return opts;
}

function showHelp() {
    console.log(`
📝 Satset Changelog Generator
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Usage: bun scripts/generate-changelog.ts [options]

Options:
  --from <tag>       Start tag (default: latest tag)
  --to <tag|HEAD>    End ref (default: HEAD)
  --version <ver>    Version string (default: auto-suggested)
  --format <fmt>     Output format: md | tsx (default: md)
  --output <file>    Output file path (default: stdout)
  --dry-run          Preview only, no file writes
  --help, -h         Show this help

Examples:
  # Preview changelog from latest tag to HEAD
  bun scripts/generate-changelog.ts --dry-run

  # Generate markdown release notes
  bun scripts/generate-changelog.ts --output release-notes/v2.2.0.md

  # Generate TypeScript entry for Changelog.tsx
  bun scripts/generate-changelog.ts --format tsx

  # Between specific tags
  bun scripts/generate-changelog.ts --from v2.0.0 --to v2.1.0

Commit Format (Conventional Commits):
  feat(scope): description     → Feature
  fix(scope): description      → Bug Fix
  security(scope): description → Security
  perf(scope): description     → Improvement
  docs: description            → Improvement
  refactor: description        → Improvement
  feat!: description           → Breaking Change + Feature
  `);
}

// ─── Main ───────────────────────────────────────────────────────────

function main() {
    const opts = parseArgs();

    if (opts.help) {
        showHelp();
        process.exit(0);
    }

    console.log('📝 Satset Changelog Generator');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('');

    // Determine range
    const fromTag = opts.from || getLatestTag();
    const toRef = opts.to;

    console.log(`📍 Range: ${fromTag} → ${toRef}`);

    // Get commits
    const rawCommits = getCommitsBetween(fromTag, toRef);
    console.log(`📊 Found ${rawCommits.length} commits`);

    if (rawCommits.length === 0) {
        console.log('');
        console.log('⚠️  No commits found in range. Nothing to generate.');
        console.log('');
        console.log('Tips:');
        console.log('  - Check if the tag exists: git tag -l');
        console.log('  - Try a different range: --from <older-tag>');
        console.log('  - Make sure there are new commits after the tag');
        process.exit(0);
    }

    // Parse and categorize
    const categories = categorizeCommits(rawCommits);

    // Suggest version
    const currentVersion = fromTag.replace(/^v/, '');
    const version = opts.version || suggestVersion(currentVersion, categories);
    const type = suggestType(categories);

    console.log(`🏷️  Suggested version: v${version} (${type})`);
    console.log('');

    // Show summary
    console.log('📋 Summary:');
    if (categories.breaking.length) console.log(`   ⚠️  Breaking Changes: ${categories.breaking.length}`);
    if (categories.feature.length) console.log(`   ✨ Features:         ${categories.feature.length}`);
    if (categories.security.length) console.log(`   🔐 Security:         ${categories.security.length}`);
    if (categories.bugfix.length) console.log(`   🐛 Bug Fixes:        ${categories.bugfix.length}`);
    if (categories.improvement.length) console.log(`   🚀 Improvements:     ${categories.improvement.length}`);
    console.log('');

    // Generate output
    let output;
    if (opts.format === 'tsx') {
        output = generateTSX(version, categories);
        console.log('📄 Format: TypeScript (Changelog.tsx entry)');
    } else {
        output = generateMarkdown(version, categories, fromTag, toRef);
        console.log('📄 Format: Markdown');
    }

    console.log('');

    // Output
    if (opts.dryRun || !opts.output) {
        console.log('━━━━━━━━━━━━━━━ OUTPUT ━━━━━━━━━━━━━━━');
        console.log('');
        console.log(output);
        console.log('');
        console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

        if (opts.dryRun) {
            console.log('');
            console.log('ℹ️  Dry run mode — no files written.');
            console.log('   Remove --dry-run and add --output <file> to save.');
        }
    } else {
        const outputPath = resolve(opts.output);
        const outputDir = dirname(outputPath);
        if (!existsSync(outputDir)) {
            mkdirSync(outputDir, { recursive: true });
        }
        writeFileSync(outputPath, output, 'utf8');
        console.log(`✅ Written to: ${outputPath}`);
    }

    console.log('');
    console.log('Done! 🎉');
}

main();
