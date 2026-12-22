# Boss 02 — Mòng Đồ Tể (Horsefly Butcher)

`id: horsefly` · Độ phức tạp ★★★ · Dạy: kẻ địch bay, vũ khí ném–thu, hồi máu bằng hút máu, “đứng yên để mất dấu”

## 1. Khái niệm
Ruồi trâu cái (chỉ con cái hút máu) to như con bò, vác búa tạ rèn từ móng guốc. Kẻ đồ tể của đầm lầy: rạch – hút – đập. Không bao giờ bỏ đi khi bị đánh trả, cứ lùi rồi quay lại cắn tiếp.

## 2. Ngoại hình
| Mục | Mô tả |
|---|---|
| Kích thước | Thân 180×150 px, bay lơ lửng; búa: cán 160 px, đầu búa 90×70 |
| Hình khối | Thân mập lông lá, **mắt kép khổng lồ ánh cầu vồng sọc** chiếm nửa đầu, cánh trong suốt gân đen, vòi rạch như kéo |
| Màu | Xám tro – nâu, mắt xanh lục/tím ánh kim, đầu búa sắt gỉ đỏ máu |
| Báo máu diegetic | Bụng phình đỏ dần mỗi lần hút máu; P4 cánh rách, bay giật cục |
| Greybox | Elip xám `0x6b6b6b` 180×150 + 2 hình tròn mắt `0x40e0a0` + chữ nhật búa `0x8b2a1a` |

## 3. Chỉ số
| Thông số | Giá trị |
|---|---|
| HP | **N = 60** (600) — ít hơn vì khó chém trúng khi bay |
| Va chạm | không mất máu, chỉ đòn đánh mới gây sát thương (D-57) |
| Stagger | 8 nhát / 6 s → **rơi xuống sàn**, đập cánh 1500 ms |
| Độ cao bay mặc định | đáy thân ở y ≈ 330 (cách sàn 265 px) — với tới được khi nhảy chém |
| Đòn mở màn | S1 Búa Giáng · Sau stagger: luôn S5 Ziczac (bay lên lại) |

### Cơ chế riêng
1. **Hút máu:** đòn vòi (S4) hồi máu boss **3% maxHP/nhịp**, tổng hồi tối đa **8% maxHP mỗi pha**. Gây **Chảy máu** (kháng đông): 2 dmg/s × 4 s.
2. **Khóa mục tiêu theo chuyển động:** ruồi trâu bị hút bởi vật **tối, đang di chuyển**. Đòn có cờ `trackMoving` chỉ dò người chơi **nếu người chơi đang di chuyển** lúc chốt; đứng yên ≥ 400 ms ⇒ ruồi nhắm vào vị trí cuối ± 150 px ngẫu nhiên. HUD: mắt ruồi **lóe sáng** khi đã khóa.

## 4. Năm skill gốc (P1)

| # | Skill | Windup | Active | Recovery | Dmg | Đỡ? | Né |
|---|---|---|---|---|---|---|---|
| S1 | Búa Giáng | 700 dò + 250 chốt | rơi ~300 | 1000 (búa kẹt) | 22 / 12 | ✔ | Chạy khỏi cột cam, nhảy sóng |
| S2 | Lốc Búa Lăn | 600 | ~2000 | 700 | 18 | ✔ | Nhảy qua |
| S3 | Búa Bumerang | 500 | 1400 | 600 | 18 | ✔ | “Đi thấp – về cao”: nhảy lúc đi, đứng yên lúc về |
| S4 | Vòi Rạch Máu | 550 🟣 | 400 | 800 | 15 + chảy máu | ✘ | Bước khỏi đường lao |
| S5 | Vũ Điệu Ziczac | 3 × 350 | 3 × ~350 | 600 | 15 | ✔ | Đứng yên / di chuyển ngược |

