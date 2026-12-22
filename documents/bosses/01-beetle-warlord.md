# Boss 01 — Độc Giác Đại Tướng (Rhino Beetle Warlord)

`id: beetle` · Độ phức tạp ★★ · **Làm đầu tiên** (dạy hệ thống: va tường, sóng chấn, đòn phá thủ)

## 1. Khái niệm
Bọ hung tê giác khổng lồ đứng 2 chân, lính gác già của rừng gỗ mục. Chiến đấu đúng kiểu bọ thật: **xúc – lật** đối thủ khỏi cành, về sau đổi sang **kìm kẹp** (kiểu Hercules) rồi **đâm kiếm sừng** (kiểu Golofa). Mỗi pha = một “trường phái chiến đấu”.

## 2. Ngoại hình
| Mục | Mô tả |
|---|---|
| Kích thước | Đứng **260 px** cao, 200 px rộng (≈1.5× Ant Knight). Tư thế cúi lao: **160 px** cao |
| Hình khối | Thân giáp tròn bóng, 1 sừng cong lớn từ đầu + 1 sừng ngực nhỏ (đến P2), chân sau to như cột, 4 chi trước như tay |
| Màu | Nâu đen dầu, giáp cánh (elytra) **olive nhạt khi “khô”**, đen bóng khi “ướt” (dùng làm tint đổi pha) |
| Chi tiết | Vết nứt giáp, rêu mọc trên vai, mắt nhỏ ánh hổ phách |
| P4 | Sừng nứt, giáp cánh mở hé lộ cánh màng rách, rơi mạt gỗ liên tục |
| Greybox | Hình chữ nhật nâu `0x5a3a1a` 200×260 + tam giác sừng `0xc8a060`; tư thế lao = chữ nhật 220×160 |

## 3. Chỉ số
| Thông số | Giá trị |
|---|---|
| HP | **N = 70** (700) |
| Sát thương va chạm | không mất máu, chỉ đòn đánh mới gây sát thương (D-57) |
| Stagger | 10 nhát / 6 s → **ngã ngửa, chân quơ loạn** 1500 ms (như bọ thật bị lật) |
| Tốc độ đi | 160 px/s |
| Phạm vi gần / xa | < 260 / > 600 px |

**Đòn mở màn:** S3 Dậm Đất. **Sau stagger:** luôn S5 Rít Cánh (đẩy người chơi ra).
**Báo máu diegetic:** giáp cánh nhạt dần đen → nâu → olive → olive nứt theo P1→P4.

**Cơ chế riêng — “Lún tường”:** mọi đòn lao chạm tường ⇒ boss kẹt sừng 400 ms rồi **ngã ngửa, choáng 3 giây** (tổng; nhận ×1.5 sát thương — D-44, cửa sổ trừng phạt lớn nhất trận) + rơi mảnh vỏ cây từ trần.

## 4. Năm skill gốc (P1)

| # | Skill | Range | Windup | Active | Recovery | Dmg | Đỡ? | Né |
|---|---|---|---|---|---|---|---|---|
| S1 | Húc Sừng Xung Phong | any | 650 | tới tường | 3000 (kẹt 400 + ngã ngửa, choáng) | 20 | ✔ | Nhảy qua |
| S2 | Xúc Lật | near | 450 🔴 | 250 | 700 | 18 | ✘ | Nhảy / lùi |
| S3 | Dậm Đất Chấn Động | any | 700 | sóng tới tường | 600 | 15 | ✔ | Nhảy qua sóng |
| S4 | Bổ Nhào Cánh Cứng | mid/far | 800 + 900 dò | 350 | 3000 (lộ bụng, choáng) | 25 / 12 | ✘ (slam) | Chạy khỏi bóng |
| S5 | Rít Cánh | any | 500 | 400 | 500 | 0 + 14 | ½ | Đỡ/đứng ngoài nón |

### S1 — Húc Sừng Xung Phong `hornCharge`
- **Báo hiệu:** cào chân 2 lần, bụi sau gót, viền vàng. Hướng chốt ở cuối windup.
- **Active:** cúi thấp (cao 160 px), lao **950 px/s** đến tường. Hitbox 200×160 sát sàn.
- **Va tường:** shake 200 ms; 3 mảnh vỏ rơi ở x ngẫu nhiên (vùng cam 500 ms, hitbox 80×80, 12 dmg).
- **Đỡ:** bị đẩy 150 px, nhận 30%.
- **Trừng phạt:** kẹt sừng 400 ms rồi ngã ngửa, choáng 3 s (D-44).

