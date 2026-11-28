# Sidebar Pagination Logic

Dokumentasi ini menjelaskan bagaimana logika paginasi bekerja pada sidebar note list, termasuk mekanisme reload/refresh notes.

## Arsitektur Overview

Sistem paginasi menggunakan **offset-based pagination** dengan **dynamic page size** dan **infinite scroll** via Intersection Observer pada frontend. Alurnya:

```
API Layer (notesApi) → Fetcher Hook (useNotesFetcher) → Sidebar Component → SidebarNoteList (virtual scroll + infinite scroll)
```

---

## 1. API Layer (`src/api/notesApi.ts`)

### Endpoint Paginasi

```typescript
getNotesPaginated(userId: string, offset: number, limit: number)
```

- Menggunakan `.range(offset, offset + limit - 1)` dari `api` (`src/api/client.ts`) untuk offset-based pagination ke D1.
- Ordering: pinned notes terlebih dahulu (`pinned DESC`), kemudian berdasarkan timestamp terbaru (`timestamp DESC`).
- Mengembalikan maksimal `limit` notes per request.

### Endpoint Pendukung

| Method | Kegunaan |
|---|---|
| `getNotesCount(userId)` | Mendapatkan total jumlah notes (untuk menghitung `hasMore`) |
| `getNoteById(id, userId)` | Fetch satu note spesifik (untuk restore active note) |
| `getAllNotesForExport(userId)` | Fetch semua notes tanpa paginasi (untuk export) |

---

## 2. Fetcher Hook (`src/hooks/useNotesFetcher.ts`)

Hook ini adalah pusat logika paginasi. Mengelola state berikut:

### State Paginasi

| State | Tipe | Fungsi |
|---|---|---|
| `currentOffset` | `useRef<number>` | Posisi offset saat ini (berapa notes yang sudah di-load) |
| `hasMore` | `useState<boolean>` | Apakah masih ada notes yang belum di-load |
| `isLoadingMore` | `useState<boolean>` | Apakah sedang loading halaman berikutnya |
| `dynamicLimit` | `useRef<number>` | Jumlah notes per batch (fixed 10) |
| `totalNotesCount` | prop dari parent | Total notes di server |
| `isRefreshing` | `useRef<boolean>` | Guard untuk mencegah `loadMore` saat refresh berlangsung |
| `isFetching` | `useRef<boolean>` | Guard untuk mencegah concurrent initial fetch |
| `isInitialized` | `useRef<boolean>` | Apakah fetch pertama sudah selesai |
| `lastFetchTime` | `useRef<number>` | Timestamp fetch terakhir (untuk cache duration) |

### Fixed Page Size

Batch size di-set tetap 10 notes per fetch untuk semua user:

```typescript
const PAGINATION_LIMIT = 10;
```

**Rasional**: Batch kecil yang konsisten mempercepat load halaman awal dan mengurangi waktu decryption per batch.

### Initial Load (useEffect)

Alur saat pertama kali mount atau saat encryption key siap:

1. Cek guards: `user` ada, `isKeyReady`, `encryptionKey` valid, tab tidak hidden, tidak sedang fetch
2. Cek apakah perlu refetch (`!isInitialized` atau cache expired > 60 detik)
3. Fetch `getNotesCount()` → total notes
4. Hitung `dynamicLimit` berdasarkan total
5. Fetch `getNotesPaginated(userId, 0, dynamicLimit)` → batch pertama
6. Decrypt semua notes (`mapRawNotes`)
7. Set `currentOffset = mappedNotes.length`
8. Set `hasMore = currentOffset < total`
9. Seed IndexedDB untuk offline support
10. Set `isInitialized = true`, update `lastFetchTime`

**Fallback offline**: Jika fetch gagal (no network), coba load dari IndexedDB via `syncManager.getLocalNotes()`.

### `loadMoreNotes` — Load Halaman Berikutnya

Dipanggil oleh infinite scroll saat user scroll ke bawah:

1. **Guards**: Return early jika:
   - User atau encryption key tidak ready
   - Sudah `isLoadingMore` (prevent double-trigger)
   - `hasMore === false` (semua sudah di-load)
   - `isRefreshing.current === true` (refresh sedang berlangsung)
2. Set `isLoadingMore = true`
3. Hitung `loadLimit` dari `calculateDynamicLimit(totalNotesCount)`
4. Fetch `getNotesPaginated(userId, currentOffset, loadLimit)`
5. Decrypt notes baru
6. **Deduplikasi**: Filter notes yang sudah ada berdasarkan ID sebelum append
7. Append ke state: `setNotes(prev => [...prev, ...uniqueNewNotes])`
8. Update offset: `currentOffset += mappedNotes.length`
9. Update `hasMore = currentOffset < totalNotesCount`
10. Set `isLoadingMore = false`

### `loadAllNotes` — Load Semua Notes

Dipanggil saat user melakukan search atau filter label (karena search dilakukan client-side):

