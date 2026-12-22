# Boss Roster — Ant Knight (solo-hollow)

5 boss lấy cảm hứng Hollow Knight. Trong game hiện có boss 1 và 2; boss 3, 4, 5 **đã gỡ code và hình để thiết kế lại** (D-61), file của chúng là bản thiết kế cũ. Mỗi boss: **5 skill gốc** (độ khó cao mặc định) + **3 lần đột biến** khi máu chạm 75% / 50% / 25%.

| # | File | Boss | Trục cơ chế chính | Độ phức tạp code |
|---|---|---|---|---|
| 1 | [01-beetle-warlord.md](01-beetle-warlord.md) | Bọ hung một sừng đứng 2 chân | Giáp mặt trước, va tường, sóng chấn | ★★ (làm đầu tiên) |
| 2 | [02-horsefly-butcher.md](02-horsefly-butcher.md) | Ruồi trâu cầm búa tạ | Bay hỗn loạn, búa ném/thu, hút máu hồi HP | ★★★ |
| 3 | [03-frog-ronin.md](03-frog-ronin.md) | Ếch samurai | Rút kiếm chớp, lưỡi kéo, thế phản đòn, mưa | ★★★ |
| 4 | [04-wasp-shinobi.md](04-wasp-shinobi.md) | Ong vò vẽ ninja | Phân thân, khói, đánh dấu pheromone | ★★★★ |
| 5 | [05-firefly-matriarch.md](05-firefly-matriarch.md) | Đom đóm | Bóng tối, mã chớp sáng báo chiêu, bầy đồng bộ | ★★★★★ |

Thứ tự triển khai khuyến nghị = thứ tự bảng (mỗi boss tái dùng hệ thống của boss trước).

---

## 0. Ràng buộc từ repo hiện tại (đã đọc code)

Thiết kế khớp với `src/logic.js` hiện có:

| Thông số | Giá trị | Hệ quả thiết kế |
|---|---|---|
| Engine | Phaser `3.80.1`, JS ES modules, Arcade Physics | Không dùng Matter; hitbox boss là AABB thuần trong sim (D-15) |
| Arena | Sàn phẳng, `groundY = 595`, chơi được cả phòng x 0–1800 (D-35), không platform | Không có né bằng leo bục; mọi chiêu phải né được trên sàn phẳng |
| Nhảy | `jumpVelocity -1200`, `gravity 2400` → đỉnh **300 px**, thời gian bay **1.0 s**, đi ngang tối đa **~420 px** | Vật cản mặt đất phải **cao ≤ 220 px** để nhảy qua có biên an toàn |
| Chạy | `420 px/s` → băng arena ≈ **4.1 s** | Chiêu “dọn cả sàn” phải có khe hở hoặc nhảy qua |
| Hitbox người chơi | body 90×210 × scale 0.8 ≈ **72×168 px** | Khe hở an toàn tối thiểu 120 px ngang |
| Máu người chơi | `maxHp 100` | Đòn boss 10–25 dmg ⇒ chết sau ~5–8 đòn = “khó” |
| Đỡ | Giữ `K` → `blockHold` nhận 30% sát thương, mỗi đòn đỡ rút thanh guard, cạn thì vỡ khiên (D-38) | Cần đòn **phá thủ (unblockable)** để không “rùa” cả trận |
| Chưa có | Dash, double-jump | Xem giả định bên dưới |

**Giả định (chưa xác nhận):** người chơi **chưa có dash**. Mọi chiêu dưới đây né được bằng `chạy / nhảy / đỡ`. Nếu sau này thêm dash (HK có), giảm windup ~15% hoặc tăng tốc chiêu tương ứng — cột “Né” trong mỗi file ghi rõ.

---

## 1. Luật chung cho mọi boss

### 1.1 Đơn vị
- **Sát thương boss** tính theo HP người chơi (0–100).
- **Máu boss** tính theo **nhát chém (N)**; 1 nhát = `PLAYER_HIT = 10` dmg. HP boss = N × 10.
- **Thời gian** tính bằng **ms**, mỗi đòn gồm 3 **giai đoạn** (không gọi là “pha”, xem `GLOSSARY.md`): `windup` (báo hiệu) → `active` (có hitbox) → `recovery` (cửa sổ trừng phạt).

### 1.2 Hệ thống pha (theo yêu cầu: mỗi 25% máu)

| Pha | HP | Sự kiện khi chạm ngưỡng |
|---|---|---|
| P1 | 100–75% | 5 skill gốc |
| P2 | 75–50% | **Đột biến #1**: thêm skill mới HOẶC nâng cấp skill cũ |
| P3 | 50–25% | **Đột biến #2** |
| P4 | 25–0% | **Đột biến #3** (thường là “chiêu cuối” + tăng tốc) |

