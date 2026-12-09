// 스타일 팩 임계값 매핑 — game-style-skill-forge(2층) 지표 ↔ game-studio-infra(3층) QA 임계값
//
// 규격: docs/style-pipeline-contract.md
// 규칙: 이 표의 값과 `qa-thresholds.json`의 `style-packs.defaults`가 다르면 계약 위반이다.
//       (어느 한쪽을 고칠 때는 반드시 양쪽을 같은 PR에서 고친다 — 조용한 임계값 완화 금지)

export const CONTRACT_VERSION = '1.0.0';

/**
 * check: forge verification.json `checks[].name`
 * thresholdKey: forge verification.json `thresholds` 키 (다를 때만)
 * infra: qa-thresholds.json 의 키
 */
export const METRIC_MAP = [
  {
    check: 'palette_de_mean',
    infra: 'maxPaletteDeltaE',
    direction: 'max',
    value: 10.0,
    unit: 'ΔE',
    meaning: '목표 팔레트 7색과 렌더 클러스터의 평균 ΔE',
  },
  {
    check: 'palette_de_p90',
    infra: 'maxPaletteDeltaEP90',
    direction: 'max',
    value: 15.0,
    unit: 'ΔE',
    meaning: '팔레트 ΔE 90백분위',
  },
  {
    check: 'region_de_max',
    infra: 'maxRegionDeltaE',
    direction: 'max',
    value: 13.0,
    unit: 'ΔE',
    meaning: '하늘/중경/지면 영역색 ΔE 최대',
  },
  {
    check: 'accent_de',
    infra: 'maxAccentDeltaE',
    direction: 'max',
    value: 18.0,
    unit: 'ΔE',
    meaning: 'HUD 강조색 ΔE',
  },
  {
    check: 'luminance_diff',
    thresholdKey: 'lum_diff',
    infra: 'maxLuminanceDelta',
    direction: 'max',
    value: 8.0,
    unit: 'L*',
    meaning: '평균 휘도 차',
  },
  {
    check: 'saturation_diff',
    thresholdKey: 'sat_diff',
    infra: 'maxSaturationDelta',
    direction: 'max',
    value: 0.07,
    unit: '',
    meaning: '평균 채도 차',
  },
  {
    check: 'hist_l1',
    infra: 'maxHistogramL1',
    direction: 'max',
    value: 0.5,
    unit: '',
    meaning: '16구간 휘도 히스토그램 L1 거리',
  },
  {
    check: 'contrast_ratio',
    infra: 'contrastRatioRange',
    direction: 'range',
    value: [0.55, 1.85],
    thresholdKeys: ['contrast_min_factor', 'contrast_max_factor'],
    unit: '×',
    meaning: 'p95/p5 명암비 비율 허용 범위',
  },
  {
    check: 'console_errors',
    infra: 'maxConsoleErrors',
    direction: 'max',
    value: 0,
    thresholdKey: 'max_errors',
    unit: '건',
    meaning: '렌더 중 콘솔/페이지 에러',
  },
];

/** 실행 계층 자체 QA 지표 — 스타일 팩이 아니라 앱 빌드에 적용된다. */
export const RUNTIME_CHECKS = [
  {
    check: 'maxDrawCalls',
    infra: 'maxDrawCalls',
    direction: 'max',
    value: 100,
    unit: 'call',
    meaning: '프레임 드로우콜 상한 (앱별 qa-thresholds.json 최상위 키)',
  },
];

export const byCheck = new Map(METRIC_MAP.map((entry) => [entry.check, entry]));
export const byInfra = new Map(METRIC_MAP.map((entry) => [entry.infra, entry]));

/** qa-thresholds.json `style-packs.defaults`가 가져야 하는 값. */
export function defaultThresholds() {
  return Object.fromEntries(METRIC_MAP.map((entry) => [entry.infra, entry.value]));
}

export const COPIED_FILES = [
  'skill.json',
  'assets/tokens.json',
  'assets/shader-tokens.glsl',
  'prompts/prompts.json',
];

export const DERIVED_FILES = ['verification-summary.json', 'source.json', 'PACK.md'];

export const ALLOWED_PACK_FILES = [...COPIED_FILES, ...DERIVED_FILES];

export const PROMPT_CATEGORIES = ['character', 'items', 'ui_elements', 'environment'];
