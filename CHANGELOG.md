<!-- markdownlint-disable MD024 MD060 -->

# Changelog

Semua perubahan penting pada proyek Satset Note-taking didokumentasikan di file ini.

Format berdasarkan [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
dan proyek ini mengikuti [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Untuk release notes lengkap setiap versi, lihat folder [`release-notes/`](./release-notes/).

---

## [Unreleased]

### Maintenance

- **Align repo with Cloudflare D1 + Pages Functions backend** — Update
  `CLAUDE.md`, `AGENTS.md`, `README.md`, and `.env.example` to describe
  the current D1 architecture; remove obsolete `supabase/` directory
  (PostgreSQL migrations + Deno Edge Functions no longer reachable from
  the running app); scaffold `migrations/` directory from the live
  queries in `functions/api/`; mark the `toMediaUrl` CDN helper in
  `src/lib/storageUrl.ts` as a legacy pass-through. Adds
  `npm run db:migrate:local` and `npm run db:migrate:remote` for
  `wrangler d1 migrations apply`.

### Added

- **Telegram Auto-Title & Auto-Label** — Telegram inbox messages for Pro and Team users are now instantly processed by our AI backend webhook. Messages will automatically receive a concise, AI-generated title and 2 appropriate category labels seamlessly without slowing down the frontend approval process.

---

## [v2.11.0] — 2026-02-25

### Added

- **Comprehensive Blog & CMS Layer** — Mengimplementasikan infrastruktur blog end-to-end dengan dashboard admin, API, dan skema database baru. Membantu tim internal mempublikasikan artikel edukasi dan pengumuman produk langsung dari sistem tanpa third-party tools. (#314)
- **WYSIWYG Rich Text Blog Editor** — Mengintegrasikan editor berbasis Tiptap dengan formatting teks lengkap, image uploader, dan konfigurasi metadata SEO. Memudahkan content writer non-teknis menulis artikel secara visual tanpa perlu memahami markdown mentah.
- **Blog Trash & Retention System** — Menambahkan fitur lifecycle dokumen dengan dukungan soft delete, restore, dan permanent delete. Fitur ini bertindak sebagai jaring pengaman bagi penulis artikel untuk meminimalisasi risiko data loss akibat ketidaksengajaan.
- **Team Workspace Dashboard** — Menambahkan antarmuka admin workspace untuk mengundang kolaborator via sistem email bypass, mengatur role anggota, dan memantau log audit serta statistik penggunaan seat dalam tim.
- **PWA Service Worker Updater** — Mengaktifkan siklus notifikasi pembaruan aplikasi melalui hook `useAppUpdate`. Memastikan pengguna selalu berada di versi terbaru dengan prompt notifikasi UI saat deployment baru terdeteksi, menghilangkan risiko bekerja di state offline usang.

### Fixed

- **Infinite Recursion on RLS** — Memperbaiki fatal crash (timeout 500) pada PostgreSQL saat memuat daftar anggota tim. Perbaikan menggunakan `SECURITY DEFINER` helper pada Row Level Security sehingga memutuskan loop otorisasi sirkular antar-user dalam satu grup secara aman.
- **Creator Seat Limit Fallback** — Menambal isu gagalnya verifikasi email founder pada production environment akibat race condition env vars. Implementasi hardcode UUID fallback memastikan master account selalu memiliki bypass limit kapasitas kursi tim.

### Removed

- **Obsolete API Endpoints** — Menghapus test route dan endpoint eksternal yang sudah deprecated pasca-refaktorisasi, mempersempit attack surface backend framework.

### Security

- **PostgreSQL Filter Injection Patch** — Menutup celah injeksi pencarian LIKE pattern pada halaman Forum dan Blog. Menggunakan regex escaping di level API (PostgREST builder), celah exfiltrasi data akibat eksploitasi parameter URL dengan karakter wildcard `%` dan `_` berhasil diblokir. (#316)
- **Blog Data Leakage Prevention** — Memperketat `getBySlug` API untuk memverifikasi `published_at` timestamp. Mencegah skenario pengunjung tak terotorisasi menebak URL slug untuk mengintip konten berstatus *Draft* atau tulisan lama yang sudah masuk ke *Trash*. RLS storage policy diperketat via format path hardening. (#315)

---

## [v2.10.0] — 2026-02-23

### Added

- **Smart Highlight AI Writing** — Select any text in the editor before clicking the AI Writing Assistant to improve only that fragment, leaving the rest of the note untouched. The toolbar button turns indigo and shows "AI: Improve Selection" as a visual cue when a selection is active. Previously, the assistant always rewrote the entire note, making selective edits impossible on long documents (2000+ chars). Works in both plain text and rich text modes; supports Ctrl+Z undo. Adaptive token limits scale output proportionally to input length. (#308)

### Changed

- **Sidebar Pagination** — Notes now load in fixed batches of 10 instead of dynamically sized batches of 10–50 based on total note count. This reduces the per-batch decryption cost, improving initial sidebar load speed across all collection sizes. Infinite scroll behavior is otherwise unchanged. (#310)

### Fixed

- **Session Stability on Tab Switch** — Resolved an issue where returning to the app after switching to another browser tab could trigger a premature logout. The inactivity timer's 30-second throttle was silently blocking a reset on tab-return, leaving stale timers that fired `idle` timeouts seconds later. The timer now always resets correctly on visibility change. (#299)
- **Password Strength Indicator Accuracy** — Passwords scoring 4–5 points on the internal strength scale now correctly report as "medium" instead of "strong". The previous logic had an unreachable code path that always returned "strong" for medium-strength passwords, giving users a false sense of security on the signup and profile settings pages. (#311)
- **Web Vitals Monitoring in Production** — Core Web Vitals observers (LCP, FID, CLS) were never registered in production because a `DEV`-mode debug block was nested inside a `PROD` guard, making the condition always false. Vitals are now correctly collected in production builds, restoring real-user performance monitoring. (#311)

---

## [v2.9.0] — 2026-02-21

### Added

- **E2E Encrypted Note Sharing** — Bagikan catatan Anda secara aman. Enkripsi terjadi di klien; tautan aman mendukung pengaturan opsional terkait waktu kedaluwarsa.
- **Team Management System** — Mengelola pengguna dan anggota tim, dashboard manajemen tim yang memungkinkan undangan anggota dan melihat analitik.
- **Visibility Control** — Atur level visibilitas catatan Anda menjadi Public, Team, atau Private menyerupai Google Docs.
- **Notification System** — Dropdown menu UI notifikasi baru, lengkap dengan integrasi Telegram Inbox.
- **tablet:** Redesign tablet layout — minimal header, tools row, floating voice button
- Google Docs-like visibility control for shared notes (#307)
- **ux:** Add open-link button next to copy in ShareNoteDialog
- Persist shared links — retrieve existing link instead of regenerating (#306)
- **ux:** Show expiry info after shared link is generated
- **shared-notes:** Audit batch 2 — rate limiting, access logging, secure token, expiry
- Introduce subscription management, admin billing, a subscription testing page, and team notes database schema.
- Add `useSubscription` hook for managing user subscriptions and implement RLS policies for team security
- Implement team dashboard with member management, analytics, and seat limit enforcement.
- Introduce team management functionality with a dashboard, member invitations, and seat limit enforcement.
- Add Telegram webhook function for note-taking integration with file processing and OCR capabilities.
- Add a notification system including dropdown UI and Telegram inbox integration.
- Implement team dashboard page with member management, analytics, and settings
- Add comprehensive team analytics and administration features, including a new dashboard, Supabase functions, and data visualization.
- Implement secure end-to-end encrypted note sharing with link generation, viewing, and import capabilities.

### Fixed

- **tablet:** Remove horizontal hamburger icon, keep only vertical three-dot
- **tablet:** Merge tools into single top row, title below
- **mobile:** Move share icon into three-dot dropdown to prevent profile photo clipping
- Syntax error in JSX ternary — remove stray `}` after block comments
- **security:** Remove allow_edit, add import rate limiting, add cleanup job (#305)
- **security:** Harden SharedNoteDialog and SharedNoteView frontend
- **db:** Add rate limiting, access logging, and unique constraint for shared_notes
- **shared-notes:** Differentiate errors, render markdown, remove ts-expect-error
- **rls:** Add notes SELECT policy for team shared notes access
- Dispatch refresh event immediately after note saved, before updateNotificationReference
- Telegram notification click now opens note directly in sidebar
- Use refs to wait for encryption before processing telegram notification
- Always open note when clicking telegram notification
- Handle silent fail when clicking telegram notification

### Improved

- **changelog:** Add v2.8.0 (AI & Subscription Platform) and v2.9.0 (Shared Notes & Team Collaboration)
- PricingToggle section from Billing page

---

## [v2.8.0] — 2026-02-20

### Added

- **AI Content Generation** — Edge Function dengan prompt injection guardrails untuk mengekstraksi dan otomatis meng-generate title, labels, summary, dan writing assistance.
- **Image OCR & Audio Transcription** — Integrasi OCR cerdas (GPT-4o-mini Vision) dan transkripsi audio otomatis.
- **Pricing & Subscription** — Sistem langganan komprehensif dengan Creem payment, usage tracking, dan Admin Billing Dashboard.
- **User Profile Management** — Halaman profil dengan pengaturan akun, avatar, reset password, dan data export.
- Implement a comprehensive pricing and subscription system with team management capabilities.
- Add NoteEditorToolbar component with responsive mobile dropdown for managing note actions and editor functionalities.
- Add a new "About" page displaying creator information, experiences, and certifications with SEO metadata.
- Introduce `NoteEditorToolbar` and `TitleEditor` components to manage note actions and title editing.
- Add initial Supabase configuration, including project ID, disabled analytics, and function definitions.
- Add performance monitoring tools including `pg_stat_statements`, a slow query view, and a missing index checker function.
- Add an API load testing script and npm scripts for local Lighthouse CI and API load testing.
- Add attachment uploader component with image compression and create Profile page.
- Initialize the application with core structure and a comprehensive landing page.
- Implement a local-first sync engine for Supabase integration and add Lighthouse CI for performance auditing.
- Implement real-time user notification management, add new forum and subscription service files, and update Vite configuration.
- Introduce attachment management, a new note editor, About page, Profile menu, and PWA manifest.
- Introduce community features including leaderboards and achievements, user profile and billing management, subscription pages, and a rich text editor.
- Add pricing tiers, feature comparison, and FAQ data structures and constants.
- Implement an admin billing page including discount management functionality with a new database table and edge function.
- Add `creem-admin` Supabase Edge Function to manage subscriptions, users, and Creem API resources.
- Implement real-time user notifications and add an admin billing page with a supporting Supabase function.
- Add `useSubscription` hook for managing user subscriptions, feature gates, and usage limits, and a Deno script for local Creem webhook testing.
- Add user profile management, including account deletion, email/password changes, and avatar updates.
- Add a health check Edge Function, k6 load testing script, and disaster recovery documentation.
- Implement admin billing dashboard for managing users, subscriptions, and transactions with supporting backend functions and database migrations.
- Implement subscription management UI, logic, and backend integration with Creem.
- Introduce useSupabaseNotes hook to manage encrypted notes with Supabase, offline caching, and pagination.
- Establish initial application structure with core pages and a comprehensive landing page.
- Implement EmptyState component for new note creation, including voice recording and file/image import.
- Introduce AI content generation (title, labels, summarizer, writing assistant) with prompt injection guardrails, add audio transcription, and Telegram alerting.
- Add SubscriptionBadge component to display user's subscription tier and upgrade options.
- Introduce `useSupabaseNotes` hook for managing notes with offline support and encryption, and create the main index page.
- Implement a responsive NoteEditorToolbar component with integrated note actions, status indicators, and a subscription badge.
- Introduce EmptyState component providing multiple methods for note creation, including voice transcription and file/image import.
- Introduce comprehensive in-app guide content and new Integrations and Obsidian Sync pages.
- Implement user profile page with account management, data export, and settings.
- Implement user profile page for managing personal information, security settings, and data export.
- Implement dedicated pages for billing, subscription management, and usage tracking with supporting components and hooks.
- Add Supabase Edge Functions for AI content generation and audio transcription, and a React hook for subscription management.
- Implement subscription management with a `useSubscription` hook for status, feature gating, and plan actions, and introduce a new Usage page.
- Add user profile management, avatar upload, password/email updates, data export, and initial usage/subscription pages.
- Add AI content generation features, including a writing assistant, with new utilities, a Supabase Edge Function, and usage tracking.
- Add AI content generation to the note editor, utilizing a new Supabase Edge Function.
- Add AI content generation Supabase Edge Function with prompt injection guardrails and rate limiting.
- Implement AI-powered note content generation, including title, summary, and writing assistance, with robust prompt injection guardrails.
- Implement user usage tracking with a new table, RLS, and functions, including a fix for the `increment_usage` function, and add an auto-grant script for subscriptions.
- Implement a responsive note editor toolbar with AI content generation capabilities and status indicators.
- Implement secure AI content generation Edge Function with prompt injection guardrails, output validation, and rate limiting.
- Implement AI content generation edge function with robust prompt injection guardrails, CORS, and rate limiting.
- Implement a Supabase Edge Function for AI content generation with prompt injection guardrails and rate limiting.
- Introduce Supabase Edge Function for AI content generation with robust prompt guardrails and rate limiting.
- Add AI content generation Supabase Edge Function with prompt injection guardrails, rate limiting, and caching for titles, labels, summaries, and writing assistance.
- Add Supabase Edge Functions for image OCR and audio transcription.
- Automatic TEAM subscription grant for creator email in usage migration
- Enforce pricing limits & add AI Summarizer/Writing Assistant
- Implement subscriptions, forum features, API keys, and various database schema enhancements with security and performance improvements.
- Add initial PostgreSQL database data dump.
- Add subscription notification system and UI
- Implement subscription and billing system with Creem integration, including webhook processing, UI components, and management functions.
- Complete security hardening batch
- Create Supabase Edge Function for Creem subscription and product management, including security enhancements.
- Introduce subscription management UI component and backend function.
- Add Creem payment integration for subscription management, checkout, and webhooks.
- Introduce pricing page with dynamic currency conversion
- Implement subscription management, including a pricing page and Creem integration.
- Add Billing & Subscription card to Profile Settings
- Add admin billing dashboard with dedicated edge function
- Add dedicated /app/billing page for subscribers
- Add Manage Billing portal button to subscription UI
- Implement Creem subscription and product management with a new Supabase Edge Function and client-side hook.
- Add Creem API management Supabase Edge Function.
- Complete Creem API coverage — add 8 missing endpoints + update test page
- Expand creem-manage with update, transactions, customer actions + fix get_products endpoint + add Data Explorer UI
- Set all 4 real Creem product IDs
- Set real Creem product ID for Pro Monthly
- Integrate subscription management into existing /pricing page
- Separate test/live mode for subscriptions
- Add routes for Subscription page + SubscriptionSuccess
- Add real Subscription page + update useSubscription hook with pause/resume/upgrade
- Handle all 13 Creem webhook events + fix CORS on all Edge Functions
- Creem.io subscription infrastructure & test page (#263)
- Expand Why Satset comparison with 2 new categories + 9 new rows
- Rewrite Why Satset comparison with benefit-first approach
- Push all pricing audit changes directly to main
- Add pricing page component with dynamic billing cycle toggles, SEO metadata, and feature comparison sections.
- Implement a comprehensive pricing page with SEO, pricing tiers, feature comparison, FAQ, and call-to-action.
- Implement pricing page with pricing tiers, comparison tables, and FAQs.
- Add a new pricing page component with detailed pricing tiers, comparison tables, and comprehensive SEO metadata.
- Add a new pricing page including pricing cards, FAQ section, and comparison table components.
- Accordion FAQ with 12 questions, grouped by category
- Add pricing page with Free/Pro/Team tiers
- Ctrl+Shift+V pastes as plain text without markdown rendering
- Auto-render markdown on paste in rich text editor
- Redirect to start page after note deletion (sidebar & toolbar)

### Security

- Enforce webhook signature verification for production

### Fixed

- Address Supabase security warnings by adding `SET search_path = ''` and `SECURITY DEFINER` to all functions.
- Address Supabase security warnings by setting explicit search paths for SQL functions and applying additional RLS fixes.
- Add SECURITY DEFINER and SET search_path = '' to all public functions to resolve Supabase security warnings.
- **NoteEditor:** Always sync React state in replaceContentWithUndo to prevent reconciliation overwrite
- Revert to esm.sh for supabase-js in edge functions to fix runtime 500 errors
- Suppress deno and supabase-js lint errors in edge functions
- Make migration idempotent by dropping policy if exists
- Map edge function errors to user-friendly indonesian messages
- Surface actual AI generation errors instead of swallowing them
- **security:** Harden creem-checkout with 7 improvements
- **security:** Harden creem-webhook with 8 critical improvements
- **hooks:** Replace console.warn with console.info in useCurrencyRate
- **ux:** Remove ambiguous profile icon dropdown from homepage navbar
- **#3:** Add admin_upgrade and admin_update actions to creem-admin
- Subscription system improvements (#1-#5)
- Add missing useEffect dependencies in AdminBilling.tsx
- **db:** Add streak calculation function, trigger and backfill migration
- Resolve all 16 ESLint errors (merge conflicts, no-console, no-explicit-any, no-empty)
- Add traceId propagation, upgrade proration support, and update .env.example
- Resolve merge conflict in creem-webhook — apply ESLint fixes to latest main logic
- Resolve ESLint errors — replace console.error/warn, fix any types and empty blocks
- Remove billing cycle/currency toggles from /app/billing
- Billing portal 404 for simulated subs + remove SubscriptionManager from Pricing
- Forward onExecute to Creem API, fix DB status update per cancel mode, add client-side trial expiry check
- Implement proper cancel subscription with scheduled/immediate modes and trial UI
- Graceful fallback for simulated subscriptions + fix subscription ID extraction
- Add required request body to cancel subscription API call
- Quick Upgrade now shows hierarchical upgrade path
- Replace literal Unicode escape sequences with actual characters
- Handle real Creem webhook payload format (eventType + object) with backward compat
- Support dual webhook secrets (live + test) for signature verification
- Update default testProductId to real Creem test product
- Creem-checkout dual mode support + add test product to webhook tier map
- Dual API key support (test/prod) + unicode literal bug in SubscriptionTest
- Checkout always uses live Creem API, not test
- Loading spinner only on the clicked card, not all cards
- Show 'Start Free Trial' button when tier has trial configured
- Creem-checkout filter existing subscription by mode='live'
- Remove (100/mo) from Pro description
- Center price and wrap billing suffix to second line
- Tighten spacing between banner, hero, and toggle sections
- Replace all \u escapes with actual Unicode characters
- Remove SocialProof section from pricing page
- Add missing SocialProof component to main
- Rewrite PricingToggle to remove missing Switch dependency
- Add explicit TypeScript interfaces to CompetitorComparison
- Address remaining pricing page audit findings
- API Keys → Pro/Team only, remove Forum Storage from pricing
- **seo:** Update sitemap.xml and robots.txt for new /app route structure
- Update ProfileMenu navigation to use /app prefix
- Resolve sidebar visual glitch after deleting note via trash icon
- Guarantee page reload on Update button click

### Improved

- Add comprehensive lists of live, test, and admin links for the Satset Note-taking project.
- Add security audit report detailing data protection, session management, and security headers.
- Add walkthrough for security hardening and cleanup
- Improve SubscriptionTest with global product selector, generic handler, and UX enhancements
- Rename /home → /app route + landing page as root domain (#258)
- **NoteEditorToolbar** — Komponen toolbar responsif dengan mobile dropdown, AI content generation, status indicators
- **TitleEditor Component** — Komponen terpisah untuk editing judul catatan
- **EmptyState Component** — UI untuk new note creation: voice recording, file/image import
- **Community Features** — Leaderboards dan achievements system
- **In-App Guide** — Comprehensive guide content, Integrations page, dan Obsidian Sync page
- **Local-First Sync Engine** — Sync engine untuk Supabase integration + Lighthouse CI
- **Performance Monitoring** — `pg_stat_statements`, slow query view, missing index checker function
- **Load Testing Infrastructure** — Health check Edge Function, k6 load testing script, API load testing script
- **Notification System** — Real-time user notification management
- **User Usage Tracking** — Tabel usage baru, RLS policies, `increment_usage` function, automatic TEAM subscription grant untuk creator
- **Disaster Recovery Documentation** — Dokumentasi DR lengkap
- **Security Audit Report** — Dokumentasi audit: data protection, session management, security headers
- **Subscription Downgrade Flow** — Functional downgrade UI di `SubscriptionManager.tsx` dengan error handling, toast feedback, dan seamless backend integration
- **Subscription Tests** — Verified simulated mode fallback dan billing portal access security

### Security

- **Edge Functions Hardening Batch**:
  - `webhook`: 8 security fixes (payload integrity, proper event handling)
  - `checkout`: 7 security fixes (prevent checkout manipulation, ensure data consistency)
  - `manage`: Strict ownership checks untuk customer dan subscription data access
- Removed dead code dan unused actions (`list_customers`, `get_transaction`) untuk reduce attack surface
- Replaced `get_transactions` dan `get_customer` dengan secure versions enforcing ownership validation
- Supabase security warnings resolved: `SET search_path = ''` dan `SECURITY DEFINER` pada semua public functions
- Explicit search paths untuk SQL functions + additional RLS fixes

### Fixed

- **NoteEditor**: Always sync React state di `replaceContentWithUndo` untuk prevent reconciliation overwrite
- Revert ke esm.sh untuk supabase-js di edge functions — fix runtime 500 errors
- Suppress deno/supabase-js lint errors di edge functions
- Migration idempotent: drop policy if exists
- Map edge function errors ke user-friendly Indonesian messages
- Surface actual AI generation errors instead of swallowing them

### Changed

- Supabase initial configuration: project ID, disabled analytics, function definitions
- Comprehensive live/test/admin links documentation

---

## [v2.7.0] — 2026-02-18

### Added

- **Community Forum** — Sistem forum lengkap dengan kategori, threads, replies, dan real-time updates (PRs belajarcarabelajar/satset-notetaking#235, belajarcarabelajar/satset-notetaking#239, belajarcarabelajar/satset-notetaking#240)
  - Forum home page menampilkan daftar kategori dan latest threads
  - Forum category page dengan thread listing, sorting, dan pagination
  - Thread editing dengan inline form dan indikator "(diedit)" (PR belajarcarabelajar/satset-notetaking#240, Fixes belajarcarabelajar/satset-notetaking#236)
  - File/image attachment upload untuk threads dan replies — komponen AttachmentUploader & AttachmentDisplay
  - Drag & drop support untuk upload attachments di desktop
  - Forum attachments storage bucket via Supabase Storage (maks 5MB, 3 file per post, support JPEG/PNG/GIF/WebP/TXT)
  - Role-based access: Admin badge untuk restricted categories, admin/mod-only thread creation
  - Breadcrumb navigation untuk semua halaman forum
  - Forum service layer untuk operasi data
- **PWA Offline Support — Fase 1** — Service Worker, App Shell Caching & Installability via `vite-plugin-pwa` + Workbox precaching 51 assets (PR belajarcarabelajar/satset-notetaking#241)
- **PWA Offline Support — Fase 2** — Local-First Data Layer dengan IndexedDB (Dexie.js) — offline CRUD, sync queue, OfflineBanner (PR belajarcarabelajar/satset-notetaking#242)
- **PWA Offline Support — Fase 3** — Background Sync & Conflict Resolution — LWW detection, sync-pull, sync-scheduler 5 menit, conflict_log table (PR belajarcarabelajar/satset-notetaking#243)
- **Personal Analytics Page** — Halaman statistik note-taking personal dengan fitur export data
- **Toolbar Avatar** — Ikon profil diganti dengan foto avatar circular dengan fallback chain: profiles table → Google user_metadata → initials, dilengkapi real-time subscription untuk live updates
- **Profile Management Enhancement** — Comprehensive avatar uploads, avatar synchronization, dan mobile-friendly forum components
- **Restart Tour dari ProfileMenu** — Menu item "Mulai Tur Panduan" (ikon Compass) untuk memulai ulang product tour kapan saja
- **Offline Sync Toast & Cleanup** — Toast notifications untuk sync events, IndexedDB cleanup otomatis saat logout
- **Search Highlighting** — Highlight search matches di sidebar untuk memudahkan scanning hasil pencarian (PR belajarcarabelajar/satset-notetaking#177)
- **Search Clear Button** — Tombol X di dalam search input untuk quick reset query (PR belajarcarabelajar/satset-notetaking#176)
- **Ctrl+K Shortcut** — Keyboard shortcut untuk focus ke search input (Cmd+K di macOS) (PR belajarcarabelajar/satset-notetaking#179)
- **Virtual Scrolling** — `@tanstack/react-virtual` untuk rendering efisien sidebar dengan 1000+ catatan (PR belajarcarabelajar/satset-notetaking#180)

### Changed

- **Notification Bell → Radix UI Popover** — Migrasi NotificationBell untuk aksesibilitas mobile yang lebih baik, viewport-safe positioning dengan `collisionPadding`, touch-friendly dismiss button (PR belajarcarabelajar/satset-notetaking#246, Fixes belajarcarabelajar/satset-notetaking#244)
- **Onboarding Sequence** — Survey selesai dulu sebelum tour dimulai; new users mendapat delay 5 detik setelah survey, returning users auto-start 1 detik (PR belajarcarabelajar/satset-notetaking#247)
- **Silent Sync** — OfflineBanner UI dihapus, sync engine tetap berjalan di background tanpa gangguan visual
- **Sync Toast Cleanup** — Toast "Sinkronisasi selesai: x diperbarui" dihapus karena terlalu sering muncul, hanya conflict notifications yang dipertahankan
- **SPA Routing** — Migrasi dari `_redirects` ke catch-all Pages Function untuk Cloudflare Pages
- **Forum Category Access** — Restricted categories sekarang bisa dibaca semua user, admin badge menggantikan lock icon, RLS tetap menjaga write protection
- **Forum Navigation** — "Kembali ke Community" diganti dengan shortcut "Kembali mencatat" dan "Home" (PR belajarcarabelajar/satset-notetaking#239)
- **Privacy Policy Revision** — Update compliance UU PDP No. 27/2022, koreksi klaim E2EE → Client-Side Encryption, tambah klausul Transfer Data Lintas Batas (PR belajarcarabelajar/satset-notetaking#183)
- **Security Deep Dive Page** — Revisi halaman keamanan agar sesuai implementasi aktual: PBKDF2, key lifecycle (PR belajarcarabelajar/satset-notetaking#181)
- **Search Implementation** — Migrasi dari server-side RPC ke client-side filtering untuk encrypted notes (PR belajarcarabelajar/satset-notetaking#182)
- **Sidebar Performance** — Memoize SidebarHeader & SidebarFilters, dynamic height measurement untuk virtual scrolling

### Fixed

- Onboarding survey: validasi field 'Lainnya' kosong, tambah opsi '✨ Lainnya' di Goals, limit max 3 goals dengan disabled state, perbaiki progress indicator menjadi 4 dots (PR belajarcarabelajar/satset-notetaking#248)
- CSP `connect-src` ditambah `lh3.googleusercontent.com` dan `static.cloudflareinsights.com`; `script-src` ditambah inline script hash untuk Vite/Cloudflare bootstrap
- Google avatar gagal load (`net::ERR_FAILED`) karena Referer header — fix dengan `referrerPolicy="no-referrer"` di base AvatarImage component
- Import path Supabase salah di `ProfileMenu.tsx` — `@/lib/supabase` → `@/integrations/supabase/client`
- Duplikat menu item "Forum Komunitas" di ProfileMenu dihapus (kept "Community" saja)
- Mobile horizontal overflow pada Home landing page — `overflow-x-hidden`, `min-w-0`, reduced max-width, `flex-shrink-0`
- Forum: method `getLatestThreads` tidak ada di forumService — ditambahkan dengan sort `created_at` desc
- Forum: infinite loop di ForumCategory — `threads` dan `page` di useCallback deps menyebabkan re-render infinite, fix dengan functional state updates dan `pageOverride` param
- Forum: PostgREST FK ambiguity — `forum_threads` punya 2 FK ke `profiles` (`user_id`, `last_reply_by`), fix dengan explicit FK hints
- Forum: comprehensive mobile improvements — breadcrumb horizontal scroll + truncate, compact avatars dan submit buttons, stats icon-only, `min-h-[44px]` touch targets
- Search tidak berfungsi untuk encrypted notes — fixed dengan client-side filtering
- Tooltip positioning yang menutupi elemen target di Product Tour
- Sidebar item overlap di virtual scrolling karena static `estimateSize`
- Missing accessibility attributes (`aria-label`, `aria-pressed`)

---

## [v2.6.0] — 2026-02-16

### Added

- **Product Tour (Desktop)** — Guided onboarding tour interaktif 15 langkah untuk pengguna baru di desktop, mencakup toolbar dan sidebar (PRs #159, #161)
- **Smart Tooltip Positioning** — Tooltip tour mengukur dimensi aktual via `getBoundingClientRect()` dan memilih arah penempatan berdasarkan ruang viewport terluas (PR #163)
- **Fallback UI untuk Elemen Hilang** — Kartu peringatan di tengah layar dengan tombol "Lewati Langkah Ini" sebagai safety net ketika elemen target tidak ditemukan di DOM (PR #163)
- **Unit Tests untuk ProductTour** — Test suite memverifikasi tidak ada hardcoded dimensions, smart positioning algorithm, dan graceful missing element handling (PR #163)

### Changed

- Tour dipangkas dari 29 menjadi 15 langkah — menghapus 9 step Rich Text toolbar (hanya ada saat mode Rich Text aktif) dan 5 step sidebar kondisional (butuh panel filter terbuka atau catatan tersimpan) untuk alur yang lebih mulus (PR #165)
- Algoritma positioning tooltip diganti dari rigid fallback chain (below→above→right→left) menjadi space-maximizing algorithm yang menghitung ruang di 4 arah (PR #163)

### Fixed

- Tooltip yang menutupi elemen target karena dimensi hardcoded `360×200px` tidak sesuai ukuran konten aktual (PR #163)
- Auto-skip diam-diam via `setTimeout(onNext, 100)` yang menyebabkan tour rapid-fire melewati step beruntun saat elemen tidak ada di DOM (PR #163)

---

## [v2.5.0] — 2026-02-16

### Added

- **Leaderboard Rebrand** — Seluruh referensi "Community Hub" diganti menjadi "Leaderboard" di UI (ProfileMenu, halaman Community, shortcut card di Profile)
- **User Onboarding Survey** — Dialog onboarding interaktif 6 langkah untuk pengguna baru dengan mini survey (peran, tujuan, level pengalaman, sumber penemuan)
- **Avatar Resolution Chain** — Fallback chain untuk avatar di Leaderboard: profiles table → user_metadata → initials

### Changed

- SEO meta tags halaman Leaderboard diperbarui (title, description, OG/Twitter cards)
- Subtitle halaman Leaderboard: "Ranking penulis, achievements, dan tantangan menulis"
- Shortcut card di Profile: deskripsi dan tombol CTA disesuaikan
- Console log prefixes diperbarui dari `[Community]` ke `[Leaderboard]`
- Supabase TypeScript types di-update untuk tabel `onboarding_surveys`

### Fixed

- Emoji rendering yang menampilkan raw unicode escape sequences di JSX
- Onboarding survey tertutup tanpa konfirmasi saat klik "Lewati" atau close icon

---

## [v2.4.0] — 2026-02-15

### Added

- **GitHub Copilot Coding Agent** — `copilot-instructions.md`, `AGENTS.md` files, `copilot-setup-steps.yml` untuk AI-assisted development
- **Code Coverage Reports** — Coverage tracking dengan Vitest pada setiap test run
- **Complete Release Notes History** — 14 file release notes historis (v0.1.0–v1.4.0) ditambahkan

### Changed

- **ESLint Strict Typing** — Zero `any` types, zero ESLint errors di seluruh codebase (PRs #85, #88, #89, #90)
- **Dead Code Removal** — Knip audit cleanup via Copilot agent (PR #86)

### Fixed

- CSS injection test assertions yang memeriksa keyword salah (PR #84, Fixes #83)
- Suppressed expected test stderr pada encryption test failures

---

## [v2.3.0] — 2026-02-13

### Added

- **Full WYSIWYG Editing** — Comprehensive rich text editor dengan toolbar responsif
- **Markdown ↔ HTML Conversion** — Konversi otomatis dengan sanitization
- **Undo/Redo** — Support history untuk plain text & rich text modes
- **Keyboard Shortcuts** — Extensive shortcut support + halaman shortcuts dedikasi

### Changed

- Unified editor experience untuk desktop & mobile
- Enhanced visual styling pada komponen editor

### Improved

- Optimasi performa untuk dokumen berukuran besar

---

## [v2.2.0] — 2026-02-11

### Added

- **Telegram Integration** — Full webhook support untuk 2-way sync
- **User Invitations** — Email-based invitation system dengan validasi
- **Session Transfer** — QR code login transfer antar perangkat
- **Audio Memos** — Recording & transcription (Web & Mobile) via OpenAI Whisper
- **Cookie Auth** — Persistent sessions + cookie consent banner
- **Security Center** — Halaman Security & Report Security baru
- **Profile Management** — Enhanced profile page + transfer history
- **System Status** — Real-time service health monitoring
- **Automated Changelog** — Script generate-changelog.mjs (Markdown & TypeScript output)

### Changed

- Consolidated documentation & scripts structure
- Improved mobile navigation & profile UI

### Improved

- Performance optimizations untuk Supabase Edge Functions

---

## [v2.1.0] — 2026-02-08

### Added

- **Branding Guidelines** — Typography (Inter, JetBrains Mono), color palette, design system di `BRANDING.md`
- **Enhanced Statistics Dashboard** — Activity graphs, word count trends, label distribution, streak tracking
- **Full Indonesian Localization** — Semua halaman integrasi dalam Bahasa Indonesia
- **Industry-Standard README** — Dokumentasi lengkap: features, tech stack, setup, security

### Changed

- **Mobile UX** — Optimized notification banner, redesigned home header, improved responsive layout
- **Visual Consistency** — Unified accent colors, consistent typography scale, refined dark mode contrast
- **Documentation** — README di semua major directories, enhanced code comments

### Improved

- **Performance** — First Paint -15%, faster sidebar rendering on low-end devices

---

## [v2.0.0] — 2026-02-01

> 🚨 **MAJOR RELEASE** — Breaking changes! Baca migration guide sebelum upgrade.

### Breaking Changes

1. **API Tokens Invalidated** — Semua API key lama harus di-regenerate
2. **Webhook Authentication** — Telegram webhook butuh secret token
3. **Database Schema** — RLS policies enforced
4. **Environment Variables** — Variabel baru wajib ditambahkan

### Added

- **Photo + OCR** — GPT-4o-mini Vision untuk text extraction otomatis
- **Multi-Format Documents** — PDF, DOCX, XLSX, PPTX via Telegram
- **Complete Bot Commands** — `/start`, `/status`, `/logout`, `/help`
- **Real-Time Notifications** — Banner inbox + batch processing
- **Row Level Security (RLS)** — Zero-trust security di level database PostgreSQL untuk profiles, notes, telegram_integrations, telegram_inbox, api_keys
- **Webhook Authentication** — Secret token validation di semua webhook requests
- **Audit Logging** — API key generation/revocation tracked, Telegram pairing events logged, failed auth attempts monitored

### Security

- Defense in depth — multiple security layers
- Data isolation — user hanya akses data miliknya
- `X-Telegram-Bot-Api-Secret-Token` header verification
- Unauthorized requests rejected dengan 401

---

## [v1.9.0] — 2026-01-25

### Added

- **Drag-and-Drop File Upload** — Upload file langsung ke editor dengan drag & drop, click, atau paste
- **Image Upload + Automatic OCR** — OpenAI GPT-4o-mini Vision mengekstrak teks otomatis dari gambar
- **Document Processing** — Support PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx)
- **Clipboard Paste Support** — Copy gambar → Ctrl+V di editor → auto OCR process
- **Mobile Upload** — Camera integration + gallery access & file selector

### Supported Formats

- 🖼️ Images: `.jpg`, `.png`, `.gif`, `.webp`, `.bmp`
- 📄 Documents: `.pdf`, `.docx`, `.xlsx`, `.pptx`
- 📝 Text: `.txt`, `.md`, `.csv`, `.json`, `.xml`, `.html`

### Improved

- File type support konsisten di semua platform (web, Telegram, mobile, API)
- Enhanced file validation dengan error messages yang jelas
- Progress indicators: upload bar + processing stages + ETA

---

## [v1.8.0] — 2026-01-20

### Fixed

- Sidebar text truncation di mobile (judul catatan terpotong)
- Note title overlap di sidebar — migrasi ke `VariableSizeList` dari react-window
- Sync filename collision (catatan dengan judul sama)
- Decryption errors untuk konten terenkripsi yang malformed
- Inbox processing edge cases (empty text, duplicates, null chars)

### Performance Improvements

| Metric | Before | After | Improvement |
|--------|--------|-------|-------------|
| Pinned notes load | 2.8s | 0.4s | **7x faster** |
| Mobile scroll FPS | 45fps | 60fps | **33% smoother** |
| Sidebar render time | 180ms | 95ms | **47% faster** |

- `VariableSizeList` untuk dynamic height virtual scrolling
- Pinned notes di-cache di localStorage (stale-while-revalidate)
- Mobile sidebar: `React.memo`, debounced scroll, GPU acceleration
- Enhanced error handling di `sync.ts` dengan exponential backoff

---

## [v1.7.0] — 2026-01-15

### Added

- **Obsidian Sync Plugin** — Official release untuk sinkronisasi catatan Satset dengan vault Obsidian
- **Two-Way Sync** — Web ↔ Obsidian, catatan otomatis sync sebagai `.md`
- **Secure API Auth** — API key di-hash dengan bcrypt, HTTPS/TLS
- **Conflict Resolution** — Last-write-wins + backup otomatis sebagai `{title}.conflict.md`
- **Real-Time Status** — 🟢 Synced / 🟡 Syncing / 🔴 Error / ⚫ Offline
- **Label ↔ Tag Sync** — Labels di Satset = `tags` di frontmatter Obsidian
- **Full Markdown Compatibility** — Title, content, labels, timestamps semua tersinkron

### Improved

- **Performance:** 100 notes sync ~2 detik (sebelumnya ~8 detik)
- **Batch Operations** — Sync multiple notes dalam satu request
- **Selective Sync** — Pilih folder, exclude archived, filter by tag
- **Error Reporting** — One-click retry, manual conflict resolution UI

### Known Issues

- Gambar >1MB dalam catatan belum di-sync
- Plugin belum support Obsidian Mobile

---

## [v1.6.0] — 2026-01-10

> 🛡️ **Security Focus** — API key management & vulnerability fixes.

### Added

- **API Key Management System** — Generate, View, Revoke API keys dari halaman Profile
- **Key Naming** — Label key berdasarkan tujuan (e.g. "Obsidian Desktop")
- **Usage Tracking** — Monitor kapan terakhir key digunakan
- **Regeneration** — Refresh key dengan grace period 5 menit

### Security

- **API Keys di-hash dengan bcrypt** — Plaintext key tidak pernah tersimpan di database
- **Masked Display** — Key ditampilkan sebagai `sk_live_a1b2...o5p6`
- **Legacy plaintext token column dihapus** — Migrasi database otomatis
- **RLS policies** untuk tabel profiles
- **Fixed:** API key exposure vulnerability di browser Network tab (Internal-2026-001, High Severity)

### Changed

- Card-based UI untuk API key management
- Context-aware error messages (expired vs revoked vs invalid)
- Dokumentasi baru: API Authentication Guide, Security Best Practices

### Action Required

⚠️ Semua API key lama di-invalidate. Regenerate key Anda di Profile → API Keys.

---

## [v1.5.0] — 2025-12-15

> 🧪 **Beta Release** — Telegram Bot integration tersedia untuk testing.

### Added

- **Telegram Bot Integration** — Capture catatan dari mana saja dengan integrasi Telegram Bot
- **Quick Capture** — Kirim pesan ke bot Telegram, otomatis masuk ke inbox Satset
- **Secure Pairing** — Hubungkan akun dengan kode 6 karakter (expired 10 menit)
- **Photo Support** — Kirim foto langsung (OCR belum tersedia di versi ini)
- **Text File Import** — Support `.txt`, `.md`, `.csv`, `.json` (maks 1MB)
- **Bot Commands** — `/start`, `/status`, `/logout`, `/help`
- **Inbox Processing Workflow** — Kirim pesan ke bot → masuk ke Inbox → Process All → catatan dienkripsi dan masuk vault
- **Halaman Integrations** — Setup Telegram dengan real-time pairing status
- **Keyboard Shortcut** — `Ctrl+Shift+I` untuk buka inbox

### Security

⚠️ Inbox messages belum terenkripsi sampai diproses. Proses secara berkala untuk keamanan maksimal.

### Changed

- Webhook retry logic & duplicate detection

### Known Issues

- Foto >20MB mungkin timeout saat download
- Webhook delay saat traffic tinggi (>100 msg/menit)

---

## [v1.4.0] — 2025-11-24

### Added

- **Privacy Policy** page (`/privacy`) — GDPR compliant
- **Terms of Service** page (`/terms`) — Legal protection
- **Help Center** (`/help`) — Searchable knowledge base
- **Security Deep Dive** page (`/security`) — Dokumentasi teknis E2EE
- **Changelog** page (`/changelog`) — Release history
- **Status Page** (`/status`) — System uptime monitoring

### Changed

- Updated footer navigation dengan legal pages
- Added Privacy Policy link ke CookiesBanner
- Improved page metadata dan SEO untuk semua support pages

---

## [v1.3.0] — 2025-11-22

### Added

- **Comprehensive Beginner Guide** page
- **Interactive Table of Contents** untuk navigasi lebih baik
- **Quick Start Guide** section
- **Keyboard Shortcuts** documentation
- **Tips & Tricks** section
- **FAQ** section untuk pertanyaan umum

### Changed

- Enhanced mobile responsiveness across all pages
- Improved dark mode consistency
- Better loading states untuk lazy-loaded pages

---

## [v1.2.0] — 2025-11-18

### Added

- **AI-powered title generation** menggunakan Google Gemini
- **AI-powered label suggestions** — rekomendasi label otomatis
- Increased AI context window dari 500 → 2000 karakter untuk akurasi lebih baik

### Changed

- Optimized AI generation performance
- Better error handling untuk AI features
- Loading indicators untuk AI processing

### Fixed

- AI generation timeout issues
- Label suggestion duplicates

---

## [v1.1.0] — 2025-11-15

### Added

- **Audio recording** support untuk catatan suara
- **Export all notes** — download semua catatan sekaligus
- **Import notes** dari text files
- **Floating audio button** untuk quick voice notes

### Changed

- Enhanced export format dengan markdown support
- Better file naming untuk exports
- Improved import validation

### Fixed

- Audio recording on mobile Safari
- Export filename sanitization

---

## [v1.0.0] — 2025-11-10

> 🚨 **MAJOR RELEASE** — Milestone pertama: enkripsi end-to-end untuk semua catatan.

### Added

- **End-to-End Encryption (E2EE)** — AES-GCM 256-bit encryption untuk semua catatan
- **Client-side key generation** — kunci enkripsi di-generate di browser
- **Zero-knowledge architecture** — server tidak bisa membaca catatan Anda
- **Passphrase-based key derivation**

### Security

- E2EE implementation untuk privasi maksimal
- **HTTPS/TLS** untuk data in transit
- **Row Level Security (RLS)** di database
- Secure authentication via Supabase Auth

### Performance

- Major performance improvements
- **Reduced initial load time by 40%**
- Better caching strategies

---

## [v0.9.0] — 2025-11-05

### Added

- **Cookie consent banner** dengan account transfer support
- **Session persistence** across browsers
- **Cookie-Editor** extension compatibility untuk migrasi akun

### Changed

- Enhanced session management
- Better cookie security practices
- Improved account transfer UX

---

## [v0.8.0] — 2025-11-01

### Added

- **Mobile optimization** dan PWA support
- **Responsive sidebar** dengan drawer untuk mobile
- **Touch-friendly** UI components
- **Lazy loading** untuk performa mobile lebih baik

### Changed

- Mobile sidebar opens only when needed (performance)
- Better touch gestures
- Improved mobile keyboard handling

### Fixed

- Sidebar rendering on small screens
- Mobile editor overflow issues

---

## [v0.7.0] — 2025-10-28

### Added

- **Dark mode** support
- **System theme detection** — otomatis ikut preferensi OS
- **Persistent preference** — pilihan tersimpan
- Smooth theme transitions

### Changed

- Enhanced UI contrast in dark mode
- Better color accessibility
- Optimized untuk OLED displays

---

## [v0.6.0] — 2025-10-25

### Added

- **Instant search** dengan real-time filtering
- Search through note **titles dan content**
- **Highlight** search matches
- Keyboard shortcut `Ctrl/Cmd + F`

### Changed

- Optimized search performance untuk koleksi catatan besar
- Better search result ranking
- Case-insensitive search

---

## [v0.5.0] — 2025-10-20

### Added

- **Pin & Archive Notes** — Fitur pin catatan penting dan archive catatan lama

---

## [v0.4.0] — 2025-10-15

### Added

- **Label/tag system** untuk catatan
- **Manual label creation** — buat label custom
- **Filter by label** — filter catatan berdasarkan label
- **Multi-label** support per catatan

### Changed

- Enhanced note organization capabilities
- Better filtering UX
- Label suggestions based on content

---

## [v0.3.0] — 2025-10-10

### Added

- **Real-time sync** across devices
- **Auto-save** setiap keystroke
- **Conflict resolution** untuk simultaneous edits
- **Offline mode** support

### Changed

- Sync latency dikurangi ke <500ms
- Better offline caching
- Improved conflict detection

### Fixed

- Sync issues on slow connections
- Data loss on network interruption

---

## [v0.2.0] — 2025-10-05

### Added

- **Rich text editor** dengan markdown support
- **Sidebar** dengan daftar catatan
- **CRUD notes** — Create, edit, delete catatan
- Basic note management

### Changed

- Enhanced editor UX
- Better keyboard shortcuts
- Improved note list performance

---

## [v0.1.0] — 2025-10-01

### Added

- Initial Alpha Release
- Basic note CRUD operations
- Supabase authentication
- Tailwind CSS styling

---

