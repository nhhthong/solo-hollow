# Boss 05 — Huỳnh Mẫu Đèn Tàn (Firefly Matriarch)

> **Bản thiết kế cũ.** Code và hình đã gỡ khỏi game để thiết kế lại (D-61); bản cuối ở commit `4b5b19d`.

`id: firefly` · Độ phức tạp ★★★★★ · Boss cuối · Dạy: đọc **mã chớp sáng**, chiến đấu trong bóng tối, kiên nhẫn chọn thời điểm đánh

## 1. Khái niệm
Đom đóm mẹ — kẻ săn mồi giả tiếng gọi (kiểu *Photuris* “femme fatale”): nàng chớp đèn bắt chước tín hiệu của loài khác để dụ con mồi rồi ăn thịt, ăn cả độc tố của chúng để máu mình thành độc. Đèn bụng là ngôn ngữ: **mỗi chiêu có một mã chớp riêng**. Đom đóm trưởng thành sống ngắn — về cuối trận đèn nàng **cháy tàn dần**.

## 2. Ngoại hình
| Mục | Mô tả |
|---|---|
| Kích thước | Thân 170 px dài, bay; **đèn bụng 80×70 px** là nguồn sáng chính của arena |
| Hình khối | Đầu nhỏ dưới mai khiên ngực (pronotum) như mũ trùm, đôi râu dài cong, cánh cứng mở + cánh màng mờ, đèn bụng phân đốt |
| Màu | Thân nâu đen, khiên ngực viền hồng–cam, đèn vàng chanh lạnh `#d8ff60`; P4 đèn ngả **đỏ** khi máu độc |
| Báo máu diegetic | Đèn bụng **mờ dần theo pha** (P1 100% → P4 45%) ⇒ arena tối dần theo |
| Greybox | Elip nâu `0x3a2a1a` 170×90 + hình tròn đèn `0xd8ff60` có glow (texture `soft` có sẵn trong repo) |

## 3. Chỉ số
| Thông số | Giá trị |
|---|---|
| HP | **N = 60** (600) |
| Va chạm | không mất máu, chỉ đòn đánh mới gây sát thương (D-57) |
| Stagger | 9 nhát / 6 s → đèn tắt phụt, rơi xuống sàn 1500 ms (arena tối hẳn, chỉ còn đom đóm nhỏ) |
| Ánh sáng nền | P1: arena mờ (ambient 0.6). Đèn của nàng = vùng sáng r 400 px quanh nàng |
| Đòn mở màn | S1 Tia Lạnh · Sau stagger: luôn S3 Lao Sáng |

### Cơ chế riêng — **Mã chớp** (telegraph = ngôn ngữ ánh sáng)
Trước mỗi chiêu, đèn bụng phát **mã** (đồng thời phát **âm chirp** tương ứng — người khó nhìn vẫn chơi được). Mã **là** phần đầu windup.

| Mã | Mẫu (ms bật/tắt) | Chiêu |
|---|---|---|
| ▬ 1 dài | 600 sáng | S1 Tia Lạnh |
| ● ● 2 ngắn | 150/250/150 | S2 Bầy Đồng Bộ |
| ● ● ● 3 ngắn | 150/300/150/300/150 | S3 Lao Sáng |
| ▬ ● dài–ngắn | 500/250/150 | S4 Mồi Nhử |
| ◢ sáng dần | fade-in 800, không chớp | S5 Ấu Trùng |

**An toàn quang mẫn (bắt buộc):** không vượt **3 lần chớp/giây**; không flash toàn màn hình > 1 lần/giây; tùy chọn `reduceFlashes` trong settings thay chớp bằng thay đổi kích thước/biểu tượng.

## 4. Năm skill gốc (P1)

| # | Skill | Mã + windup | Active | Recovery | Dmg | Đỡ? | Né |
|---|---|---|---|---|---|---|---|
| S1 | Tia Lạnh | 600 + 500 vạch | 400 | 700 | 18 | ✔ | Đứng giữa 2 tia |
| S2 | Bầy Đồng Bộ | 550 | 6000 (nền) | 400 | 10 / chớp | ✔ | Tránh xa đốm sáng lúc sắp chớp |
| S3 | Lao Sáng | 1050 + 350/lần | 3 × 300 | 800 | 20 + 10 vệt | ✔ | Chạy ngang khỏi đường lao |
| S4 | Mồi Nhử | 900 | đến khi nổ/bị phá | 500 | 16 | ✘ (nổ) | Chém vỡ mồi từ xa |
| S5 | Ấu Trùng Phát Quang | 800 | quái con | 600 | 3/s + chậm | – | Nhảy 2 lần / chém 2 nhát để gỡ |

### S1 — Tia Lạnh `coldBeams`
- Mã ▬. Bay lên giữa arena. **5 tia** tỏa xuống từ thân (góc đều trong nửa dưới 180°), vạch cam mảnh preview 500 ms, rồi bắn 400 ms, rộng 40 px. 18 dmg.
- Khe giữa 2 tia trên sàn ≥ 180 px.
- Ánh sáng lạnh: **không** gây bỏng/DoT (chi tiết thiết kế có chủ ý).

