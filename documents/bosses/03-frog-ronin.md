# Boss 03 — Vũ Kiếm Lãng Khách (Frog Ronin)

> **Bản thiết kế cũ.** Code và hình đã gỡ khỏi game để thiết kế lại (D-61); bản cuối ở commit `4b5b19d`.

`id: frog` · Độ phức tạp ★★★ · Dạy: đọc thế kiếm, **không chém bừa** (thế phản đòn), nhảy đúng nhịp chớp kiếm

## 1. Khái niệm
Ếch sừng lãng khách đội nón lá, một thanh katana. Lặng như ếch rình mồi, ra đòn nhanh như lưỡi ếch. Từ giữa trận gọi mưa — ếch mạnh lên trong mưa; cuối trận da đổi màu cảnh báo, kiếm tẩm độc.

## 2. Ngoại hình
| Mục | Mô tả |
|---|---|
| Kích thước | Đứng **190 px**, ngồi rình **120 px**; nón lá rộng 160 px |
| Hình khối | Thân to bè, chân sau gập gối như lò xo, túi kêu dưới cằm, nón lá rách, đai lưng buộc vỏ kiếm, khăn choàng ướt |
| Màu P1–P3 | Xanh rêu – nâu đất, bụng vàng đục, mắt vàng đồng tử ngang |
| Màu P4 | **Da cảnh báo**: cam rực vằn xanh lam đen (kiểu ếch phi tiêu độc) |
| Báo máu diegetic | Nón lá rách dần; P3 mất nón; P4 đổi màu da |
| Greybox | Chữ nhật xanh `0x4a6a2a` 140×190 + tam giác nón `0xc8b070` + vạch kiếm trắng |

## 3. Chỉ số
| Thông số | Giá trị |
|---|---|
| HP | **N = 65** (650) |
| Va chạm | không mất máu, chỉ đòn đánh mới gây sát thương (D-57) |
| Stagger | 9 nhát / 6 s → ngã ngồi, túi kêu xẹp 1500 ms |
| Đòn mở màn | S4 Tĩnh Thế (dạy ngay: đừng chém khi ếch phát sáng xanh) |
| Sau stagger | luôn S3 Phi Thân (nhảy đi) |

### Cơ chế riêng — “Ánh kiếm”
Đòn **iaido** (S1, S1+) có tín hiệu **lóe trắng trên lưỡi kiếm + tiếng “shing”** đúng **300 ms trước** khi lao. Lóe trắng = thời điểm nhảy. Tín hiệu này **không bao giờ đổi** kể cả P4 (công bằng cho đòn nhanh nhất game).

## 4. Năm skill gốc (P1)

| # | Skill | Range | Windup | Active | Recovery | Dmg | Đỡ? | Né |
|---|---|---|---|---|---|---|---|---|
| S1 | Nhất Thiểm | any | 700 (lóe ở 400) | 80 + vệt 250 | 900 | 20 + 10 | ✔ | Nhảy lúc lóe |
| S2 | Lưỡi Câu | mid | 380 🟣 | 230 | 600 | 12 + 10 | ✘ | Nhảy |
| S3 | Phi Thân Giáng Kiếm | any | 600–1000 + 250 treo | 250 | 700 | 22 | ✔ | Chạy khỏi vùng cam |
| S4 | Tĩnh Thế | near/mid | 1500 thế | – | – | 25 / 15 | ✘ | **Đừng chém, lùi xa** |
| S5 | Tam Liên Trảm | near | 400 / 250 / 450 🔴 | 3 × 150 | 900 (kiếm cắm đất) | 12 / 12 / 20 | ✔✔✘ | Đỡ 2 nhát, nhảy lùi nhát 3 |

### S1 — Nhất Thiểm `iaidoFlash`
- Tra kiếm, ngồi thấp (windup 700, viền vàng). **Lóe trắng ở ms 400** ⇒ 300 ms sau lao.
- Lao xuyên arena **900 px trong 80 ms** (thực chất dịch chuyển, hitbox quét dạng đoạn thẳng cao 140 px sát sàn). 20 dmg.
- Để lại **vệt chém** trắng; 250 ms sau vệt “cắt” lần 2 (hitbox 900×40 ở độ cao 70) 10 dmg — đứng nguyên chỗ cũ là ăn đòn thứ hai.
- **Recovery 900 ms:** tra kiếm chậm rãi — cửa sổ phạt.

