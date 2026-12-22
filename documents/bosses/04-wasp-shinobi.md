# Boss 04 — Ảnh Châm Nhẫn Giả (Wasp Shinobi)

> **Bản thiết kế cũ.** Code và hình đã gỡ khỏi game để thiết kế lại (D-61); bản cuối ở commit `4b5b19d`.

`id: wasp` · Độ phức tạp ★★★★ · Dạy: phân biệt thật/giả, quản lý trạng thái (đánh dấu, mù, ký sinh), phản ứng sau lưng

## 1. Khái niệm
Ong vò vẽ cái — sát thủ của tổ giấy. Ngòi chích là ống đẻ trứng biến đổi nên đâm được nhiều lần, không mất ngòi. Chiến thuật ninja: phi châm, khói giấy, phân thân (bắt chước như cách côn trùng vô hại giả dạng ong). Trận đấu chia theo kiểu đột kích của ong bắp cày: **Săn → Đánh dấu → Tàn sát → Chiếm tổ**.

## 2. Ngoại hình
| Mục | Mô tả |
|---|---|
| Kích thước | Thân 150 px cao (thon, nhỏ hơn Ant Knight một chút), sải cánh 200 px |
| Hình khối | Eo thắt, bụng sọc vàng–đen nhọn ngòi, khăn bịt mặt + khăn choàng giấy rách bay, 2 tay cầm kunai-ngòi, 2 tay ôm cuộn giấy |
| Màu | Vàng hổ phách – đen, khăn choàng màu giấy tổ ong (be xám) |
| Báo máu diegetic | Khăn choàng ngắn dần (rách); P4 cánh rung nhanh, sọc bụng phát sáng |
| Greybox | Hình thoi vàng `0xe0b020` 100×150 sọc đen + tam giác ngòi |

## 3. Chỉ số
| Thông số | Giá trị |
|---|---|
| HP | **N = 55** (550) — nhanh, khó bắt |
| Va chạm | không mất máu, chỉ đòn đánh mới gây sát thương (D-57) |
| Stagger | 8 nhát / 6 s → **vỡ thành bầy ong nhỏ** bay tán loạn 1500 ms (con có viền đỏ là thật, chém con đó tính sát thương) |
| Đòn mở màn | S1 Phi Châm · Sau stagger: luôn S2 Bổ Nhào |
| Trạng thái | Bay lượn, bám tường, đứng đất ngắn |

### Cơ chế riêng — “Bóng thật”
**Chỉ con thật có bóng đổ trên sàn** (ellipse như `scene.shadow` của người chơi). Phân thân không có bóng (P1–P2) / bóng nhấp nháy (P3+). Phân thân: 1 nhát là tan, gây sát thương thấp hơn.

## 4. Năm skill gốc (P1)

| # | Skill | Windup | Active | Recovery | Dmg | Đỡ? | Né |
|---|---|---|---|---|---|---|---|
| S1 | Phi Châm | 450 | đạn bay | 500 | 10 / kim | ✔ | Đứng vào khe / đỡ |
| S2 | Bổ Nhào Chích | 400 reposition + 450 | ~400 | 700 (ngòi cắm) | 18 | ✔ | Chạy ngang |
| S3 | Khói Giấy | 300 | 600 ẩn + 450 | 600 | 16 | ✔ | Quay đỡ / nhảy |
| S4 | Phân Thân | 600 | 3 × lao, lệch 300 | 800 | 18 thật / 12 giả | ✔ | Nhìn bóng |
| S5 | Phun Nọc Mù | 500 | nón 2500 | 600 | 4 / 0.5 s + mù | ✘ | Rời nón |

### S1 — Phi Châm `stingerFan`
- Lơ lửng, kéo tay ra sau (viền vàng 450 ms), phóng **5 kim** hình quạt, mỗi kim lệch **12°**, 900 px/s, ngắm người chơi.
- Ở cự ly 600 px khe giữa 2 kim ≈ 125 px ⇒ đứng giữa khe được (người chơi rộng 72 px).
- Kim cắm sàn 1.5 s rồi biến mất (không gây sát thương khi cắm).