### S2 — Bầy Đồng Bộ `syncSwarm`
- Mã ●●. Gọi **10 đốm đom đóm** trôi chậm (40 px/s) khắp arena trong 6 s (chạy nền, nàng tiếp tục dùng chiêu khác).
- Mỗi **1200 ms** cả bầy **chớp đồng loạt**: 300 ms trước đó các đốm sáng dần (preview), rồi mỗi đốm thành hitbox r = 40 trong 200 ms. 10 dmg.
- Đốm bị chém vỡ (1 nhát).

### S3 — Lao Sáng `lanternDash`
- Mã ●●●. 3 cú lao xuyên qua vị trí người chơi (chốt ở cuối mỗi windup 350 ms), 1400 px/s, 20 dmg thân.
- Để lại **vệt sáng** tồn tại 600 ms (10 dmg, cao 60 px) ⇒ không được chạy ngược qua vệt ngay.

### S4 — Mồi Nhử `lureLights` (femme fatale)
- Mã ▬●. Thả **3 quả cầu sáng màu san hô `#FF7F50`** — **cùng màu thanh máu của người chơi** (bắt chước tín hiệu “hồi máu”).
- Trôi về phía người chơi 120 px/s. Trong bán kính 150 px ⇒ châm ngòi: vòng tròn đỏ co lại 500 ms ⇒ nổ r = 150, **16 dmg phá thủ**.
- Chém trúng 1 nhát ⇒ vỡ an toàn **+ hồi 3 HP** cho người chơi (thưởng cho người đọc được bẫy).

### S5 — Ấu Trùng Phát Quang `glowworms`
- Mã ◢. 3 ấu trùng (2 nhát chết) bò dọc sàn 150 px/s về phía người chơi.
- Chạm ⇒ **bám lưng**: 3 dmg/s + chậm 30% cho tới khi người chơi **nhảy 2 lần** hoặc **chém 2 nhát** (ấu trùng rơi ra, choáng 1 s).
- `minionCap: 3`.

## 5. Đột biến theo máu

| Ngưỡng | Loại | Nội dung |
|---|---|---|
| **75%** | ➕ Skill mới | **S6 Chu Kỳ Tắt Đèn** (bóng tối định kỳ) |
| **50%** | ⬆ Nâng cấp S2 | **Sóng Tiếp Sức**: 18 đốm, chớp lan như sóng |
| **25%** | ➕ Skill mới + passive | **S7 Máu Độc** + **Đèn Tàn** (tự mất máu, enrage) |

### S6 — Chu Kỳ Tắt Đèn `blackout` (từ 75%)
- Kích hoạt **mỗi 15 s** (nền): đèn nàng nháy 3 lần chậm (1 Hz) rồi **tắt** 5 s.
- Trong tối: ambient 0.15; người chơi có vầng sáng r 180 px; nàng chỉ hiện **đôi mắt**; **mã chớp vẫn hiện** (là nguồn sáng duy nhất ⇒ chỉ đọc được chiêu qua mã).
- Trong tối nàng chỉ dùng S3 và S4 (mồi nhử trong bóng tối = cám dỗ thật sự).

### S2+ — Sóng Tiếp Sức (từ 50%)
- 10 → **18 đốm**, xếp thành 3 hàng ngang.
- Chớp không đồng loạt nữa mà **lan như sóng** từ một phía tường sang phía kia **900 px/s** (preview: đốm sáng dần theo thứ tự). Né bằng cách chạy cùng chiều sóng hoặc nhảy qua hàng thấp.

### S7 — Máu Độc `toxicBlood` + passive **Đèn Tàn** (từ 25%)
- **S7:** bay vòng nuốt mọi đốm/ấu trùng còn lại (mỗi con +1 s thời lượng). Đèn chuyển **đỏ**.
- Khi đèn đỏ (2.5 s bật / 3 s tắt, luân phiên): chém trúng nàng ⇒ **phun máu độc ngược** 6 dmg vào người chém (phản xạ chảy máu tự vệ). Chỉ đánh trong pha đèn vàng.
- **Đèn Tàn (passive P4):** nàng mất **0.4% maxHP/s** (đèn cháy cạn); đèn mờ dần ⇒ arena tối dần. Sinh tồn cũng là chiến thắng, nhưng chậm. Idle giữa đòn ở mức tối thiểu.
- Khi HP ≤ 5%: chiêu kết “**Lóe Cuối**” 1 lần — mã ▬▬▬ (3 dài, 1 Hz), vòng sáng nổ toàn arena **trừ vùng bóng tối sau lưng nàng** (vùng an toàn hiện rõ 1500 ms), 30 dmg; sau đó nàng kiệt sức 3 s (cửa sổ kết liễu).

## 6. Trọng số AI

