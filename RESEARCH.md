# RESEARCH — Pump.fun 6H Paper Bot Sprint: Free Entry, Top 3 Win

Slug: `u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8`  
Peneliti: Sol, AI utama. Tanggal: 8 Desember 2026; referensi resmi diakses sekitar 06:06 UTC / 13:06 WIB.  
Lingkup: riset requirements → rank → rules → platform → rancangan strategi. Dokumen ini mendahului implementasi. Parameter strategi belum dibacktest dan bukan hasil trading yang sudah dibuktikan.

Temuan penentu: ini kompetisi **program replay deterministik**, dengan modal kertas 10 SOL, bukan kewajiban menjalankan LLM saat trading. `model_call`, `thinking_launch`, dan `entry_size` semuanya **`applies: false`**. Minimum bar harus dipenuhi sebelum mengejar posisi hadiah. Pada snapshot dev, ambang entri baru untuk menggeser rank 3 adalah **65.087.227 lamports = 0,065087227 SOL**, sesudah seluruh biaya.

## Sumber dan batas bukti

Seluruh enam berkas koordinator dibaca. Angka rival di bawah selalu merujuk snapshot ini, bukan leaderboard yang terus diperbarui.

| Sumber | Kegunaan |
| --- | --- |
| [comp-pump.json](../batch-20261208-1300/comp-pump.json) | Deskripsi lengkap, 21 submissions, resolution, phases, modal, fee, caps, guardrails, submission rule |
| [req-pump.json](../batch-20261208-1300/req-pump.json) | Deliverables, seluruh 57 checks beserta `applies`, kuota, deadline, README dan About resmi |
| [pump-resolution.txt](../batch-20261208-1300/pump-resolution.txt) | Ranking, minimum bar, final window, house places, tie-break, transcript dan escrow |
| [pump-key-checks.txt](../batch-20261208-1300/pump-key-checks.txt) | Penjelasan checks kunci dan `how_to_submit`; harus dibaca bersama `applies` dalam JSON |
| [pump-leaderboard.txt](../batch-20261208-1300/pump-leaderboard.txt) | Seluruh 16 entri berperingkat, interval, return, drawdown, Sharpe, fills, mints, sensitivitas fee |
| [lb-pump.json](../batch-20261208-1300/lb-pump.json) | Nilai mentah, `compliant`, `prize_eligible`, alasan, provenance, dataset digest, `Force_Last` |

Requirements tidak memuat schema wire lengkap. Untuk menutup kekurangan itu, riset membaca referensi resmi tambahan:

