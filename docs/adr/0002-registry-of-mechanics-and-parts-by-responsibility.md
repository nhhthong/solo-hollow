# Cơ chế boss đăng ký vào bảng tra, phần Phaser chia theo trách nhiệm

Sau 5 boss, `fight.js` và `steps.js` import vòng tròn, `steps.js` trộn bước timeline, AI thực thể và cơ chế riêng của từng boss, còn `scene.js` và `view.js` mỗi file ôm mọi việc của một nửa màn hình. Chia lại như sau, hành vi game giữ nguyên:

- **Sim** (thuần, không Phaser). `boss/sim.js` là từ vựng: những gì một cơ chế được làm với trận `f`. `boss/fight.js` là vòng lặp mỗi khung và là cửa vào cho scene và test. `boss/mechanics/*.js` là các cơ chế, mỗi file tự đăng ký vào ba bảng Strategy ở `registry.js`: `STEPS` (bước timeline), `BEHAVIOURS` (hook của thực thể), `PASSIVES` (hiệu ứng nền). Phụ thuộc một chiều: `fight → mechanics → sim → bossLogic, logic`.
- **Hình của boss.** `boss/art/<id>.js` chọn sprite cho từng boss, cùng một hợp đồng ghi ở `art/index.js`. `boss/view/arena.js` chạy trận và gọi các phần vẽ: `bossArt`, `greybox` (bảng `BODIES` theo `def.look.body`, `ENTS` theo loại thực thể), `bossHud`, `knightFx`, `fireflyView`, `devTools`.
- **Scene.** `scene.js` chỉ tạo và chạy các phần theo thứ tự; `knight.js`, `swing.js` (thuần), `input.js`, `hud.js`, `backdrop.js` mỗi file một việc. `Knight` nhận HUD qua constructor.

Thêm một boss = một def, một dòng trong `defs/index.js`, và chỉ khi cần: một file cơ chế (một dòng trong `mechanics/index.js`), một file art (một dòng trong `art/index.js`), một thân greybox.

ADR-0001 vẫn đúng. `BossActor` trong đó nay là `BossArena` cùng các phần ở `boss/view/`; “thêm loại bước mới vào `bossLogic`” nay là đăng ký trong `boss/mechanics/`.

## Considered Options

- Class cho từng boss, kế thừa một `Boss` chung: ADR-0001 đã loại; cơ chế dùng chung giữa các boss sẽ phải đẩy lên lớp cha.
- Event bus giữa sim và phần vẽ: `tick()` đã trả về danh sách event, thêm bus chỉ thêm một tầng.
- Chỉ tách file, giữ một bảng `STEPS` cho cả bước lẫn AI: gọn hơn lúc sửa, nhưng def gõ nhầm tên AI vào chỗ tên bước thì không ai báo.

## Consequences

Tên sai trong def bị `tests/unit/registry.test.js` bắt; trùng tên thì `register` báo lỗi lúc tải. `mechanics/index.js` phải được import trước khi tạo trận (`fight.js` đã làm).
