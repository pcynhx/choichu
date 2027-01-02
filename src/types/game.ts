export type AppScreen = 'MENU' | 'INTRO' | 'LOADING' | 'GAME';

export type GameOutcome = 'PLAYING' | 'LEVEL_PASSED' | 'SECRET_VICTORY';

export interface LetterTile {
  id: string;
  char: string;
  /** Logical top-left world X */
  x: number;
  /** Logical top-left world Y */
  y: number;
  /** Smoothed visual world X */
  vx: number;
  /** Smoothed visual world Y */
  vy: number;
  /** Smoothed visual elevation */
  z: number;
  /** Target elevation */
  targetZ: number;
  /** Visual squash/stretch scale */
  scale: number;
  /** Recent positions for motion-blur trail */
  trail: { x: number; y: number; z: number }[];
  /** Seed for deterministic hand-drawn sketch lines */
  seed: number;
  /** Billiard physics horizontal velocity (px/s) */
  flyVx?: number;
  /** Billiard physics vertical velocity (px/s) */
  flyVy?: number;
}

export interface WordGroup {
  id: string;
  text: string;
  tiles: LetterTile[];
  isTa: boolean;
  isToSac: boolean;
  isQua: boolean;
  isTua: boolean;
  isTau: boolean;
  isAu: boolean;
  isTu: boolean;
  isASac: boolean;
  isOSac: boolean;
  isAt: boolean;
  isOt: boolean;
  isQuaSac: boolean;
  isQuat: boolean;
  isTaSac: boolean;
  isTo: boolean;
  isTuSac: boolean;
  isUSac: boolean;
  isUa: boolean;
  isUt: boolean;
  isTac: boolean;
  isAc: boolean;
  isCa: boolean;
  isCaSac: boolean;
  isCat: boolean;
  isQuo: boolean;
  isTuaSac: boolean;
  // Level 4 words ("mơ" intentionally reserved)
  isIm: boolean;
  isIt: boolean;
  isMi: boolean;
  isMiSac: boolean;
  isMit: boolean;
  isMoHuyen: boolean; // placeholder unused
  isMo: boolean; // mô
  isMoHoi: boolean; // mổ
  isMoSac: boolean; // mố
  isMoi: boolean; // môi
  isMoiSac: boolean; // mối
  isMot: boolean; // mốt
  isMoHornHoi: boolean; // mở
  isMoHornSac: boolean; // mớ
  isMoiHornSac: boolean; // mới
  isOHatHoi: boolean; // ổ
  isOHatSac: boolean; // ố
  isOi: boolean; // ôi
  isOiHoi: boolean; // ổi
  isOiSac: boolean; // ối
  isOm: boolean; // ôm
  isOmSac: boolean; // ốm
  isOHornHoi: boolean; // ở
  isOiHorn: boolean; // ơi
  isOiHornSac: boolean; // ới
  isTi: boolean; // ti
  isTiHoi: boolean; // tỉ
  isTiSac: boolean; // tí
  isTim: boolean; // tim
  isTimSac: boolean; // tím
  isTit: boolean; // tít
  isToHat: boolean; // tô
  isToHatHoi: boolean; // tổ
  isToHatSac: boolean; // tố
  isToi: boolean; // tôi
  isToiSac: boolean; // tối
  isTom: boolean; // tôm
  isTot: boolean; // tốt
  isToiHorn: boolean; // tơi
  isToiHornSac: boolean; // tới
  isTomHornHoi: boolean; // tởm
  isFirstPerson: boolean;
  isWord: boolean;
}

export interface SnapCandidate {
  kind: 'replace' | 'attach' | 'insert' | 'stackTop' | 'stackBottom';
  x: number;
  y: number;
  gapX?: number;
  targetTileId?: string;
  insertAfterId?: string;
  insertBeforeId?: string;
}

export interface DragState {
  tileId: string;
  offsetX: number;
  offsetY: number;
  startX: number;
  startY: number;
  snap: SnapCandidate | null;
}

export interface MoveRipple {
  x: number;
  y: number;
  age: number;
}

export interface WorldConfig {
  worldWidth: number;
  worldHeight: number;
  roomLeft: number;
  roomTop: number;
  roomBottom: number;
  roomRight: number;
  room1Top: number;
  room1Bottom: number;
  hallwayTop: number;
  hallwayBottom: number;
  room2Top: number;
  room2Bottom: number;
  hallway2Top: number;
  hallway2Bottom: number;
  room3Top: number;
  room3Bottom: number;
  hallway3Top: number;
  hallway3Bottom: number;
  room4Top: number;
  room4Bottom: number;
  hallway4Top: number;
  hallway4Bottom: number;
  room5Top: number;
  room5Bottom: number;
  tileSize: number;
  tileDepth: number;
  tileStep: number;
  passageLeft: number;
  passageRight: number;
  passageTop: number;
}