### S1 — Búa Giáng `hammerSlam` · `trackMoving`
- Bay lên trên đầu người chơi (reposition `above`), **cột cam** dưới sàn bám người chơi 700 ms; mắt lóe ⇒ chốt; 250 ms sau thả rơi **1600 px/s**.
- Hitbox đầu búa 160×120, 22 dmg. Sóng chấn 2 bên: cao 80, 500 px/s, đi 350 px, 12 dmg.
- **Recovery 1000 ms:** búa cắm đất, ruồi giật búa lên — chém thoải mái.

### S2 — Lốc Búa Lăn `hammerSpin`
- Xoay búa quanh thân (windup 600, viền vàng, âm vù tăng dần), lao chéo xuống sàn rồi **lăn dọc sàn** 700 px/s một lượt từ tường tới tường.
- Hitbox khi lăn: 150×150 sát sàn ⇒ nhảy qua được (đỉnh nhảy 300).
- Chạm tường: nảy lên lại độ cao bay.

### S3 — Búa Bumerang `hammerThrow`
- Ném búa quỹ đạo elip: **lượt đi thấp** (tâm cách sàn 100 px, hitbox 110×90) ra tường xa; **lượt về cao** (tâm cách sàn 300 px).
- Quy tắc học được: *đi thấp ⇒ nhảy; về cao ⇒ đứng đất*. 18 dmg.
- **Không búa (1400 ms):** ruồi chỉ dùng được S4/S5 — từ P3 có 40% nối S4.

### S4 — Vòi Rạch Máu `bloodLance` (grab)
- Vòi duỗi ra, mắt lóe đỏ, **lóe tím** 550 ms. Hướng chốt cuối windup.
- Lao thẳng 1300 px/s, 500 px. Trúng = **bám**: 3 nhịp × 5 dmg, mỗi nhịp hồi boss 3%; + Chảy máu. Kết thúc: hất người chơi 200 px.
- Không đỡ được. Né: bước ra khỏi đường lao (đường lao vẽ vạch tím mờ trong 200 ms cuối windup).

### S5 — Vũ Điệu Ziczac `zigzagDash` · `trackMoving`
- 3 cú lao nối nhau giữa các điểm neo; mỗi cú windup 350 ms (mắt lóe), 1100 px/s, hitbox = thân.
- Đứng yên ⇒ ruồi lao lệch (mục 3.2). Chạy ⇒ ruồi dò chính xác. Bài học: **đứng im** là phòng thủ.

## 5. Đột biến theo máu

| Ngưỡng | Loại | Nội dung |
|---|---|---|
| **75%** | ⬆ Nâng cấp S1 | **Ba Búa Liên Hoàn** |
| **50%** | ➕ Skill mới | **S6 Trứng Trên Trần** (quái con, cap 4) |
| **25%** | ➕ Skill mới + cuồng nộ | **S7 Đầm Bùn Máu** + chảy máu 6 s |

### S1+ — Ba Búa Liên Hoàn (từ 75%)
- 3 cú giáng liên tiếp; dò 450 ms mỗi cú (cú 1 vẫn 700). Chỉ cú 3 kẹt búa (1000 ms).
- Sóng chấn cú 2–3 đi xa 500 px.

### S6 — Trứng Trên Trần `eggCeiling` (từ 50%)
- Bay sát trần (windup 600, viền vàng), đẻ **3 ổ trứng** ở x ngẫu nhiên cách nhau ≥ 300 px.
- Sau **4 s** mỗi ổ rơi 1 ấu trùng (vùng cam dưới ổ 600 ms trước khi rơi): 3 nhát chết, bò 100 px/s, vồ 10 dmg tầm 120 px.
- `minionCap: 4`.

### S7 — Đầm Bùn Máu `mudFlood` (từ 25%)
- Gầm, sàn trồi bùn ở **một nửa arena** (luân phiên trái/phải mỗi 6 s, cảnh báo nửa sắp ngập bằng bong bóng cam 1000 ms).
- Trong bùn: tốc chạy −35%, nhảy −20% (đỉnh ≈ 190 px — sóng chấn 80 px vẫn qua được).
- Ấu trùng lặn trong bùn: chỉ **ống thở** nhô lên (dấu hiệu vị trí), vồ lên 14 dmg.
- Cuồng nộ: idle min, chảy máu 4 s → 6 s.