### S2 — Lưỡi Câu `tongueLash` (grab)
- Phồng má, **lóe tím** 380 ms (windup ngắn nhất boss — đặc trưng lưỡi ếch).
- Lưỡi bắn ngang **3000 px/s** tới 700 px, độ cao 90–130 px (ngang ngực).
- Trúng: **kéo** người chơi về sát ếch (250 ms) + chém 12 + 10. Không đỡ được (dính khiên kéo luôn).
- Né: nhảy (chân > 130 px).

### S3 — Phi Thân Giáng Kiếm `leapPlunge`
- Ngồi nén: **thời gian nén 600–1000 ms ⇒ tầm nhảy 300–1100 px** (nén càng lâu nhảy càng xa — nhìn thời gian nén để đoán điểm rơi).
- Bay lên đỉnh 450 px, **treo 250 ms**, vùng cam hiện dưới điểm rơi (đã chốt), cắm xuống **1800 px/s**. Hitbox 120×200. 22 dmg.
- Đáp đất bắn 2 giọt nước (hitbox 30×30, 300 px/s, 6 dmg) ra 2 bên.

### S4 — Tĩnh Thế `stillStance` (counter)
- Ngồi bất động, viền **xanh lam** sáng, 1500 ms.
- **Người chơi chém trúng trong thế** ⇒ phản đòn tức thì: dịch ra sau lưng + chém 25, **phá thủ**.
- **Người chơi đứng trong 250 px khi hết thế** ⇒ ếch vồ cắn 15 (kiểu ếch sừng rình mồi).
- Người chơi đứng xa ⇒ thế tan, ếch phơi 600 ms (phạt nhẹ bằng... không gì — phần thưởng là an toàn).

### S5 — Tam Liên Trảm `tripleCombo`
- Tiến tới 3 nhát: ngang (windup 400) → ngang ngược (250) → **chém bổ trên không lóe đỏ** (450, phá thủ).
- Nhát 3: hitbox 200×220 trước mặt; kiếm cắm đất 900 ms.
- Bài: đỡ 2 nhát đầu, **bỏ khiên + nhảy lùi** khi thấy đỏ, rồi phạt.

## 5. Đột biến theo máu

| Ngưỡng | Loại | Nội dung |
|---|---|---|
| **75%** | ➕ Skill mới | **S6 Ộp Âm Chấn** + **mưa** bắt đầu |
| **50%** | ⬆ Nâng cấp S1 | **Tam Thiểm** (3 lần iaido, 1 lần từ tường) |
| **25%** | ➕ Skill mới + passive | **S7 Độc Vũ** + **Da Độc** |

### S6 — Ộp Âm Chấn `croakWave` (từ 75%)
- Túi kêu phồng to dần **1200 ms** (viền vàng, âm ộp trầm tăng dần).
- **Có thể ngắt:** 3 nhát chém trúng trong lúc phồng ⇒ túi vỡ, ếch choáng 1500 ms.
- Không ngắt ⇒ 2 vòng sóng âm lan ra từ ếch (vòng cách nhau 400 ms), chạy dọc sàn 700 px/s, cao **120 px**. 16 dmg mỗi vòng. Nhảy qua.
- **Mưa** bắt đầu từ lần kêu đầu tiên và kéo dài hết trận: mọi windup của ếch **−10%**, chặn dưới ở mức tối thiểu README §1.5 (S2 Lưỡi Câu giữ 350 ms; “lóe trắng → lao” vẫn đúng 300 ms). Vũng nước xuất hiện: chỉ trang trí + âm bước chân.

### S1+ — Tam Thiểm (từ 50%)
- 3 lần iaido liên tiếp trái ↔ phải, mỗi lần **lóe trắng riêng** cách nhau 350 ms.
- Lần 2 xuất phát **từ tường ở độ cao 250** (đệm chân dính tường) ⇒ đường chéo xuống sàn.
- Cả 3 vệt chém cắt cùng lúc ở cuối (tạo hình chữ X + ngang), 10 dmg mỗi vệt.
- Recovery 1200 ms.

### S7 — Độc Vũ `poisonRain` + passive **Da Độc** (từ 25%)
- **Da Độc (passive):** mọi nhát kiếm gây thêm **Trúng độc** 3 dmg/s × 4 s (không cộng dồn, chỉ làm mới thời gian).
- **S7:** nhảy lên bám trần 400 ms (viền vàng), nhổ **5 cục độc** ngắm người chơi cách nhau 200 ms, 700 px/s. Mỗi cục 8 dmg + Trúng độc, rơi sàn để lại vũng độc 3 s (40×200 px, 4 dmg/0.5 s).
- Thả từ trần xuống bằng S3 (không nén).

## 6. Trọng số AI

