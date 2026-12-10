/** zelda-botw 스타일 팩 토큰 (skills/style-packs/zelda-botw — 생성물, 손으로 고치지 않음)
 *  값만 소비한다. 팔레트는 docs/style-pipeline-contract.md 계약을 따른다. */
export interface StyleTokens {
  readonly slug: string;
  readonly game: string;
  readonly sky: string;
  readonly foliage: string;
  readonly terrain: string;
  readonly accent: string;
  readonly highlight: string;
  readonly shadow: string;
  readonly haze: string;
  readonly celBands: number;
}

export const STYLE_TOKENS: StyleTokens = {
  slug: 'zelda-botw',
  game: 'The Legend of Zelda: Breath of the Wild',
  sky: '#84a8b1',
  foliage: '#aac982',
  terrain: '#86ad8d',
  accent: '#83ad53',
  highlight: '#d9e4c9',
  shadow: '#647970',
  haze: '#a4aa94',
  celBands: 4,
};

export const UI_ACCENT = STYLE_TOKENS.highlight;