export interface SavedTileData {
  id: string;
  char: string;
  x: number;
  y: number;
  seed: number;
}

export interface SavedProgress {
  unlockedLevel: 1 | 2 | 3 | 4;
  hasSteeredTa?: boolean;
  hasShownTaIntro?: boolean;
  achievements?: string[];
  achievementRooms?: Record<string, 1 | 2 | 3 | 4>;
  discoveredWords?: string[];
  shownDictionaryWords?: string[];
  savedState: {
    currentRoom: 1 | 2 | 3 | 4;
    tiles: SavedTileData[];
    hasCompletedTac?: boolean;
    hasSeenAc?: boolean;
  } | null;
}

export type StartMode = 'continue' | 'level1' | 'level2' | 'level3' | 'level4' | 'level5' | 'restart';

export const TUA_ACHIEVEMENT_ID =
  '5 giây trước tôi vừa nói là 5 giây trước tôi vừa nói là 5s trước tôi vừa nói là...';

export const TUA_ACHIEVEMENT_OVERFLOW_TEXT =
  '5 giây trước tôi vừa nói là 5 giây trước tôi vừa nói là 5s trước tôi vừa nói là '.repeat(26);

export const VUA_TIENG_VIET_ACHIEVEMENT_ID = 'vua tiếng việt';

export const ALL_DISCOVERABLE_WORDS: string[] = [
  'ta',
  'qua',
  'tau',
  'au',
  'tu',
  'tua',
  'tác',
  'ác',
  'ca',
  'cá',
  'cát',
  'tớ',
  'á',
  'ớ',
  'át',
  'ớt',
  'quá',
  'quát',
  'tá',
  'tơ',
  'tú',
  'ú',
  'úa',
  'út',
  'quơ',
  'túa',
  // Level 4
  'im',
  'ít',
  'mi',
  'mí',
  'mít',
  'mô',
  'mổ',
  'mố',
  'môi',
  'mối',
  'mốt',
  'mở',
  'mớ',
  'mới',
  'ổ',
  'ố',
  'ôi',
  'ổi',
  'ối',
  'ôm',
  'ốm',
  'ở',
  'ơi',
  'ới',
  'ti',
  'tỉ',
  'tí',
  'tim',
  'tím',
  'tít',
  'tô',
  'tổ',
  'tố',
  'tôi',
  'tối',
  'tôm',
  'tốt',
  'tơi',
  'tới',
  'tởm',
];

export const EASTER_EGG_WORDS: string[] = [
  'tau',
  'au',
  'tu',
  'tua',
  'ác',
  'ca',
  'cá',
  'cát',
  'á',
  'ớ',
  'át',
  'ớt',
  'quá',
  'quát',
  'tá',
  'tơ',
  'tú',
  'ú',
  'úa',
  'út',
  'quơ',
  'túa',
  'im',
  'ít',
  'mi',
  'mí',
  'mít',
  'mô',
  'mổ',
  'mố',
  'môi',
  'mối',
  'mốt',
  'mở',
  'mớ',
  'mới',
  'ổ',
  'ố',
  'ôi',
  'ổi',
  'ối',
  'ôm',
  'ốm',
  'ở',
  'ơi',
  'ới',
  'ti',
  'tỉ',
  'tí',
  'tim',
  'tím',
  'tít',
  'tô',
  'tổ',
  'tố',
  'tôi',
  'tối',
  'tôm',
  'tốt',
  'tơi',
  'tới',
  'tởm',
];