Quy tắc chuyển pha (học từ HK: boss chuyển pha luôn có khoảnh khắc “thở”):
1. Ngưỡng chỉ kích hoạt **một lần**; sát thương lớn vượt 2 ngưỡng cùng lúc ⇒ chạy lần lượt từng đột biến.
2. Khi chạm ngưỡng: hủy đòn đang windup (không hủy đòn đang active), boss **bất tử 1200 ms**, chạy animation `transform` (gầm/biến đổi), sóng đẩy lùi người chơi 200 px, **không gây sát thương**.
3. Từ P2 trở đi mọi `recovery` giảm 10% mỗi pha (cộng dồn, tối đa −30%).

### 1.3 Stagger (choáng) — kiểu HK
- Boss có `staggerHits` (mặc định 9 nhát trong vòng 6 s; HK dùng 9–19 nhát). Đủ ⇒ choáng **1500 ms**, nhận thêm sát thương bình thường.
- Sát thương nhận trong 1 lần stagger **tối đa 8% maxHP** (tránh “xóa” cả pha — NKG cũng có trần).
- Không stagger trong lúc `transform`.
- Sau stagger boss luôn dùng 1 đòn cố định (Hornet luôn Leap sau stagger) ⇒ cửa sổ học được.

### 1.4b Báo máu “trong thế giới” (diegetic)
Ngoài thanh máu, mỗi boss có 1 tín hiệu thân thể đổi theo pha (NKG: tim nền đập nhanh dần). Ghi ở mục Ngoại hình từng boss.

### 1.4 Chọn đòn (AI)
- **Đòn mở màn cố định** (mỗi boss ghi trong file) — người chơi luôn thấy cùng 1 đòn đầu (Bell Beast cũng vậy).
- **Weighted random** theo bảng trọng số từng pha.
- **Chống lặp**: không dùng 1 skill quá 2 lần liên tiếp; skill vừa dùng có `cooldown` riêng.
- **Pity counter**: skill có `pity: n` được ép dùng nếu chưa xuất hiện sau n đòn khác.
- **Giới hạn quái con** (`minionCap`): đủ cap thì skill triệu hồi bị loại khỏi lượt chọn.
- **Reposition trước đòn** (kiểu Silksong: chọn đòn trước rồi mới di chuyển vào vị trí): skill khai báo `reposition: 'wall' | 'above' | 'near' | 'far'`; boss chạy trạng thái `reposition` (≤ 600 ms) trước windup.
- **Điều kiện khoảng cách**: mỗi skill có `range: 'near' | 'mid' | 'far' | 'any'` (near < 260 px, far > 600 px).
- **Idle giữa đòn**: P1 500–800 ms, P2 400–650, P3 300–550, P4 200–450.
- RNG có **seed** (để test và tái hiện bug).

### 1.5 Quy ước báo hiệu (bắt buộc, dùng cả ở greybox)
| Loại | Hình | Âm |
|---|---|---|
| Đòn thường (đỡ được) | Viền **vàng** nhấp nháy trên boss trong windup | `sfx.windup` |
| Đòn **phá thủ** (unblockable) | Lóe **đỏ** toàn thân + vòng tròn đỏ co lại | `sfx.unblockable` |
| Vùng sắp nổ / sắp rơi | Hình chiếu vùng **cam** bán trong suốt trên sàn | `sfx.warn` |
| Hitbox active | Debug: hình chữ nhật **đỏ** | — |
| Đòn bắt (grab) | Lóe **tím** | `sfx.grab` |

Windup tối thiểu: đòn nhanh ≥ **350 ms**, đòn nặng/toàn màn hình ≥ **700 ms**. Không đòn nào được bỏ qua báo hiệu, kể cả P4.

### 1.6 Độ khó
`DIFFICULTY = { normal: 0.85, hard: 1.0 (mặc định), radiant: 1.2 }` nhân vào: tốc độ projectile, sát thương; chia vào windup/recovery. Radiant: sát thương mỗi đòn boss **cố định 40** (thay cho hệ số 1.2 ở sát thương; đỡ vẫn còn 30% = 12), hệ số 1.2 chỉ áp cho tốc độ và windup/recovery (D-4).

---

## 2. Kiến trúc code (khớp phong cách repo)

**Phiên bản:** giữ `phaser 3.80.1` như repo. Phaser 4 đã stable (4.3.0, 10/12/2026) nhưng **không migrate trong đợt này**; nếu sau này lên v4: `setTintFill` bị bỏ (dùng `setTint(...).setTintMode(Phaser.TintModes.FILL)`), `tweens.timeline()` → `this.add.timeline()`.