1. Cek cache terlebih dahulu (`isAllNotesLoaded`, `getCachedNotes`)
2. Jika sudah pernah load semua, gunakan cache → return
3. Jika belum, fetch sisa notes: `getNotesPaginated(userId, currentOffset, 10000)`
4. Deduplikasi dan append
5. Cache semua notes ke memory (`setCachedNotes`, `setAllNotesLoaded`)
6. Set `hasMore = false`

### `refreshNotes` — Full Reload

Dipanggil saat event `satset-notes-refresh` dispatch atau butuh reload total:

1. **Reset semua state paginasi**:
   - `clearNotesCache(user.id)` — hapus IndexedDB cache
   - `isInitialized = false`
   - `lastFetchTime = 0`
   - `currentOffset = 0` ← **Reset ke awal**
   - `isRefreshing = true` ← **Block `loadMoreNotes` selama refresh**
   - `setHasMore(true)`
   - `setLoading(true)`
2. Fetch `getNotesCount()` → total baru
3. Hitung `dynamicLimit` baru
4. Fetch `getNotesPaginated(userId, 0, dynamicLimit)` → batch pertama dari awal
5. **Replace seluruh notes** (bukan append): `setNotes(mappedNotes)`
6. Update offset dan `hasMore`
7. Jika ada `pendingActiveNoteIdRef` (note yang harus di-restore):
   - Cek apakah note ada di batch pertama
   - Jika tidak ada, fetch individual via `getNoteById`
   - Set sebagai active note
8. `isRefreshing = false` ← **Unblock `loadMoreNotes`**

### Trigger Refresh

Refresh di-trigger melalui custom event system:

```typescript
window.addEventListener('satset-notes-refresh', handleNotesRefresh);
```

**Sumber trigger**:
- **Offline Sync** (`useOfflineSync`): Setelah pull changes dari server
- **Telegram Inbox** (`TelegramInboxBanner`): Setelah import notes dari Telegram
- **Notifications** (`NotificationDropdown`): Setelah notifikasi tertentu

Contoh dispatch:
```typescript
window.dispatchEvent(new CustomEvent('satset-notes-refresh', {
  detail: { noteId: 'note-to-restore-after-refresh' }
}));
```

### Tab Visibility Handling

Saat user kembali ke tab browser:
- Jika sudah lewat > 60 detik (`CACHE_DURATION`) sejak fetch terakhir
- Reset `lastFetchTime = 0` (via `requestIdleCallback` untuk performa)
- Ini membuat `useEffect` fetch berikutnya mendeteksi cache expired dan refetch

---

## 3. Sidebar Component (`src/components/Sidebar.tsx`)

Sidebar menerima props paginasi dan meneruskan ke `SidebarNoteList`:

### Search Integration

```typescript
// Saat ada search/filter, load semua notes untuk client-side filtering
useEffect(() => {
  const hasSearchOrFilter = debouncedSearchQuery.trim() !== '' || selectedLabel !== null;
  if (hasSearchOrFilter && hasMore && !isLoadingMore && onLoadAll) {
    setIsSearchLoading(true);
    onLoadAll();  // Trigger loadAllNotes
  }
}, [debouncedSearchQuery, selectedLabel, hasMore, isLoadingMore, onLoadAll]);
```

### Dynamic Pagination State untuk SidebarNoteList

```typescript
<SidebarNoteList
  hasMore={hasActiveSearch ? false : hasMore}          // Saat search: hide infinite scroll
  isLoadingMore={hasActiveSearch ? isSearchLoading : isLoadingMore}  // Saat search: pakai search loading state
  onLoadMore={onLoadMore}
/>
```

**Logika**:
- **Saat browsing** (tanpa search): `hasMore` dan `isLoadingMore` dari fetcher → infinite scroll aktif
- **Saat searching**: `hasMore = false` → infinite scroll di-hide, semua filtering client-side

---

## 4. SidebarNoteList (`src/components/sidebar/SidebarNoteList.tsx`)

### Virtual Scrolling

Menggunakan `@tanstack/react-virtual` untuk hanya me-render notes yang visible di viewport:

```typescript
const rowVirtualizer = useVirtualizer({
  count: sortedNotes.length,
  getScrollElement: () => scrollContainerRef.current,
  estimateSize: () => 140,     // Estimasi tinggi per item: 140px
  overscan: 5,                 // Render 5 item ekstra di atas/bawah viewport
  getItemKey: (index) => sortedNotes[index]?.id ?? index,
});
```

### Intersection Observer (Infinite Scroll Trigger)

```typescript
observerRef.current = new IntersectionObserver(
  (entries) => {
    const firstEntry = entries[0];
    if (firstEntry.isIntersecting && hasMoreRef.current && !isLoadingMoreRef.current) {
      onLoadMoreRef.current();  // Trigger loadMoreNotes
    }
  },
  {
    root: scrollContainerRef.current,
    threshold: 0.1,
    rootMargin: '100px'   // Trigger 100px sebelum elemen terlihat (preload)
  }
);
observerRef.current.observe(loadMoreRef.current);  // Observe div di bawah list
```