export const ROOM_WORDS: Record<1 | 2 | 3 | 4, string[]> = {
  1: ['ta', 'qua', 'tau', 'au', 'tu', 'tua'],
  2: ['ta', 'tác', 'ác', 'ca', 'cá', 'cát', 'á', 'tá', 'át'],
  3: [
    'tớ',
    'qua',
    'ta',
    'tau',
    'au',
    'tu',
    'tua',
    'á',
    'ớ',
    'át',
    'ớt',
    'quá',
    'quát',
    'tá',
    'tơ',
    'tú',
    'ú',
    'úa',
    'út',
    'quơ',
    'túa',
  ],
  4: [
    'tớ',
    'tơ',
    'ớ',
    'ớt',
    'im',
    'ít',
    'mi',
    'mí',
    'mít',
    'mô',
    'mổ',
    'mố',
    'môi',
    'mối',
    'mốt',
    'mở',
    'mớ',
    'mới',
    'ổ',
    'ố',
    'ôi',
    'ổi',
    'ối',
    'ôm',
    'ốm',
    'ở',
    'ơi',
    'ới',
    'ti',
    'tỉ',
    'tí',
    'tim',
    'tím',
    'tít',
    'tô',
    'tổ',
    'tố',
    'tôi',
    'tối',
    'tôm',
    'tốt',
    'tơi',
    'tới',
    'tởm',
  ],
};

export interface AchievementDef {
  id: string;
  title: string;
  overflow?: boolean;
  defaultRoom: 1 | 2 | 3 | 4;
}

export const ALL_ACHIEVEMENTS: AchievementDef[] = [
  { id: 'toi biet noi tieng viet', title: 'toi biet noi tieng viet', defaultRoom: 1 },
  { id: 'viên cẹo của ác nhân!', title: 'viên cẹo của ác nhân!', defaultRoom: 2 },
  { id: 'có con cá chiên', title: 'có con cá chiên', defaultRoom: 2 },
  {
    id: TUA_ACHIEVEMENT_ID,
    title: TUA_ACHIEVEMENT_OVERFLOW_TEXT,
    overflow: true,
    defaultRoom: 1,
  },
  { id: VUA_TIENG_VIET_ACHIEVEMENT_ID, title: 'vua tiếng việt', defaultRoom: 4 },
];

export function getAchievementRoom(
  id: string,
  achievementRooms?: Record<string, 1 | 2 | 3 | 4>
): 1 | 2 | 3 | 4 {
  const recorded = achievementRooms?.[id];
  if (recorded === 1 || recorded === 2 || recorded === 3 || recorded === 4) {
    return recorded;
  }
  const def = ALL_ACHIEVEMENTS.find((a) => a.id === id);
  return def?.defaultRoom ?? 1;
}

export function filterAchievementsWithoutRoom(
  achievements: string[] | undefined,
  achievementRooms: Record<string, 1 | 2 | 3 | 4> | undefined,
  room: 1 | 2 | 3 | 4
): { achievements: string[]; achievementRooms: Record<string, 1 | 2 | 3 | 4> } {
  const kept: string[] = [];
  const nextRooms: Record<string, 1 | 2 | 3 | 4> = {};
  for (const id of achievements ?? []) {
    const achRoom = getAchievementRoom(id, achievementRooms);
    if (achRoom !== room) {
      kept.push(id);
      nextRooms[id] = achRoom;
    }
  }
  return { achievements: kept, achievementRooms: nextRooms };
}

export interface WordDictionaryEntry {
  word: string;
  title: string;
  meanings: string[];
  note?: string;
  extraNote?: string;
}