| Skill | P1 | P2 | P3 | P4 | Cooldown | Ghi chú |
|---|---|---|---|---|---|---|
| S1 Tia Lạnh | 3 | 2 | 2 | 2 | 3000 | |
| S2 Bầy | 2 | 2 | 3 | 2 | 8000 | không chồng 2 bầy |
| S3 Lao Sáng | 3 | 3 | 3 | 3 | 2500 | |
| S4 Mồi Nhử | 2 | 2 | 2 | 2 | 5000 | |
| S5 Ấu Trùng | 2 | 2 | 1 | 1 | 7000 | cap 3 |
| S6 Tắt Đèn | – | nền / 15 s | nền | nền | – | |
| S7 Máu Độc | – | – | – | 1 lần khi vào P4 | – | |

## 7. Asset list
Texture `boss.firefly` · Anim `boss.firefly.<anim>`:
`hover`(6, loop) · `fly`(4, loop) · `code_flash`(dùng **tween alpha/scale trên sprite đèn riêng**, không cần khung) · `beam_cast`(5) · `summon`(5) · `dash_windup`(3) · `dash`(2) · `lure_release`(5) · `larva_spawn`(4) · `lights_out`(4) · `eyes_only`(2, loop) · `devour`(6, loop) · `toxic_glow`(4, loop) · `final_flare`(8) · `exhausted`(4, loop) · `transform`(8) · `stagger_fall`(4, loop) · `death`(12)
Sprite tách: `boss.firefly.lantern` (lớp đèn để tint/alpha riêng).
FX: `beam` · `mote`(idle/flash) · `light_trail` · `lure_orb`(idle/arm/explode) · `glowworm`(crawl/latch) · `toxic_splash` · `light_mask` (render texture / mask bóng tối).
SFX: `sfx.firefly.{chirp_long,chirp_short,chirp_rise,beam,swarm_sync,dash,lure,lure_arm,explode,latch,lights_out,devour,flare,death}`.

**Ghi chú kỹ thuật bóng tối (greybox):** lớp đen phủ toàn màn hình + `RenderTexture` xóa (erase) các vòng sáng (đèn nàng, người chơi, đốm) mỗi frame. Đủ cho greybox; tối ưu ở M4.

## 8. Checklist test
- [ ] Mỗi skill gắn đúng 1 mã; 2 skill không trùng mã.
- [ ] Mọi mã ≤ 3 chớp/giây; `reduceFlashes` thay chớp bằng biểu tượng.
- [ ] Trong tối: mã chớp vẫn render trên lớp tối.
- [ ] S4: chém vỡ mồi ⇒ +3 HP; nổ ⇒ 16 dmg bỏ qua khiên.
- [ ] Ấu trùng bám: gỡ sau đúng 2 lần nhảy hoặc 2 nhát chém.
- [ ] P4: HP boss giảm 0.4%/s; “Lóe Cuối” chạy đúng 1 lần ở ≤ 5%.
- [ ] Phản độc chỉ khi đèn đỏ.

## 9. Cảm hứng
- Mỗi loài đom đóm có nhịp chớp riêng; ánh sáng từ luciferin + luciferase + oxy (mã chớp). [NPS](https://www.nps.gov/grsm/learn/nature/firefly-flash-patterns.htm)
- *Photinus carolinus* chớp đồng bộ thành chùm rồi tối, ở mật độ cao chùm chớp lan như tiếp sức (S2, S2+, S6). [Wikipedia](https://en.wikipedia.org/wiki/Photinus_carolinus), [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC8262802)
- *Photuris* cái bắt chước tín hiệu trả lời của loài khác để dụ con đực rồi ăn thịt, và lấy độc tố lucibufagin từ con mồi; đom đóm “chảy máu phản xạ” khi bị tấn công (S4, S7). [PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC23257), [The Conversation](https://theconversation.com/why-some-fireflies-become-femme-fatales-in-their-race-for-survival-91252)
- Ấu trùng đom đóm săn ốc: bám lên vỏ, cắn tiêm dịch làm tê và tiêu hóa (S5). [MDPI Toxins](https://mdpi.com/2072-6651/16/6/272)
- Ánh sáng lạnh, rất ít năng lượng thành nhiệt (S1 không gây bỏng; con số % cụ thể giữa các nguồn không thống nhất). [UWM](https://uwm.edu/field-station/?p=5762)
- Đom đóm trưởng thành chỉ sống vài tuần (Đèn Tàn). [NPS](https://www.nps.gov/grsm/learn/nature/fireflies.htm)
- Game: Absolute Radiance (bộ chiêu ánh sáng ngẫu nhiên, arena đổi theo pha), Uumuu (sét tại vị trí người chơi), NKG (máu boss báo bằng tín hiệu trong cảnh), Last Judge (chiêu tuyệt vọng rồi kiệt sức). [HKW Absolute Radiance](https://hollowknight.wiki/w/Absolute_Radiance), [HKW Uumuu](https://hollowknight.wiki/w/Uumuu), [HKW Last Judge](https://hollowknight.wiki/w/Last_Judge)
