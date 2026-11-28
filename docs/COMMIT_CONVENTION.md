# Conventional Commits Convention

Panduan penulisan commit message untuk Satset Notetaking. Mengikuti standar [Conventional Commits](https://www.conventionalcommits.org/).

---

## Format

```
<type>(<scope>): <description>

[optional body]

[optional footer(s)]
```

**Contoh:**

```
feat(telegram): add photo OCR support via OpenAI Vision

Telegram bot now processes incoming photos using GPT-4o-mini Vision API
to extract text automatically. Supports handwritten notes, screenshots,
and document photos.

Closes #42
```

---

## Types

| Type | Emoji | Description | Changelog Category |
|------|-------|-------------|-------------------|
| `feat` | ✨ | Fitur baru | Feature |
| `fix` | 🐛 | Bug fix | Bugfix |
| `security` | 🔐 | Perbaikan keamanan | Security |
| `perf` | ⚡ | Peningkatan performa | Improvement |
| `docs` | 📝 | Perubahan dokumentasi | Improvement |
| `refactor` | ♻️ | Refactoring kode | Improvement |
| `style` | 🎨 | Perubahan UI/styling | Improvement |
| `test` | 🧪 | Penambahan/perbaikan test | _Excluded_ |
| `chore` | 🔧 | Maintenance tasks | _Excluded_ |
| `ci` | 🏗️ | CI/CD changes | _Excluded_ |
| `build` | 📦 | Build system changes | _Excluded_ |

---

## Scopes (Optional)

| Scope | Description |
|-------|-------------|
| `telegram` | Telegram bot integration |
| `obsidian` | Obsidian sync plugin |
| `editor` | Note editor |
| `sidebar` | Sidebar/note list |
| `auth` | Authentication |
| `encryption` | E2EE encryption |
| `api` | API endpoints |
| `ui` | General UI components |
| `mobile` | Mobile-specific changes |
| `db` | Database (D1) and migration changes |
| `security` | Security improvements |
| `i18n` | Localization |

---

## Breaking Changes

Tandai breaking changes dengan `!` setelah type:

```
feat!(api): change API key format to hashed tokens

BREAKING CHANGE: All existing API keys are invalidated.
Users must regenerate keys via the web UI.
```

Atau dengan footer `BREAKING CHANGE:`:

```
feat(db): implement Row Level Security on all tables

BREAKING CHANGE: Database requires RLS policy migration.
Run DEPLOY_SECURITY_FIX.sql before deploying.
```

---

## Contoh Per Type

### Feature

```
feat(telegram): add multi-format document support
feat(editor): implement drag-and-drop file upload
feat(obsidian): add two-way tag synchronization
```

### Fix

```
fix(sidebar): resolve text truncation on mobile
fix(sync): handle filename collision errors
fix(encryption): gracefully handle malformed content
```

### Security

```
security(api): hash API keys with bcrypt
security(db): enable RLS on profiles table
security(webhook): add secret token validation
```

### Performance

```
perf(sidebar): implement VariableSizeList for virtual scrolling
perf(notes): optimize pinned notes query for faster first paint
```

### Documentation

```
docs: update README with comprehensive feature documentation
docs(api): add API authentication guide
```

---

## Changelog Generation

Commit messages otomatis diparse menjadi changelog entries:

```bash
# Preview changelog dari commits terbaru
bun run changelog:preview

# Generate changelog dalam format markdown
bun run changelog

# Generate dalam format TypeScript (untuk Changelog.tsx)
bun run changelog:tsx
```

---

## Tips

1. **Satu commit = satu perubahan logis.** Jangan gabung beberapa fitur dalam satu commit.
2. **Description harus jelas.** Seseorang yang membaca changelog harus mengerti tanpa melihat kode.
3. **Gunakan bahasa Inggris** untuk commit messages (konsistensi teknis).
4. **Body opsional** — gunakan untuk menjelaskan "mengapa", bukan "apa".
5. **Footer opsional** — gunakan untuk referensi issue (`Closes #42`) atau breaking changes.

---

_Reference: [conventionalcommits.org](https://www.conventionalcommits.org/)_