export const WORD_DICTIONARY: Record<string, WordDictionaryEntry> = {
  á: {
    word: 'á',
    title: 'á',
    meanings: ['(tht) tiếng thốt lên khi giật mình, sợ hãi hoặc đau bất ngờ.'],
    note: 'chú thích: hét lớn quá dễ làm vỡ tung cả chữ.',
  },
  ác: {
    word: 'ác',
    title: 'ác',
    meanings: ['(tt) độc ác, hung ác, có tâm địa xấu xa.'],
    note: 'chú thích: trong trò chơi là "ác nhân", nhưng gặp rồi mới thấy cũng không ác lắm.',
  },
  át: {
    word: 'át',
    title: 'át (quân bài)',
    meanings: ['(dt) quân bài đặc biệt trong bộ bài tây (ký hiệu A), thường có giá trị cao nhất.'],
  },
  au: {
    word: 'au',
    title: 'au (đỏ au)',
    meanings: ['(tt) đỏ tươi, rực rỡ.'],
  },
  ca: {
    word: 'ca',
    title: 'ca (ca hát)',
    meanings: ['(đgt) hát, cất giọng theo giai điệu.'],
  },
  cá: {
    word: 'cá',
    title: 'cá',
    meanings: ['(dt) động vật có xương sống sống dưới nước, thở bằng mang và bơi bằng vây.'],
    note: 'chú thích: thêm dấu sắc để chiên lên thành món cá thơm nóng.',
  },
  cát: {
    word: 'cát',
    title: 'cát',
    meanings: ['(dt) những hạt đá nhỏ li ti, rời rạc, thường có ở bãi biển hoặc sa mạc.'],
    note: 'chú thích: kéo chuột hoặc đi ngang qua để nghịch cát.',
  },
  im: {
    word: 'im',
    title: 'im',
    meanings: ['(đgt) không nói, không phát ra tiếng động.'],
    note: 'chú thích: khi đang bật âm thanh mà ghép "im", mọi âm thanh sẽ tạm lặng.',
  },
  ít: {
    word: 'ít',
    title: 'ít',
    meanings: ['(tt) không nhiều, có số lượng nhỏ.'],
  },
  mi: {
    word: 'mi',
    title: 'mi',
    meanings: ['(đt) (PNMT) mày.'],
    note: 'chú thích: "mi" là cách xưng hô thân mật hoặc ngang hàng tương đương "mày" trong phương ngữ miền Trung.',
  },
  mí: {
    word: 'mí',
    title: 'mí (mí mắt)',
    meanings: ['(dt) lớp da mỏng viền quanh và che phủ bên ngoài nhãn cầu.'],
  },
  mít: {
    word: 'mít',
    title: 'mít',
    meanings: ['(dt) loại quả lớn, vỏ có nhiều gai nhỏ, bên trong có múi vàng thơm ngọt.'],
  },
  mô: {
    word: 'mô',
    title: 'mô',
    meanings: ['(đt) (PNMT) đâu.'],
    note: 'chú thích: "mô" = đâu (PNMT). câu thoại "ở mô á? ở ni nì!" nghĩa là "ở đâu á? ở đây này!"',
  },
  mổ: {
    word: 'mổ',
    title: 'mổ',
    meanings: ['(đgt) (chim) dùng mỏ gõ liên tiếp để nhặt thức ăn hoặc chích vào vật gì.'],
  },
  mố: {
    word: 'mố',
    title: 'mố (mố cầu)',
    meanings: ['(dt) khối kết cấu xây ở hai đầu nhịp cầu, nối liền cầu với nền đường.'],
  },
  môi: {
    word: 'môi',
    title: 'môi',
    meanings: ['(dt) bộ phận mềm viền quanh miệng.'],
  },
  mối: {
    word: 'mối',
    title: 'mối (con mối)',
    meanings: ['(dt) côn trùng nhỏ sống thành đàn, hay đục gỗ và bò thành hàng trên tường.'],
  },
  mốt: {
    word: 'mốt',
    title: 'mốt',
    meanings: ['(st) một, dùng đứng sau hàng chục từ hai mươi trở lên (hai mươi mốt, ba mươi mốt...).'],
  },
  mở: {
    word: 'mở',
    title: 'mở',
    meanings: ['(đgt) làm cho lối đi hoặc cánh cửa thông ra, không còn khép kín.'],
  },
  mớ: {
    word: 'mớ',
    title: 'mớ (nói mớ)',
    meanings: ['(đgt) nói lảm nhảm, không rõ chữ khi đang ngủ.'],
  },
  mới: {
    word: 'mới',
    title: 'mới',
    meanings: ['(tt) vừa xuất hiện, chưa cũ, lần đầu tiên có.'],
  },
  ổ: {
    word: 'ổ',
    title: 'ổ (ổ cắm điện)',
    meanings: ['(dt) thiết bị dùng để cắm phích điện và dẫn nguồn điện.'],
  },
  ố: {
    word: 'ố',
    title: 'ố (vết ố)',
    meanings: ['(tt) bị bám bẩn loang lổ ngả màu vàng nâu, khó tẩy sạch.'],
  },
  ôi: {
    word: 'ôi',
    title: 'ôi',
    meanings: ['(tht) tiếng thốt lên biểu lộ cảm xúc mạnh như ngạc nhiên, tiếc nuối hay chán ngán.'],
  },
  ổi: {
    word: 'ổi',
    title: 'ổi',
    meanings: ['(dt) quả có vỏ xanh, ruột trắng hoặc hồng, vị giòn ngọt hơi chát.'],
  },
  ối: {
    word: 'ối',
    title: 'ối',
    meanings: ['(tht) tiếng kêu thốt lên khi bất ngờ, giật mình.'],
  },
  ôm: {
    word: 'ôm',
    title: 'ôm',
    meanings: ['(đgt) vòng tay qua người hoặc vật khác mà ép sát vào mình.'],
  },
  ốm: {
    word: 'ốm',
    title: 'ốm',
    meanings: ['(tt) bị bệnh, không khỏe trong người; (PNMN) gầy gò, thiếu cân.'],
  },
  ở: {
    word: 'ở',
    title: 'ở',
    meanings: ['(đgt) cư trú, sinh sống tại một nơi nào đó.'],
  },
  ơi: {
    word: 'ơi',
    title: 'ơi',
    meanings: ['(tht) tiếng dùng để gọi hoặc đáp lại một cách thân mật.'],
  },
  ới: {
    word: 'ới',
    title: 'ới',
    meanings: ['(đgt) cất tiếng gọi ai đó từ xa.'],
  },
  ớ: {
    word: 'ớ',
    title: 'ớ',
    meanings: ['(tht) tiếng thốt lên tỏ ý ngạc nhiên, bất ngờ hoặc thắc mắc.'],
  },
  ớt: {
    word: 'ớt',
    title: 'ớt',
    meanings: ['(dt) quả nhỏ có vị cay nồng, khi chín thường chuyển sang màu đỏ.'],
    note: 'chú thích: quả gì mà cay cay thế xin thưa rằng quả ớt — di chuột lại gần coi chừng bị khè lửa đấy!',
  },
  qua: {
    word: 'qua',
    title: 'qua',
    meanings: ['(đgt) đi từ bên này sang bên kia.'],
    note: 'chú thích: dùng với nghĩa "qua màn", cũng là một từ mở đầu rất tự nhiên.',
    extraNote:
      'từ này còn có thể dùng làm đại từ cổ, nhưng vì ít phổ biến nên trò chơi không dùng nghĩa đó.',
  },
  quá: {
    word: 'quá',
    title: 'quá',
    meanings: ['(pht) biểu thị mức độ vượt hẳn mức bình thường.'],
    note: 'chú thích: chữ phóng to lên để thể hiện mức độ vượt hẳn bình thường, không chỉ riêng chuyện kích thước.',
  },
  quát: {
    word: 'quát',
    title: 'quát',
    meanings: ['(đgt) nói rất lớn tiếng, gay gắt để trách mắng hoặc ra lệnh.'],
    note: 'chú thích: nghe quen quen như lúc ở nhà bị mẹ mắng.',
  },
  quơ: {
    word: 'quơ',
    title: 'quơ',
    meanings: ['(đgt) vung tay, đưa tay gạt hoặc khua qua lại xung quanh.'],
  },
  ta: {
    word: 'ta',
    title: 'ta',
    meanings: [
      '(đt) mình (ngôi thứ nhất số ít).',
      '(đt) chúng ta (ngôi thứ nhất số nhiều).',
      '(tt) thuộc về mình, của mình.',
    ],
    note: 'chú thích: vừa ngắn vừa không dấu, rất hợp để làm nhân vật đầu tiên người chơi điều khiển.',
  },
  tá: {
    word: 'tá',
    title: 'tá',
    meanings: ['(dt) đơn vị đếm gồm mười hai cái cùng loại (1 tá = 12).'],
  },
  tác: {
    word: 'tác',
    title: 'tác (tác giả)',
    meanings: ['(dt) cách gọi tắt của "tác giả" — người sáng tạo ra tác phẩm.'],
  },
  tau: {
    word: 'tau',
    title: 'tau',
    meanings: ['(đt) (PNMT) tao.'],
    note: 'chú thích: cũng là từ ngôi thứ nhất nên điều khiển được. câu "mi làm chi rứa?" nghĩa là "mày làm gì thế?"',
  },
  ti: {
    word: 'ti',
    title: 'ti',
    meanings: ['(dt) núm nhỏ; tiếng gọi vui, thân mật.'],
    note: 'chú thích: vừa ghép xong là hiện nhanh một tấm hình bất ngờ trong chớp mắt.',
  },
  tỉ: {
    word: 'tỉ',
    title: 'tỉ',
    meanings: ['(st) một nghìn triệu (1 000 000 000).'],
  },
  tí: {
    word: 'tí',
    title: 'tí (con chuột)',
    meanings: ['(dt) chi đầu tiên trong 12 địa chi (12 con giáp), mang hình tượng con chuột.'],
    note: 'chú thích: trong từ điển chuẩn từ này thường được viết là "tý".',
  },
  tim: {
    word: 'tim',
    title: 'tim',
    meanings: ['(dt) cơ quan bơm máu trong lồng ngực; biểu tượng của tình yêu.'],
  },
  tím: {
    word: 'tím',
    title: 'tím',
    meanings: ['(tt) màu sắc pha giữa xanh lam và đỏ.'],
  },
  tít: {
    word: 'tít',
    title: 'tít',
    meanings: ['(tt) tiếng kêu sắc, ngắn và đều của thiết bị điện tử.'],
  },
  tô: {
    word: 'tô',
    title: 'tô (tô màu)',
    meanings: ['(đgt) quệt, vẽ phủ màu lên mặt giấy hoặc bề mặt đồ vật.'],
  },
  tổ: {
    word: 'tổ',
    title: 'tổ (tổ chim)',
    meanings: ['(dt) nơi chim bện cành lá, cỏ khô để ở và đẻ trứng.'],
  },
  tố: {
    word: 'tố',
    title: 'tố (tố cáo)',
    meanings: ['(đgt) trình báo cho người có trách nhiệm biết về hành vi sai trái.'],
  },
  tôi: {
    word: 'tôi',
    title: 'tôi',
    meanings: ['(đt) từ tự xưng ngôi thứ nhất một cách lịch sự, trang trọng.'],
    note: 'chú thích: cũng là từ ngôi thứ nhất nên điều khiển di chuyển được như "ta" và "tớ".',
  },
  tối: {
    word: 'tối',
    title: 'tối',
    meanings: ['(tt) thiếu ánh sáng, mờ mịt, trời về đêm.'],
  },
  tôm: {
    word: 'tôm',
    title: 'tôm',
    meanings: ['(dt) loài giáp xác sống ở nước; khi nấu chín chuyển màu đỏ cam.'],
  },
  tốt: {
    word: 'tốt',
    title: 'tốt (quân tốt)',
    meanings: ['(dt) quân cờ nhỏ nhất trong cờ vua.', '(tt) hay, đẹp, đáng khen.'],
    note: 'chú thích: kết hợp cả hai nghĩa thành quân tốt giơ ngón cái khen ngợi.',
  },
  tơ: {
    word: 'tơ',
    title: 'tơ (tơ nhện)',
    meanings: ['(dt) sợi mảnh do nhện hoặc tằm tiết ra để giăng lưới, làm kén.'],
  },
  tớ: {
    word: 'tớ',
    title: 'tớ',
    meanings: ['(đt) cách tự xưng ngôi thứ nhất giữa bạn bè ngang hàng; mình, tôi.'],
    note: 'chú thích: cũng là từ ngôi thứ nhất nên có thể điều khiển di chuyển được như "ta".',
  },
  tơi: {
    word: 'tơi',
    title: 'tơi',
    meanings: ['(tt) trạng thái rời ra thành các hạt hoặc sợi nhỏ, không còn dính vào nhau.'],
  },
  tới: {
    word: 'tới',
    title: 'tới',
    meanings: ['(đgt) đi đến nơi.'],
  },
  tởm: {
    word: 'tởm',
    title: 'tởm',
    meanings: ['(tt) gây cảm giác ghê rợn, khó chịu đến mức muốn tránh xa.'],
  },
  tu: {
    word: 'tu',
    title: 'tu (đi tu)',
    meanings: ['(đgt) rèn luyện theo giới luật tôn giáo, tách khỏi sinh hoạt đời thường.'],
    note: 'chú thích: đi tu là không được kết hôn.',
  },
  tú: {
    word: 'tú',
    title: 'tú (tú lơ khơ)',
    meanings: ['(dt) cách gọi tắt của bộ bài tây gồm 52 lá.'],
  },
  tua: {
    word: 'tua',
    title: 'tua',
    meanings: ['(đgt) kéo nhanh băng hoặc tiến trình video tiến tới hay lùi lại.'],
  },
  túa: {
    word: 'túa',
    title: 'túa',
    meanings: ['(đgt) tràn ra, đổ ra hoặc phun ra rất nhiều cùng một lúc.'],
  },
  ú: {
    word: 'ú',
    title: 'ú',
    meanings: ['(tt) (PNMN) béo tròn, mập mạp, đầy đặn.'],
  },
  úa: {
    word: 'úa',
    title: 'úa',
    meanings: ['(tt) (lá, hoa) đã héo, ngả sang màu vàng xỉn, không còn tươi.'],
  },
  út: {
    word: 'út',
    title: 'út',
    meanings: ['(tt) nhỏ nhất, bé nhất hoặc cuối cùng trong nhóm (em út, ngón út).'],
    note: 'chú thích: ngược với độ phóng đại của "quá", chữ "út" thu nhỏ thật về kích thước.',
  },
};