### S2 — Bổ Nhào Chích `diveSting`
- Reposition lên góc trần gần người chơi nhất (400 ms), viền vàng 450 ms, **vạch chéo mờ** chỉ hướng (chốt cuối windup).
- Lao chéo 1500 px/s xuống sàn, hitbox thân 80×120. 18 dmg.
- **Recovery 700 ms:** ngòi cắm sàn — cửa sổ phạt chính.

### S3 — Khói Giấy `smokeVanish`
- Ném bom giấy tại chỗ: mây khói 300 px (che tầm nhìn), biến mất 600 ms.
- Hiện ra **sau lưng người chơi** 150 px kèm âm “vụt” (tín hiệu âm thanh bắt buộc) → windup 450 (viền vàng) → chém 16.
- Né: quay người đỡ, hoặc nhảy qua đầu ong.

### S4 — Phân Thân `cloneDive`
- Viền vàng 600 ms, tách ra **2 phân thân** (tổng 3) ở 3 điểm trên trần.
- Cả 3 thực hiện S2 lần lượt, cách nhau 300 ms; thứ tự ngẫu nhiên.
- Thật: 18 dmg, có bóng. Giả: 12 dmg, không bóng, 1 nhát tan.
- Kết thúc: phân thân còn lại tan thành khói giấy.

### S5 — Phun Nọc Mù `venomMist`
- Cong bụng chĩa ngòi (viền vàng 500 ms), phun **nón sương nọc** 400 px phía trước, tồn tại 2.5 s.
- Trong sương: 4 dmg / 0.5 s. **Mù**: viền tối quanh màn hình (vignette, tầm nhìn bán kính 260 px quanh người chơi) kéo dài 3 s sau khi rời sương.

## 5. Đột biến theo máu

| Ngưỡng | Loại | Nội dung |
|---|---|---|
| **75%** | ➕ Skill mới | **S6 Châm Báo Động** — đánh dấu pheromone, gọi ong lính |
| **50%** | ⬆ Nâng cấp S4 | **Vạn Ảnh**: 4 phân thân, phân thân phi kim, bóng giả nhấp nháy |
| **25%** | ➕ Skill mới + cuồng nộ | **S7 Ký Sinh Châm** (2 nhịp) + tốc độ ×1.15 |

### S6 — Châm Báo Động `alarmMark` (từ 75%)
- 1 kim đơn, windup **350 ms** (viền vàng + mùi pheromone: hạt cam bay), 1300 px/s.
- Trúng: 8 dmg + **Đánh Dấu** 6 s (người chơi phát sáng cam).
- Khi bị đánh dấu: kim S1 **dò nhẹ** (quay tối đa 60°/s); ong chúa gọi **2 ong lính** (1 nhát chết, lao chích 8 dmg, `minionCap: 3`).
- **Xóa dấu:** đỡ trúng 1 kim (khiên `blockHold`) hoặc chờ hết giờ.

### S4+ — Vạn Ảnh (từ 50%)
- Phân thân 2 → **4** (tổng 5); mỗi phân thân phi **1 kim** trước khi bổ nhào.
- Phân thân có **bóng giả nhấp nháy** 3 Hz; bóng thật đứng yên ⇒ vẫn phân biệt được nhưng phải nhìn kỹ.

### S7 — Ký Sinh Châm `parasiteSting` (từ 25%)
- **Nhịp 1:** lóe tím 450 ms, lao ngắn 350 px, chích thân: 10 dmg + **Tê liệt nhẹ** (tốc chạy −40%, 2 s).
- **Nhịp 2** (chỉ khi nhịp 1 trúng, 600 ms sau, lóe tím lại): chích đầu: 12 dmg + **Rối loạn**: trái/phải đảo ngược 2.5 s (icon xoắn trên đầu người chơi, đảo cả joystick cảm ứng).
- Không đỡ được. Né nhịp 1 là không có nhịp 2.
- **Cuồng nộ “Chiếm tổ”:** 2 tổ giấy mọc trên tường trái/phải (mỗi tổ 6 nhát phá), mỗi tổ sinh 1 ong lính / 8 s (vẫn tôn trọng cap 3).

## 6. Trọng số AI

