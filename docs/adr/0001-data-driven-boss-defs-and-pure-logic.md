# Boss là dữ liệu, logic thuần, thời gian theo ms

Mỗi boss là một file dữ liệu `src/boss/defs/<id>.js` (chỉ số, skill dạng `timeline`, đột biến), chạy bởi một module logic thuần `src/boss/bossLogic.js` không phụ thuộc Phaser (test bằng Vitest) và một `BossActor` Phaser mỏng. Thời gian mọi đòn tính bằng ms trên đồng hồ Scene, không theo số khung animation, và RNG có seed (`rng.js`) thay cho RNG của Phaser. Lý do: giữ cách repo đã tách `logic.js` khỏi `scene.js`, cân bằng chỉ bằng sửa số, greybox và asset thật cho cùng cảm giác, và tái hiện được bug.

## Considered Options

- Mỗi boss một class Phaser viết tay (như FSM PlayMaker của Hollow Knight): linh hoạt hơn cho chiêu lạ, nhưng không unit test được ngoài trình duyệt và số liệu rải trong code.
- Timing theo frame animation: khớp hình hơn, nhưng đổi asset làm đổi độ khó.
- `Phaser.Math.RND`/`Math.random`: không seed được qua các helper của Phaser.

## Consequences

Chiêu đặc biệt (bóng tối, phân thân, mưa) phải biểu diễn được bằng bước `timeline` hoặc cờ trong def; nếu không, thêm loại bước mới vào `bossLogic`, không viết code riêng trong `BossActor`.