| Skill | P1 | P2 | P3 | P4 | Cooldown | Ghi chú |
|---|---|---|---|---|---|---|
| S1 Nhất Thiểm | 3 | 3 | 3 | 3 | 2800 | |
| S2 Lưỡi Câu | 2 | 2 | 2 | 2 | 2500 | mid |
| S3 Phi Thân | 2 | 2 | 2 | 2 | 2000 | |
| S4 Tĩnh Thế | 2 | 2 | 1 | 1 | 6000 | pity 6 |
| S5 Tam Liên Trảm | 3 | 2 | 2 | 2 | 2500 | near |
| S6 Ộp Âm | – | 2 | 2 | 2 | 7000 | |
| S7 Độc Vũ | – | – | – | 3 | 6000 | |

Combo: S2 trượt ⇒ 50% nối S1 ngay (người chơi đang ở trên không lúc đáp).

## 7. Asset list
Texture `boss.frog` · Anim `boss.frog.<anim>`:
`idle`(6, loop) · `hop`(5) · `sheathe_crouch`(4) · `blade_glint`(3) · `iaido_dash`(2) · `resheathe`(6) · `tongue_windup`(3) · `tongue_out`(2) · `tongue_pull`(3) · `leap_crouch`(3, loop) · `leap_air`(3) · `plunge`(2) · `land`(4) · `still_stance`(4, loop) · `counter_slash`(4) · `ambush_bite`(4) · `combo_1/2/3`(4 mỗi cái) · `sword_stuck`(4, loop) · `croak_inflate`(6, loop) · `croak_burst`(4) · `sac_pop_stun`(4, loop) · `wall_cling`(3, loop) · `ceiling_cling`(3, loop) · `spit`(4) · `transform`(8) · `stagger`(4, loop) · `death`(10). Biến thể P4: cùng key với hậu tố `_toxic` **hoặc** dùng tint — quyết định ở M3.
FX: `slash_line` · `water_drop` · `sound_ring` · `poison_glob` · `poison_puddle` · `rain`(tilesprite).
SFX: `sfx.frog.{glint,shing,dash,tongue,pull,crouch,plunge,croak_charge,croak,sac_pop,spit,roar,death}`.

## 8. Checklist test
- [ ] Mọi iaido: khoảng lóe trắng → active = 300 ms ở mọi pha, có mưa hay không.
- [ ] Mưa giảm windup 10% nhưng không xuống dưới mức tối thiểu ở README §1.5.
- [ ] S4: chém trong thế ⇒ counter; đứng trong 250 px lúc hết thế ⇒ bite; xa ⇒ không gì.
- [ ] S6: 3 nhát trong 1200 ms ⇒ hủy sóng + stun.
- [ ] S3: tầm nhảy tỉ lệ thời gian nén (600→300 px, 1000→1100 px).
- [ ] Trúng độc không cộng dồn.

## 9. Cảm hứng
- Lưỡi ếch phóng nhanh gấp ~5 lần cái chớp mắt, mềm, quấn và dính con mồi (S2). [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC5332565)
- Ếch nhảy được hàng chục lần chiều dài thân, gân chân tích năng lượng đàn hồi (nén → bật, S3). [CORE](https://core.ac.uk/download/15067701.pdf)
- Ếch sừng ngồi im ngụy trang rồi vồ cắn (S4). [AmphibiaWeb](https://amphibiaweb.org/species/5723), [AMNH](https://amnh.org/exhibitions/frogs-a-chorus-of-colors/featured-frog-species/sit-and-wait-predator)
- Túi kêu khuếch đại tiếng (S6, nạp – có thể ngắt). [Wikipedia](https://en.wikipedia.org/wiki/Vocal_sac)
- Đệm ngón dính bằng màng chất lỏng (bám tường/trần). [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC4819504)
- Ếch độc: màu rực cảnh báo đi cùng độc tố alkaloid trên da (P4). [Smithsonian Zoo](https://nationalzoo.si.edu/node/7688)
- Game: Mantis Lords (lao xuyên sàn, giáng từ trên), Lace (Parry & Riposte, đòn đánh dấu vị trí), Pure Vessel (Parry 0.5 s), Groal (cóc — túi bụng phát sáng báo chiêu). [HKW Mantis Lords](https://hollowknight.wiki/w/Mantis_Lords), [HKW Lace](https://hollowknight.wiki/w/Lace), [HKW Pure Vessel](https://hollowknight.wiki/w/Pure_Vessel), [HKW Groal](https://hollowknight.wiki/w/Groal_the_Great)
