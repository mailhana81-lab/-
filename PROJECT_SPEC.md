# 프로젝트 기획서: 신경 매핑 다다이즘 포토 몽타주 & 표본 슬라이드 아카이브

## 0. Cursor Agent 작업 및 파일 경로 규칙 (필수 준수)
- **작업 루트:** 현재 열려 있는 `기말 웹` 폴더.
- **기존 에셋 위치:** `./기말 에셋/Collage_Assets`
- **원본 보호 규칙:** `./기말 에셋/Collage_Assets` 폴더의 원본 파일은 절대 삭제하거나 이동·훼손하지 말 것.
- **Vite 에셋 자동 연동:** Phase 1 시작 시 `./기말 에셋/Collage_Assets` 내부 파일/폴더 구조를 먼저 스캔한 뒤, Vite 프로젝트의 `public/assets/`로 복사할 것. 한글이나 띄어쓰기가 포함된 파일명은 `encodeURI()` 처리하거나 안전한 경로로 매핑해 Three.js `TextureLoader`에서 404/CORS 에러가 나지 않게 처리할 것.
- **단계적 구현 원칙:** 사용자가 요청한 Phase만 구현하고 멈출 것. 각 Phase 완료 후 `npm run build` 또는 개발 서버 실행으로 문법/런타임 에러가 없는지 검증할 것.

## 1. 핵심 컨셉
사용자가 사진 **5장 이상**을 선택하고 각 사진에 대한 인식 키워드를 고르면,
1) 코드로 생성된 3D 뇌의 해당 영역에 노드가 연결되고,
2) 미리 분해해 둔 누끼 레이어들이 키워드별 GLSL 셰이더 효과를 입어 다다이즘 포토 몽타주로 재조립되며,
3) Z축 레이어 분리를 통해 각 층의 뇌과학적 작용(뇌 영역·호르몬·변형 규칙)을 모션 주석으로 탐색하고,
4) 최종 결과물을 글 없이 날짜만 각인된 '현미경 유리 표본 슬라이드'로 저장해 타인의 표본과 비교하는 인터랙티브 웹.

## 2. 기술 스택 & 비주얼 톤
- **Stack:** Vite + React + Tailwind CSS + 순수 `three` (`@react-three/fiber` 사용 금지)
- **Visual Tone:** 어두운 사이버펑크 금지. 전역 순백색(`#FFFFFF`) 배경, 얇은 검은 선(`1px solid #1A1A1A`) 또는 연한 회색 구분선(`#E5E5E5`), 강렬한 원색 포인트, 현대미술 전시·실험실 표본 스타일의 에디토리얼 UI. Three.js `scene.background` / `setClearColor`도 `#FFFFFF`로 HTML과 경계 없이 맞출 것.
- **Typography:** 타이틀·로고·수치·인덱스·뷰 토글 → `Doto` (`font-display`, 기본 weight 800 / 서브 700, 색 `#111111`). 한글·본문 UI → `Pretendard` (`font-sans`, 폴백 `Noto Sans KR`, `sans-serif`).
- **Scene 1 View Modes:** 동일 Three.js 캔버스에서 `3D`(비겹침 공간 + OrbitControls) ↔ `SCROLL`(수평 일직선 + 휠/드래그 관성 스크롤) lerp 전환.
- **WebGL 필수 옵션:** 완성된 몽타주를 유리 슬라이드 썸네일로 캡처해야 하므로 `WebGLRenderer` 생성 시 반드시 `preserveDrawingBuffer: true`, `alpha: true`, `antialias: true` 적용.

## 3. 데이터 구조
- **`src/data/imagesData.json` (자동 스캔 생성):**
  - `./기말 에셋/Collage_Assets`의 실제 이미지 구조를 분석해 자동 생성.
  - 기본 스키마: `id`, `title`, `originalUrl`, `layers: [{ id, part, url, offset: [x, y], scale }]`.
  - 만약 폴더 안에 원본과 누끼가 명확히 구분되어 있으면 매칭하고, 구조가 애매하면 파일명 규칙 기준으로 묶은 뒤 보고할 것.
