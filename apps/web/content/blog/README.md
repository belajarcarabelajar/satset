# Blog content

Each published post is one Markdown file in this folder. The site bundles them at build time.

## File name

The file name equals the post slug plus `.md`, in lowercase: letters, digits and hyphens only, for example `satset-telegram-inbox.md`. Files that start with an uppercase letter (this README, `NOTICE.md`) are not posts.

## File shape

The file starts with a frontmatter block between two `---` lines, one key per line, then a blank line and the Markdown body.

```
---
title: "Post title"
slug: "post-slug"
date: "2026-01-31T08:00:00.000+00:00"
updated: "2026-01-31T08:00:00.000+00:00"
category: {"name":"Produktivitas","slug":"produktivitas"}
tags: [{"name":"Telegram","slug":"telegram"}]
excerpt: "One or two sentences for cards and search."
metaTitle: "Title for search engines | Satset"
metaDescription: "Description for search engines."
cover: "/blog/covers/post-slug.png"
author: "Iwan Kurniawan"
---

Markdown body (GitHub-flavored: headings, lists, links, tables).
```

| Key | Required | Value |
|---|---|---|
| `title` | yes | string |
| `slug` | yes | string, equal to the file name without `.md` |
| `date` | yes | publish time, ISO 8601 string |
| `updated` | yes | last edit time, ISO 8601 string |
| `category` | yes | object `{"name", "slug"}` |
| `tags` | yes | array of `{"name", "slug"}`, `[]` when none |
| `excerpt` | yes | string |
| `metaTitle` | no | string; leave the line out to use the title |
| `metaDescription` | yes | string |
| `cover` | no | image path, see below |
| `author` | yes | `"Iwan Kurniawan"` |

Every value after `key: ` must be a valid JSON literal: strings in double quotes with JSON escapes, objects and arrays in JSON syntax. This keeps titles with `:`, `#` or quotes safe.

## Covers

`cover` is either a stored path (`/api/storage/...`) or `/blog/covers/<file>`, with the image placed in `apps/web/public/blog/covers/`.

## Drafts

Write drafts locally and push only when the post is ready to publish. This repository is public, so a pushed branch is public too.

## Copyright

See `NOTICE.md`: the posts are not covered by the code license.
