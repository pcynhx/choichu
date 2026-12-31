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

export type StartMode = 'continue' | 'level1' | 'level2' | 'level3' | 'level4' | 'restart';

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
  4: ['tớ', 'tơ', 'ớ'],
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
    meanings: ['(tht) tiếng thốt lên khi giật mình, sợ hãi hoặc đau đớn bất ngờ.'],
    note: 'chú thích: hét to quá dễ vỡ luôn cả chữ đấy.',
  },
  ác: {
    word: 'ác',
    title: 'ác',
    meanings: ['(tt) độc ác, hung ác, có tâm địa xấu xa, thích làm hại người khác.'],
    note: 'chú thích: "ác" ở đây là "ác nhân", thực ra chẳng ác...',
  },
  át: {
    word: 'át',
    title: 'át (quân bài)',
    meanings: ['(dt) quân bài đặc biệt, thường có giá trị cao nhất trong bộ bài tú lơ khơ (ký hiệu A).'],
  },
  au: {
    word: 'au',
    title: 'au (đỏ AU)',
    meanings: ['(tt) màu đỏ tươi.'],
  },
  ca: {
    word: 'ca',
    title: 'ca (CA hát)',
    meanings: ['(đt) hát, biểu diễn giọng hát.'],
  },
  cá: {
    word: 'cá',
    title: 'cá',
    meanings: ['(dt) động vật có xương sống ở dưới nước, thở bằng mang, bơi bằng vây.'],
    note: 'chú thích: đem chiên giòn lên là có ngay một dĩa cá thơm phức.',
  },
  cát: {
    word: 'cát',
    title: 'cát',
    meanings: ['(dt) những hạt đá, khoáng vật rất nhỏ và rời rạc, thường thấy ở bãi biển hay sa mạc.'],
    note: 'chú thích: kéo chuột hoặc cho nhân vật đi ngang qua để nghịch cát.',
  },
  ớ: {
    word: 'ớ',
    title: 'ớ',
    meanings: ['(tht) tiếng thốt lên tỏ ý ngạc nhiên, bất ngờ hoặc thắc mắc trước điều gì đó.'],
  },
  ớt: {
    word: 'ớt',
    title: 'ớt',
    meanings: ['(dt) quả có vị cay nồng, khi chín thường chuyển màu đỏ rực.'],
    note: 'chú thích: quả gì mà cay cay thế xin thưa rằng quả ớt: ăn vào thì nó làm sao? không sao! ăn vào thì sẽ... thè ra lửa =)))).',
  },
  qua: {
    word: 'qua',
    title: 'qua',
    meanings: ['(đgt) đi từ bên này sang bên kia.'],
    note: 'chú thích: nghĩa là "qua màn". cũng là một ứng cử viên sáng giá cho mở đầu.',
    extraNote:
      'từ này hóa ra cũng có thể dùng làm đại từ, nhưng mà nó là từ cổ và không phổ biến nên không được dùng với nghĩa đó nhé nhé.',
  },
  quá: {
    word: 'quá',
    title: 'quá',
    meanings: ['(pht) biểu thị mức độ vượt hẳn mức bình thường.'],
    note: "chú thích: từ quá to lên, không phải vì quá nghĩa là to, không phải ý chỉ 'to quá', mà sự to ở đây ý chỉ mức độ lớn vượt mức bình thường",
  },
  quát: {
    word: 'quát',
    title: 'quát',
    meanings: ['(đgt) nói rất lớn tiếng, gay gắt để trách mắng hoặc ra lệnh.'],
    note: 'chú thích: asian mom...',
  },
  quơ: {
    word: 'quơ',
    title: 'quơ',
    meanings: ['(đgt) vung tay, đưa tay gạt hoặc khua khoắng qua lại xung quanh.'],
  },
  ta: {
    word: 'ta',
    title: 'ta',
    meanings: [
      '(đt sí) mình',
      '(đt sn) chúng ta',
      '(tt) thuộc về mình, của mình.',
    ],
    note: "chú thích: nó là từ ngôi thứ nhất vừa ngắn vừa không dấu. thật là một 'ứng cử viên sáng giá' cho giai đoạn đầu!",
  },
  tá: {
    word: 'tá',
    title: 'tá',
    meanings: ['(dt) đơn vị đếm gồm mười hai cái cùng loại (1 tá = 12).'],
  },
  tác: {
    word: 'tác',
    title: 'tác (TÁC GIẢ)',
    meanings: ['(dt) tiếng gọi tắt của "tác giả" — người làm ra, sáng tạo ra tác phẩm.'],
  },
  tau: {
    word: 'tau',
    title: 'tau',
    meanings: ['(đt) (PNMT) tao.'],
    note: 'chú thích: thì cũng là từ ngôi thứ nhất mà ha. câu nói "mi làm chi rứa?" là cách nói PNMT của "mày làm gì thế?" (tôi tự dịch).',
  },
  tơ: {
    word: 'tơ',
    title: 'tơ (TƠ nhện)',
    meanings: ['(dt) sợi mảnh do nhện, tằm... tiết ra để giăng lưới hoặc làm kén.'],
  },
  tớ: {
    word: 'tớ',
    title: 'tớ',
    meanings: ['(đt sí) tiếng tự xưng ở ngôi thứ nhất giữa bạn bè ngang hàng; mình, tôi.'],
    note: 'chú thích: cũng là từ chỉ ngôi thứ nhất nên có thể điều khiển di chuyển được như "ta".',
  },
  tu: {
    word: 'tu',
    title: 'tu (đi TU)',
    meanings: [
      '(đgt) tách mình ra khỏi đời sống bình thường để sống theo những quy giới nhất định của một tôn giáo.',
    ],
    note: 'chú thích: hình như là đi tu là không được kết hôn.',
  },
  tú: {
    word: 'tú',
    title: 'tú (tú lơ khơ)',
    meanings: ['(dt) tiếng gọi tắt của "tú lơ khơ" — bộ bài tây gồm 52 lá dùng để chơi.'],
  },
  tua: {
    word: 'tua',
    title: 'tua',
    meanings: [
      '(đgt) cuộn/kéo băng từ hoặc tiến trình video nhanh về phía trước hoặc lùi về phía sau (tua video).',
    ],
  },
  túa: {
    word: 'túa',
    title: 'túa',
    meanings: ['(đgt) tràn ra, đổ ra hoặc phun ra rất nhiều và nhanh cùng một lúc.'],
  },
  ú: {
    word: 'ú',
    title: 'ú',
    meanings: ['(tt) (PNMN) béo tròn, mập mạp, đầy đặn.'],
  },
  úa: {
    word: 'úa',
    title: 'úa',
    meanings: ['(tt) (lá cây, hoa) đã héo, ngả sang màu vàng xỉn, không còn tươi nữa.'],
  },
  út: {
    word: 'út',
    title: 'út',
    meanings: ['(tt) nhỏ nhất, bé nhất hoặc cuối cùng trong cùng một nhóm (như em út, ngón út).'],
    note: 'chú thích: vậy nên, sự bé, ngược lại với to của từ "quá" không phải như nóng với lạnh, hay tốt với xấu. sự bé ở đây là bé thật.',
  },
};