### S2 — Xúc Lật `hornScoop` (pry-and-flip)
- **Báo hiệu:** hạ đầu, sừng chạm đất, **lóe đỏ (phá thủ)** — sừng xúc *dưới* khiên.
- **Active:** trườn tới 180 px, hitbox thấp 180×90.
- **Trúng:** người chơi bị hất **vy −1400**, mất điều khiển 400 ms (bị lật như bọ thật bị hất khỏi cành). 18 dmg.
- **Né:** nhảy (hitbox chỉ cao 90 px) hoặc lùi khỏi 260 px.

### S3 — Dậm Đất Chấn Động `stomp`
- **Báo hiệu:** nhấc chân cao, vạch cam dọc mặt sàn 2 bên.
- **Active:** 2 sóng chấn (cao **70 px**, rộng 60) chạy ra 2 phía **600 px/s** tới tường. 15 dmg.
- **Né:** nhảy lúc sóng cách ~120 px.

### S4 — Bổ Nhào Cánh Cứng `elytraDive`
- **Báo hiệu:** mở giáp cánh, cánh màng rung (`sfx.beetle.buzz`), viền vàng 800 ms.
- Bay vụng về lên khỏi màn hình (y −200). **Bóng cam** dưới sàn bám x người chơi 900 ms → **chốt** → lóe đỏ → 350 ms sau rơi.
- **Slam:** hitbox 240×200, 25 dmg, phá thủ. Sóng đáp đất nhỏ: cao 60, 400 px mỗi bên, 700 px/s, 12 dmg.
- **Recovery 3000 ms – “lộ bụng”, choáng (D-44):** cánh còn mở, nhận **×1.5 sát thương** (giáp cánh đang mở — cảm hứng thật: bọ hung bay kém, hở bụng khi mở elytra).

### S5 — Rít Cánh `stridulate`
- **Báo hiệu:** cọ bụng vào mép giáp, rung thân, viền vàng.
- **Active:** nón âm thanh 600 px phía trước: **đẩy lùi 300 px** trong 400 ms (0 dmg). Đồng thời 4 mảnh vỏ rơi (cam 600 ms, 14 dmg).
- **Đỡ:** đẩy lùi còn 150 px.
- **Ý đồ:** đẩy người chơi vào tường để nối S1.

## 5. Đột biến theo máu

| Ngưỡng | Loại | Nội dung |
|---|---|---|
| **75%** | ➕ Skill mới | **S6 Kìm Kẹp Hercules** — mọc sừng ngực, chuyển sang trường phái kìm |
| **50%** | ⬆ Nâng cấp S1 | **Kiếm Sừng (Golofa)** — sừng dài ra, lao 2 lần |
| **25%** | ➕ Skill mới + cuồng nộ | **S7 Ổ Ấu Trùng** + tốc độ ×1.15 |

### S6 — Kìm Kẹp Hercules `pincerGrab` (từ 75%)
- **Báo hiệu:** sừng đầu + sừng ngực mở như kìm, **lóe tím (grab)** 600 ms.
- **Active:** lao 300 px, hitbox 160×140 (đáy cách sàn 30 px).
- **Trúng:** kẹp 3 nhịp × 6 dmg, rồi **ném vào tường gần nhất** (8 dmg). Tổng 26.
- **Né:** nhảy (cần chân > 170 px: cửa sổ ≈ 0.17–0.83 s sau khi nhảy) hoặc chạy xa.
- **Trừng phạt:** trượt 700 ms.

### S1+ — Kiếm Sừng (từ 50%)
- Sừng dài thêm **+80 px** tầm với (hitbox 280×160).
- Lao lần 1 **không dừng ở tường** mà quay đầu (windup lần 2: 350 ms, viền vàng), lao lần 2 rồi mới kẹt tường.
- **Đánh đổi (cảm hứng sinh học: sừng dài nâng kém):** S6 Kìm Kẹp giảm sát thương **−30%**.

### S7 — Ổ Ấu Trùng `grubBurst` (từ 25%)
- **Báo hiệu:** dậm 2 chân, sàn rung, viền vàng 600 ms.
- 3 ụ đất **cam** lần lượt nổi dưới vị trí người chơi, cách nhau 700 ms; mỗi ụ 600 ms sau phun **ấu trùng** (hitbox 110×220, 16 dmg).
- Ấu trùng ở lại làm quái nhỏ: 2 nhát chết, bò 120 px/s, va chạm 8 dmg. **Tối đa 3** cùng lúc.
- **Cuồng nộ P4:** tốc độ di chuyển & projectile ×1.15; giáp đổi tint olive nhạt (khô, nứt).

