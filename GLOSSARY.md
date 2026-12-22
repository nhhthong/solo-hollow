# Ant Knight

Trận đấu 2D giữa Ant Knight (người chơi) và các boss trong một arena sàn phẳng.

## Trận boss

**Arena**:
Vùng chơi được của trận: cả phòng, từ x 0 đến 1800 trên sàn `groundY 595`, không có bục.
_Avoid_: map, màn

**Tường arena**:
Hai mép trái/phải của arena (giới hạn vật lý `playMinX`/`playMaxX`); là chỗ đòn lao “va tường”. Không phải hình vẽ trong ảnh nền.
_Avoid_: cột, vách

**Pha**:
Một dải máu của boss: P1 100–75%, P2 75–50%, P3 50–25%, P4 25–0%.
_Avoid_: giai đoạn (dùng cho đòn), stage

**Đột biến**:
Thay đổi bộ đòn của boss chạy đúng một lần khi máu chạm ngưỡng 75/50/25%: thêm skill hoặc nâng cấp skill cũ.
_Avoid_: mutation trong văn bản tiếng Việt, power-up

**Giai đoạn đòn**:
Ba khúc thời gian của một đòn boss: windup (báo hiệu), active (có hitbox), recovery (cửa sổ trừng phạt).
_Avoid_: pha (đã dành cho dải máu)

**Báo hiệu**:
Tín hiệu hình và âm trong windup, có màu cố định theo loại đòn (vàng thường, đỏ phá thủ, tím grab, cam vùng).
_Avoid_: telegraph khi viết tiếng Việt, cảnh báo

**Phá thủ**:
Đòn mà giữ khiên (`blockHold`) không giảm sát thương.
_Avoid_: unblockable, xuyên giáp

**Grab**:
Đòn bắt giữ người chơi, gây sát thương theo nhịp rồi thả hoặc ném.
_Avoid_: kẹp, bám (chỉ dùng làm tên chiêu)

**Bị khống chế**:
Trạng thái người chơi mất điều khiển trong một khoảng ms do bị hất, đẩy, kẹp hoặc ném.
_Avoid_: stun (dễ lẫn với stagger của boss)

**Stagger**:
Boss choáng 1500 ms sau khi nhận đủ số nhát trong 6 s.
_Avoid_: choáng của người chơi

**Nhát**:
Một lần chém trúng của người chơi, 10 sát thương; máu boss ghi bằng số nhát N.
_Avoid_: hit point, đòn (dành cho boss)

**Đỡ hoàn hảo** (perfect block):
Đòn đỡ được trúng vào lúc khiên đang giơ lên (`blockIn`) sau khi khiên đã nghỉ đủ lâu: không mất máu, hồi thủ, mở phản đòn.
_Avoid_: parry, né hoàn hảo

**Phản đòn** (riposte):
Nhát trúng đầu tiên trong 2 s sau một lần đỡ hoàn hảo, sát thương gấp ba.
_Avoid_: counter (đã dùng cho đòn đỡ-phản của boss)

**Chiến lợi phẩm** (trophy):
Thứ boss để lại khi bị hạ lần đầu; hiệp sĩ mang một cái mỗi lúc, mỗi cái đổi một luật.
_Avoid_: charm, bùa, vật phẩm