| Skill | P1 | P2 | P3 | P4 | Cooldown | Ghi chú |
|---|---|---|---|---|---|---|
| S1 Phi Châm | 3 | 3 | 2 | 2 | 2000 | far/mid |
| S2 Bổ Nhào | 3 | 3 | 3 | 3 | 1800 | |
| S3 Khói Giấy | 2 | 2 | 2 | 2 | 4000 | |
| S4 Phân Thân | 1 | 2 | 3 | 3 | 7000 | pity 6 |
| S5 Phun Nọc | 2 | 1 | 1 | 1 | 6000 | near |
| S6 Báo Động | – | 3 | 2 | 2 | 5000 | |
| S7 Ký Sinh | – | – | – | 3 | 5000 | |

Combo: S3 → nếu người chơi đỡ được ⇒ 50% nối S5 (phun vào người đang đứng đỡ).

## 7. Asset list
Texture `boss.wasp` · Anim `boss.wasp.<anim>`:
`hover`(4, loop) · `fly`(4, loop) · `throw`(5) · `dive_windup`(3) · `dive`(2) · `stuck`(4, loop) · `smoke_throw`(4) · `appear_slash`(5) · `clone_split`(6) · `spray`(5, loop) · `mark_throw`(3) · `summon`(5) · `parasite_lunge`(4) · `parasite_sting`(3) · `wall_cling`(3, loop) · `transform`(8) · `stagger_swarm`(6, loop) · `death`(10)
FX: `stinger` · `paper_smoke` · `venom_mist`(loop) · `pheromone_mark` · `soldier_wasp`(fly/dive) · `paper_nest`(idle/hit/break) · `clone_dissolve` · `shadow`.
SFX: `sfx.wasp.{buzz_loop,throw,dive,stick,smoke,whoosh,slash,spray,mark,summon,parasite,roar,death}`.

## 8. Checklist test
- [ ] Đúng 1 thực thể có `isReal = true` và có bóng ổn định ở mọi lúc S4.
- [ ] Khe quạt kim ở 600 px ≥ 120 px.
- [ ] Đánh dấu: hết 6 s hoặc đỡ trúng kim ⇒ mất dấu; kim dò chỉ khi có dấu.
- [ ] S7 nhịp 2 chỉ chạy nếu nhịp 1 trúng; Rối loạn đảo cả bàn phím lẫn `stickInput`.
- [ ] Ong lính ≤ 3.
- [ ] Bóng giả nhấp nháy ≤ 3 Hz, **không flash toàn màn hình**.

## 9. Cảm hứng
- Ong vò vẽ chích nhiều lần; ngòi là ống đẻ trứng biến đổi nên chỉ con cái chích. [Wikipedia: Hornet](https://en.wikipedia.org/wiki/Hornet)
- Nọc của ong bắp cày chứa chất bay hơi làm **pheromone báo động** gọi đồng loại tấn công (S6). [UCSD (Cheng et al. 2017)](https://labs.biology.ucsd.edu/nieh/papers/Chengetal2017.pdf)
- Một số loài ong phun sương nọc; có ca tổn thương mắt do nọc ong bắp cày chân vàng (S5). [Springer](https://link.springer.com/doi/10.1007/BF01995317), [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7662492)
- Ong bắp cày khổng lồ đột kích tổ ong theo 3 giai đoạn săn – tàn sát – chiếm tổ (khung pha). [WSU](https://wpcdn.web.wsu.edu/wp-ecommerce/uploads/sites/2/product-4552-sku-FS347E.pdf)
- Tổ giấy làm từ sợi gỗ nhai trộn nước bọt (bom khói giấy, tổ trên tường). [MDC](https://mdc.mo.gov/discover-nature/field-guide/paper-wasps)
- Bắt chước kiểu Bates: côn trùng vô hại giả dạng ong (phân thân). [Wikipedia: Wasp](https://en.wikipedia.org/wiki/Wasp)
- Ong ngọc chích gián 2 lần (ngực rồi não) biến gián thành “zombie” bị dắt đi (S7). [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC7845449)
- Game: Hornet (Needle Throw ném–thu, Aerial Lunge bám tường, Parry), Hive Knight (dịch chuyển chém sau lưng, bầy ong có giới hạn), NKG (vỡ thành bầy dơi khi stagger, con mắt đỏ là thật). [HKW Hornet Sentinel](https://hollowknight.wiki/w/Hornet_Sentinel), [HKW Hive Knight](https://hollowknight.wiki/w/Hive_Knight), [HKW NKG](https://hollowknight.wiki/w/Nightmare_King_Grimm)