## 6. Trọng số AI

| Skill | P1 | P2 | P3 | P4 | Cooldown |
|---|---|---|---|---|---|
| S1 Húc Sừng | 3 | 3 | 4 | 3 | 2500 |
| S2 Xúc Lật | 3 (near) | 2 | 2 | 2 | 1800 |
| S3 Dậm Đất | 2 | 2 | 2 | 2 | 2200 |
| S4 Bổ Nhào | 1 | 2 | 2 | 2 | 5000 |
| S5 Rít Cánh | 2 | 1 | 1 | 1 | 4000 |
| S6 Kìm Kẹp | – | 3 | 2 | 2 | 3500 |
| S7 Ấu Trùng | – | – | – | 3 | 7000 |

Combo ưu tiên: sau S5, nếu người chơi cách tường < 300 px ⇒ ép S1 (xác suất 60%).

## 7. Asset list (key cố định)
Texture `boss.beetle` · Animation `boss.beetle.<anim>`:

| Anim | Khung gợi ý | Loop |
|---|---|---|
| idle | 6 | ✔ |
| walk | 8 | ✔ |
| charge_windup | 4 | |
| charge_run | 6 | ✔ |
| wall_stuck | 4 | ✔ |
| scoop | 6 | |
| stomp | 6 | |
| fly_up / fly_down / land_exposed | 4 / 3 / 4 | |
| hiss | 5 | ✔ |
| pincer_windup / pincer_hold / throw | 4 / 3 / 4 | |
| burrow_stomp | 5 | |
| transform | 8 | |
| stagger | 4 | ✔ |
| death | 10 | |
| fx: shockwave, bark_chunk, grub (idle/crawl/erupt) | 4 mỗi cái | |

SFX: `sfx.beetle.{scrape,charge,wallhit,stomp,buzz,hiss,pincer,roar,death}`.

## 8. Checklist test
- [ ] Def có S1–S5, đột biến đúng 75/50/25.
- [ ] Mọi chiêu mặt đất cao ≤ 220 px (S1 160, S2 90, S3 70, sóng S4 60).
- [ ] S1 va tường ⇒ `wall_stuck` 400 ms rồi `land_exposed` (choáng), tổng 3000 ms.
- [ ] S1+ ở P3: lao 2 lần, chỉ kẹt ở lần 2.
- [ ] S4 recovery nhận ×1.5 sát thương; ngoài recovery ×1.0.
- [ ] S6 sát thương giảm 30% sau mốc 50%.
- [ ] Ấu trùng không vượt 3 con.

## 9. Cảm hứng
- Bọ tê giác Nhật xúc sừng dưới đối thủ rồi bẩy lật khỏi cành; Hercules kẹp bằng 2 sừng như kìm; Golofa dùng sừng dài như kiếm đẩy ngang — mỗi kiểu sừng ứng với kiểu đấu. [ScienceNews](https://www.sciencenews.org/blog/wild-things/rhinoceros-beetles-horn-shape-reflects-fighting-style), [NatGeo](https://www.nationalgeographic.com/science/article/rhino-beetle-weapons-match-their-fighting-styles)
- Sừng dài hơn ⇒ lực nâng giảm (đánh đổi ở S1+). [NSF PAR](https://par.nsf.gov/servlets/purl/10510347)
- Giáp cánh Hercules đổi màu theo độ ẩm (olive khô ↔ đen ướt). [ADW](https://animaldiversity.org/accounts/Dynastes_hercules)
- Kêu rít bằng cọ bụng vào giáp cánh (S5). [NWF](https://www.nwf.org/Educational-Resources/Wildlife-Guide/Invertebrates/Rhinoceros-Beetles)
- Ấu trùng lớn sống trong gỗ mục (S7). [ADW](https://animaldiversity.org/accounts/Dynastes_hercules)
- Game: Dung Defender (HK) — chui đất, ngã ngửa khi stagger; Horn Beetle (Ori WotW) — giáp gần như bất khả xâm phạm, lộ điểm yếu sau cú lao/nhảy. [HKW](https://hollowknight.wiki/w/Dung_Defender), [PC Gamer](https://pcgamer.com/ori-will-wisps-horn-beetle-boss)
