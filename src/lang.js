// Every text the player reads, English first. t() falls back to English.
const TEXT = {
  en: {
    tagline: 'Small knight. Giant bugs. Carry what you beat.',
    play: 'Play', fight: 'Fight {name}', loading: 'Loading', bosses: 'Bosses', fullscreen: 'Full screen',
    rotate: 'Turn your phone to play full screen',
    kMove: 'move', kJump: 'jump', kStab: 'stab', kBlock: 'hold to block', or: 'or',
    choose: 'Choose a boss', close: 'Close', difficulty: 'Difficulty', normal: 'Normal', hard: 'Hard', radiant: 'Radiant',
    carry: 'Carry', nothing: 'Nothing', noTrophy: 'Beat a boss to carry its trophy.',
    calmFlashes: 'Reduce flashes', sound: 'Sound', leaveFight: 'Leave fight', otherLang: 'Tiếng Việt',
    stick: 'Move and jump', shield: 'Block', jump: 'Jump', spear: 'Stab',
    win: 'Victory', lose: 'Defeat', again: 'Fight again', retry: 'Try again', leave: 'Leave', next: 'Next: {name}',
    won: '{name} fell in {time}.', lost: '{name} had {pct}% left.', closest: 'Your closest try yet.',
    stats: 'Rank {rank}. Hits taken: {hits}. Perfect blocks: {perfects}.',
    newTime: 'New best time!', newRank: 'New best rank!', allDone: 'Every boss is down. Now take them on Hard.', trophy: 'You carry its trophy. {what}',
    perfect: 'Perfect!', lamp: 'Last Lamp',
    hMove: 'Move with ← →, jump with ↑', hMoveT: 'Push the stick to move, up to jump',
    hStab: 'Press J three times in a row: the third stab is a flurry', hStabT: 'Tap the spear three times in a row: the third stab is a flurry',
    hBlock: 'Raise the shield (K) just before the charge lands: a perfect block', hBlockT: 'Raise the leaf shield just before the charge lands: a perfect block',
    hRiposte: 'Now stab! After a perfect block your next hit does triple damage', hFinish: 'You are ready. Finish it!',
    tips: [
      'Raise the shield just before a hit lands: no damage, and your next stab does triple.',
      'Red means the shield will not help. Move or jump.',
      'Yellow attacks can be blocked. Purple ones grab you.',
    ],
  },
  vi: {
    tagline: 'Hiệp sĩ nhỏ. Côn trùng khổng lồ. Hạ con nào, mang theo sức mạnh con đó.',
    play: 'Chơi', fight: 'Đấu {name}', loading: 'Đang tải', bosses: 'Boss', fullscreen: 'Toàn màn hình',
    rotate: 'Xoay ngang để chơi toàn màn hình',
    kMove: 'di chuyển', kJump: 'nhảy', kStab: 'đâm', kBlock: 'giữ để đỡ', or: 'hoặc',
    choose: 'Chọn boss', close: 'Đóng', difficulty: 'Độ khó', normal: 'Thường', hard: 'Khó', radiant: 'Rực rỡ',
    carry: 'Mang theo', nothing: 'Không', noTrophy: 'Hạ một boss để mang theo chiến lợi phẩm của nó.',
    calmFlashes: 'Giảm nhấp nháy', sound: 'Âm thanh', leaveFight: 'Rời trận', otherLang: 'English',
    stick: 'Di chuyển và nhảy', shield: 'Khiên', jump: 'Nhảy', spear: 'Đâm',
    win: 'Chiến thắng', lose: 'Bại trận', again: 'Đấu lại', retry: 'Thử lại', leave: 'Thoát', next: 'Tiếp: {name}',
    won: 'Hạ {name} sau {time}.', lost: '{name} còn {pct}% máu.', closest: 'Lần gần thắng nhất từ trước tới giờ.',
    stats: 'Hạng {rank}. Trúng đòn: {hits}. Đỡ hoàn hảo: {perfects}.',
    newTime: 'Kỷ lục thời gian mới!', newRank: 'Hạng cao nhất mới!', allDone: 'Đã hạ mọi boss. Giờ thử độ khó cao hơn.', trophy: 'Bạn mang theo chiến lợi phẩm. {what}',
    perfect: 'Hoàn hảo!', lamp: 'Ngọn đèn cuối',
    hMove: 'Di chuyển bằng ← →, nhảy bằng ↑', hMoveT: 'Đẩy cần để di chuyển, đẩy lên để nhảy',
    hStab: 'Nhấn J ba lần liền: nhát thứ ba là liên kích', hStabT: 'Chạm nút giáo ba lần liền: nhát thứ ba là liên kích',
    hBlock: 'Giơ khiên (K) ngay trước khi bị húc: đỡ hoàn hảo', hBlockT: 'Giơ khiên lá ngay trước khi bị húc: đỡ hoàn hảo',
    hRiposte: 'Đâm ngay! Sau khi đỡ hoàn hảo, nhát kế tiếp mạnh gấp ba', hFinish: 'Bạn đã sẵn sàng. Hạ nó đi!',
    tips: [
      'Giơ khiên ngay trước khi đòn chạm: không mất máu, và nhát kế tiếp mạnh gấp ba.',
      'Đòn màu đỏ phá thủ, khiên không đỡ được. Hãy chạy hoặc nhảy.',
      'Đòn màu vàng đỡ được. Đòn màu tím sẽ bắt bạn.',
    ],
  },
};
/** Vietnamese boss names; the English ones are in the defs. */
const NAMES_VI = { dummy: 'Hình nộm rơm', beetle: 'Độc Giác Đại Tướng', horsefly: 'Mòng Đồ Tể', frog: 'Vũ Kiếm Lãng Khách', wasp: 'Ảnh Châm Nhẫn Giả', firefly: 'Huỳnh Mẫu Đèn Tàn' };
const TROPHY_TEXT = {
  en: {
    beetle: ['Horn Guard', 'blocking costs half the guard'], horsefly: ['Blood Needle', 'a riposte heals 8 HP'],
    frog: ["Ronin's Patience", 'wait 2 seconds and your next stab does double'], wasp: ['Paper Wings', 'jump again in the air'],
    firefly: ['Last Lamp', 'once a fight, a killing blow leaves you 20 HP'],
  },
  vi: {
    beetle: ['Sừng Hộ Thủ', 'đỡ đòn chỉ tốn nửa thanh thủ'], horsefly: ['Kim Máu', 'phản đòn hồi 8 máu'],
    frog: ['Kiên Nhẫn', 'chờ 2 giây, nhát kế tiếp mạnh gấp đôi'], wasp: ['Cánh Giấy', 'nhảy thêm một lần trên không'],
    firefly: ['Ngọn Đèn Cuối', 'mỗi trận một lần, đòn chí mạng để lại 20 máu'],
  },
};
/** What to try against each boss, shown after a defeat. */
const BOSS_TIPS = {
  en: {
    beetle: 'Stand near a wall and jump the charge: its horn gets stuck.', horsefly: 'Its mud slows you. Fight on dry floor.',
    frog: 'Watch the blade glint. The dash comes a moment later.', wasp: 'Only the real wasp casts a shadow.',
    firefly: 'Learn her flash codes, or turn on Reduce flashes for symbols.',
  },
  vi: {
    beetle: 'Đứng gần tường rồi nhảy qua cú húc: sừng nó sẽ kẹt.', horsefly: 'Bùn làm bạn chậm lại. Hãy đánh trên nền khô.',
    frog: 'Để ý ánh lóe trên lưỡi kiếm. Cú lướt tới ngay sau đó.', wasp: 'Chỉ con ong thật mới có bóng.',
    firefly: 'Học mã chớp sáng, hoặc bật Giảm nhấp nháy để thấy ký hiệu.',
  },
};

let lang = 'en';
export const setLang = l => { lang = TEXT[l] ? l : 'en'; };
export const getLang = () => lang;
export const LANGS = Object.keys(TEXT);

/** The text for key, with {name}s filled from vars. */
export const t = (key, vars = {}) => (TEXT[lang][key] ?? TEXT.en[key]).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
export const bossName = def => (lang === 'vi' && NAMES_VI[def.id]) || def.name;
export const trophyText = id => TROPHY_TEXT[lang][id].join(': ');
/** The n-th defeat's tip: the boss's own first, then the general ones in turn. */
export const tip = (id, n) => {
  const all = [BOSS_TIPS[lang][id], ...TEXT[lang].tips].filter(Boolean);
  return all[Math.max(0, n - 1) % all.length];
};
/** For the unit test that keeps both languages complete. */
export const TABLES = { TEXT, TROPHY_TEXT, BOSS_TIPS, NAMES_VI };