**Bẫy API Phaser cần tránh:**
- `Phaser.Math.Between`, `Utils.Array.GetRandom/Shuffle` dùng `Math.random` ⇒ **không seed được**; dùng `rng.js` riêng.
- `rnd.weightedPick()` không nhận trọng số ⇒ tự viết roll cộng dồn.
- `physics.world.timeScale` **ngược** (2 = chậm một nửa); tween/timer/anim có timeScale riêng.
- `generateTexture(key)` không truyền w/h ⇒ lấy kích thước game.
- Arcade không xoay body ⇒ đòn quét cong = nhiều zone nhỏ hoặc `Phaser.Geom.Intersects.*`.
- Pool: `group.get()` trả `null` khi đầy; set thông số đạn **sau** `get()`.

Repo đang tách **logic thuần (không Phaser, test bằng Vitest)** khỏi **scene Phaser**. Giữ nguyên:

```
src/
  boss/
    bossLogic.js        # THUẦN: phaseOf(hp), pickSkill, applyMutation, stagger, độ khó, kiểm schema def
    rng.js              # RNG có seed
    sim.js              # THUẦN: những gì một cơ chế được làm với trận (spawn, hitPlayer, damageBoss…)
    fight.js            # THUẦN: createFight, tick mỗi khung, snapshot
    mechanics/          # THUẦN: bước timeline, hành vi thực thể, hiệu ứng nền; tự đăng ký vào registry.js
    defs/               # data-only: chỉ số, skill, đột biến của từng boss
    art/                # THUẦN: chọn sprite cho boss có art
    view/               # Phaser: arena.js chạy trận; bossArt, greybox, bossHud, knightFx, devTools
tests/unit/             # fight, bossLogic, registry (mọi tên trong def đã đăng ký), một file cho mỗi boss
```

### 2.0 Máy trạng thái boss
`intro → idle → reposition? → windup → active → recovery → idle …`; ngắt bởi `stagger` và `transform` (chuyển pha); kết thúc `dead`. Timing chạy bằng **ms của Scene clock** (`this.time`), không theo số khung animation ⇒ greybox và asset thật cho cùng cảm giác.

### 2.1 Schema một skill (data-driven)
```js
hornCharge: {
  range: 'any', weight: W(3, 3, 4, 3), cooldownMs: 2500, // trọng số P1–P4
  timeline: [                      // chạy tuần tự; t = tên bước đã đăng ký trong mechanics/
    { t: 'face' },
    { t: 'telegraph', kind: 'normal', ms: 650, track: true },
    { t: 'dash', speed: 950, until: 'wall', hit: { w: 200, h: 160, ox: 0, dmg: 20 } },
    { t: 'recover', ms: 900 },
  ],
}
```
(Ví dụ rút gọn; số thật ở `src/boss/defs/beetle.js`.)

Đột biến:
```js
mutations: {
  75: { type: 'add', skill: 'elytraGuard' },
  50: { type: 'upgrade', skill: 'hornCharge', patch: { /* override */ } },
  25: { type: 'add', skill: 'burrow', plus: { speedMul: 1.15 } },
}
```
`bossLogic.applyMutation(def, threshold)` trả về **def mới** (immutable) ⇒ dễ unit test.

### 2.2 Asset key ổn định (để thay asset sau không phải sửa code)
- Texture: `boss.<id>.<sheet>` (FX: `boss.<id>.fx_<tên>`), animation: `boss.<id>.<anim>`.
- Mỗi boss liệt kê danh sách anim trong mục **“Asset list”** của file boss. Code **chỉ** tham chiếu các key đó.
- Greybox: `view/greybox.js` vẽ hình khối bằng Graphics, thân boss chọn theo `def.look.body`.
- Khi có asset thật: thêm file vào `assets/bosses/<id>/` + `manifest.json`; một file trong `src/boss/art/` chọn anim; thiếu art thì tự vẽ greybox.

### 2.3 Dev tools (bắt buộc ở skeleton)
| Phím | Tác dụng |
|---|---|
| `T` | Spawn hình nộm luyện tập (D-18) |
| `Y U I O P` | Spawn boss 1–5 (tránh F-key: F5 reload trình duyệt) |
| `1`–`4` | Nhảy thẳng tới pha P1–P4 (set HP boss) |
| `Shift+1..7` | Ép boss dùng skill thứ n (S1–S7) |
| `G` | God mode người chơi |
| `H` | Bật/tắt vẽ hitbox |
| `[` / `]` | Time scale chia đôi / gấp đôi (0.25×–2×) |
| `R` | Reset trận, seed mới |

Chỉ bật khi URL có `?dev=1`. `window.__boss` expose `snapshot()` (giống `scene.snapshot()` hiện có) cho Playwright.

---

## 3. Quy trình cho coding agent: **Skeleton trước, asset sau**

> Dán nguyên mục này vào ticket/prompt cho agent. Repo dùng workflow `empowerment`, PR vào `main`, Conventional Commits, skill `/plan-tickets` → `/implement-ticket`.

