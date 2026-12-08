import type { Color } from 'chess.js'

export type LessonStep = {
  /** Expected player move in SAN (e.g. 'Nxf7' or 'fxg1=N+') */
  move: string
  /** Coach prompt before the player finds the move */
  prompt: string
  /** Coach explanation shown after playing the move */
  explain: string
  /** Automatic opponent reply in SAN after this step, if any */
  reply?: string
  /** Coach narration of the opponent's reply */
  replyExplain?: string
}

export type OpeningTrapLesson = {
  id: string
  title: string
  eco: string
  side: Color
  level: 'Beginner' | 'Intermediate' | 'Club'
  summary: string
  setupMoves: readonly string[]
  steps: readonly LessonStep[]
}

export const OPENING_TRAPS: readonly OpeningTrapLesson[] = [
  {
    id: 'scholars-mate-defense',
    title: "Scholar's Mate Refutation",
    eco: 'C20',
    side: 'b',
    level: 'Beginner',
    summary: 'Neutralize White’s early queen attack cleanly while seizing rapid development.',
    setupMoves: ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5'],
    steps: [
      {
        move: 'g6',
        prompt: 'White threatens Qxf7#. Block the mate and kick the queen in one tempo — avoid Nf6? which drops the e5 pawn.',
        explain: 'g6 defends f7, attacks the queen, and keeps e5 protected by the c6 knight.',
        reply: 'Qf3',
        replyExplain: 'White tries again with Qf3, renewing the mate threat on f7.',
      },
      {
        move: 'Nf6',
        prompt: 'Now develop a piece to block the f-file and shut down the mate threat for good.',
        explain: 'Nf6 blocks the queen, develops with tempo, and prepares Bg7 and O-O. Black is already better!',
      },
    ],
  },
  {
    id: 'fried-liver',
    title: 'Fried Liver Attack',
    eco: 'C57',
    side: 'w',
    level: 'Beginner',
    summary: 'Sacrifice a knight on f7 to drag Black’s king into the middle of the board.',
    setupMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'Ng5', 'd5', 'exd5', 'Nxd5'],
    steps: [
      {
        move: 'Nxf7',
        prompt: 'Black recaptured with Nxd5? instead of Na5!. Unleash the famous Fried Liver sacrifice on f7!',
        explain: 'Nxf7 forks the queen and rook, forcing the Black king to capture.',
        reply: 'Kxf7',
        replyExplain: 'Black’s king is forced out to f7.',
      },
      {
        move: 'Qf3+',
        prompt: 'Check the exposed king while piling up a double attack on the pinned d5 knight!',
        explain: 'Qf3+ forces Ke6 to defend d5, after which Nc3 wins material with a crushing attack.',
      },
    ],
  },
  {
    id: 'legals-mate',
    title: "Légal's Mate",
    eco: 'C41',
    side: 'w',
    level: 'Beginner',
    summary: 'Sacrifice your queen to punish a greedy pin on the f3 knight with a pure minor-piece mate.',
    setupMoves: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6'],
    steps: [
      {
        move: 'Nxe5',
        prompt: 'Black ignored the center with g6?. Dare Black to take your queen by capturing the e5 pawn!',
        explain: 'Nxe5! leaves the White queen hanging — if Black takes it, mate is forced in two.',
        reply: 'Bxd1',
        replyExplain: 'Black takes the bait and captures your queen on d1!',
      },
      {
        move: 'Bxf7+',
        prompt: 'Deliver the forcing check on f7 to drive the Black king to its only square.',
        explain: 'Bxf7+ forces Ke7 — the d7 and f8 squares are blocked by Black’s own pieces.',
        reply: 'Ke7',
        replyExplain: 'Ke7 is Black’s only legal move.',
      },
      {
        move: 'Nd5#',
        prompt: 'Finish the classic mating net with your remaining knight!',
        explain: 'Nd5# is checkmate! Three minor pieces weave an unforgettable queen-sacrifice finish.',
      },
    ],
  },
  {
    id: 'noahs-ark',
    title: "Noah's Ark Trap",
    eco: 'C71',
    side: 'b',
    level: 'Intermediate',
    summary: 'Trap White’s proud Ruy Lopez light-squared bishop on b3 with a relentless pawn wave.',
    setupMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4', 'Qxd4'],
    steps: [
      {
        move: 'c5',
        prompt: 'White recaptured on d4 with the queen. Push your c-pawn to attack the queen and threaten c4!',
        explain: 'c5 gains tempo on the queen and prepares to slam the door shut on the b3 bishop.',
        reply: 'Qd5',
        replyExplain: 'White tries Qd5, threatening both Qxa8 and Qxf7#.',
      },
      {
        move: 'Be6',
        prompt: 'Defend both threats in one crisp developing move!',
        explain: 'Be6 shields f7, connects the queen to defend a8, and attacks the White queen again.',
        reply: 'Qc6+',
        replyExplain: 'White throws in a check on c6.',
      },
      {
        move: 'Bd7',
        prompt: 'Block the check while attacking the White queen once more.',
        explain: 'Bd7 keeps everything guarded and forces the queen back.',
        reply: 'Qd5',
        replyExplain: 'White retreats to d5, hoping to distract you.',
      },
      {
        move: 'c4',
        prompt: 'Now spring Noah’s Ark — trap the b3 bishop permanently!',
        explain: 'c4! The bishop on b3 is completely trapped and won on the next move.',
      },
    ],
  },
  {
    id: 'englund-trap',
    title: 'Englund Gambit Trap',
    eco: 'A40',
    side: 'b',
    level: 'Intermediate',
    summary: 'Exploit White’s pinned c3 bishop to deliver a sneaky back-rank checkmate.',
    setupMoves: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2', 'Bc3'],
    steps: [
      {
        move: 'Bb4',
        prompt: 'White attacked your queen with Bc3. Pin that bishop to the queen and king!',
        explain: 'Bb4! pins the c3 bishop — White cannot take your queen without losing theirs.',
        reply: 'Qd2',
        replyExplain: 'White tries to defend c3 with Qd2.',
      },
      {
        move: 'Bxc3',
        prompt: 'Trade off the defender on c3 to deflect the White queen away from the c1 square.',
        explain: 'Bxc3 forces Qxc3 if White wants to avoid losing a whole rook.',
        reply: 'Qxc3',
        replyExplain: 'White recaptures on c3 — leaving the c1 square unguarded!',
      },
      {
        move: 'Qc1#',
        prompt: 'Deliver the back-rank knockout!',
        explain: 'Qc1# is checkmate! The White king has zero escape squares.',
      },
    ],
  },
  {
    id: 'stafford-gambit',
    title: 'Stafford Gambit Trap',
    eco: 'C42',
    side: 'b',
    level: 'Intermediate',
    summary: 'Punish the natural-looking pin Bg5 with a lightning queen-sacrifice checkmate.',
    setupMoves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nc6', 'Nxc6', 'dxc6', 'd3', 'Bc5', 'Bg5'],
    steps: [
      {
        move: 'Nxe4',
        prompt: 'White pinned your f6 knight with Bg5?. Spring the trap by capturing on e4 and offering your queen!',
        explain: 'Nxe4! attacks f2 and dares White to grab the d8 queen.',
        reply: 'Bxd8',
        replyExplain: 'White greedily captures your queen on d8.',
      },
      {
        move: 'Bxf2+',
        prompt: 'Strike the weak f2 square with check!',
        explain: 'Bxf2+ strips away the king’s only shield and forces Ke2.',
        reply: 'Ke2',
        replyExplain: 'Ke2 is forced.',
      },
      {
        move: 'Bg4#',
        prompt: 'Bring out the light-squared bishop to finish the king!',
        explain: 'Bg4# is checkmate! Both bishops and the e4 knight cover every escape square.',
      },
    ],
  },
  {
    id: 'elephant-trap',
    title: 'Elephant Trap (QGD)',
    eco: 'D51',
    side: 'b',
    level: 'Intermediate',
    summary: 'Let White take your "free" d5 pawn — and win a clean piece via a deadly bishop check.',
    setupMoves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'],
    steps: [
      {
        move: 'Nxd5',
        prompt: 'White thought your f6 knight was pinned and grabbed d5. Capture the knight anyway!',
        explain: 'Nxd5! exposes your queen, but White’s king is about to walk into a lethal check.',
        reply: 'Bxd8',
        replyExplain: 'White takes your queen on d8.',
      },
      {
        move: 'Bb4+',
        prompt: 'Play the crucial intermediate check that wins back the White queen!',
        explain: 'Bb4+ leaves White only one legal response: blocking with Qd2.',
        reply: 'Qd2',
        replyExplain: 'White must interpose the queen on d2.',
      },
      {
        move: 'Bxd2+',
        prompt: 'Take the White queen with check.',
        explain: 'Bxd2+ forces Kxd2, after which you recapture the d8 bishop and emerge a full piece ahead!',
        reply: 'Kxd2',
        replyExplain: 'White recaptures the bishop.',
      },
      {
        move: 'Kxd8',
        prompt: 'Collect the trapped bishop on d8 to finish a full knight ahead.',
        explain: 'Kxd8 leaves Black up a clean minor piece with an easy win.',
      },
    ],
  },
  {
    id: 'blackburne-shilling',
    title: 'Blackburne Shilling Mate',
    eco: 'C50',
    side: 'b',
    level: 'Beginner',
    summary: 'A cheeky knight gambit that ends in a dazzling smothered checkmate on move 7.',
    setupMoves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5', 'Nxf7', 'Qxg2', 'Rf1', 'Qxe4+', 'Be2'],
    steps: [
      {
        move: 'Nf3#',
        prompt: 'White blocked the check with Be2? instead of Qe2. Spot the smothered checkmate in one!',
        explain: 'Nf3# is smothered checkmate — the e2 bishop is pinned to the king by your queen on e4!',
      },
    ],
  },
  {
    id: 'lasker-trap',
    title: 'Lasker Trap (Underpromotion!)',
    eco: 'D08',
    side: 'b',
    level: 'Club',
    summary: 'One of the most famous traps in chess history, crowned by a brilliant knight underpromotion.',
    setupMoves: ['d4', 'd5', 'c4', 'e5', 'dxe5', 'd4', 'e3', 'Bb4+', 'Bd2', 'dxe3', 'Bxb4'],
    steps: [
      {
        move: 'exf2+',
        prompt: 'White took your b4 bishop instead of fxe3. Push your pawn into f2 with check!',
        explain: 'exf2+ lures the White king to e2 — if Kxf2?? then Qxd1 wins the queen.',
        reply: 'Ke2',
        replyExplain: 'White steps to e2 to keep defending the d1 queen.',
      },
      {
        move: 'fxg1=N+',
        prompt: 'Promote on g1 — NOT to a queen, but underpromote to a Knight with check!',
        explain: 'fxg1=N+! rips White’s king safety apart; after Rxg1 Bg4+ wins White’s queen on d1!',
      },
    ],
  },
  {
    id: 'greek-gift',
    title: 'Greek Gift Sacrifice',
    eco: 'C11',
    side: 'w',
    level: 'Club',
    summary: 'Master the classic Bxh7+ sacrifice against a castled king when Black lacks a knight on f6.',
    setupMoves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'e5', 'Nfd7', 'Nf3', 'Be7', 'Bd3', 'O-O'],
    steps: [
      {
        move: 'Bxh7+',
        prompt: 'Black castled right into the classic French Defense Greek Gift. Strike h7!',
        explain: 'Bxh7+! tears open the kingside while Black’s knight sits passively on d7.',
        reply: 'Kxh7',
        replyExplain: 'Black accepts the bishop sacrifice.',
      },
      {
        move: 'Ng5+',
        prompt: 'Bring the knight into the attack with check!',
        explain: 'Ng5+ clears the path for your queen to jump to h5.',
        reply: 'Kg8',
        replyExplain: 'Black retreats the king to g8.',
      },
      {
        move: 'Qh5',
        prompt: 'Join the attack with your queen, threatening unstoppable checkmate on h7!',
        explain: 'Qh5 threatens Qh7# immediately — Black must give up massive material just to survive.',
      },
    ],
  },
]