- **`src/data/neuroRules.json` (5개 키워드 매핑 DB):**
  - 공통 필드: `brainFunction`(영역 핵심 기능), `hormoneRole`(키워드 유입 시 호르몬·인지 작용), `deformRule`(Stage C 시각 변형 원리), `shaderMode` 0–4.
  1. `fearful` ("무섭다") → 편도체(AMY), 좌표 `[0.45, -0.25, 0.25]`, `#FF2E2E`, 코르티솔·아드레날린, `shaderMode: 0`
  2. `irritated` ("거슬린다") → 현저성 네트워크(SN), 좌표 `[-0.40, 0.35, 0.55]`, `#FF7A00`, GABA 저하·노르에피네프린, `shaderMode: 1`
  3. `nostalgic` ("그립다") → 해마(HIP), 좌표 `[-0.50, -0.32, -0.20]`, `#2563EB`, 옥시토신·아세틸콜린, `shaderMode: 2`
  4. `structured` ("질서 있다") → 전전두엽(PFC), 좌표 `[0.15, 0.25, 1.25]`, `#111111`, 도파민·글루타메이트, `shaderMode: 3`
  5. `dreamy` ("몽환적이다") → 디폴트 모드 네트워크(DMN), 좌표 `[0.00, 0.55, -0.45]`, `#7C3AED`, 세로토닌·멜라토닌, `shaderMode: 4`

## 4. 3-Scene 전체 흐름
- **Scene 1 (`Scene1Select`):** 순수 Three.js 3D 공간에서 원본 이미지 평면들을 OrbitControls로 탐색 → 클릭 시 중앙 포커스 + 하단 키워드 선택 → 좌측 사이드바에서 추가/삭제/수정. 키워드가 달린 이미지가 **5장 이상**이면 `[뇌로 전송하여 재조립하기 →]`로 Scene 2에 `selectedItems` 전달. 언마운트 시 renderer/geometry/material/texture `dispose()`.
- **Scene 2 (`Scene2NeuralStage`):** 단일 Three.js 캔버스(`Scene2MappingCanvas`) 내 Stage A/B/C 전환. 뇌는 `brainRoot` 그룹에 두어 추후 `.glb` 교체 가능.
  - **Stage A (Mapping):** 모노크롬 해부 도면. 사진↔영역 베지어 연결. 클릭 시 표본 카드에 영역 코드·이름·키워드·`brainFunction`·호르몬/`hormoneRole`만 표시(이미지 변형 문구 없음).
  - **Stage B (Montage, Phase 3):** 뇌·시냅스 페이드아웃 → 정면 카메라. `layers` 누끼에 `shaderMode` 적용 후 황금비 비대칭 콜라주. `[구도 재배치]`로 seed 재배치.
  - **Stage C (Dissect, Phase 3):** 원본별 Z축 클러스터 분리(~38° 사선 + OrbitControls). 층 클릭 시 intensity 1.45 / 나머지 opacity 0.22 + SVG 지시선 주석(제목·키워드 → 영역·호르몬 → 시각 변형 원리).
- **Scene 3 (`Scene3SpecimenCabinet`, Phase 4):** 투명 PNG 캡처 → 유리 슬라이드(`SpecimenSlide`) → localStorage 트레이. 타인 아카이브(`specimenArchive.json`)와 라이트 테이블 SIDE/OVERLAY 비교.

## 5. GLSL 셰이더 아키텍처 (`src/shaders/montageShader.js`)
- 통합 `THREE.ShaderMaterial`. uniforms: `uTexture`, `uTime`, `uMode`(0–4), `uIntensity`(기본 1.0 / 포커스 1.45), `uAccentColor`, `uOpacity`, `uResolution`.
- 투명 PNG: `alpha < 0.05` discard. 모드별 독립 GLSL 함수(`modeFearful` … `modeDreamy`).
