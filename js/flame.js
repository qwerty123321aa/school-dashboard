// Each layer has the same cubic topology at every keyframe. The browser
// interpolates the curves independently, without a JS frame loop.
function tongue(id, period, poses, live) {
  const keys = [...poses, poses[0]];
  return `<path fill="url(#${id})" d="${poses[0]}">${
    live
      ? `<animate attributeName="d" dur="${period}s" repeatCount="indefinite" calcMode="spline"
      keySplines="${poses.map(() => '.38 0 .58 1').join(';')}" values="${keys.join(';')}"/>`
      : ''
  }</path>`;
}
export function flame(live) {
  return `<svg class="energy-fire" data-live="${!!live}" viewBox="0 0 200 220" aria-hidden="true">
  <defs>
   <linearGradient id="wildfire" x2="0" y2="1">
    <stop stop-color="#ffb534"/><stop offset=".32" stop-color="#ff6d17"/><stop offset=".75" stop-color="#ff431c"/><stop offset="1" stop-color="#ed2544"/>
   </linearGradient>
   <linearGradient id="blaze" x2="0" y2="1">
    <stop stop-color="#ffef80"/><stop offset=".58" stop-color="#ffbd2c"/><stop offset="1" stop-color="#ff7319"/>
   </linearGradient>
   <linearGradient id="glint" x2="0" y2="1"><stop stop-color="#fffadf"/><stop offset="1" stop-color="#ffea78"/></linearGradient>
  </defs>
  ${tongue(
    'wildfire',
    2.24,
    [
      'M100 204 C43 204 10 151 47 86 C48 106 54 110 60 113 C52 65 113 59 92 14 C129 30 147 74 132 106 C146 101 153 89 151 70 C193 123 172 202 100 204Z',
      'M100 204 C41 204 16 153 39 100 C45 114 54 116 61 118 C47 72 94 62 114 7 C115 48 151 59 131 103 C147 98 151 85 155 79 C192 142 165 205 100 204Z',
      'M100 204 C47 204 8 155 50 72 C46 93 58 105 63 108 C61 63 109 65 99 23 C147 53 131 72 137 113 C147 104 158 89 153 63 C189 112 177 204 100 204Z',
      'M100 204 C35 204 15 130 40 95 C46 105 54 113 59 113 C56 79 113 64 79 9 C125 29 152 67 133 102 C146 99 151 93 157 82 C186 135 170 204 100 204Z',
    ],
    live,
  )}
  ${tongue(
    'blaze',
    1.72,
    [
      'M99 201 C50 201 37 151 61 122 C60 138 70 141 72 141 C66 108 111 92 104 54 C139 88 100 115 131 131 C140 133 146 117 147 112 C166 161 142 201 99 201Z',
      'M99 201 C56 201 28 142 54 115 C56 131 70 138 72 138 C75 96 107 110 95 64 C127 87 108 118 130 142 C140 137 146 131 151 110 C169 167 140 201 99 201Z',
      'M99 201 C53 201 36 157 56 132 C60 142 65 141 73 145 C53 103 104 82 114 47 C117 86 103 95 136 136 C145 132 143 122 150 102 C162 148 147 201 99 201Z',
    ],
    live,
  )}
  ${tongue(
    'glint',
    1.36,
    [
      'M99 197 C67 197 61 167 84 146 C96 135 96 127 93 117 C112 129 105 147 122 151 C143 173 121 198 99 197Z',
      'M99 197 C71 197 66 165 83 152 C89 147 100 132 104 107 C113 142 115 139 126 158 C139 178 117 197 99 197Z',
      'M99 197 C69 197 55 162 88 144 C94 137 90 130 87 122 C112 132 110 153 121 155 C137 168 124 196 99 197Z',
    ],
    live,
  )}
  ${[
    [36, 91, 3],
    [152, 73, 4],
    [174, 127, 2],
    [60, 53, 2.6],
    [26, 142, 2],
    [136, 50, 2],
  ]
    .map(
      ([x, y, r], i) =>
        `<circle cx="${x}" cy="${y}" r="${r}" fill="#ffcf54" opacity=".8">${live ? `<animateTransform attributeName="transform" type="translate" values="0 7;${i % 2 ? 7 : -6} -16;0 -42" begin="-${i * 0.39}s" dur="${1.4 + i * 0.18}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;.95;.65;0" begin="-${i * 0.39}s" dur="${1.4 + i * 0.18}s" repeatCount="indefinite"/>` : ''}</circle>`,
    )
    .join('')}
  </svg>`;
}
export function intensity(stage, progress) {
  const boost = stage / (stage + 3);
  return {
    size: 0.69 + 0.18 * progress + 0.15 * boost,
    halo: 0.19 + 0.18 * progress + 0.63 * boost,
    light: 0.95 + 0.12 * progress + 0.43 * boost,
  };
}
