import { useId } from 'react';

/** Trame's faces (validated drawings, 2026-12-24; the panda, 2027-01-02) and what each is doing. */
export const MASCOT_KINDS = ['panda', 'weaver', 'ball', 'cat'] as const;
export type MascotKind = (typeof MASCOT_KINDS)[number];
/** `quiet`: in the middle of speaking, the mouth closed between two sounds. */
export type Mood = 'rest' | 'listen' | 'think' | 'speak' | 'quiet' | 'joy';

const INDIGO = '#4b50d9';
const LIGHT = '#8b90f2';
const PALE = '#dcdefc';
const NIGHT = '#1f2158';
const ORANGE = '#f2793a';
const YELLOW = '#f6b93b';
const WOOD = '#c98a50';
const round = { strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

function Eyes({ y, gap, r, mood }: Readonly<{ y: number; gap: number; r: number; mood: Mood }>) {
  if (mood === 'rest')
    return (
      <g fill="none" stroke="#fff" strokeWidth="5" {...round}>
        {[-1, 1].map((side) => (
          <path key={side} d={`M${100 + side * gap - r} ${y} q${r} ${r * 0.95} ${r * 2} 0`} />
        ))}
      </g>
    );
  if (mood === 'joy')
    return (
      <g fill="none" stroke="#fff" strokeWidth="5" {...round}>
        {[-1, 1].map((side) => (
          <path key={side} d={`M${100 + side * gap - r} ${y + 4} q${r} ${-r * 1.2} ${r * 2} 0`} />
        ))}
      </g>
    );
  const big = mood === 'listen' ? r * 1.16 : r;
  const [dx, dy] = mood === 'think' ? [r * 0.32, -r * 0.38] : [0, 0];
  return (
    <g className="mascot-eyes">
      {[-1, 1].map((side) => {
        const x = 100 + side * gap;
        return (
          <g key={side}>
            <circle cx={x} cy={y} r={big} fill="#fff" />
            <circle cx={x + dx} cy={y + dy} r={big * 0.58} fill={NIGHT} />
            <circle cx={x + dx + big * 0.2} cy={y + dy - big * 0.24} r={big * 0.2} fill="#fff" />
          </g>
        );
      })}
    </g>
  );
}

function Mouth({ y, mood }: Readonly<{ y: number; mood: Mood }>) {
  if (mood === 'speak')
    return (
      <>
        <path
          d={`M90 ${y - 3} h20 a10 12 0 0 1 -20 0z`}
          fill="#fff"
          stroke="#fff"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse cx="100" cy={y + 5.5} rx="4.6" ry="2.6" fill={ORANGE} />
      </>
    );
  if (mood === 'think')
    return <path d={`M95 ${y} h10`} stroke="#fff" strokeWidth="4.5" strokeLinecap="round" />;
  if (mood === 'listen') return <circle cx="100" cy={y + 1} r="4.5" fill="#fff" />;
  return (
    <path d={`M91 ${y - 2} q9 9 18 0`} fill="none" stroke="#fff" strokeWidth="4.5" {...round} />
  );
}

const Ball = ({ mood }: Readonly<{ mood: Mood }>) => {
  const clip = useId();
  return (
    <>
      <ellipse cx="82" cy="171" rx="13" ry="7" fill={NIGHT} />
      <ellipse cx="118" cy="171" rx="13" ry="7" fill={NIGHT} />
      <path
        d="M146 146 C176 160 184 136 170 130 C156 126 154 146 172 154 C182 158 190 152 194 146"
        fill="none"
        stroke={INDIGO}
        strokeWidth="7"
        {...round}
      />
      <clipPath id={clip}>
        <circle cx="100" cy="104" r="66" />
      </clipPath>
      <circle cx="100" cy="104" r="66" fill={INDIGO} />
      <g
        clipPath={`url(#${clip})`}
        fill="none"
        stroke={LIGHT}
        strokeWidth="5"
        strokeLinecap="round"
      >
        <path d="M34 84 C56 44 104 28 150 52M30 70 C54 30 106 14 158 42M36 100 C54 62 98 44 142 62" />
        <path d="M58 164 C96 170 140 152 164 118M46 150 C88 160 134 142 166 102M80 172 C120 172 150 156 170 132" />
      </g>
      <Eyes y={104} gap={24} r={14.5} mood={mood} />
      <Mouth y={131} mood={mood} />
    </>
  );
};

const Weaver = ({ mood }: Readonly<{ mood: Mood }>) => (
  <>
    <path
      d="M84 172 v12 m-8 0 h16 M116 172 v12 m-8 0 h16"
      stroke={WOOD}
      strokeWidth="5"
      strokeLinecap="round"
    />
    <path d="M148 118 L190 108 L184 126 L192 138 L150 142z" fill={WOOD} />
    <path
      d="M100 26 C146 26 162 70 160 112 C158 152 134 174 100 174 C66 174 42 152 40 112 C38 70 54 26 100 26z"
      fill={YELLOW}
    />
    <path d="M72 132 C76 160 124 160 128 132 C124 122 76 122 72 132z" fill="#fde2a4" />
    <path
      d="M42 104 C30 122 34 146 54 154 C64 140 62 116 42 104z M158 104 C170 122 166 146 146 154 C136 140 138 116 158 104z"
      fill={WOOD}
    />
    <path
      d="M100 48 C134 44 146 70 138 92 C130 112 114 116 100 116 C86 116 70 112 62 92 C54 70 66 44 100 48z"
      fill={NIGHT}
    />
    <path
      d="M96 28 q-6 -14 4 -18 M104 28 q4 -12 14 -10"
      fill="none"
      stroke={YELLOW}
      strokeWidth="6"
      {...round}
    />
    <Eyes y={78} gap={19} r={12.5} mood={mood} />
    {mood === 'speak' ? (
      <path d="M86 97 L114 97 L100 90z M88 102 L112 102 L100 117z" fill={ORANGE} />
    ) : (
      <path d="M85 97 Q100 88 115 97 L100 114z" fill={ORANGE} />
    )}
    {mood === 'speak' || mood === 'quiet' ? null : (
      <path
        d="M100 108 C120 122 132 116 146 126 C156 134 150 146 164 150"
        fill="none"
        stroke={INDIGO}
        strokeWidth="5.5"
        {...round}
      />
    )}
  </>
);

const Cat = ({ mood }: Readonly<{ mood: Mood }>) => (
  <>
    <path
      d="M138 160 C184 168 190 128 168 122 C150 120 154 146 178 140"
      fill="none"
      stroke={ORANGE}
      strokeWidth="8"
      {...round}
    />
    <path
      d="M54 70 L48 22 Q50 14 58 19 L88 42z M146 70 L152 22 Q150 14 142 19 L112 42z"
      fill={INDIGO}
    />
    <path d="M61 52 L58 32 L74 43z M139 52 L142 32 L126 43z" fill={ORANGE} />
    <path d="M62 112 C46 178 70 182 100 182 C130 182 154 178 138 112z" fill={INDIGO} />
    <ellipse cx="100" cy="152" rx="22" ry="25" fill={LIGHT} />
    <ellipse cx="80" cy="179" rx="15" ry="7.5" fill={NIGHT} />
    <ellipse cx="120" cy="179" rx="15" ry="7.5" fill={NIGHT} />
    <ellipse cx="100" cy="82" rx="58" ry="50" fill={INDIGO} />
    <path
      d="M50 92 L28 87 M50 100 L30 104 M150 92 L172 87 M150 100 L170 104"
      stroke={PALE}
      strokeWidth="3"
      strokeLinecap="round"
    />
    <Eyes y={78} gap={25} r={15} mood={mood} />
    <Mouth y={106} mood={mood} />
    <path d="M94 94 h12 l-6 6z" fill={ORANGE} />
  </>
);

/** What holds its dark parts apart from a dark page. */
const RIM = '#5a60c4';
const EDGE = '#c9cbf3';
const FUR = '#ffffff';

function PandaMouth({ mood }: Readonly<{ mood: Mood }>) {
  if (mood === 'speak')
    return (
      <>
        <path
          d="M90 115 h20 a10 12 0 0 1 -20 0z"
          fill={NIGHT}
          stroke={NIGHT}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <ellipse cx="100" cy="122.5" rx="5" ry="2.8" fill={ORANGE} />
      </>
    );
  if (mood === 'think')
    return <path d="M95 118 h10" stroke={NIGHT} strokeWidth="4.5" strokeLinecap="round" />;
  if (mood === 'listen') return <circle cx="100" cy="119" r="4.5" fill={NIGHT} />;
  return (
    <path
      d="M100 109 v4 M89 113 q5.5 8 11 0 q5.5 8 11 0"
      fill="none"
      stroke={NIGHT}
      strokeWidth="4.2"
      {...round}
    />
  );
}

/** The panda: a woven scarf, and its thread that goes on. */
const Panda = ({ mood }: Readonly<{ mood: Mood }>) => {
  const arms =
    mood === 'joy'
      ? 'M62 148 C42 146 28 136 22 122 M138 148 C158 146 172 136 178 122'
      : 'M62 144 C48 149 43 159 49 169 M138 144 C152 149 157 159 151 169';
  const dark = { fill: NIGHT, stroke: RIM, strokeWidth: 2.5 };
  const light = { fill: FUR, stroke: EDGE, strokeWidth: 3 };
  return (
    <>
      <path d="M58 134 C44 176 66 186 100 186 C134 186 156 176 142 134z" {...light} />
      <ellipse cx="100" cy="164" rx="25" ry="17" fill="#e6e7fb" />
      <ellipse cx="74" cy="182" rx="17" ry="9.5" {...dark} />
      <ellipse cx="126" cy="182" rx="17" ry="9.5" {...dark} />
      <path d={arms} fill="none" stroke={RIM} strokeWidth="23" {...round} />
      <path d={arms} fill="none" stroke={NIGHT} strokeWidth="18" {...round} />
      <path d="M58 130 C74 144 126 144 142 130 L146 142 C128 157 72 157 54 142z" fill={YELLOW} />
      <path
        d="M70 141 l-2 8 M85 145 l-1 8 M100 146 v8 M115 145 l1 8 M130 141 l2 8"
        stroke={ORANGE}
        strokeWidth="3"
        {...round}
      />
      <path
        d="M142 137 C158 148 180 138 175 126 C170 116 157 124 165 136 C172 147 184 147 194 139"
        fill="none"
        stroke={INDIGO}
        strokeWidth="5.5"
        {...round}
      />
      <circle cx="52" cy="42" r="21" {...dark} />
      <circle cx="148" cy="42" r="21" {...dark} />
      <circle cx="53" cy="44" r="10" fill={INDIGO} />
      <circle cx="147" cy="44" r="10" fill={INDIGO} />
      <path
        d="M100 28 C142 28 166 56 166 88 C166 120 138 138 100 138 C62 138 34 120 34 88 C34 56 58 28 100 28z"
        {...light}
      />
      <path
        d="M58 76 C64 64 84 64 89 78 C93 92 84 106 70 107 C55 108 50 90 58 76z M142 76 C136 64 116 64 111 78 C107 92 116 106 130 107 C145 108 150 90 142 76z"
        fill={NIGHT}
      />
      <ellipse cx="51" cy="113" rx="8.5" ry="5.5" fill="#ffb9a3" />
      <ellipse cx="149" cy="113" rx="8.5" ry="5.5" fill="#ffb9a3" />
      <Eyes y={86} gap={25} r={12.5} mood={mood} />
      <path d="M92.5 101.5 q7.5 -4.5 15 0 q-1.5 7 -7.5 8 q-6 -1 -7.5 -8z" fill={NIGHT} />
      <PandaMouth mood={mood} />
    </>
  );
};

const DRAWN = { panda: Panda, weaver: Weaver, ball: Ball, cat: Cat };

/** The face, at the size its place gives it. What it is doing is also said in words beside it. */
export function Mascot({
  kind,
  mood = 'rest',
  className = '',
}: Readonly<{ kind: MascotKind; mood?: Mood; className?: string }>) {
  const Drawn = DRAWN[kind];
  return (
    <svg
      className={`mascot ${className}`}
      viewBox="0 0 200 200"
      aria-hidden="true"
      data-mood={mood === 'quiet' ? 'speak' : mood}
    >
      <Drawn mood={mood} />
    </svg>
  );
}