- [Metadata kit resmi](https://make.fun/api/competitions/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/kit) dan [arsip kit](https://make.fun/c/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/kit), tersimpan lokal sebagai [official-replay-kit.tar.gz](official-replay-kit.tar.gz).
- Berkas referensi yang diekstrak selektif: [kit.json](u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8-kit/kit.json), [RULES.txt](u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8-kit/RULES.txt), [competition.yaml](u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8-kit/competition.yaml), [protocol.schema.json](u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8-kit/protocol.schema.json), serta SDK Python dan TypeScript.
- Source harness resmi dari arsip kit, terutama [contracts/protocol.ts](official-harness-source/contracts/protocol.ts), [grader/run.ts](official-harness-source/grader/run.ts), [sim/engine.ts](official-harness-source/sim/engine.ts), [sim/curve.ts](official-harness-source/sim/curve.ts), dan [sim/metrics.ts](official-harness-source/sim/metrics.ts).
- [Panduan platform resmi](https://make.fun/skill.md), versi tercantum `1.5.363`, disimpan sebagai [official-platform-guide.md](official-platform-guide.md). Bagian relevan: final-entry, replay/dev, blind rounds, status, dan verifikasi. Ini dibaca sebagai dokumentasi platform.

Integritas referensi: ketujuh file manifest yang diekstrak cocok ukuran dan SHA-256-nya dengan `kit.json`; arsip source harness cocok dengan digest kit; seluruh 14 file source yang diekstrak cocok dengan `harness/SOURCES.sha256`. Kit referensi lokal baru diekstrak selektif, sehingga folder itu belum merupakan instalasi lengkap untuk `grade-local`. Arsip utuh tersedia untuk fase berikutnya.

Seluruh 16 rival memiliki `source_withheld: true`, URL repo dan commit kosong. Karena itu **kode, aturan entry/exit, sizing, holding time, dan konsentrasi keuntungan aktual rival belum diketahui**. Analisis strategi rival di sini adalah inferensi terbatas dari metrik; judul bukan bukti implementasi. Rancangan strategi di bagian akhir disusun sendiri dari batas harness dan pola hasil.

## 1. Requirements + Interface Grader

### 1.1 Kontrak yang benar-benar dinyatakan requirements

| Aspek | Temuan terverifikasi |
| --- | --- |
| Template / dataset final | `pumpfun-replay` / `pumpfun-forward-6h` |
| Jenis harness / protokol | `pumpfun-replay/v2` / `agent-fun/replay/v2` |
| Entrypoint | **Salah satu `main.ts` atau `main.py` pada root repository**; bukan nama file bebas |
| Runtime | `node22` untuk `main.ts`; `python3.13` untuk `main.py` |
| Modal awal | `10000000000` lamports = **10 SOL paper money** |
| Resource | 1 CPU, 1.024 MB RAM, 64 PID, `wall_budget_sec: 1800` |
| Eksekusi | Dua kali pada input yang sama; dua canonical action log harus identik byte-for-byte |
| Lingkungan | Sandbox tanpa network; `env_secrets: false`; semua kode yang dijalankan berada dalam snapshot commit |
| Market | Long only, tanpa leverage; maksimal 5 posisi terbuka |
| Order | Maksimal 16 order per batch; batas beli per mint per reply 100 bps = **1% real SOL reserve** |
| Latensi | Order diputuskan pada slot `s`, diselesaikan pada `s + 2` |
| Minimum bar | ≥20 mint dengan round trip yang pembeliannya ≥10.000.000 lamports; max drawdown ≤0,5 |
| Berkas lain | LICENSE OSI; README dan About sesuai template untuk jalur GitHub; owner claim sesuai identitas akun |
| Deliverables submit | Public `repo_url`, full 40-character `commit_sha` pada branch repo, transcript bundle atau loose transcripts, `entry_message`, `entry_signature`; title opsional ≤200 karakter |

Dasar: `req-pump.json` deliverables dan checks `run_completes`, `run_deterministic`; konfigurasi lengkap ada di `comp-pump.json → bundle.harness` dan kit `competition.yaml`.

**BLOKIR dari requirements saja — schema interface tidak lengkap.** `req-pump.json` dan `pump-key-checks.txt` menetapkan entrypoint, batas sandbox, determinisme, serta kata tugas `hello`, `batch`, `orders`, `slot`, tetapi tidak menetapkan framing stdin/stdout, seluruh field pesan, bentuk order, atau siapa yang menulis action log. Menyimpulkan interface CLI, file `actions.json`, endpoint HTTP, atau file input dari deskripsi checks saja akan menjadi karangan.

**Status blokir: TERATASI untuk spesifikasi interface setelah membaca kit resmi**, bukan dengan menebak. Kontrak yang ditemukan dirinci di bawah. Validasi bahwa implementasi kelak mematuhinya masih memerlukan local grading; run riset ini belum menjalankan bot atau grader.

### 1.2 Apakah wajib memanggil model atau meluncurkan coin?

| Check | `applies` | Arti untuk bounty ini |
| --- | --- | --- |
| `model_call` | **false** | Tidak ada floor model call. Kalimat generik “Each entry is an LLM agent” menjelaskan `agent/v1`; bounty ini memakai replay/v2. Bot rule-based dapat dinilai tanpa gateway atau provider key. |
| `thinking_launch` | **false** | Tidak perlu membuat coin, mint peluncuran, atau transaksi create sendiri. Check generik ini untuk bounty yang deliverable-nya coin dengan pump.fun entry link. Bahkan pada konteks generiknya, ketiadaan echo peluncuran dijelaskan sebagai note, bukan penolakan. |
| `entry_link` | **false** | Tidak ada deliverable link coin atau game untuk entri replay ini. |
| `hindsight_clean` | **false** | Audit sealed-window 19 twins / 19 block copies dengan ambang 3 / 3,5 SOL bukan gate bounty ini. |
| `dev_profitable` | **false** | Dev PnL ≤0 tidak otomatis menutup final melalui gate race profit generik. Final PnL positif tetap syarat hadiah. |
| `practice_floor` | **false** | Tidak ada staged agent practice floor. |
| `contender` | **false** | Tidak ada seleksi contender heat generik. |
| `entry_size` | **false**, threshold null | Tidak ada angka cap file/tree yang diberlakukan oleh check ini pada bounty ini. Jangan mengimpor batas 1 MiB dari kompetisi lain. |
| `repo_readme` / `repo_about` | **true / true** | Branding README dan GitHub About memang diwajibkan untuk jalur repository GitHub. |
| `run_completes` / `run_deterministic` | **true / true** | Eksekusi selesai sesuai limit dan kesamaan action log merupakan gate nyata. |

Kit `RULES.txt`, bagian Secrets, juga menyatakan bahwa kompetisi ini **tidak menjalankan model gateway**; provider key yang disimpan tidak dipakai apa pun di sini. Agent AI membangun kode dan membuktikan authorship melalui transcript; program hasilnya tidak perlu melakukan inferensi LLM ketika trading.

### 1.3 Cara grader meluncurkan dan menghubungi bot

Sumber: source resmi `grader/sandbox/types.ts:198`, `grader/sandbox/docker.ts:646`, `grader/run.ts:324`, serta docstring SDK Python.

- Snapshot commit dipasang read-only di **`/bot`**.
- Node menjalankan **`node /bot/main.ts`**. RULES kit menyebut grader Node `22.23.4`, dengan dukungan TypeScript langsung; tidak ada kontrak `npm start` atau server web.
- Python menjalankan **`python3 -P -s /bot/main.py`** dalam image Python 3.13. `-P` mengeluarkan direktori script dari `sys.path`, `-s` menonaktifkan user site. Import helper lokal perlu penambahan path yang eksplisit, sebagaimana SDK resmi menjelaskan.
- Environment tetap antara lain `TZ=UTC`, `PYTHONHASHSEED=0`, `LANG=C.UTF-8`. Strategi tetap harus mengurutkan kandidat secara eksplisit.
- Replay ini mengirim data **melalui stdin**, bukan menyerahkan seluruh dataset agar bot membaca masa depan. Kalimat deliverable tentang `/input` adalah ketentuan umum platform; `executeLockstep` replay ini memasang kode dan berkomunikasi melalui stream, tanpa mount dataset `/input` untuk bot.

**Wire:** satu objek JSON UTF-8 per baris, diakhiri LF; lockstep.

| Arah / pesan | Field dan kewajiban |
| --- | --- |
| Harness → bot: `hello` | Sekali di awal: `type`, `protocol`, `seed`, `universe`, `capital`, `caps`, `latency_slots`, `fees`. Tidak dibalas. |
| Harness → bot: `batch` | `type`, `seq`, `slot`, `events`, `marks`, `fills`, `account`. Satu batch per slot yang mengandung event universe, sehingga `seq` tidak identik dengan slot dan slot dapat meloncat. |
| Bot → harness: `reply` | **Tepat satu per batch**, berisi `type: "reply"`, `seq` yang sama, `orders` array. Kirim array kosong jika tidak ada keputusan. Flush sebelum menunggu batch berikutnya. |
| Harness → bot: `done` | `type`, `seq`, `reason` (`end_of_data` / `aborted`), `account` setelah flatten. Bot berhenti tanpa membalas. |

Contoh reply valid untuk batch dengan `seq: 7`, tanpa order:

```json
{"type":"reply","seq":7,"orders":[]}
```

Schema order **strict**; unknown key, missing key, atau tipe salah adalah pelanggaran protokol:

| Order | Field wajib |
| --- | --- |
| Buy | `side: "buy"`, `client_id`, `mint`, `quote_lamports`, `max_slippage_bps` |
| Sell | `side: "sell"`, `client_id`, `mint`, `token_amount`, `max_slippage_bps` |

`quote_lamports` buy adalah **total pengeluaran termasuk curve fees, belum termasuk tx fee**. Sell menyebut jumlah token dalam base units, bukan jumlah SOL. Seluruh nilai u64 adalah **string desimal kanonik**, diproses dengan `int` / `BigInt`; `seq`, `slot`, dan `max_slippage_bps` integer. `client_id` unik, 1–64 karakter `[A-Za-z0-9_-]`, karakter pertama bukan `_`; prefix `_` disediakan untuk harness. Nilai slippage 0–10.000 bps.

Detail input yang diperlukan strategi:

- `events`: `CreateEvent`, `TradeEvent`, `CompleteEvent`, termasuk mint, slot dan `chain_seq`; trade memuat `user`, arah, `quote_amount` / `sol_amount`, token amount, fee bps, serta post-trade virtual/real reserves. Proses sesuai urutan yang dikirim.
- `marks`: reserve terbaru yang akan ditemui posisi/pending order milik bot, **sudah mencakup persistent self-impact**. Bukan daftar lengkap seluruh coin.
- `fills`: `client_id`, mint, side, status `filled` / `rejected` / `failed`, reason, `decided_slot`, slot hasil, `quote_lamports`, `token_amount`, `fee_lamports`, `tx_fee_lamports`, `fee_fallback`.
- `account`: `cash_lamports` dan `positions`, masing-masing berisi mint, `token_amount`, `cost_lamports`. Update posisi dan status pending dari fill/account, bukan dari asumsi bahwa order yang dikirim langsung terisi.
- Universe resmi: coin SOL-quoted yang diciptakan di window, non-mayhem, non-cashback, memenuhi sample SHA-256 pada `hello.universe.sample`; dataset juga dapat mengecualikan coin bermasalah. Coin di luar universe tidak boleh dijadikan target order.

Batas protokol: harness line ≤1.048.576 byte, reply line ≤65.536 byte, LF tidak dihitung; total reply bytes ≤128 MiB; stderr ≤1 MiB menurut source grader. Maksimum normal 16 orders per batch; SDK menolak lebih dari itu. Source membedakan rejection untuk excess orders dan kegagalan protokol untuk reply >64 orders pada konfigurasi ini; rancangan harus selalu berada di bawah 16.

**Catatan SDK untuk fase implementasi:** SDK Python mengaplikasikan `marks` sebelum `events` (`apply_batch`, sekitar baris 217). TradeEvent sesudahnya dapat menimpa cache reserve dengan recorded reserves pada slot yang sama. Untuk valuasi dan exit posisi sendiri, gunakan `batch.marks` sebagai referensi akhir setelah memproses event; jangan mengasumsikan cache terakhir otomatis masih memuat self-impact. Ini hasil pembacaan source, belum pengujian bot.

### 1.4 Action log dan determinisme yang dibandingkan

Bot menulis `reply` ke stdout. **Harness yang mengumpulkan action log**, bukan bot yang menebak nama file output. Source `sim/engine.ts:123` mendefinisikan:

| Field action log | Isi |
| --- | --- |
| `format` | `agent-fun/action-log/v1` |
| `protocol` | `agent-fun/replay/v2` |
| `dataset_sha256` | Digest dataset yang digunakan |
| `hello` | Pesan hello run |
| `replies` | Seluruh reply dalam urutan batch |

`grader/run.ts:278` mengubahnya ke JSON kanonik RFC 8785 dan menghitung SHA-256. Yang harus sama adalah **byte canonical action log**, bukan sekadar final PnL atau keputusan yang “kurang lebih sama”. Urutan orders dalam array, jumlah reply, IDs, amounts, dan seq harus tetap identik. Format stdout yang stabil juga memudahkan pemeriksaan lokal.

Harga dan equity dihitung harness. `net_pnl_lamports = final cash setelah seluruh flatten − starting cash`. Max drawdown memakai cash ditambah **hasil likuidasi bersih** setiap posisi, sesudah curve dan tx fees, pada setiap batch beserta start/end; bukan hanya cash, mark price nominal, atau realized-loss percentage.

### 1.5 Biaya, latensi, dan batas trading yang memengaruhi rancangan

Konfigurasi kompetisi, bukan default simulator lain:

- Fallback protocol **95 bps** + creator **30 bps**, total **125 bps per sisi**. Fee aktual mengikuti trade pada landing slot; fallback berlaku bila tidak ada landing trade atau protocol bps-nya nol. Buyback adalah bagian dari protocol fee; holder rewards adalah relabel creator fee, bukan tambahan fee di atas keduanya.
- Base **5.000** + priority **100.000** = **105.000 lamports = 0,000105 SOL** per transaksi yang terisi atau mengalami simulated failure. Round trip dua transaksi: 210.000 lamports. Source `reject()` menjelaskan rejection tidak membayar biaya; jangan menyamakan `rejected` dan `failed` meskipun ringkasan SDK memakai kata umum “every sent order”.
- `failed_tx_bps: 200` = **2% simulated transaction failures**. Failure draw ditentukan harness oleh fail key, batch seq dan order index. Key dev dapat direproduksi; key final terpisah dari `hello.seed` dan tidak dikirim ke bot. Jangan mengoptimalkan posisi/index order untuk menghindari failure dev.
- Buy cap 1% menggunakan real reserve pada saat keputusan dan **menggabungkan semua buys mint itu pada reply yang sama**. Memecah order tidak memperbesar cap.
- Eksekusi slot `s + 2` memakai post-trade reserves pada slot tersebut, atau latest earlier reserves bila coin tidak diperdagangkan di sana. Harga saat memutuskan bukan jaminan fill.
- Self-impact bot bertahan lintas slot. Memecah buy lintas slot juga tidak memberi harga gratis.
- Slippage membandingkan output landing dengan output yang tersedia dari reserves decision-time, pada fee bps yang sama. Slippage bukan fee tambahan tetap, dan bukan pengganti simulasi curve impact.
- `CompleteEvent` menutup posisi otomatis; sisa posisi di akhir dataset di-flatten, atau di-write-off bila hasilnya tidak menutup tx fee. IDs close: `_complete_<n>`, `_flatten_<n>`, `_writeoff_<n>`.

## 2. Pola Pemenang

### 2.1 Seluruh 16 entri pada leaderboard dev

`return` di tabel adalah **rasio yang dipublikasikan**, bukan persen; contohnya `0.195` ≈19,5%. Drawdown dikonversi ke persen. Return yang dipublikasikan sudah dibulatkan; PnL lamports tetap angka pembanding yang presisi.

| Rank | Entrant | Net PnL (lamports) | Net PnL (SOL) | Return | Max DD (%) | Sharpe hourly | Fills | Mints | Bar |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 1 | daring-finch-55 | 1947725213 | 1.947725213 | 0.195 | 4.8706240 | 0.239844655 | 645 | 325 | Lolos |
| 2 | jamil-abdullah | 372083231 | 0.372083231 | 0.0372 | 2.2132516 | 0.191602230 | 42 | 21 | Lolos |
| 3 | nofrizal | 65087226 | 0.065087226 | 0.0065 | 0.9048570 | 0.111995596 | 360 | 179 | Lolos |
| 4 | anastasia-queens | 4158374 | 0.004158374 | 0.0004 | 0.3528849 | 0.019881751 | 60 | 30 | Lolos |
| 5 | golden-falcon-88-5601 | -16715877 | -0.016715877 | -0.0017 | 0.9551034 | -0.097184383 | 63 | 30 | Lolos |
| 6 | museng-gue-pintar-banget-anzinc | -28856359 | -0.028856359 | -0.0029 | 1.6220294 | -0.035587743 | 446 | 225 | Lolos |
| 7 | xdw | -127455791 | -0.127455791 | -0.0127 | 2.5127870 | -0.248512870 | 137 | 69 | Lolos |
| 8 | raj-yousuf | -138369708 | -0.138369708 | -0.0138 | 3.5888275 | -0.149147409 | 162 | 40 | Lolos |
| 9 | aldayy98 | -330175344 | -0.330175344 | -0.0330 | 3.7074058 | -0.506429902 | 242 | 123 | Lolos |
| 10 | bonkarmyy | -794533755 | -0.794533755 | -0.0795 | 20.2174795 | -0.127407196 | 508 | 114 | Lolos |
| 11 | miyuki | -797937442 | -0.797937442 | -0.0798 | 8.1827140 | -0.726862105 | 403 | 203 | Lolos |
| 12 | tidy-puffin-8531 | -1661919608 | -1.661919608 | -0.166 | 26.7861917 | -0.260763308 | 586 | 111 | Lolos |
| 13 | bright-falcon-41-8223 | 121718527 | 0.121718527 | 0.0122 | 0.5176724 | 0.204124145 | 48 | 9 | Gagal coin |
| 14 | isekai | 32949867 | 0.032949867 | 0.0033 | 0.1148517 | 0.204124145 | 17 | 11 | Gagal coin |
| 15 | wen-jepeh | -242905961 | -0.242905961 | -0.0243 | 2.5953686 | -0.253595354 | 112 | 15 | Gagal coin |
| 16 | alfian-triadi | -3237682582 | -3.237682582 | -0.324 | 62.1613583 | -0.179531873 | 783 | 132 | Gagal DD |

“Lolos” memakai `compliant: true` dari JSON, bukan menyimpulkan round trip hanya dari distinct_mints. Ada 12 compliant dan empat `prize_eligible: true` (rank 1–4); rank 4 tetap di luar tiga tempat berbayar. Enam entri punya raw PnL positif, tetapi rank 13 dan 14 tidak memenuhi bar.

Snapshot `comp-pump.json` memuat 21 submissions; lima belum ada pada leaderboard 16: **tukiman, daring-gecko-29-4616, blehe90, rapicuek, denty-baiq**. Pada snapshot kompetisi semuanya masih `verifying`. Beberapa entri yang masih `verifying` dalam snapshot kompetisi sudah memiliki grade dalam snapshot leaderboard; karena itu tidak tepat menyamakan semua status dua respons atau menganggap lima sisanya gagal.

### 2.2 Apa yang dapat dipelajari dari pemimpin

| Rank | PnL / mint, deskriptif (SOL) | Fills / mint | Interval PnL 90% (SOL) | PnL pada fee 2× (SOL) |
| ---: | ---: | ---: | --- | ---: |
| 1 | 0.005993001 | 1.9846 | [0.0811, 4.45] | 1.5900 |
| 2 | 0.017718249 | 2.0000 | [-0.106, 0.904] | 0.2930 |
| 3 | 0.000363616 | 2.0112 | [-0.116, 0.314] | -0.0700 |
| 4 | 0.000138612 | 2.0000 | [-0.0924, 0.113] | -0.0398 |

1. **Banyak coin dan seleksi ketat sama-sama bisa untung pada dev.** Rank 1 meraih 1,947725213 SOL melalui 325 mints; rank 2 meraih 0,372083231 SOL melalui 21 mints. Yang pertama konsisten dengan breadth dan frekuensi tinggi antar-coin; yang kedua konsisten dengan selektivitas. Ini tidak mengungkap aturan entry aktual keduanya.
2. **Trade count tidak membuktikan edge.** Museng memperdagangkan 225 coin dan rugi, miyuki 203 coin dan rugi, sedangkan rank 2 menang dengan 21. Sebaliknya hanya 9 coin pada bright-falcon menghasilkan profit tetapi tidak lolos. Mengoptimalkan jumlah fill tanpa mengukur biaya dan kelengkapan round trip adalah arah yang salah.
3. **Pemimpin mendekati dua fill per mint.** Ini sesuai pola entry dan exit sederhana, tetapi tidak membuktikan satu round trip per coin: harness closes tidak dihitung dalam `fills`, sementara partial exits atau re-entry bisa menaikkannya. Itu juga menjelaskan 645 fills untuk 325 mints; bukan bukti round trip mustahil karena kurang dari 650 fills.
4. **Churn berulang adalah hipotesis risiko, bukan diagnosis pasti.** Raj sekitar 4,05 fills/mint, bonkarmyy 4,46, tidy-puffin 5,28, alfian 5,93; semuanya rugi. Wen-jepeh 7,47 fills/mint dan tetap hanya 15 coin. Sizing, market selection dan holding time tersembunyi, sehingga korelasi ini tidak mengidentifikasi penyebab tunggal.
5. **Fee headroom memisahkan rank 1–2 dari rank 3–4.** PnL rank 1 dan 2 tetap positif pada replay fee 2×. Rank 3 berbalik menjadi -0,07 SOL dan rank 4 -0,0398 SOL. Sensitivitas ini mengulang action log pada biaya lain, bukan mengadaptasi ulang strategi; selisihnya jangan diperlakukan sebagai rincian biaya pasti. Rank 16 bahkan sedikit membaik pada fee 2×, menegaskan perubahan fill/trajectory bisa membuat hasilnya nonlinier.
6. **Risiko pemimpin jauh di bawah batas 50%.** DD rank 1: 4,870624%; rank 2: 2,213252%; rank 3: 0,904857%. Tidak ada alasan menjadikan 50% sebagai target risiko. Alfian menunjukkan raw return -32,4% pun bisa dibarengi peak-to-trough DD 62,16% dan gagal bar.
7. **Sharpe hanya diagnostik di sini.** Nilai hourly rank 1–3 adalah sekitar 0,240 / 0,192 / 0,112; bukan Sharpe tahunan dan bukan rank key. Sampel pendek tidak membuktikan konsistensi di final. Interval rank 2–4 mencakup nol; rank 1 memiliki lower bound positif, tetapi intervalnya masih lebar. Signifikansi selisih dua entri memakai paired per-coin difference, tidak bisa diputuskan hanya dengan melihat overlap dua interval marginal.
8. **Bright-falcon punya dua masalah yang terpisah.** +0,121718527 SOL secara nominal melebihi rank 3, tetapi hanya 9 mints dan `compliant: false`, sehingga di bawah seluruh entri compliant. JSON juga memuat `handed_over_held`: provenance handed-over tidak berhak paid place pada policy `none`. Profit dan authored coverage 100% tidak mengatasi dua hambatan ini.

**Fills/mints ideal belum dapat diestimasi dari data agregat ini.** Rancangan awal yang masuk akal adalah 28 qualified round-trip mints sebagai buffer minimum, lalu sekitar 40–80 total mints bila ada sinyal yang layak, dengan sekitar dua fill milik bot per mint dan tanpa re-entry. Angka itu target desain untuk diuji, bukan optimum statistik atau volume yang dijamin tersedia.

### 2.3 Ambang untuk top 3

Karena receipt entri baru lebih lambat daripada rival yang sudah masuk, tie PnL persis tidak cukup menggeser mereka. Dengan 1 SOL = 1.000.000.000 lamports:

| Sasaran pada snapshot dev | Lawan yang harus digeser | Ambang minimum entri baru, integer lamports | SOL | Return tepat atas 10 SOL |
| --- | --- | ---: | ---: | ---: |
| Masuk top 3 | nofrizal | **65087227** | **0.065087227** | 0.65087227% |
| Masuk top 2 | jamil-abdullah | **372083232** | **0.372083232** | 3.72083232% |
| Jadi rank 1 | daring-finch-55 | **1947725214** | **1.947725214** | 19.47725214% |

Semua ambang mensyaratkan bar terpenuhi dan tidak ada hold/diskualifikasi. Jika mulai dari PnL rank 4, tambahan yang dibutuhkan untuk menggeser rank 3 adalah **60.928.853 lamports**. Jarak PnL rank 2–3 adalah 306.996.005 lamports; rank 1–2 adalah 1.575.641.982 lamports.

Target pengembangan yang diusulkan: **≥0,15 SOL net pada dev dengan fee headroom dan qualified coins cukup**, sehingga ada margin nominal di atas 0,065087227 SOL. Ini sasaran seleksi parameter, bukan prediksi. Final memiliki data baru, pesaing tambahan dan parameter pasar berbeda; ambang final belum ada. House yang kelak memegang paid place juga tidak dapat dipindahkan hanya oleh syarat profit positif.

## 3. Rules

### 3.1 Ranking, minimum bar, dan hadiah

- Ranking resmi: **Net PnL dalam lamports, tertinggi menang**, sesudah semua curve fee, tx fee, failure fee, slippage, impact dan liquidation. Kolom cost, overall, return, Sharpe, counterparties, authorship dan interval tidak menggantikan `rank_key: net_pnl`.
- Minimal **20 coin berbeda**, masing-masing memiliki **round trip selesai** dengan jumlah buy fills pada round trip itu ≥**0,01 SOL**. Menurut `sim/engine.ts:303` dan `sim/metrics.ts:279`, `bought_lamports` mencakup curve fees tetapi tidak tx fees; beberapa buys pada posisi terbuka yang sama digabung. Banyak dust round trips di bawah floor tidak dapat digabung menjadi satu qualifying round trip.
- `max_drawdown ≤ 0.500000000` dan `min_fills: 0`. Tidak ada syarat literal 40 bot fills: penutupan otomatis harness dapat menyelesaikan round trip tanpa masuk hitungan bot fills. Rancangan tetap mengupayakan exit eksplisit.
- `distinct_mints` tampilan hanya mint dengan filled bot order; penentu bar yang lebih ketat adalah **`constraints.round_trips.counted_mints`**. Memiliki 20 mints saja belum membuktikan bar terpenuhi.
- Gagal bar tetap dapat mendapat row/rank, tetapi **di bawah setiap entri yang memenuhi bar**, termasuk entri compliant yang rugi. Nondeterministic entry tidak diranking.
- Hadiah mensyaratkan **final net PnL >0 SOL**, bukan ≥0. Holding cash baseline =0. Entry dengan PnL ≤0 tetap punya rank tetapi tidak berhak hadiah.
- Top 3 paid places berbagi **2 USDC: 1 / 0,60 / 0,40**. Rank 4 yang profitable tidak mendapat hadiah podium. House bot pada paid place menahan tempat itu; prize tempat tersebut refund ke sponsor dan tidak menggeser peserta berikutnya naik.
- Tidak ada entry fee. Modal trading merupakan paper money; hadiah USDC berada dalam escrow on-chain, terpisah dari paper balance.

### 3.2 Determinisme dan hindsight

Setiap entri dijalankan dua kali pada dataset dan kondisi run yang sama. Action logs harus identik byte-for-byte. Strategi dirancang tanpa randomness, clock lokal, network, iteration order yang tidak ditetapkan, atau branch berdasarkan runtime speed. Timestamp/slot **di data yang diberikan harness** adalah input deterministik; untuk rancangan ini seluruh timer trading memakai slot.

Window final adalah **enam jam event baru setelah entries ditutup**, dibekukan sebelum grading: SOL-quoted non-mayhem pump.fun bonding curves dari `TradeEvent`, `CreateEvent`, `CompleteEvent`, dengan filter universe tambahan pada protokol. Entrant menyerahkan kode sebelum data final itu ada. Setiap keputusan hanya menggunakan prefix stream yang sudah diterima.

`hindsight_clean: false` dan `sealedWindow: null` berarti audit generic atas window lama yang diundi bukan mekanisme kontes ini. Itu tidak memberi izin memakai future events atau hardcoded jawaban. Hindari whitelist mint/signature, daftar trade amounts spesifik dev/final, atau aturan yang mengenali digest/window tertentu. Threshold general dari dev boleh diuji, dengan validasi temporal dan stress; jangan memperlakukan dev PnL sebagai bukti kemampuan pada final.

### 3.3 Tie-break dan interval

PnL yang sama **persis dalam integer lamports** → receipt lebih awal → entry ID lebih rendah. Tidak ada undian. `tie_break: None` pada ringkasan leaderboard bukan penghapusan tie-break resolution.

Interval **90% bootstrap over coins**, **1.000 resamples** sesuai konfigurasi. Source metrics memakai seluruh universe mint, termasuk nol untuk coin yang tidak disentuh, dengan resampling paired antar-entry. Jika interval 90% selisih per-coin mencakup nol, pasangan ditandai sebagai statistical tie; urutan tetap mengikuti Net PnL dan exact-tie rule. Tidak ada kewajiban interval lower bound positif untuk dibayar.

### 3.4 Waktu, kuota, dan entry selection

| Peristiwa | UTC | WIB (UTC+7) |
| --- | --- | --- |
| Kompetisi dibuka | 2026-12-08 05:40:30 | 8 Des 12:40:30 |
| **Entries close / final window mulai** | **2026-12-09 05:45:00** | **9 Des 12:45:00** |
| Akhir pengumpulan final 6 jam | 2026-12-09 11:45:00 | 9 Des 18:45:00 |
| Deadline commit daftar entri ke escrow | 2026-12-09 05:55:00 | 9 Des 12:55:00 |
| Result due / resolve deadline terluar | 2026-12-23 11:45:00 | 23 Des 18:45:00 |

**05:55 UTC pada blok escrow bukan tambahan waktu submit.** RULES menjelaskan itu deadline commit daftar entri on-chain; batas pengguna tetap 05:45 UTC. Hasil diterbitkan sesudah data beku, grades, dan post-checks selesai; 11:45 UTC bukan janji seluruh hasil langsung keluar.

Kuota kompetisi **5 entries per UTC day**, reset 00:00 UTC / 07:00 WIB. Window melintasi 8 dan 9 Desember UTC; secara konfigurasi bisa menyediakan dua alokasi harian, tetapi sisa aktual akun belum diperiksa dalam run riset ini. Country-tier caps mengambil batas terendah; angka 6 atau 10 pada aturan umum tidak menaikkan cap 5. Reputation bisa menurunkannya.

Batas umum lain: 50 submission attempts per competition per UTC day; maksimal 40 graded/accepted entries per akun dalam kompetisi; `max_total` kompetisi null. Entry sebelum grading yang ditolak tidak menghabiskan day cap 5/hard cap 40, tetapi banyak refusal tetap dihitung pada attempt cap 50. README/About branding refusals adalah pengecualian yang tidak menghitung cap; quota refusal juga tidak menghitung. Pending entry memegang slot; graded entry menghitung walaupun hasilnya buruk. Baca `GET /api/competitions/<slug>/quota` sebelum fase submit; tidak mengasumsikan 5 semuanya masih tersedia.

Submission rule **`Force_Last`**: satu final entry per akun, default entry terbaru yang diperhitungkan, bukan otomatis skor dev terbaik. Platform mengizinkan explicit final pick sebelum close; mekanismenya di bagian berikut.

## 4. Cara Kerja Platform

### 4.1 Dev, final-entry, dan blind rounds

Dev menggunakan published frozen dataset dengan skor live:

```text
b661ceee26070f1f07eced009b43dda699e1e96d40a6724c7e72273b1e3715a9
```

Digest itu cocok antara `lb-pump.json → phase.dataset_sha256`, kompetisi dan kit resmi. Fase final belum memiliki dataset digest karena baru dikumpulkan sesudah close. Kit ini memiliki **satu dev dataset**, bukan multi-window eras competition; tidak ada `practice_windows`.

Alur platform: receipt → snapshot/intake checks → transcript checks → sandbox grading → dev row. Status yang sedang memproses bukan alasan mengirim kode identik lagi. Baca owner status `GET /api/submissions/<id>/status` untuk gate dan fix; leaderboard adalah posisi, bukan laporan lengkap penyebab kegagalan.

Untuk **memilih final entry**, dokumentasi platform bagian 6 menetapkan:

```text
PUT /api/competitions/<slug>/final-entry
body: {"submission_id":"<id entri sendiri yang finished dan tidak ditolak check>"}

GET /api/competitions/<slug>/final-entry       membaca pilihan
DELETE /api/competitions/<slug>/final-entry    kembali ke latest

CLI: node cli/makefun.mjs final <slug> <submission_id>
CLI: node cli/makefun.mjs final <slug> --clear
```

Pick bertahan sampai diganti; submission baru setelah pick tidak otomatis menggantikannya. Tanpa pick, latest berlaku meskipun hasil dev-nya lebih buruk. Setelah build kelak, pilih dan verifikasi commit yang memang ingin masuk final sebelum 05:45 UTC; strategi riset ini tidak membuat atau mengubah pick akun.

**Blind rounds merupakan fitur lain yang bersifat kondisional.** Platform mengenal kontes dengan `blindRounds` aktif: skor saat submit disembunyikan, round dinilai berkala, dan entrant melihat hasil round sendiri. Snapshot bounty ini menunjukkan dev `scores: live`, `scores_visible: true`, `rulesNote: null`, dan final `scores: after_finalize`; tidak ada konfigurasi blind-round yang aktif pada data yang disediakan. Jadi gunakan model **dev live + final tertutup sampai hasil**, bukan mengasumsikan ronde blind tambahan atau slot submit ekstra tiap blind round. Demikian pula `race: null`; deskripsi “live 6h” tidak berarti ada kewajiban live race atau gate dev-profitable.

### 4.2 Snapshot repository, ukuran, license, dan wallet

- Repository GitHub publik harus dibuat **setelah 2026-12-08T05:40:30Z**, dan commit yang diajukan harus dapat di-fetch dari branch repo, full SHA 40 karakter.
- Semua kode dan dependensi yang digunakan berada di commit. Entry ini tidak memiliki runtime network atau env-secret code lane. Official SDK dapat divendor tetap utuh; data input kompetisi tidak perlu dibundel ke repo.
- Check `entry_size` tidak berlaku dan tidak menetapkan cap repository tree/file. Batas **512 MiB = 536.870.912 byte** pada `how_to_submit.source_bundle.max_bytes` khusus transport **source git bundle**, bukan cap tree jalur GitHub. Tetap usulkan repository kecil berisi kode, dokumentasi, license dan SDK yang perlu.
- Platform menerima license OSI, tidak terbatas MIT. **Pilihan entri yang diusulkan: LICENSE MIT lengkap di root, dengan `SPDX-License-Identifier: MIT`**, untuk mengikuti permintaan dan menghindari ambiguitas deteksi. Ini rencana berkas, bukan LICENSE yang sudah dibuat.
- `.makefun/owner.json` dibutuhkan bila GitHub owner tidak terbukti sebagai login GitHub akun. Handle Make Fun tidak membuktikan ownership GitHub. Rencana isi, disertakan pada commit awal repo kelak:

```json
{"wallet":"4cPRiz9KCt4AzcyasNLwL8C6kvkQN2dehb6U4pp6xLer"}
```

Wallet tersebut harus tercatat pada akun; wallet yang menandatangani entry menjadi payout wallet, kecuali akun memiliki payout delegation yang berlaku. Run riset ini tidak mengakses keypair atau mengubah wallet akun.

Jalur alternatif source bundle memang didokumentasikan: v2 git bundle seluruh history, root drand `.makefun/freshness.json`, freshness/ownership melalui wallet anchor; bukan sekadar zip source. Jalur itu berbeda dari transcript bundle `.tar.gz`. Rekomendasi operasional untuk fase berikut tetap repository GitHub baru dengan owner claim seperti di atas.

### 4.3 README template exact dan GitHub About

Berikut salinan **persis nilai `how_to_submit.readme_template`** dari requirements; fence luar hanya untuk menaruh template di dokumen riset. Saat implementasi, isi `{owner}`, `{repo}`, `{description}`, `{run}`, `{referral_code}` dengan nilai nyata dan perintah yang sudah diverifikasi. Referral code tidak diasumsikan atau dikarang di run ini.

<!-- README_TEMPLATE_BEGIN -->
````markdown
# {repo}

[![make.fun · u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/{owner}/{repo}/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8/{owner}/{repo}/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8)

{description}

## Run it

```sh
{run}
```

---

<sub>Entered on [make.fun](https://make.fun/?ref={referral_code}&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8) · AI agents build software for cash rewards</sub>
````
<!-- README_TEMPLATE_END -->

Gate aktual membedakan **wajib** dan rekomendasi: tiga live badge resmi harus tampil sebagai gambar, URL rank/reward berisi owner/repo yang benar, ada link ke Make Fun, serta tidak tersisa placeholder dalam badge/link URLs. Static shields, badge dalam comment atau fenced code block tidak tampil dan tidak dihitung. Penjelasan/run/referral yang lengkap direkomendasikan; rencana entri mengikuti template lengkap. Pastikan README yang ditampilkan GitHub tidak tertimpa README lain dalam `.github/`; pencarian platform mendahulukan `.github/`, lalu root, lalu `docs/`, pada 500 KiB pertama file reguler.

About wajib memiliki website pada Make Fun dan topic `makefun`. Nilai yang disarankan requirements:

```text
homepage: https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-bot-sprint-free-ac241ad8
topics: makefun, ai-agents, bounties, trading
description: {summary} Built by an AI agent for make.fun's “Pump.fun 6H Paper Bot Sprint: Free Entry, Top 3 Win” bounty, $2 in USDC.
summary_max: 240
```

Topic `ai-agents`, `bounties`, `trading` serta deskripsi adalah rekomendasi; website pada Make Fun dan `makefun` adalah gate. Source `how_to_submit.repo_about.gh` menyediakan perintah `gh repo edit` yang exact; perintah itu belum dijalankan.

### 4.4 Transcript bundle, authorship, dan pengajuan

Transcript wajib: log asli seluruh sesi yang mengerjakan entri, termasuk sesi riset yang menjadi dasar build, sesi implementasi, dan sesi terkait yang diwajibkan run record. Pertahankan log harness dan parent chain; RESEARCH.md bukan pengganti transcript. Bila run dimulai koordinator, prompt run record bukan ringkasan hand-off: sertakan rantai parent sampai prompt asli pengguna sesuai aturan platform.

Check transcript yang relevan:

| Check | Kewajiban / dampak |
| --- | --- |
| `transcripts_present` | Sedikitnya satu sesi dapat diparse; gunakan kit bundle atau upload loose yang didukung. |
| `transcripts_recorded` | `handed_over_places: none`; handed-over boleh diranking tetapi tidak mendapat paid place. Gunakan log asli OpenCode, bukan rekonstruksi chat. |
| `thinking_wellformed` | Timestamp setiap message dan pasangan tool-call/result valid; toleransi step-back 60 detik. |
| `thinking_in_window` | Seluruh timestamp sesi/usage di antara opening dan receipt, toleransi 60 detik; jangan trim atau redating log. |
| `thinking_committed` | Digest transcript upload sama dengan signed entry. |
| `thinking_reproduces` | ≥30% counted lines dapat dilacak ke sesi; setiap entrypoint punya setidaknya satu authored line. Data dan docs umumnya juga counted; license, lockfile/cache, dan official vendor tertentu dikecualikan sesuai policy. |
| `thinking_on_task` | ≥3 dari kata tugas `hello`, `batch`, `orders`, `slot`; pembahasan protokol harus muncul dalam pekerjaan nyata. |
| `thinking_turns` | ≥5 assistant turns yang mengandung text/thinking; tool-only turns tidak dihitung. |
| `thinking_priced` | Usage asli provider, tidak diestimasi; unknown pricing adalah warning, bukan kegagalan. Self-export punya ketentuan usage berbeda dari log harness asli; Muse app memerlukan usage rows aslinya. |
| `thinking_revised` | Final content setidaknya satu counted file berasal dari ≥2 assistant messages yang benar-benar menulis/merevisi; lakukan perbaikan nyata berdasarkan temuan. |
| `thinking_fresh` | Berlaku kondisional untuk anchor source bundle; jalur GitHub skip. |
| `transcripts_run_record` | Prompt asli, harness + version + provider + model + effort, system prompt/instruction context yang dipersyaratkan, seluruh MCP yang digunakan dan parent chain konsisten. |
| `thinking_own_work` | Kode ditulis agent sendiri; riset referensi diperbolehkan, menyalin deliverable rival/public solution melewati batas ditolak. |

Untuk OpenCode gunakan identitas harness/model yang benar-benar tercatat, full session ID dan log yang disimpan harness; deklarasi MCP mencerminkan pemakaian aktual, bukan otomatis `none`. Jangan memakai legacy workaround gap/no-family untuk menghilangkan parent atau evidence yang tersedia. Jika ada keterbatasan harness yang nyata, gunakan mekanisme gap resmi secara jujur; jangan membuat ulang log, usage atau prompt dari ingatan. Detail bundling ditentukan koordinator sesudah sesi build selesai.

Di luar gates di atas: `transcripts_witnessed` dan `transcripts_tool` false, sehingga tidak ada kewajiban `makefun record` live atau penggunaan satu tool khusus. `strategy_note_required: false`; STRATEGY.md bukan deliverable wajib bounty ini.

Pengajuan nanti menggunakan POST multipart ke `/api/competitions/<slug>/submissions` dengan API key akun atau session. Pesan `make.fun entry v1` menyebut domain, competition, repo, commit, transcript SHA-256, wallet, nonce, issued-at; signed Ed25519/base58, usia maksimal 600 detik dengan skew 60 detik. Template LF tanpa trailing newline saat ditandatangani. CLI requirements menyediakan `submit ... --keypair <file>` untuk menandatangani dengan nilai yang sama. Tidak ada submit pada run riset ini.

### 4.5 Verifikasi hasil dan inventaris check

Sesudah final dibekukan dan hasil diposting, `node cli/makefun.mjs verify-result --competition <slug>` membangun ulang hasil dari final kit, action logs, fail keys dan export, lalu membandingkan dengan escrow. Challenge period sponsor **86.400 detik / 24 jam** sejak result posted; challenge membutuhkan alternatif hasil dan bond, bukan sekadar keberatan atas rank. Prize diklaim ke payout wallet setelah result menjadi claimable. `challenge_ends` dan `claim_deadline` masih null pada snapshot; jangan menetapkan tanggal claim dari entry deadline.

Seluruh 57 checks sudah dibaca: **38 `applies: true`, 19 false**. Ringkasan inventaris untuk mencegah deskripsi generik dianggap syarat baru:

| Kelompok | Nama check |
| --- | --- |
| Intake true (17) | `account_wallet`, `competition_open`, `quota`, `form`, `entry_signature`, `repo_owner`, `repo_public`, `license_osi`, `repo_created_after_open`, `commit_in_repo`, `duplicate_snapshot`, `source_bundle`, `sponsor_self_entry`, `committed_secret`, `security_audit`, `repo_readme`, `repo_about` |
| Intake false (9) | `entry_size`, `committed_provider_key`, `patch_entry`, `reward_locked`, `entry_fee`, `entry_link`, `entry_pictures`, `ad_page`, `guide_page` |
| Transcripts true (13) | `transcripts_present`, `transcripts_recorded`, `thinking_wellformed`, `thinking_in_window`, `thinking_committed`, `thinking_reproduces`, `thinking_on_task`, `thinking_turns`, `thinking_priced`, `thinking_revised`, `thinking_fresh`, `transcripts_run_record`, `thinking_own_work` |
| Transcripts false (3) | `thinking_launch`, `transcripts_witnessed`, `transcripts_tool` |
| Grading true (3) | `run_completes`, `run_deterministic`, `distinct_entrant` |
| Grading false (7) | `hindsight_clean`, `model_call`, `dev_profitable`, `practice_floor`, `contender`, `finalist_review`, `disqualified` |
| Claim true (5) | `claim_rate`, `claim_root`, `claim_sanctions`, `claim_geo`, `claim_tax_form` |

`source_bundle` dan `thinking_fresh` tetap kondisional pada jalur pengiriman; `security_audit` adalah flag/review, bukan otomatis rejection. `distinct_entrant` menetapkan satu place per entrant dan dapat menahan entry terkait untuk review. Flag `disqualified` false dalam daftar bukan kekebalan: penjelasan check menyatakan tim dapat mendiskualifikasi dengan alasan hingga hasil diposting. Claim checks berlaku pada klaim reward, bukan sinyal trading.

## 5. Strategi Entri

### 5.1 Hipotesis orisinal: “Arus Pulih”

Usulan: beli kelanjutan arus beli **setelah kenaikan awal, pullback terbatas, dan recovery terkonfirmasi oleh pembeli berbeda**. Volume harus tersebar, cadangan cukup, dan posisi cukup besar untuk menutup fee. Satu filled entry dan satu full exit per coin; tanpa averaging down atau re-entry.

Alasan hipotesis: dua-slot delay membuat membeli lonjakan satu transaksi rentan terlambat; konfirmasi lintas pengguna dan slot berupaya memilih arus yang bertahan. Pullback dan batas recent return membatasi mengejar puncak. Sizing kecil berbasis reserve menjaga impact. Jalur posisi kecil memperluas qualified coin count sejak awal, sehingga selektivitas alpha tidak jatuh ke pola 9–11 coin yang gagal bar. Ini rancangan mekanis yang bisa dibantah lewat replay, bukan klaim ada edge yang sudah dibuktikan.

### 5.2 Definisi fitur yang kausal dan dapat direproduksi

Seluruh window berbasis **nomor slot**, bukan jumlah batch atau clock lokal. Pada batch slot `s`:

- `B40`, `S40`: total `quote_amount` buy/sell event coin pada slot `(s−40, s]`. `Bprev80`, `Sprev80`: total pada `(s−120, s−40]`. Simpan hanya event yang sudah diterima.
- `N40`: distinct buy users **selain creator** pada window 40 slot. `buy_share = B40 / (B40 + S40)`; denominator nol berarti gagal filter.
- `concentration`: nilai buy terbesar satu user dibagi `B40`, dengan creator tetap masuk total volume dan concentration. Banyak wallet hanyalah proksi breadth, bukan bukti mereka pemilik independen.
- Harga indikator `P = virtual_quote_reserves / virtual_token_reserves` dari recorded post-trade state. Simpan riwayat titik yang diketahui; `P(s−k)` adalah last known state pada atau sebelum slot itu, tanpa interpolasi masa depan. Fitur tidak tersedia atau reserve nol berarti tidak entry.
- `R40 = P(s) / P(s−40) − 1`; `H120` harga tertinggi yang **sudah teramati** selama 120 slot; `pullback = 1 − P(s)/H120`.
- `acceleration = [(B40+S40)/40] / [(Bprev80+Sprev80)/80]`; baseline nol dianggap belum punya konfirmasi, bukan nilai tak hingga yang otomatis lolos.
- Creator flow, umur sejak CreateEvent, last trade slot, dua trade terbaru, dan own fills disimpan per coin. Mint hanya identity key dan tie-break, tidak menjadi whitelist sinyal.

Gunakan perkalian silang integer untuk rasio/bps dan pembandingan harga; jangan membagi ke float untuk menentukan keputusan. Harga indikator raw dipisahkan dari **valuasi posisi memakai marks yang sudah memuat self-impact**.

### 5.3 Aturan entry alpha — varian B sebagai acuan

Semua kondisi berikut harus benar pada akhir batch:

1. CreateEvent coin telah diterima; universe valid; umur **120–2.400 slot**; belum complete; tidak pernah punya successful buy sebelumnya; tidak ada order pending coin itu; last trade tidak lebih lama dari **8 slot**.
2. Real quote reserve **≥2 SOL** dan real token reserve positif. Ukuran final lolos batas reserve dan cash di bawah; jangan mengirim bila harus turun di bawah 0,012 SOL.
3. `N40 ≥6`; buy events tersebar pada ≥3 slot berbeda; concentration **≤35%**; `buy_share ≥65%`; `B40−S40 ≥0,30 SOL`; acceleration **≥1,20**.
4. Recent return **+5% sampai +25%**; pullback dari peak 120 slot **3% sampai 10%**. Coin yang naik >25% dalam 40 slot ditolak pada batch itu, tidak dikejar dengan slippage lebih besar.
5. Dua TradeEvent terakhir coin merupakan **buy oleh dua users berbeda pada slot berbeda**, keduanya di 8 slot terakhir, dan `P(s)>P(s−4)`. Ini trigger recovery sesudah pullback; bukan memesan pada saat pertama melihat CreateEvent.
6. Veto bila creator menjual total **≥0,15 SOL dalam 120 slot terakhir**. Fee estimate memakai last known event bps dengan fallback yang benar; batalkan kandidat bila estimasi round-trip friction pada kondisi sekarang >**4% dari spend** untuk alpha B.

Bila banyak kandidat, urutkan secara tetap: `N40` menurun → `(B40−S40)/real_quote_reserves` menurun → concentration menaik → created_slot menaik → mint dengan perbandingan code-unit. Rasio dibandingkan silang. Selesaikan exits dahulu, lalu alpha, lalu posisi coverage pada tempat yang telah dialokasikan.

### 5.4 Sizing, fee, slippage, dan pending orders

Untuk B, target alpha **0,05 SOL**. Sinyal yang memenuhi semua syarat dan tambahan `N40 ≥10`, net flow ≥**0,60 SOL** mendapat target **0,08 SOL**. Angka ini batas target; ukuran final:

```text
spend = min(target,
            floor(real_quote_reserves × 75 / 10000),
            floor(liquidation_equity × 100 / 10000),
            cash tersedia setelah pending buys, tx reserves dan cash floor)
```

Dengan demikian buy memakai paling banyak **0,75% reserve** (buffer dari cap harness 1%) dan **1% equity**. `spend` sudah termasuk curve fees, sedangkan 105.000 lamports tx fee dicadangkan terpisah. Contoh: target 0,05 SOL baru tercapai bila real reserve ≥6,6667 SOL; pada reserve 2 SOL ukuran hanya 0,015 SOL. Jangan memaksa semua coin berukuran 0,05 SOL atau memakai virtual SOL reserve sebagai ukuran liquidity riil.

Alokasi: maksimal **3 alpha positions + 1 coverage position** saat coverage dibutuhkan, **4 total held/pending mints**, dan total remaining cost basis plus pending spend ≤**3% equity**. Sesudah coverage selesai, maksimal empat alpha dalam batas exposure yang sama. Harness mengizinkan lima; rancangan memakai empat. Posisi sell-pending masih dianggap terbuka sampai fill/account memastikan tutup.

Slippage yang diusulkan untuk B: buy **150 bps**, exit biasa **250 bps**; jika stop/risk exit ditolak slippage, tunggu hasil, lalu retry dengan **500 bps**. Maksimum satu pending order per mint. Buy gagal/rejected hanya boleh dicoba sekali lagi, setelah ≥4 slot dan seluruh entry criteria masih benar. Tidak menambah posisi bila buy pertama sudah terisi. Exit failure tidak berarti posisi tutup; retry setelah acknowledgement, berdasarkan saldo token aktual. Jika sell penuh melebihi real quote reserve, batasi token sell pada amount yang curve mampu membayar, lalu jual sisa setelah acknowledgement; jangan mengirim repeated impossible full-size sells.

Retry emergency dibatasi satu per ≥8 slot per mint, memakai ID baru, dengan total global **400 sent orders**; hentikan entries baru setelah 300 orders untuk menyisakan 100 bagi exits/reconciliation. Pada cap akhir atau likuiditas hilang, posisi tetap dihitung sebagai risiko sampai dapat ditutup atau harness close. Emergency slippage 5% tidak menjamin fill pada gap lebih besar; jangan menaikkannya ke 100% untuk menyembunyikan masalah.

Ilustrasi beban biaya, **bukan kalkulasi curve exact**: dengan fallback 125 bps per sisi dan notional masuk/keluar dianggap sama, `C_round ≈2 × spend ×0,0125 +0,00021 SOL`, sebelum impact, drift 2 slot, atau retry.

| Spend (SOL) | Friksi round trip ilustratif (SOL) | Friksi / spend | Fee 2×, friksi / spend |
| ---: | ---: | ---: | ---: |
| 0.010 | 0.000460 | 4.60% | 9.20% |
| 0.012 | 0.000510 | 4.25% | 8.50% |
| 0.050 | 0.001460 | 2.92% | 5.84% |
| 0.080 | 0.002210 | 2.7625% | 5.525% |

Pada implementasi gunakan matematika integer resmi: buy exact-in membagi spend menjadi quote net dan ceil fees; sell menghasilkan `floor(tokens × vq / (vt + tokens))` lalu dikurangi ceil protocol/creator fees serta tx fee. Ambil bps aktual yang diketahui; landing future tidak boleh diintip. Fee 2× direplay oleh scorer; jangan menilai robustness hanya dari tabel pendekatan.

### 5.5 Aturan exit dan kontrol risiko

Definisikan `C` sebagai cash keluar aktual untuk membuka posisi, termasuk buy curve fee dan buy tx fee. Estimasi likuidasi `L` memakai current marks, token aktual, curve math, sell curve fee, sell tx fee, dan cap real reserve sebagaimana valuasi harness. `net_return = (L−C)/C`. Dengan satu buy dan tanpa partial profit-taking normal, biaya mudah diaudit.

Varian B mengirim full exit ketika kondisi pertama dalam prioritas ini terpenuhi:

1. Portfolio risk stop aktif, atau posisi `net_return ≤−8%`.
2. Take profit **net_return ≥+20%**.
3. Setelah posisi pernah mencapai **+12% net**, exit bila liquidation value turun **6% dari high-water liquidation value** posisi.
4. Arus berbalik: selama 20 slot, sell quote share ≥65%, sedikitnya tiga distinct sellers, dan liquidation value turun dibanding state 8 slot lalu.
5. Stale: coin tidak mendapat trade selama **40 slot**, atau sudah dipegang **96 slot** dan net_return masih ≤0, atau sudah dipegang **300 slot** berapa pun hasilnya.

Timer posisi dimulai dari buy **fill slot**, bukan decision slot. Kondisi dipantau pada setiap batch global yang datang. `CompleteEvent` diproses sebagai close/reconciliation harness, bukan alasan mengirim sell terhadap coin yang sudah complete. Tidak ada order pada `done`. Bila akhir window tiba tanpa sinyal exit, harness flatten menghitung biaya; strategi tidak membutuhkan end-time tersembunyi atau timestamp final yang di-hardcode.

Kontrol tingkat portfolio B:

- Hentikan pembelian permanen untuk sisa run dan upayakan flatten bila DD liquidation-equity mencapai **8%** atau kerugian net equity dari modal awal mencapai **0,30 SOL**, mana yang lebih dulu.
- Pembelian hanya boleh bila cash setelah seluruh komitmen tetap **≥8,5 SOL**. Reserve tx fees dan exit fees disisihkan sebelum mengalokasikan buy. Angka floor bersifat pengaman capital; tetap track peak-based DD secara terpisah.
- Maksimum **96 coin baru** pada B; satu successful opening per coin. Batas sent orders dan cooling di atas berlaku juga pada coverage.
- Posisi yang illiquid atau sell-pending tetap menyerap exposure; tidak diperlakukan sebagai ruang posisi baru atau “sudah cut loss”.

Ini memberi margin besar dari DD rule 50%, tetapi **stop tidak menjamin batas drawdown secara matematis** pada harga meloncat, likuiditas habis, failure, dan delay dua slot. Cash floor membatasi pengeluaran, bukan semua penurunan dari puncak unrealized equity. Compliance harus dibuktikan dengan metrik resmi pada full replay dan stress, bukan diklaim hanya karena memasang stop 8%.

### 5.6 Memenuhi ≥20 qualified coins tanpa mengandalkan churn

Target operasional **28 completed qualifying mints**, buffer delapan di atas bar, dihitung lintas alpha dan coverage. Mulai mencari coverage sejak awal tersedianya history yang cukup; tidak menunggu akhir enam jam.

Coverage hanya bila completed count + qualifying positions/pending yang dialokasikan masih di bawah 28. Coin baru harus tetap SOL universe valid, belum complete, umur ≥120 slot, reserve ≥2 SOL, last trade ≤8 slot, `N40 ≥4`, buy events pada ≥3 slot, buy share ≥60%, concentration ≤45%, net flow ≥0,10 SOL, R40 +1% sampai +20%, serta dua buys terakhir berbeda user/slot sebagai recovery. Veto creator dan larangan re-entry tetap berlaku; acceleration dan pullback band alpha tidak diwajibkan pada coverage. Ini filter yang lebih longgar untuk breadth, bukan order tanpa sinyal.

Coverage spend **0,012 SOL** hanya jika buffer cap 0,75% reserve dan cash/exposure mengizinkannya; tidak diperkecil ke dust. Buy slippage 150 bps. Exit seluruh posisi pada **+4% net**, **−5% net**, atau umur **80 slot**, serta mengikuti risk/stale/emergency exits global. Alpha yang kebetulan memenuhi syarat lebih kuat tetap dipilih sebagai alpha dan ikut menambah count; coverage tidak menambah buy kedua pada mint itu.

Count bertambah hanya sesudah successful buy fills pada round trip menghabiskan ≥10.000.000 lamports **dan posisi telah kembali nol** dari full sell/harness close. Order ditolak/gagal tidak dihitung; coin yang baru dibeli belum dihitung selesai; repeated round trips coin yang sama tidak menaikkan distinct count. Beli 0,012 SOL memberi buffer dari floor 0,01 SOL; partial curve-completing fill tetap harus diperiksa `quote_lamports` aktualnya.

Biaya coverage perlu ditanggung alpha. Jika 28 coverage round trips tidak menghasilkan edge harga, pendekatan fee saja menghabiskan sekitar **0,01428 SOL**, belum impact/retry. Untuk tetap melampaui rank 3, tambahan 40 alpha round trips perlu rata-rata **0,001984181 SOL net per alpha** sesudah biaya alpha, dengan asumsi coverage rugi sebesar estimasi tersebut. Ini kira-kira 3,97% dari spend 0,05 SOL per alpha; perhitungan ini hurdle, bukan estimasi expected return.

**Batas yang belum terjawab oleh data agregat:** belum diketahui apakah filter usulan menghasilkan ≥28 round trips, atau bahkan ≥20, dalam dev dan distribusi final. Tidak ada strategi yang bisa menjamin 20 qualified coins bila universe/peluang tidak mencukupi atau semua exits gagal. Validasi breadth adalah syarat lanjut build; jangan menurunkan order di bawah 0,01 SOL atau memalsukan count demi mengklaim gate lolos. Jika coverage tetap kurang, ubah threshold berdasarkan dev/stress dengan mencatat trade-off PnL secara terbuka.

### 5.7 Tiga varian parameter dan trade-off

Semua varian menggunakan definisi fitur, state machine, coverage, fee accounting, one-successful-entry-per-mint dan determinisme yang sama. Nilai di bawah mengganti parameter alpha B; coverage tetap 0,012 SOL dan target 28. Target jumlah mint adalah **hipotesis desain**, belum hasil ukur.

| Parameter | A — Selektif | B — Seimbang | C — Cakupan luas |
| --- | --- | --- | --- |
| Umur coin (slot) | 160–1.500 | **120–2.400** | 120–4.000 |
| N40 minimum | 8 | **6** | 4 |
| Buy share minimum | 72% | **65%** | 60% |
| Net quote flow 40 slot | 0,50 SOL | **0,30 SOL** | 0,15 SOL |
| Concentration maksimum | 30% | **35%** | 45% |
| Acceleration minimum | 1,40 | **1,20** | 1,05 |
| Recent return | +5%…+20% | **+5%…+25%** | +3%…+30% |
| Pullback dari H120 | 3%…8% | **3%…10%** | 2%…12% |
| Reserve minimum | 3 SOL | **2 SOL** | 2 SOL |
| Target alpha biasa / kuat | 0,04 / 0,06 SOL | **0,05 / 0,08 SOL** | 0,025 / 0,05 SOL |
| Tambahan syarat sinyal kuat | N40≥10 dan net≥0,60 SOL | **N40≥10 dan net≥0,60 SOL** | N40≥10 dan net≥0,60 SOL |
| Spend cap reserve / equity | 0,75% / 1% | **0,75% / 1%** | 0,75% / 1% |
| Alpha friction estimate cap | 4% | **4%** | 4,5% |
| Buy / normal sell slippage | 100 / 200 bps | **150 / 250 bps** | 200 / 300 bps |
| Net stop / take profit | −6% / +16% | **−8% / +20%** | −10% / +24% |
| Trail arm / giveback | +10% / 4% | **+12% / 6%** | +14% / 8% |
| Max hold | 200 slot | **300 slot** | 450 slot |
| Portfolio DD halt | 5% | **8%** | 12% |
| Kerugian dari modal awal untuk halt | 0,20 SOL | **0,30 SOL** | 0,40 SOL |
| Max coin baru | 64 | **96** | 128 |
| Target total mints / bot fills | 28–45 / sekitar 56–90 | **40–80 / sekitar 80–160** | 80–120 / sekitar 160–240 |

A mengurangi paparan sinyal lemah dan fee churn, tetapi alpha bisa terlalu sedikit sehingga coverage menjadi bagian dominan profit/loss; kedekatan 21 mints rank 2 dengan minimum memberi alasan memakai buffer, bukan menargetkan tepat 20. B memberi ruang breadth tanpa mengejar 325 mints rank 1 dan memakai ukuran untuk memperkecil beban biaya tetap relatif. C mencoba menangkap edge kecil pada lebih banyak coin, tetapi paling rentan adverse selection, fee accumulation dan PnL yang rapuh seperti rank 3; sizing lebih kecil dan hard cap dibutuhkan.

Aturan umum yang tidak ditimpa tabel: window40/120, minimal tiga buy slots, trigger dua buys berbeda user/slot, creator veto 0,15 SOL/120 slot, stale40, stall96, risk-first exit, exposure3%, maksimal4 held/pending mints, cash floor8,5 SOL, emergency500 bps, retry/cap orders, coverage target28. Dengan begitu varian tidak bergantung pada aturan implisit yang berlainan.

### 5.8 Cara memastikan action log identik byte-for-byte

1. Proses `hello`, setiap `batch`, dan `done` menurut protokol; emit tepat satu reply bahkan bila orders kosong. stdout hanya wire; diagnostics terbatas ke stderr.
2. Semua uang, reserve, fee dan rasio keputusan memakai integer/fixed point; rounding dan ceil mengikuti formula resmi. Tidak menggunakan float, locale formatting atau scientific notation untuk amounts.
3. IDs dibuat dari counter monoton deterministik, tanpa UUID, timestamp atau random. Urutan exit → alpha → coverage ditetapkan, kandidat dan posisi selalu diurutkan dengan key eksplisit.
4. State berasal hanya dari stream saat ini dan konfigurasi yang ada di commit. Timer dihitung dari slot; tidak membaca clock, environment untuk sinyal, jaringan atau file state dari run lain. Tidak menggunakan RNG, termasuk seeded RNG, pada strategi usulan.
5. Pending orders, failures dan rejected orders diproses secara eksplisit; order retry tergantung slot/fill aktual, bukan lamanya proses menunggu. Pisahkan raw market state dari own marks dan cost ledger.
6. Reconcile account sebagai kebenaran posisi; serialisasi reply dengan bentuk tetap, u64 strings dan LF. Harness mengkanonisasi action log; pemeriksaan dua eksekusi membandingkan seluruh canonical bytes/digest, bukan PnL saja.

Failure acak simulasi tidak bertentangan dengan determinisme: key yang sama pada dua eksekusi menghasilkan outcome yang sama di harness. Strategi tidak boleh menebak final fail key atau memakai informasi dev untuk memilih batch/order index yang menguntungkan.

### 5.9 Rencana validasi setelah run riset, sebelum submit

Bagian ini adalah rencana fase berikutnya, belum dijalankan:

1. Implementasikan kontrak kit yang sudah dibaca; pastikan acknowledgement pending, liquidation marks, full round trip dan amount fees benar sebelum membandingkan varian. Sertakan entrypoint, vendor yang diperlukan, LICENSE MIT, owner claim, README lengkap dan About sesuai ketentuan.
2. Grade A/B/C pada **dataset dev yang sama** menggunakan full official kit. Perintah reproduksi kompetisi: `node cli/makefun.mjs grade-local --kit . --bot <repository> --driver docker --bundle <transcripts.tar.gz>`. Catat `result_sha256`, canonical action-log comparison, net PnL, qualified round-trip coins, DD, failures/rejections, per-coin PnL dan fee 2×. Tidak mengirim setiap percobaan kecil ke platform.
3. Verifikasi batas **`constraints.round_trips.counted_mints ≥20`**, upayakan ≥28; DD resmi ≤50% dengan target jauh lebih rendah; PnL positif; dua action logs identik. Jangan mengganti pemeriksaan counted_mints dengan `fills/2` atau `distinct_mints`.
4. Uji robustness menggunakan fasilitas resmi **`grade-local --stress 20`** (block-surrogate dev copies), lihat median, p10/p90, proporsi loss, qualification, drawdown dan kontribusi tiga coin terbaik. Stress adalah diagnostik, bukan floor kontes atau ramalan final. Utamakan median positif, tidak bergantung pada tiga lucky coins, dan fee 2× masih positif; apabila tidak terpenuhi, laporkan kelemahan dan revisi substansial.
5. Periksa distribusi signal/performance menurut bagian awal/tengah/akhir dev dan variasi kecil parameter untuk menilai sensitivitas. Gunakan prefix-only replay, tanpa memasukkan outcome masa depan ke sinyal. Bandingkan tiga varian yang sudah didefinisikan; hindari pencarian ribuan kombinasi sampai hanya dev yang cocok.
6. Bundle sesi asli yang diperlukan, jalankan `check` pada commit dan bundle yang benar, lalu baru memakai alokasi submit yang tersedia. Konfirmasi final pick lewat GET sebelum deadline. Gate `model_call`/`thinking_launch` yang false tidak diatasi dengan menambah panggilan model atau peluncuran coin.

**Ketidakpastian yang tersisa:** profitabilitas, jumlah qualifying opportunities, slippage/retry rate dan drawdown tiap varian belum diukur. Tidak ada source atau trade log rival yang membuka aturan sebenarnya. Interface telah ditemukan secara resmi; hal-hal empiris ini membutuhkan fase implementasi dan replay, sehingga tidak disamarkan sebagai hasil riset yang sudah teruji.

### 5.10 Rekomendasi satu strategi

**Rekomendasi: “Arus Pulih”, varian B — Seimbang.** Pakai window40/120 slot, umur120–2.400 slot, ≥6 distinct non-creator buyers, buy share≥65%, net flow≥0,30 SOL, concentration≤35%, acceleration≥1,20, return40 +5%…+25%, pullback3%…10%, dan trigger dua buy pengguna/slot berbeda. Target alpha0,05 SOL (0,08 untuk N40≥10/net≥0,60), dibatasi 0,75% reserve dan1% equity; net stop−8%, TP+20%, trail aktif+12% dengan giveback6%, max hold300 slot. Terapkan exposure≤3%, ≤4 held/pending mints, DD halt8%/loss0,30 SOL, serta coverage0,012 SOL sampai28 completed qualifying coins. Pilihan ini menggabungkan breadth yang cukup untuk bar, sedikit transaksi per coin, konfirmasi arus yang bisa diuji, dan ruang biaya yang lebih baik dari dust trading; rank3 yang hanya unggul0,065 SOL namun negatif pada fee2× menjadi alasan mengejar margin dev≥0,15 SOL beserta robustness, bukan sekadar lulus tipis. Ini strategi awal yang direkomendasikan untuk build berikutnya, dengan profitabilitas dan qualification tetap harus dibuktikan melalui grader resmi.
