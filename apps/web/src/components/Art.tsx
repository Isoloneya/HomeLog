import { useId } from "react";
export function Art({ index }: { index: number }) {
  const uid = useId().replaceAll(":", "");
  const metal = "url(#" + uid + "m)",
    black = "url(#" + uid + "b)",
    white = "url(#" + uid + "w)";
  const dark = "#28292e";
  const circle = (x: number, y: number, r: number, fill: string) => (
    <circle cx={x} cy={y} r={r} fill={fill} />
  );
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string,
  ) => <rect x={x} y={y} width={w} height={h} rx={r} fill={fill} />;
  return (
    <svg className="art" viewBox="0 0 260 160" aria-hidden>
      <defs>
        {Object.entries({
          m: ["#79797b", "#dedede", "#a8a8aa", "#eeeeed", "#88898b"],
          b: ["#141519", "#48484c", "#24252a", "#35363b", "#161619"],
          w: ["#cacbc9", "#fafafa", "#ededed", "#fff", "#dadad9"],
        }).map(([k, colors]) => (
          <linearGradient key={k} id={uid + k}>
            {colors.map((v, i) => (
              <stop key={v} offset={i / 4} stopColor={v} />
            ))}
          </linearGradient>
        ))}
        <filter id={uid + "s"}>
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <ellipse
        cx="132"
        cy="141"
        rx="64"
        ry="4"
        opacity=".19"
        filter={"url(#" + uid + "s)"}
      />
      {
        [
          <g key="0">
            {rect(79, 18, 102, 124, 7, black)}
            {rect(86, 14, 73, 5, 2, dark)}
            {rect(84, 59, 90, 73, 3, "#111214")}
            {rect(80, 22, 99, 40, 5, metal)}
            {[100, 158].map((x) => (
              <g key={x}>
                {circle(x, 42, 12, black)}
                {circle(x, 42, 9, metal)}
                {circle(x, 42, 6, dark)}
              </g>
            ))}
            {rect(117, 28, 24, 11, 2, black)}
            {rect(123, 32, 12, 3, 1, "#a9e4d4")}
            {rect(114, 60, 32, 29, 3, black)}
            {rect(117, 81, 26, 7, 1, metal)}
            {rect(121, 88, 4, 6, 1, metal)}
            {rect(135, 88, 4, 6, 1, metal)}
            <path
              d="M96 68v27l-6 16"
              stroke="#bbb"
              strokeWidth="4"
              fill="none"
            />
            {rect(82, 130, 96, 7, 2, metal)}
            <circle
              cx="151"
              cy="113"
              r="8"
              stroke="#ddd"
              strokeWidth="4"
              fill="none"
            />
            <path fill={white} d="M110 103h40q-2 27-14 27h-12q-12 0-14-27" />
            <ellipse cx="130" cy="103" rx="19" ry="3" fill="#985d32" />
          </g>,
          <g key="1" transform="rotate(-14 130 80)">
            <path
              d="M74 96C51 -1 209 -8 187 96"
              fill="none"
              stroke="#23242a"
              strokeWidth="16"
            />
            <path
              d="M74 96C51 -1 209 -8 187 96"
              fill="none"
              stroke="#484950"
              strokeWidth="7"
            />
            {[-1, 1].map((n) => (
              <g
                key={n}
                transform={
                  "translate(" + (130 + n * 49) + " 104) rotate(" + n * 19 + ")"
                }
              >
                {rect(-14, -47, 26, 49, 10, black)}
                {rect(-23, -35, 46, 72, 20, black)}
                {rect(n === 1 ? -28 : 6, -33, 22, 69, 10, "#19191e")}
                {rect(n === 1 ? -5 : -27, -30, 33, 62, 15, black)}
                <text x="-11" y="-35" fontSize="7" fill="#bea989">
                  SONY
                </text>
              </g>
            ))}
          </g>,
          <g key="2">
            {rect(78, 16, 104, 126, 4, white)}
            {rect(80, 18, 100, 24, 1, "#f9f9f9")}
            {rect(84, 22, 28, 14, 1, "#e7e7e7")}
            {circle(127, 30, 10, metal)}
            {circle(127, 30, 8, "#fafafa")}
            {rect(143, 22, 33, 15, 1, dark)}
            {rect(162, 28, 10, 3, 1, "#ee916d")}
            {circle(130, 88, 40, metal)}
            {circle(130, 88, 37, black)}
            {circle(130, 88, 30, "#13141b")}
            {circle(130, 88, 25, "#333741")}
            <path d="M108 87q5-28 37-18l-31 34Z" fill="#555e68" />
            {circle(166, 130, 6, "#d7d7d7")}
          </g>,
          <g key="3">
            <path
              d="M106 135l42-60-48-43 6-6 52 48-43 62"
              stroke="#536856"
              strokeWidth="5"
              fill="none"
            />
            {circle(152, 74, 9, "#405845")}
            {circle(152, 74, 4, "#cad2ca")}
            {rect(76, 132, 74, 10, 5, "#435949")}
            <g transform="rotate(-34 116 40)">
              {rect(103, 14, 26, 30, 8, "#435949")}
              <path d="M82 63q4-30 34-30t34 30Z" fill="#728c76" />
              <ellipse cx="116" cy="63" rx="34" ry="7" fill="#fdf3cc" />
            </g>
          </g>,
          <g key="4">
            {rect(30, 27, 200, 109, 2, black)}
            {rect(34, 31, 192, 100, 1, "#b8d6e1")}
            {circle(157, 65, 21, "#f7edc6")}
            <path d="M34 107l69-52 89 76H34" fill="#718498" />
            <path d="M34 121l65-23 29 9 98-40v64H34" fill="#465e62" />
            <path d="M60 135l-5 8m145-8 5 8" stroke="black" strokeWidth="4" />
          </g>,
          <g key="5">
            {rect(54, 61, 150, 81, 26, metal)}
            {rect(56, 55, 146, 77, 25, "#e4bd97")}
            {rect(69, 54, 116, 6, 3, black)}
            <text
              x="92"
              y="101"
              fill="white"
              letterSpacing="6"
              fontWeight="bold"
            >
              SMEG
            </text>
            {circle(181, 111, 12, metal)}
          </g>,
          <g key="6">
            {rect(48, 50, 164, 92, 8, black)}
            {rect(53, 55, 154, 80, 4, "#5a5043")}
            {Array.from({ length: 49 }, (_, i) => (
              <path
                key={i}
                d={"M" + (57 + i * 3) + " 56v77"}
                stroke="#322f29"
              />
            ))}
            <text
              x="80"
              y="104"
              fill="#ffe6b4"
              fontFamily="Georgia"
              fontSize="24"
              fontStyle="italic"
            >
              Marshall
            </text>
          </g>,
          <g key="7">
            {rect(92, 10, 76, 132, 2, metal)}
            {rect(92, 89, 76, 4, 1, dark)}
            {rect(99, 39, 5, 46, 2, dark)}
          </g>,
        ][index]
      }
    </svg>
  );
}
