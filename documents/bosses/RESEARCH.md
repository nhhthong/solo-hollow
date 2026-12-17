# Research notes — boss design (Dec 2026)

Tóm tắt từ 3 hướng nghiên cứu song song. Tên chiêu trên hollowknight.wiki (HKW) nhiều khi do wiki tự đặt, không phải tên chính thức. Mục đánh **[chưa xác minh]** = chỉ có nguồn phụ hoặc nguồn mâu thuẫn.

## 1. Bài học từ Hollow Knight / Silksong

| Bài học | Ví dụ | Áp dụng |
|---|---|---|
| Thêm 1 chiêu ở ngưỡng máu | Pure Vessel thêm Focus ở 66%, Void Tendrils ở 33% | Đột biến 75/50/25 |
| Nâng cấp chiêu cũ | Moorwing ném lưỡi ×2 sau 65%; Lace Double Lunge | S1+ beetle, S1+ horsefly, S1+ frog, S4+ wasp, S2+ firefly |
| Chiêu tuyệt vọng + kiệt sức | Last Judge “Judgement” ở 216 HP rồi kiệt sức; Dung Defender Zeal ở 50% | “Lóe Cuối” firefly |
| Đòn mở màn cố định, chống lặp ≤ 2 lần, pity counter | Bell Beast | README §1.4 |
| Giới hạn quái con | Zote không nhổ nếu ≥ 3 Zoteling; Lost Kin tối đa 6 bóng | `minionCap` |
| Chọn đòn trước rồi mới di chuyển (Silksong) thay vì chọn theo vị trí (HK) | Team Cherry qua GamesRadar | `reposition` |
| Stagger theo số nhát (HK 9–19), có trần sát thương khi stagger | NKG trần 50 dmg khi stagger | README §1.3 |
| Báo máu trong cảnh | NKG: tim nền đập nhanh ở 75%, mắt đỏ ở 50% | Mục “Báo máu diegetic” mỗi boss |
| Tín hiệu: lóe vũ khí/thân, tiếng gầm/cười, dấu trên sàn, tư thế | Widow lóe vuốt + tiếng “pop”; Savage Beastfly bay thấp = quét, cao = đập | README §1.5 |
| Báo hiệu dài theo mức nguy hiểm; trộn mẫu đơn giản thay vì mẫu mới | GMTK (Cuphead) | Windup tối thiểu 350/700 ms |
| Quái con nên theo mẫu học được, tránh độc lập may rủi | phân tích blog (scoutski) | Ấu trùng có tín hiệu cam/ống thở |
| Biến thể khó | Godhome: Attuned / Ascended (×2 dmg) / Radiant (chết 1 đòn) | `DIFFICULTY` |

Số liệu frame chính thức: không tìm thấy nguồn chính thức nào; chỉ có Pure Vessel Void Tendrils (windup ~0.75 s), Parry 0.5 s. Mọi số ms trong tài liệu này là **thiết kế đề xuất**, cần chỉnh khi chơi thử (M2).

Nguồn: [Pure Vessel](https://hollowknight.wiki/w/Pure_Vessel) · [NKG](https://hollowknight.wiki/w/Nightmare_King_Grimm) · [Mantis Lords](https://hollowknight.wiki/w/Mantis_Lords) · [Hornet Sentinel](https://hollowknight.wiki/w/Hornet_Sentinel) · [Hive Knight](https://hollowknight.wiki/w/Hive_Knight) · [Dung Defender](https://hollowknight.wiki/w/Dung_Defender) · [Absolute Radiance](https://hollowknight.wiki/w/Absolute_Radiance) · [Uumuu](https://hollowknight.wiki/w/Uumuu) · [Lace](https://hollowknight.wiki/w/Lace) · [Last Judge](https://hollowknight.wiki/w/Last_Judge) · [Bell Beast](https://hollowknight.wiki/w/Bell_Beast) · [Moorwing](https://hollowknight.wiki/w/Moorwing) · [Savage Beastfly](https://hollowknight.wiki/w/Savage_Beastfly) · [Widow](https://hollowknight.wiki/w/Widow) · [Groal](https://hollowknight.wiki/w/Groal_the_Great) · [Hall of Gods](https://hollowknight.wiki/w/Hall_of_Gods) · [Combat (HK)](https://hollowknight.wiki/w/Combat_(Hollow_Knight)) · [GamesRadar — cách boss Silksong chọn đòn](https://www.gamesradar.com/games/platformer/compared-to-hollow-knight-silksong-reworked-how-the-bosses-pick-their-attacks-and-suddenly-i-realize-why-i-got-crushed-so-often) · [Boss design analysis](https://scoutski.github.io/posts/boss-design/)

## 2. Sinh học → cơ chế
Chi tiết + link nằm ở mục **Cảm hứng** cuối mỗi file boss. Số liệu yếu, **không dùng làm lore khẳng định**: Hercules nâng 850× thân [chưa xác minh], ruồi trâu 145 km/h [chưa xác minh, bị tranh cãi], ong bắp cày giết 40 ong/phút [số liệu phổ thông], % nhiệt thất thoát của đom đóm [các nguồn lệch nhau].

## 3. Phaser
- Repo dùng `phaser 3.80.1`. Phaser 4 đã stable (4.3.0, 10/12/2026) — [phaser.io/download/phaser4](https://www.phaser.io/download/phaser4). Không migrate trong đợt boss.
- Arcade Physics đủ cho kiểu HK; hitbox đòn = zone riêng + `physics.add.overlap`; đòn 1 frame dùng `physics.overlapRect` / `Phaser.Geom.Intersects.*`.
- Aseprite: `load.aseprite` + `anims.createFromAseprite`; tên tag = key anim. [docs.phaser.io — Animations](https://docs.phaser.io/phaser/concepts/animations)
- Hit-stop 50–120 ms (trần ~150 ms) là hướng dẫn phổ biến, không phải chuẩn chính thức.
- Kiến trúc: FSM (Intro → Idle/Reposition → Attack → Recover → Stagger → PhaseTransition → Dead) + bộ lập lịch đòn có trọng số; HK gốc dựng bằng PlayMaker FSM. [Ludonauta devlog](https://ludonauta.itch.io/platformer-essentials/devlog/1089921/hollow-knight-inspired-boss-fight-in-godot-4), [Subsideria attack manager](https://www.moddb.com/tutorials/how-i-created-the-attack-management-system-for-the-final-boss-of-subsideria)
