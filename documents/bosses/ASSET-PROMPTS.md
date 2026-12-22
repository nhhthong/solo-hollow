# Prompt tạo asset còn thiếu

Còn 2 nhân vật đang vẽ bằng hình khối: Hình nộm và Boss 04. Boss 04 tạm ẩn khỏi menu tới khi có hình; có hình rồi thì bỏ `hidden: true` trong `src/boss/defs/index.js` (D-58). Boss 03, 05 và sàn của chúng đã có hình trong game (sàn boss 05 là nhà thờ dưới vực, không theo theme `grove` ở mục C); prompt giữ lại để tạo lại khi cần. File này có prompt cho 41 sheet nhân vật, 13 FX và 3 sàn đấu (tùy chọn).

Prompt viết tiếng Anh, tả nét vẽ thay vì gọi tên game khác, để hình ra cùng bộ với hiệp sĩ và hai boss đã có.

## Cách dùng

1. Mở **một đoạn chat mới cho mỗi nhân vật**. Đính kèm `assets/idle.webp`, `assets/bosses/beetle/idle.webp`, `assets/bosses/horsefly/idle_hover.webp`.
2. Dán [khối A](#a-phong-cách), rồi khối **Nhân vật**. Tạo lại tới khi ưng thiết kế, lưu ảnh đó làm mẫu.
3. Dán từng prompt sheet, mỗi lần một ảnh. Nếu nhân vật bị lệch, đính kèm lại ảnh mẫu.
4. FX: mở chat khác, dán [khối B](#b-fx) trước.
5. Lưu PNG gốc, chưa cắt, chưa xóa nền, đúng tên ghi ở mỗi prompt (`frog_idle.png`).

Tỉ lệ ảnh: 4–6 khung chọn **21:9**, 8 khung (2 hàng × 4) chọn **16:9**, sàn đấu chọn **2:1** (hoặc 16:9 nếu không có).

**Bỏ và tạo lại nếu:** sai số khung · khung chạm nhau · nhân vật to nhỏ khác nhau · quay trái · có bóng, đất, chữ hoặc hào quang · nền không phẳng một màu.

Nên làm trước: ảnh mẫu, `idle`/`hover`, rồi một sheet đánh. Gửi ba ảnh đó để thử cắt vào game trước khi tạo hết.

---

## A. Phong cách

Dán đầu tiên trong mỗi chat nhân vật.

```text
You will draw sprite sheets for a 2D side-view action game set in a ruined insect kingdom. Remember these rules for every image in this chat.

STYLE
- Dark hand-drawn ink illustration: quiet, melancholy, a little cute.
- Thick, slightly uneven near-black outline. A few thin ink lines for folds, joints and cracks.
- Simple rounded shapes and one clear silhouette that still reads at 200 px tall. Big head, compact body, thin limbs.
- Flat colours: 3 or 4 dark, muted tones plus one step of shadow. No gradients, no texture, no painterly or 3D rendering.
- The face is a smooth bone-white mask with two empty black oval eyes. It is the brightest part of the drawing.
- One muted accent colour per character.
- Match the line weight, proportions and flat shading of the attached images. Do not copy the characters in them.

SHEET
- Only this one character, side view turned slightly to the viewer, facing RIGHT in every frame.
- Frames sit in equal columns, read left to right, then top to bottom. Wide empty gaps: nothing touches another frame or the image edge.
- Same character, same size, same colours, same line weight in every frame. Standing frames share one foot line.
- Background: one flat pure magenta, #FF00FF. No magenta or pink on the character.
- No ground, shadow, glow, aura, light, speed lines, slash trails, dust, particles, text, numbers, grid or border.
- Keep the bottom-right corner empty.

Reply "ready" and wait for the character.
```

---

## 1. Hình nộm (`dummy`), 4 sheet

**Nhân vật**

```text
CHARACTER: Straw Dummy, a training puppet the size of a large person.
- Round sack body of dark burlap #6D5A40 stuffed with dull straw #9A8556, tied with dark rope #3A2C20. Straw sticks out at the neck and wrists.
- A cracked bone-white wooden mask with two empty black oval eyes, hung a little crooked.
- Two stubby straw arms tied to a crossbar. One thick wooden leg on a small round base.
- Accent: a torn, faded red rag around the neck.
Draw one full-body design image of it standing, facing right, on flat magenta #FF00FF.
```

`dummy_idle.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Idle: it sways gently on its one leg, the rag and loose straw following a moment later.
```

`dummy_rush.png` · 4 khung: lấy đà 1–2, lao 3–4 (lặp)

```text
Sheet: 4 frames in one row. Frame 1: leans back. Frame 2: leans back as far as it can, arms pulled in. Frame 3: tips forward and charges to the right, body almost horizontal, arms swept back. Frame 4: same charge, straw and rag shaken to a new position.
```

`dummy_stagger.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Dizzy: bent forward, arms hanging, mask tilted to one side, wobbling left and right.
```

`dummy_death.png` · 6 khung

```text
Sheet: 6 frames in one row. Frame 1: jolted back. Frame 2: the ropes snap. Frame 3: the body sags. Frame 4: it collapses. Frame 5: a low heap of straw and burlap with the mask sliding off. Frame 6: the still heap, the mask lying on top.
```

---

## 2. Boss 03: Frog Ronin (`frog`), 16 sheet

**Nhân vật**

```text
CHARACTER: Frog Ronin, a silent wandering swordsman. A wide, heavy horned frog standing on two folded, spring-like legs.
- Body dark moss green #3D4A35, belly dull ochre #8A8566.
- Bone-white frog-shaped mask over the face, two empty black oval eyes set wide apart, two small blunt horns.
- A wide, frayed straw hat #A58F5C, almost as wide as the body.
- A wet, ragged dark-grey shawl #33353D over the shoulders and a cloth belt.
- One long, slim katana in a black scabbard at the belt. Pale steel blade, dark red wrapped hilt #7D2B25. The red is the only accent.
- A small folded throat sac under the chin.
Draw one full-body design image: standing, sword sheathed, facing right, on flat magenta #FF00FF.
```

`frog_idle.png` · 6 khung, lặp

```text
Sheet: 6 frames in one row, seamless loop. Idle: stands low and calm, sword sheathed, one hand resting on the hilt. Slow breathing, the throat sac swells a little, the shawl drifts.
```

`frog_hop.png` · 4 khung

```text
Sheet: 4 frames in one row. A short hop to the right, sword sheathed. Frame 1: squats. Frame 2: pushes off, legs stretched. Frame 3: in the air, legs trailing. Frame 4: lands in a squat.
```

`frog_iaido.png` · 6 khung: `sheathe_crouch` 1–3, `blade_glint` 4, `iaido_dash` 5–6

```text
Sheet: 6 frames in one row. Quick-draw attack. Frames 1 to 3: sinks lower and lower into a crouch, hand closing on the hilt, hat hiding the eyes. Frame 4: lowest crouch, the thumb pushes the guard and a finger-wide strip of bare blade shows. Frames 5 and 6: a very long, flat lunge to the right, body stretched almost horizontal, the drawn katana held straight out in front.
```

`frog_resheathe.png` · 4 khung

```text
Sheet: 4 frames in one row. After the cut. Frame 1: kneels on one knee, blade held out to the side. Frame 2: brings the blade back to the scabbard. Frame 3: slides it in halfway. Frame 4: fully sheathed, head bowed.
```

`frog_tongue.png` · 6 khung: `tongue_windup` 1–2, `tongue_out` 3–4, `tongue_pull` 5–6

```text
Sheet: 6 frames in one row. Tongue attack, but do NOT draw the long tongue: only its short dark-red root inside the mouth. Frame 1: cheeks fill. Frame 2: cheeks fully puffed, head pulled back. Frames 3 and 4: head thrust forward to the right, mouth wide open under the mask, tongue root visible. Frames 5 and 6: leans back hard, mouth open, as if hauling something heavy in.
```

`frog_leap.png` · 6 khung: `leap_crouch` 1–2, `leap_air` 3–4, `plunge` 5–6

```text
Sheet: 6 frames in one row. Leap and stab. Frames 1 and 2: pressed flat to the ground like a loaded spring, trembling. Frames 3 and 4: high in the air, legs tucked, katana drawn and raised overhead in both hands. Frames 5 and 6: diving straight down, katana pointing straight down under the body, shawl streaming up.
```

`frog_land.png` · 4 khung

```text
Sheet: 4 frames in one row. Landing. Frame 1: hits the ground, blade driven into the floor, body squashed. Frame 2: deep squat over the sword. Frame 3: pulls the blade out. Frame 4: rises to standing, blade lowered.
```

`frog_stance.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Counter stance: sits perfectly still in a low crouch, katana held upright in front of the mask with both hands. Only the edge of the shawl moves.
```

`frog_counter.png` · 4 khung

```text
Sheet: 4 frames in one row. Counter slash to the right. Frame 1: twists, blade far behind. Frame 2: the blade comes round at full speed, body turning. Frame 3: full extension to the right, blade horizontal. Frame 4: holds the end pose.
```

`frog_bite.png` · 4 khung

```text
Sheet: 4 frames in one row. Ambush bite. Frame 1: low crouch, mouth opening. Frame 2: springs right, huge mouth wide open. Frame 3: jaws snapped shut. Frame 4: drops back into a crouch.
```

`frog_combo.png` · 8 khung: `combo_1` 1–2, `combo_2` 3–4, `combo_3` 5–6, `sword_stuck` 7–8 (lặp)

```text
Sheet: 8 frames in two rows of 4. Three-cut combo to the right. Frame 1: blade drawn back low. Frame 2: flat cut left to right, arm extended. Frame 3: wrist turned over, blade on the far side. Frame 4: flat return cut. Frame 5: katana raised high overhead in both hands, standing tall. Frame 6: heavy vertical chop, blade buried in the floor in front. Frames 7 and 8: tugging at the stuck blade with both hands, leaning back, small difference between the two.
```

`frog_croak.png` · 8 khung: `croak_inflate` 1–4, `croak_burst` 5–6, `sac_pop_stun` 7–8 (lặp)

```text
Sheet: 8 frames in two rows of 4. Croak. Frames 1 to 4: the pale throat sac swells step by step until it is as large as the body, head tilted back. Frames 5 and 6: mouth wide open in a huge croak, sac half empty, body shaking. Frames 7 and 8: knocked dizzy instead: sitting on the ground, sac limp and wrinkled, hat askew, head rolling.
```

`frog_cling.png` · 6 khung: `wall_cling` 1–2, `ceiling_cling` 3–4, `spit` 5–6

```text
Sheet: 6 frames in one row. Do not draw any wall or ceiling. Frames 1 and 2: clinging to an invisible vertical wall on its left side with toe pads, body turned right, hand on the hilt. Frames 3 and 4: hanging upside down from an invisible ceiling by its feet, looking down to the right. Frames 5 and 6: same upside-down pose, cheeks puffed, then mouth open spitting down to the right.
```

`frog_transform.png` · 6 khung

```text
Sheet: 6 frames in one row. Changes phase. Frame 1: hunches over. Frame 2: trembles, hands on knees. Frame 3: hat tipped back, mask lifted. Frame 4: throws the arms wide and roars. Frame 5: holds the roar, shawl blown back. Frame 6: settles into a low ready pose, hand on the hilt.
```

`frog_stagger.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Stunned: sitting on the ground with legs apart, throat sac flat, sword lying across the lap, head swaying.
```

`frog_death.png` · 8 khung

```text
Sheet: 8 frames in two rows of 4. Defeat. Frame 1: jolts back. Frame 2: steps forward, unsteady. Frame 3: plants the katana to hold itself up. Frame 4: sinks to one knee. Frame 5: head bows, hat slips. Frame 6: the hat falls. Frame 7: slumps against the sword. Frame 8: still, kneeling, the hat on the ground beside it.
```

---

## 3. Boss 04: Wasp Shinobi (`wasp`), 11 sheet

**Nhân vật**

```text
CHARACTER: Wasp Shinobi, a small, thin, fast female assassin from a paper nest.
- Very narrow waist. Pointed abdomen with wide stripes, dark amber #B8862B and black #1C1A20, ending in one long black stinger.
- Black thorax and thin black limbs: two legs, two arms.
- Bone-white wasp mask, sharp chin, two empty black slanted oval eyes, two short antennae. A cloth wrap hides the lower face.
- A long torn scarf of grey-beige nest paper #A79C8A, trailing behind.
- Two narrow, smoky-grey, see-through-looking wings drawn as flat pale-grey shapes.
- One black stinger-shaped dagger in each hand. Amber is the only accent.
Draw one full-body design image: hovering upright, facing right, on flat magenta #FF00FF.
```

Phân thân dùng chung các sheet này, không cần vẽ thêm.

`wasp_hover.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Hovers upright in place, daggers low, wings beating (up, middle, down, middle), scarf waving, abdomen swaying.
```

`wasp_fly.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Flies to the right, body tilted forward 40 degrees, arms back, legs trailing, scarf straight behind, wings beating.
```

`wasp_throw.png` · 4 khung

```text
Sheet: 4 frames in one row. Throws needles to the right while hovering; do not draw the needles in flight. Frame 1: both arms cross in front. Frame 2: arms pulled far back, needles between the fingers. Frame 3: arms flung forward to the right, hands open and empty. Frame 4: arms follow through downward.
```

`wasp_dive.png` · 6 khung: `dive_windup` 1–2, `dive` 3–4, `stuck` 5–6 (lặp)

```text
Sheet: 6 frames in one row. Diving sting. Frames 1 and 2: curls into a ball in the air, abdomen tucked under, wings raised. Frames 3 and 4: dives diagonally down to the right, stinger first, body straight as an arrow, wings folded back. Frames 5 and 6: upright on the ground with the stinger stuck in the floor, pushing with both hands to pull free.
```

`wasp_smoke.png` · 4 khung

```text
Sheet: 4 frames in one row. Smoke bomb; do not draw smoke. Frame 1: takes a small paper ball from the scarf. Frame 2: raises it. Frame 3: throws it straight down. Frame 4: wraps herself in the scarf, only the eyes showing.
```

`wasp_slash.png` · 4 khung

```text
Sheet: 4 frames in one row. Dagger slash on the ground. Frame 1: lands in a crouch, daggers crossed behind. Frame 2: coiled, arm raised. Frame 3: wide cut to the right with both daggers, fully extended. Frame 4: low end pose.
```

`wasp_split.png` · 4 khung

```text
Sheet: 4 frames in one row. Clone technique, one single body only. Frame 1: hovers and brings the hands together. Frame 2: hands locked in a ninja sign, head down. Frame 3: arms and wings open wide. Frame 4: holds the open pose, scarf lifted.
```

`wasp_spray.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Sprays venom; do not draw the venom. Hovers low, abdomen curled forward between the legs so the stinger points right, arms held back for balance, body shaking slightly.
```

`wasp_parasite.png` · 6 khung: `parasite_lunge` 1–3, `parasite_sting` 4–6

```text
Sheet: 6 frames in one row. Grab and sting; do not draw a victim. Frame 1: leans back, both arms open. Frames 2 and 3: lunges flat to the right, arms reaching out to seize. Frame 4: arms closed around empty space, abdomen drawn back. Frame 5: abdomen curls forward and stabs to the right at head height. Frame 6: lets go and leans away.
```

`wasp_transform.png` · 6 khung

```text
Sheet: 6 frames in one row. Changes phase. Frame 1: folds up in the air. Frame 2: shakes. Frame 3: the scarf tears. Frame 4: throws arms, wings and head back in a shriek. Frame 5: holds the shriek. Frame 6: returns to a sharper, lower hover, daggers raised.
```

`wasp_death.png` · 8 khung

```text
Sheet: 8 frames in two rows of 4. Defeat. Frame 1: jolted in the air. Frame 2: wings stop. Frame 3: falls, limbs loose. Frame 4: hits the ground on her side. Frame 5: tries to rise on one arm. Frame 6: sinks down. Frame 7: curls up. Frame 8: still, the paper scarf settled over her like a blanket.
```

---

## 4. Boss 05: Firefly Matriarch (`firefly`), 10 sheet

Đèn bụng vẽ **tắt**; game tự thắp, chớp mã và đổi đỏ. Đèn phải nằm gần như cùng một chỗ ở mọi khung bay.

**Nhân vật**

```text
CHARACTER: Firefly Matriarch, an old, elegant queen of fireflies. Her body is long and floats horizontally, head to the right, tail to the left.
- Dark brown body #3A2A22 with near-black shading.
- A large shield over the head like a hood, dark brown with a dull coral rim #B5604F. Coral is the only accent.
- Small bone-white mask under the hood, two empty black oval eyes, two long curved antennae.
- Two open dark wing cases and two pale-grey membrane wings drawn as flat shapes.
- Thin arms and legs, folded gracefully.
- A big, round, segmented lamp at the tail end of the belly. The lamp is OFF: flat dull grey #8D8F86, no light at all.
In every flying frame the lamp stays at the same place in the frame: lower left.
Draw one full-body design image: floating, facing right, on flat magenta #FF00FF.
```

`firefly_hover.png` · 6 khung, lặp

```text
Sheet: 6 frames in one row, seamless loop. Floats in place, wings beating slowly, antennae and legs drifting, body rising and sinking very slightly.
```

`firefly_fly.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Glides to the right, body level, head low, antennae swept back, wings beating.
```

`firefly_cast.png` · 4 khung: tia lạnh, gọi bầy

```text
Sheet: 4 frames in one row. Casting. Frame 1: draws the arms in. Frame 2: head lowers, wing cases close. Frame 3: arms and wing cases open wide, head raised. Frame 4: holds the open pose.
```

`firefly_release.png` · 4 khung: mồi nhử, ấu trùng

```text
Sheet: 4 frames in one row. Lets something go from cupped hands; do not draw what she releases. Frame 1: both hands cupped at the chest. Frame 2: hands lowered in front, head tilted tenderly. Frame 3: hands open to the right, empty. Frame 4: hands drift apart.
```

`firefly_dash.png` · 4 khung: `dash_windup` 1–2, `dash` 3–4 (lặp)

```text
Sheet: 4 frames in one row. Frame 1: pulls back to the left, wings raised. Frame 2: fully coiled, head tucked under the hood. Frames 3 and 4: shoots right like a spear, body perfectly straight, hood first, wings and antennae flat along the body.
```

`firefly_devour.png` · 4 khung, lặp

```text
Sheet: 4 frames in one row, seamless loop. Feeding; do not draw the prey. Mouth wide open below the mask, small sharp mandibles, arms pulling things in from both sides, then a gulp.
```

`firefly_flare.png` · 6 khung

```text
Sheet: 6 frames in one row. Last desperate attack; the lamp stays dull grey. Frame 1: curls around her own lamp. Frame 2: curls tighter. Frame 3: trembles. Frame 4: uncurls. Frame 5: throws everything open: arms, wings, wing cases, head back. Frame 6: holds it, limbs starting to droop.
```

`firefly_fall.png` · 4 khung: `stagger_fall` 1–2, `exhausted` 3–4 (lặp)

```text
Sheet: 4 frames in one row. Frame 1: falls, wings limp, limbs up. Frame 2: lands on her belly. Frames 3 and 4: lies on the ground exhausted, antennae flat, breathing slowly, small difference between the two.
```

`firefly_transform.png` · 6 khung

```text
Sheet: 6 frames in one row. Changes phase. Frame 1: shudders. Frame 2: covers the mask with both hands. Frame 3: folds inward. Frame 4: throws the head back in a cry, wing cases snap open. Frame 5: holds the cry. Frame 6: floats again, head low and threatening.
```

`firefly_death.png` · 8 khung

```text
Sheet: 8 frames in two rows of 4. Defeat, slow and sad. Frame 1: jolts. Frame 2: wings slow down. Frame 3: sinks. Frame 4: touches the ground. Frame 5: folds the legs. Frame 6: wraps her arms around the dark lamp. Frame 7: the hood lowers over the mask. Frame 8: still, curled around the lamp.
```

---

## B. FX

Mở chat mới, đính kèm `assets/bosses/horsefly/fx_hammer.webp` và `assets/bosses/horsefly/fx_maggot_crawl.webp`, dán khối này rồi dán từng prompt.

```text
You will draw small effect and object sprites for a dark, hand-drawn 2D game. Remember these rules for every image in this chat.
- Thick, slightly uneven near-black ink outline on solid objects, simple shapes, 2 or 3 flat muted tones, one step of shadow. No gradients, texture or realism. Match the attached images.
- Frames sit in equal columns in one row, wide empty gaps, same scale in every frame. Moving things travel to the RIGHT.
- Background: one flat pure magenta, #FF00FF, unless the prompt says black. No magenta or pink in the art.
- No character, ground, shadow, text, numbers, grid or border. No round halo or ring of light around anything.
- Keep the bottom-right corner empty.
Reply "ready" and wait.
```

### Boss 03

`fx_frog_tongue.png` · 2 khung: đầu lưỡi, đoạn lưỡi (nối dài trong game)

```text
2 frames. A frog tongue, dark red #8E3B3F with a lighter wet stripe. Frame 1: the sticky, rounded tip pointing right. Frame 2: a straight horizontal piece of the same tongue, same thickness, both ends cut flat so copies join end to end.
```

`fx_frog_water.png` · 4 khung: giọt bay 1, vỡ 2–4

```text
4 frames. Rain water, dull grey-blue #6F8FA3. Frame 1: one heavy round drop. Frames 2 to 4: it hits the floor and breaks into a low splash that spreads and vanishes.
```

`fx_frog_sound.png` · 4 khung, lặp

```text
4 frames, seamless loop. A sound wave running along the floor: a tall upright crescent, bulging to the right, made of 3 rough brush strokes in pale blue-grey #C3D2DC. The strokes shake from frame to frame. An open crescent, not a circle.
```

`fx_frog_poison.png` · 4 khung: cục độc 1–2, vũng 3–4 (lặp)

```text
4 frames. Thick poison, dull acid green #7FA63A with a dark outline. Frames 1 and 2: a wobbling blob in flight with a short tail to the left. Frames 3 and 4: a wide, very flat puddle seen from the side, two bubbles that change place.
```

### Boss 04

`fx_wasp_needle.png` · 1 khung (kim báo động dùng cùng hình, đổi màu trong game)

```text
1 frame. One throwing needle shaped like a wasp stinger, pointing right: slim, black, a pale-grey edge, a tiny grey-beige paper ribbon at the back.
```

`fx_wasp_smoke.png` · 4 khung

```text
4 frames. A paper smoke bomb, grey-beige #A79C8A in 2 flat tones: solid cartoon clouds with ink outlines and scraps of torn nest paper. Frame 1: small burst. Frame 2: large, thick, round cloud. Frame 3: the cloud opens and breaks apart. Frame 4: thin wisps and falling scraps.
```

`fx_wasp_mist.png` · 4 khung, lặp

```text
4 frames, seamless loop. A low bank of venom mist, twice as wide as tall, dull yellow-green #8E9C4A in 2 flat tones, soft lumpy cloud shapes with thin broken outlines that roll slowly to the right.
```

`fx_wasp_soldier.png` · 4 khung: bay 1–2 (lặp), lao 3–4 (dùng cho ong lính và bầy ong khi choáng)

```text
4 frames. A tiny wasp soldier: round bone-white head with two black dot eyes, fat amber #B8862B and black striped body, small stinger, two pale-grey wings. Frames 1 and 2: flying right, wings up, wings down. Frames 3 and 4: diving right with the stinger pointing forward.
```

`fx_wasp_nest.png` · 4 khung: nguyên 1, trúng đòn 2, vỡ 3–4

```text
4 frames. A paper wasp nest, grey-beige #A79C8A with ragged layered bands and one dark round hole, its flat side on the left where it hangs on a wall (do not draw the wall). Frame 1: whole. Frame 2: dented and cracked. Frame 3: bursting apart. Frame 4: a few falling scraps.
```

### Boss 05

`fx_firefly_mote.png` · 2 khung, lặp

```text
2 frames, seamless loop. A tiny plain firefly seen from the side, flying right: dark brown body, two small pale wings, a round tail lamp in flat pale yellow-green #DDF58A. Frame 1: wings up. Frame 2: wings down. No glow around it.
```

`fx_firefly_lure.png` · 4 khung: trôi 1–2 (lặp), sắp nổ 3, vỡ 4

```text
4 frames. A bait orb: a smooth coral #FF7F50 glass bead, smaller than a fist, held in a thin dark claw-like setting that hangs from a short thread. It looks like a friendly health pickup. Frames 1 and 2: swaying left, swaying right. Frame 3: cracked, the claws opening. Frame 4: shattered into a few coral shards.
```

`fx_firefly_worm.png` · 6 khung: bò 1–4 (lặp), bám 5–6 (lặp)

```text
6 frames. A glowworm larva: flat, segmented, dull olive-brown #6F6236 body with dark plates, tiny bone-white head with two black dot eyes, the last segment flat pale yellow-green #DDF58A. Frames 1 to 4: crawling right, the body bunching and stretching, seamless loop. Frames 5 and 6: curled and clinging to something invisible, squeezing.
```

`fx_firefly_blood.png` · 4 khung

```text
4 frames. A splash of toxic blood thrown to the right, dark red #9E2F28 with a near-black outline: a tight burst, long drops flying out, separated drops, the last small drops.
```

---

## C. Sàn đấu (tùy chọn)

Ba boss này đang dùng chung căn phòng mặc định và chơi được. Làm mục này sau cùng.

### Sàn boss 03: Đền Mưa (`shrine`)

Đền bỏ hoang trên núi, đêm mưa. Màu nền xanh xám để ếch xanh rêu và lưỡi kiếm trắng nổi lên. Không vẽ mưa (game tự vẽ) và không dùng ánh cam, vàng, đỏ, tím (trùng màu báo đòn).

Mở chat mới, chọn tỉ lệ **2:1** (hoặc 16:9), đính kèm `assets/bg/back.webp` và `assets/bg/mid.webp`. Dán khối này, rồi từng prompt lớp. Từ lớp 2, đính kèm thêm lớp 1 vừa tạo để giữ màu.

```text
You will paint 4 separate layers of ONE side-view arena for a dark, hand-drawn 2D game. The game stacks them: far background, middle distance, floor, black foreground. Remember these rules for every image in this chat.

PLACE: an abandoned mountain shrine on a rainy night. Broken wooden gates, leaning bamboo, mossy stone lanterns, wet stone. Lonely and silent.

STYLE
- Dark hand-drawn ink illustration. Large simple shapes, clear silhouettes, slightly uneven near-black outlines, flat muted tones, depth made by mist. No photo realism, no 3D, no fine texture.
- Match the line and paint handling of the attached images, but not their buildings or their purple-blue colours.
- Colours only: night #1B2230, slate blue-grey #2C3848, mist #6F7F8C, dark moss #2F3B2E, a little faded brown-red wood #5E3432.
- One light: a pale moon behind clouds, #C9D3D6, top centre. All lanterns are unlit.
- No orange, yellow, purple or bright red light anywhere.

COMPOSITION
- Wide 2:1 image, straight side view, no tilted ground.
- The middle half of the picture stays calm, empty and low in contrast: a fight happens there.
- No characters, animals, rain streaks, text, symbols, border or frame lines.
- Keep the bottom-right corner plain.

Reply "ready" and wait.
```

`shrine_back.png` · nền xa, kín ảnh

```text
Layer 1 of 4, far background. It fills the whole image, no transparent areas. A pale moon behind slow clouds, top centre, its light fading softly into the sky with no hard ring. Below it, 2 or 3 faint mountain ridges with a tiny temple roof on the left ridge and a thin forest of bamboo at both sides. Everything is pale, foggy and very low in contrast. The bottom quarter is only mist.
```

`shrine_mid.png` · lớp giữa, nền hồng

```text
Layer 2 of 4, middle distance. Same place and colours as layer 1, darker and clearer.
- Left third: a tall wooden shrine gate, faded brown-red, one crossbeam broken and hanging, moss on top, two leaning bamboo stems behind it.
- Right third: the corner of a ruined shrine roof with curled eaves on two posts, and one tall mossy stone lantern, unlit.
- Centre: only a low broken stone fence and a few steps, no higher than a quarter of the image.
- Everything stands on one level line at 80% of the height from the top. Below that line and all the rest of the image: flat pure magenta #FF00FF.
Hard clean edges: no mist, glow or half-transparent parts on this layer. No magenta or pink in the art.
```

`shrine_floor.png` · sàn, nền hồng

```text
Layer 3 of 4, the floor the fighters stand on. A solid strip of old wet paving stones across the full width, left edge to right edge.
- The top edge is one straight, perfectly level line at exactly 80% of the height from the top.
- Its upper face is a thin band of large flat stones, slate blue-grey, with a thin pale wet edge, a few shallow dark puddles and moss in the cracks.
- Below: a dark wall of stacked stones and roots, fading to near-black at the bottom edge of the image. Solid all the way down, no holes.
- Nothing stands on the floor: no grass taller than a pebble, no lanterns, no steps.
Everything above the line is flat pure magenta #FF00FF. No magenta or pink in the art.
```

`shrine_frame.png` · khung trước, nền hồng

```text
Layer 4 of 4, the nearest foreground, almost pure black silhouettes with a very thin blue-grey rim of light.
- Top: one old wooden roof beam runs straight across the full width, touching the top edge, only 6% of the image height thick.
- Top left and top right corners: torn rope with ragged paper strips, a few drooping bamboo leaves, reaching down to one third of the height at most.
- Bottom left and bottom right corners: ferns and bamboo shoots, up to one third of the height.
- The corner groups cover at most 12% of the width on each side. The whole centre is empty.
All the rest is flat pure magenta #FF00FF. Hard clean edges. No magenta or pink in the art.
```

**Bỏ và tạo lại nếu:** mép sàn cong hoặc nghiêng · giữa ảnh có vật cao, sáng · lồng đèn sáng · có mưa · nền hồng loang màu.

Thanh xà ở lớp 4 là chỗ ếch bám khi treo trần (Độc Vũ); trần trong game ở 5,6% chiều cao màn hình.

### Sàn boss 04 và 05

Mỗi sàn 4 ảnh. Dán khối dưới kèm **một** dòng THEME, đính kèm `assets/bg/back.webp` và `assets/bg/mid.webp`, rồi dán 4 prompt lớp.

```text
You will paint 4 separate layers of one side-view arena for a dark, hand-drawn 2D game, 2:1 wide images that are stacked on top of each other in the game. Simple large shapes, near-black silhouettes, 3 or 4 muted colours, misty depth, one soft light source. The middle of the picture stays calm and empty so the fighters are easy to see. No characters, text, border or frame lines. Keep the bottom-right corner plain.
THEME: <paste one theme here>
Reply "ready" and wait.
```

| Boss | THEME |
|---|---|
| 04 `nest` | `The inside of a giant abandoned paper wasp nest: layered paper walls, rows of dark hexagon cells, hanging torn sheets. Colours: grey-beige, brown-black, a little dull amber. Light: weak amber light from a hole high in the wall.` |
| 05 `grove` | `A dead forest at night: huge hollow trunks, curled ferns, empty glass lanterns hanging from the branches. Colours: near-black brown, cold dark teal, a trace of yellow-green. Light: a very weak, cold glow far away.` |

`<tên>_back.png`

```text
Layer 1 of 4, far background, fills the whole image. Large faint shapes in fog, low contrast, no fine detail.
```

`<tên>_mid.png`

```text
Layer 2 of 4, middle distance. Structures on the left and right thirds only, low in the centre, standing on the line at 80% of the height from the top. Everything else is flat pure magenta #FF00FF. No magenta or pink in the art.
```

`<tên>_floor.png`

```text
Layer 3 of 4, the floor the fighters stand on. A solid ground strip across the full width: its top edge is a straight, level line at exactly 80% of the height from the top, and it is solid down to the bottom edge. Nothing taller than a small pebble stands on it. Everything above is flat pure magenta #FF00FF. No magenta or pink in the art.
```

`<tên>_frame.png`

```text
Layer 4 of 4, the nearest foreground, almost pure black silhouettes. They hang in the two top corners and grow in the two bottom corners only, covering at most 15% of the width on each side. The rest is flat pure magenta #FF00FF. No magenta or pink in the art.
```

---

## Không cần tạo

| Trong tài liệu boss | Vì sao |
|---|---|
| Ếch: biến thể `_toxic`, lóe kiếm, `slash_line`, `rain` | Đổi màu da lúc cắt ảnh; phần sáng và mưa game tự vẽ |
| Ong: `mark_throw`, `summon` | Dùng lại `wasp_throw`, `wasp_split` |
| Ong: `wall_cling` | Không chiêu nào trong `defs/wasp.js` bám tường |
| Ong: `stagger_swarm`, `clone_dissolve`, `pheromone_mark`, `shadow` | Bầy ong dùng `fx_wasp_soldier`; phân thân tan dùng `fx_wasp_smoke`; dấu và bóng game tự vẽ |
| Đom đóm: `code_flash`, `lantern`, `toxic_glow`, `lights_out`, `eyes_only` | `fireflyView.js` vẽ đèn, màu đỏ, bóng tối và đôi mắt |
| Đom đóm: `beam`, `light_trail`, nổ mồi, `light_mask` | Game vẽ bằng ánh sáng, dùng texture có sẵn trong `assets/fx.webp` |

Số khung ở đây ít hơn mục 7 của tài liệu boss: gộp động tác ngắn vào chung một sheet để ít ảnh hơn và nhân vật ít bị lệch. `manifest.json` cho phép nhiều animation cắt từ một sheet.

## Khi có ảnh

Gửi file PNG. Việc còn lại là code: viết script cắt (theo mẫu `tools/frog_sheets.py`), `manifest.json` và `src/boss/art/<boss>.js`. Nền magenta vì ếch, chất độc và đèn đom đóm có màu xanh, dễ bị xóa lẫn với nền xanh lá.