**Alur**:
1. Di bawah virtual list, ada `<div ref={loadMoreRef}>` (hanya render jika `hasMore`)
2. Saat user scroll mendekati bawah (100px sebelum terlihat), IntersectionObserver trigger
3. Observer memanggil `onLoadMore()` → `loadMoreNotes()` di fetcher
4. Notes baru di-fetch, di-decrypt, dan di-append ke state
5. Virtualizer otomatis update karena `sortedNotes.length` berubah
6. Cycle berulang sampai `hasMore = false`

**Refs pattern**: Props seperti `hasMore`, `isLoadingMore`, dan `onLoadMore` disimpan di `useRef` yang di-sync via `useEffect`. Ini menghindari IntersectionObserver re-create setiap kali props berubah (karena observer hanya dibuat sekali per mount/sortedNotes.length change).

---

## 5. Decryption Cache

Setiap note harus di-decrypt client-side. Untuk menghindari decrypt ulang:

```typescript
const decryptedNotesCache = new Map<string, { title: string; content: string; timestamp: number }>();
const DECRYPT_CACHE_TTL = 5 * 60 * 1000;  // 5 menit
```

- Sebelum decrypt, cek apakah ada di cache dan belum expired
- Jika ada, gunakan hasil cache
- Jika tidak, decrypt dan simpan ke cache
- Cache dibersihkan setiap 60 detik via `setInterval`

---

## 6. Diagram Alur End-to-End

### Load More (Scroll)

```
User scroll ke bawah di sidebar
        ↓
[SidebarNoteList] IntersectionObserver detect trigger div
        ↓
onLoadMore() callback
        ↓
[useNotesFetcher.loadMoreNotes()]
  ├── Guard check: hasMore? isLoadingMore? isRefreshing?
  ├── getNotesPaginated(userId, currentOffset, dynamicLimit)
  ├── Decrypt notes (dengan cache)
  ├── Deduplikasi (filter existing IDs)
  ├── Append ke state via setNotes()
  ├── currentOffset += loaded
  └── hasMore = currentOffset < total
        ↓
[SidebarNoteList] Virtualizer update → render notes baru
```

### Refresh (Reload)

```
Event 'satset-notes-refresh' dispatched
        ↓
[useNotesFetcher.refreshNotes()]
  ├── Reset: offset=0, cache cleared, isRefreshing=true
  ├── getNotesCount() → total baru
  ├── getNotesPaginated(userId, 0, dynamicLimit) → batch pertama
  ├── REPLACE seluruh notes (bukan append)
  ├── Restore pending active note jika ada
  └── isRefreshing=false → loadMore bisa jalan lagi
        ↓
[SidebarNoteList] Virtualizer re-render dari awal
        ↓
User bisa scroll lagi untuk load more
```

### Search

```
User ketik di search bar
        ↓
[Sidebar] debounce 300ms → debouncedSearchQuery
        ↓
[Sidebar] useEffect: hasSearchOrFilter && hasMore → onLoadAll()
        ↓
[useNotesFetcher.loadAllNotes()]
  ├── Cek cache (isAllNotesLoaded?)
  ├── Jika belum: getNotesPaginated(userId, offset, 10000) → sisa notes
  ├── Append + cache semua notes
  └── hasMore = false
        ↓
[Sidebar] Client-side filter → sortedNotes (filtered)
        ↓
[SidebarNoteList] hasMore=false → infinite scroll hidden
```

---

## 7. Race Condition Guards

| Guard | Mencegah |
|---|---|
| `isRefreshing.current` | `loadMoreNotes` dipanggil saat `refreshNotes` sedang berjalan |
| `isFetching.current` | Concurrent initial fetch (misalnya double-mount React StrictMode) |
| `isLoadingMore` state | Double-trigger dari IntersectionObserver |
| `hasMore` check | Fetch setelah semua notes sudah di-load |
| `isInitialized.current` | Re-fetch yang tidak perlu sebelum first load selesai |
| `document.hidden` check | Fetch saat tab tidak aktif |
| `lastFetchTime` + `CACHE_DURATION` | Re-fetch terlalu sering (rate limiting 60 detik) |
| Deduplikasi by ID | Duplikat notes saat offset overlap |

---

## 8. Ringkasan

| Aspek | Implementasi |
|---|---|
| **Strategi paginasi** | Offset-based (`offset`, `limit`) via `api` `.range()` ke D1 |
| **Virtual scrolling** | `@tanstack/react-virtual` (estimateSize 140px, overscan 5) |
| **Infinite scroll trigger** | IntersectionObserver (rootMargin 100px, threshold 0.1) |
| **Batch size** | Fixed 10 notes per fetch |
| **Deduplikasi** | Filter by existing note IDs sebelum append |
| **Search** | Load semua notes → client-side filter → hide infinite scroll |
| **Refresh/Reload** | Reset offset ke 0, replace semua notes, block loadMore saat refresh |
| **Offline fallback** | IndexedDB seeding + syncManager |
| **Decryption cache** | In-memory Map dengan TTL 5 menit |
| **Re-entrancy guards** | `isRefreshing`, `isFetching`, `isLoadingMore`, `hasMore` |