### M0 — Nền tảng chiến đấu (bắt buộc trước mọi boss)
1. Hitbox đòn chém người chơi (`J`): hitbox trước mặt 110×90 px, active 87–145 ms của animation `attack` (D-44), 1 lần trúng/1 đòn/1 mục tiêu.
2. Knockback + i-frames người chơi khi trúng đòn: 900 ms bất tử, nhấp nháy. Trùng nhiều hitbox cùng frame ⇒ chỉ đòn đầu tính (D-10).
2b. Trạng thái **bị khống chế** (`hurt` trong `logic.step`): khóa điều khiển N ms + vận tốc ép; dùng cho bị hất (S2 beetle), bị đẩy (S5), bị kẹp/ném (grab). Nhịp sát thương của grab bỏ qua i-frames; i-frames bắt đầu khi được thả (D-5, D-6).
2c. Đấu boss dùng cả phòng (x 0–1800), camera vẫn theo hiệp sĩ; boss ra khỏi khung hình thì có mũi tên ở mép màn hình chỉ chỗ boss (D-35, thay D-3/D-13).
3. `src/boss/bossLogic.js` + `rng.js` + test: `phaseOf`, chọn đòn có trọng số + cooldown + chống lặp, đột biến 1 lần/ngưỡng, stagger.
4. `fight.js` chạy `timeline` từ def; `view/arena.js` vẽ; `view/greybox.js`; `view/devTools.js`.
5. HUD thanh máu boss (đáy màn hình) có vạch 75/50/25.
6. Boss giả `dummy` (1 skill: lao ngang) để chứng minh khung chạy.

**DoD M0:** `npm test` xanh; e2e: spawn dummy, đánh tới 0 HP, boss chết, không lỗi console.

### M1 — Greybox từng boss (lặp 5 lần, theo thứ tự bảng)
- Chỉ dùng **hình khối + màu quy ước** (mục 1.5). **Cấm** load ảnh thật.
- Viết `defs/<boss>.js` đúng bảng số liệu trong file boss.
- Implement 5 skill gốc → test với `Shift+n` → rồi 3 đột biến → test với phím `1–4`.
- Unit test bắt buộc: def hợp lệ schema; đủ 5 skill; 3 đột biến ở 75/50/25; mỗi skill có windup ≥ min (mục 1.5); mỗi đột biến chỉ chạy 1 lần kể cả khi bị 1 đòn vượt 2 ngưỡng.
- e2e: ép từng skill 1 lần, xác nhận hitbox xuất hiện & biến mất, không rò projectile (đếm group sau 5 s = 0).

**DoD M1/boss:** đánh thắng được ở `hard` không dùng god mode (người viết tự chơi hoặc người dùng xác nhận); mọi đòn có báo hiệu đúng màu.

### M2 — Cân bằng
- Chỉ sửa số trong `defs/`. Ghi lý do vào `.work/notes.md`.

### M3 — Asset
- Thả sprite/atlas vào `assets/bosses/<id>/` theo **Asset list**; giữ nguyên key; thêm test kiểu `tests/unit/assets.test.js` (kích thước khung, baseline chân).
- Aseprite: đặt **tên tag = tên anim** (`idle`, `charge_windup`…), export JSON với Item Filename `{frame}` + tick Tags; load `this.load.aseprite('boss.beetle', png, json)` rồi `this.anims.createFromAseprite('boss.beetle')`. Tag không mang `repeat` ⇒ truyền khi `play()`.
- Greybox chỉ vẽ khi boss chưa có art ⇒ có ảnh thật là tự thay.
- Không đổi timing khi gắn asset: nếu animation dài/ngắn hơn timeline ⇒ chỉnh `frameRate`, **không** chỉnh windup.

### M4 — Juice & âm thanh
- Hit-stop 50–120 ms (theo sát thương, trần 150 ms): `physics.pause()` + pause anim, resume bằng `this.time.delayedCall` (không pause `this.time`).
- Camera shake intensity 0.005–0.02; `cam.flash` khi chuyển pha.
- Particle burst: emitter đặt (0,0), `emitting: false`, gọi `explode(n, x, y)`.
- SFX theo key `sfx.<boss>.<event>`.

### Prompt mẫu cho agent
```
Đọc documents/bosses/README.md và documents/bosses/01-beetle-warlord.md.
Làm M1 cho boss beetle: CHỈ greybox (hình khối, màu quy ước mục 1.5), không asset.
Số liệu lấy đúng bảng trong file boss; mọi số đặt trong src/boss/defs/beetle.js.
Viết unit test theo checklist M1. Mở 1 PR mỗi ticket theo docs/agents/workflow.md.
```

---

## 4. Nguồn tham khảo
Xem [RESEARCH.md](RESEARCH.md) — tóm tắt nghiên cứu (boss HK/Silksong, tập tính sinh học, kỹ thuật Phaser) kèm link.
