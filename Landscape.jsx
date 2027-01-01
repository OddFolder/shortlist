import React from "react";
function Landscape() {
  let seed = 71;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function ridge(points, color, trees) {
    let path = "M0 240 ";
    const forest = [];
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i - 1],
        [end, b] = points[i];
      for (let a = x; a < end; a += 3) {
        const h = y + ((b - y) * (a - x)) / (end - x) + random() * 3;
        path += "L" + a + " " + h + " ";
        if (trees && random() < 0.56) {
          const size = (random() * 0.8 + 0.2) * trees;
          forest.push(
            <use
              key={a}
              href="#pine"
              transform={`translate(${a} ${h + 4}) scale(${size})`}
            />,
          );
        }
      }
    }
    return (
      <g fill={color}>
        <path d={path + "L910 240Z"} />
        {forest}
      </g>
    );
  }
  return (
    <svg
      className="land"
      aria-hidden="true"
      viewBox="0 0 900 240"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <path
          id="pine"
          d="M0 -60L-5 -39L-2 -41L-9 -25L-5 -28L-12 -10L-7 -13L-14 0H14L7 -13L12 -10L5 -28L9 -25L2 -41L5 -39Z"
        />
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#a6d7ef" />
          <stop offset=".68" stopColor="#fff0ce" />
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#e0f2f5" />
          <stop offset=".53" stopColor="#e0f2f5" stopOpacity="0" />
        </linearGradient>
        <filter id="paper">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".65"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <rect width="900" height="240" fill="url(#sky)" />
      <circle fill="#ffcf7f" cx="622" cy="89" r="52" />
      <path
        fill="#fff9e5"
        opacity=".75"
        d="M268 77Q323 76 345 69Q366 63 391 71L481 77ZM670 54Q717 52 752 42L808 50L855 54Z"
      />
      {ridge(
        [
          [0, 196],
          [281, 131],
          [330, 145],
          [430, 86],
          [463, 104],
          [494, 91],
          [560, 129],
          [620, 111],
          [651, 123],
          [780, 54],
          [835, 87],
          [900, 51],
        ],
        "#a5bfdb",
      )}
      {ridge(
        [
          [0, 190],
          [227, 148],
          [277, 160],
          [386, 117],
          [433, 134],
          [459, 129],
          [593, 169],
          [698, 129],
          [795, 102],
          [900, 112],
        ],
        "#729db7",
        0.13,
      )}
      {ridge(
        [
          [0, 241],
          [254, 164],
          [341, 152],
          [430, 169],
          [493, 189],
          [595, 204],
          [670, 161],
          [752, 141],
          [822, 96],
          [900, 81],
        ],
        "#437999",
        0.26,
      )}
      {ridge(
        [
          [0, 244],
          [315, 178],
          [388, 186],
          [510, 221],
          [611, 240],
          [707, 205],
          [793, 189],
          [900, 117],
        ],
        "#285b83",
        0.48,
      )}
      {ridge(
        [
          [0, 265],
          [600, 254],
          [752, 224],
          [810, 211],
          [900, 187],
        ],
        "#1c426e",
        1,
      )}
      <rect
        width="900"
        height="240"
        filter="url(#paper)"
        opacity=".14"
        style={{ mixBlendMode: "multiply" }}
      />
      <rect width="900" height="240" fill="url(#fade)" />
      {[
        [489, 57, 1],
        [527, 45, 0.72],
        [544, 67, 0.52],
        [729, 84, 0.6],
      ].map(([x, y, s]) => (
        <path
          key={x}
          transform={`translate(${x} ${y}) scale(${s})`}
          d="M-12 -4Q-5 -4 0 2Q4 -5 13 -6Q5 -3 0 6Z"
          fill="#26534a"
        />
      ))}
    </svg>
  );
}

export default React.memo(Landscape);