## 6. Trọng số AI

| Skill | P1 | P2 | P3 | P4 | Cooldown | Ghi chú |
|---|---|---|---|---|---|---|
| S1 Búa Giáng | 3 | 3 | 3 | 3 | 2500 | |
| S2 Lốc Búa | 2 | 2 | 2 | 2 | 3500 | |
| S3 Bumerang | 2 | 2 | 2 | 2 | 3500 | far |
| S4 Vòi | 2 | 2 | 3 | 3 | 3000 | pity 4 |
| S5 Ziczac | 2 | 2 | 1 | 2 | 2500 | |
| S6 Trứng | – | – | 2 | 1 | 9000 | cap 4 |
| S7 Đầm Bùn | – | – | – | kích hoạt 1 lần, chạy nền tới hết trận | – | |

## 7. Asset list
Texture `boss.horsefly` · Anim `boss.horsefly.<anim>`:
`idle_hover`(6, loop) · `fly`(4, loop) · `slam_windup`(4) · `slam_drop`(2) · `hammer_stuck`(4, loop) · `spin`(6, loop) · `throw`(5) · `catch`(3) · `unarmed_hover`(6, loop) · `lance_windup`(4) · `lance_dash`(2) · `drain`(4, loop) · `zigzag`(3) · `lay_eggs`(6) · `roar`(8) · `stagger_ground`(4, loop) · `death`(10)
FX: `hammer`(xoay 8) · `shockwave` · `egg_cluster`(idle/hatch) · `maggot`(crawl/lunge) · `mud_surface`(loop) · `snorkel`(loop) · `blood_drip`.
SFX: `sfx.horsefly.{buzz_loop,eye_flash,slam,spin,throw,catch,lance,drain,lay,roar,death}`.

## 8. Checklist test
- [ ] Hồi máu S4 không vượt 8% maxHP/pha.
- [ ] `trackMoving`: người chơi đứng yên ≥ 400 ms ⇒ điểm ngắm lệch 0–150 px; đang chạy ⇒ đúng vị trí.
- [ ] S3: hitbox lượt đi tâm 100 px, lượt về tâm 300 px trên sàn.
- [ ] Trong bùn, đỉnh nhảy ≥ 150 px > sóng chấn 80 px.
- [ ] Không quá 4 ấu trùng.

## 9. Cảm hứng
- Hàm như kéo rạch da, nước bọt chống đông; chỉ con cái hút máu; cắn nhiều chỗ, bị xua vẫn quay lại. [MSD Vet](https://www.msdvetmanual.com/veterinary/integumentary-system/flies/horse-flies-and-deer-flies), [MDC](https://mdc.mo.gov/discover-nature/field-guide/horse-deer-flies-tabanids)
- Bị hút bởi vật to, tối, đang chuyển động; mắt kép sọc ánh kim. [MDC](https://mdc.mo.gov/node/219250), [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC10088525/)
- Đẻ ổ trứng trên lá sát mặt nước; ấu trùng săn mồi trong bùn, thở bằng ống ở đuôi. [UF/IFAS](https://ask.ifas.ufl.edu/IN155), [MSD Vet](https://www.msdvetmanual.com/integumentary-system/flies/horse-flies-and-deer-flies)
- Game: Last Judge (Silksong) — bay lơ lửng rồi giáng vào vị trí người chơi, ném–thu vũ khí; Savage Beastfly — độ cao bay là tín hiệu chiêu; Gruz Mother — đập trần–sàn. [HKW Last Judge](https://hollowknight.wiki/w/Last_Judge), [HKW Savage Beastfly](https://hollowknight.wiki/w/Savage_Beastfly)
