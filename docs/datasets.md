# 데이터셋 & 오픈소스 조사 (2026-11-26)

> [V] = 이번에 웹이나 GitHub에서 직접 확인함 · [K] = 기존 지식, 재확인 못 함. 인용 전에 다시 확인할 것.

## TL;DR — 추천

| 용도 | 1순위 | 이유 |
|---|---|---|
| **지금 당장 받아서 쓰기 (한국어)** | **CSD (KAIST Children's Song Dataset)** | 한국어 50곡과 영어 50곡, 음절 정렬 MIDI와 가사가 있다. Zenodo에서 바로 받는다. CC BY-NC-SA |
| **꺾기/비브라토 정답 라벨 (한국어)** | **AIHub 다음색 가이드보컬** | 4,000곡, 노트마다 MIDI 음, 가사, **bending/vibrato/breath 플래그**가 있다. 내국인 신청 필요 |
| **기법 라벨 (다국어, 한국어 포함)** | **GTSinger** | mixed/falsetto/breathy/pharyngeal/vibrato/glissando를 phoneme 단위로 라벨링했고, 기법 사용/미사용 대조 녹음이 있다 |
| **노래방 형식 레퍼런스** | **UltraStar txt (USDB) / DALI** | 사실상 표준인 노래방 차트 형식이다. 우리 앱이 바로 읽는다 |
| **나중에 mp3로 직접 만들기** | **UltraSinger** (MIT) | 분리, 가사 정렬, 피치 추출을 거쳐 UltraStar txt를 자동 생성한다. 우리 계획과 거의 같다 |

데이터를 우리 앱에 넣으려면 MIDI(노트)와 가사 정렬을 UltraStar txt로 바꾸는 변환 스크립트가 필요하다. CSD부터 만드는 것을 추천한다.

## 라벨 커버리지: 시각화할 요소마다 어디서 정답을 얻는가

**모든 요소가 라벨링된 데이터셋은 없다.** 그래서 요소마다 정답을 얻는 방법이 다르다.

- **노트(MIDI)와 정렬만 있으면 오디오에서 계산할 수 있는 요소:** 다이나믹스(RMS), 악센트(onset 강도), 비브라토 rate·extent, 타이밍 오차.
- **사람이 단 라벨이 필요한 요소:** 꺾기, 브레시, 가성처럼 범주로 나뉘는 기법.

| 요소 | GTSinger | AIHub 다음색 | CSD | 오디오에서 계산 |
|---|---|---|---|---|
| 음정 (노트 MIDI) | ✅ 실제 악보 | ✅ | ✅ | — |
| 가사·음절 정렬 | ✅ phoneme 수작업 | ✅ 노트별 가사 | ✅ | WhisperX |
| 리듬 / 타이밍 | ✅ (노트 onset) | ✅ | ✅ | onset 검출 |
| 꺾기 / 벤딩 | ⚠️ glissando만 | ✅ **bending** | ❌ | f0 기울기 (규칙) |
| 비브라토 | ✅ phoneme 단위 | ✅ | ❌ | ✅ f0 진동 |
| 숨 / 프레이징 | ⚠️ breathy(음색)만 | ✅ **breath** | ❌ | 무성 구간 |
| 성구 (가성 / 믹스) | ✅ falsetto, mixed | ❌ | ❌ | 어려움 |
| 공명 (비음 / 인두) | ⚠️ pharyngeal만 | ❌ | ❌ | **라벨 있는 데이터 없음** |
| 다이나믹스 / 악센트 | ❌ | ❌ | ❌ | ✅ RMS / loudness |
| 감정 / 템포 / 음역 (곡 전체) | ✅ global style | ⚠️ 음색 3종 | ❌ | — |
| 같은 가사, 기법 유무 대조 녹음 | ✅ | ❌ | ✅ (키 2개) | — |
| 한국어 | ✅ 3명 | ✅ 92명 | ✅ 1명 | — |
| 반주 | ❌ 아카펠라 | ❌ (명시 없음) | ❌ | MIDI로 합성 반주 생성 |

**추천 조합**
- **GTSinger 한국어 부분** + **AIHub 다음색**(꺾기·숨) + **오디오 계산 특징**(다이나믹스, 비브라토 파라미터).
- 반주는 세 데이터셋 모두 없다. 노트 MIDI로 반주나 가이드를 합성하면 노래방 형태로 만들 수 있다.
- **STARS**(ACL Findings 2025, arXiv 2507.06670): GTSinger 팀이 만든 모델로, 노트·음소·기법·스타일을 함께 예측한다. 우리 mp3에 GTSinger식 라벨을 자동으로 다는 용도로 검토할 만하다(코드 공개 여부는 확인 필요).

## 추가 후보 (2차 조사, 2026-11-26)

시각화 요소별로 라벨이 풍부한 것 위주로 골랐다.

| 데이터 | 특히 쓸모 있는 라벨 | 언어 / 규모 | 접근 |
|---|---|---|---|
| **Gugak-VocalSet** (arXiv 2610.15350, 2026-10) | **시김새 약 68,000개 주석**. 요성(비브라토), 음 중간 장식, 악센트, 전이(transition) 시김새로 통합 분류 | 한국 전통 성악, 24.5시간, 20명 | 배포 방법·라이선스 확인 필요 (KAIST MAC Lab) |
| **J-POP 기법 주석** (Yamamoto, Nam & Terasawa, ISMIR 2022) | 15개 기법 타임스탬프와 보컬 피치 곡선. vibrato, scoop, drop, **bend**, fall, falsetto, breathy, rasp 등 | 일본어 상용곡 168곡 (1절만) | 주석은 부록 사이트 https://yamathcy.github.io/ISMIR2022J-POP/, 오디오는 상용곡이라 직접 구해야 함 |
| **Annotated-VocalSet** (Zenodo) | VocalSet에 f0 곡선, onset/offset, **음 사이 전이(transition)**, MIDI, 가사를 추가 | 영어 등, 20명 | 공개 (약 411MB) |
| **M3 Mistake Detection** (arXiv 2602.06917) | 선생님·학생 동기화 녹음에 **실수 구간 라벨**. 음정 / 음량 / 발음 / 리듬 4종 | 인도 고전 성악 | 공개 (Zenodo 8332078) |
| **Lyra-SA** (Tencent Music) | **아마추어 노래방(WeSing) 녹음과 MIDI·가사**, 비전문가 평점 | 중국어 10곡 × 100명 | CC BY-NC, 신청서 |
| **Singing dynamics dataset** (Narang et al., arXiv 2410.20540) | **다이나믹스 기호(pp~ff)**를 악보와 정렬 | 독일 가곡 509개 연주 | 공개 (코드 포함) |
| **SVQTD** (Xu et al., EURASIP 2022) | 음질 속성 7종. **두성 공명 0–3**, 과도한 마스크/앞쪽 placement, 뒤쪽 placement 등 → 비음·공명 대리 지표 | 클래식 테너 4,000구간 | 동의서 서명 후 이메일 요청 |
| **CVT Vocal Mode dataset** (Zenodo, Hannover) | Complete Vocal Technique 모드(Neutral / Curbing / Overdrive / Edge) | 지속 모음 약 3,700개 | 공개 |
| **MIR-1K** | 아마추어 노래방 클립, 보컬과 반주 분리, 10ms 피치 | 중국어 1,000클립 | 공개 [K] |

**요소별 추가 정답 소스**
- **꺾기·장식음**:
  - Gugak-VocalSet 시김새 분류는 한국식 장식음 분류 체계로 바로 참고할 수 있다.
  - J-POP의 bend/drop/scoop 정의를 함께 쓰면 트로트 꺾기 라벨링 가이드를 만들 수 있다.
- **실수 시각화**: M3는 "어디서 무엇을 틀렸나"를 사람이 라벨링한 드문 데이터라, 오류 표시 디자인의 정답으로 쓸 수 있다.
- **아마추어 노래방 실제 데이터**: Lyra-SA는 DAMP가 막힌 지금 거의 유일한 대안이다.
- **다이나믹스**: Narang 데이터셋은 클래식이지만 다이나믹스 기호를 정답으로 쓸 수 있는 유일한 공개 데이터다.
- **비음·공명**: SVQTD의 placement 라벨이 가장 가깝다. 여전히 비음 자체를 라벨링한 가창 데이터는 없다.
- **트로트 전용 데이터셋은 없다.** AIHub 다화자 가창(트로트 포함)에 우리가 직접 꺾기 라벨을 다는 것이 현실적이다.

## A. 데이터셋

### 한국어 / K-pop

- **AIHub 다음색 가이드보컬** [V] — https://aihub.or.kr/aihubdata/data/view.do?dataSetSn=473
  - 내용: 가창 wav와 JSON 라벨, 곡별 MIDI와 가사 csv.
  - **노트 단위 필드**: 시작·끝, MIDI 음, 발음 가사, **bending / vibrato / breath(boolean)**.
  - 규모: 4,000곡, 약 157시간. 가창자 92명이며 음색 라벨(Normal/Husky/Clear)이 있다. 장르는 발라드, 댄스, 동요.
  - 반주 stem 포함 여부는 명시되어 있지 않다. 접근은 **내국인만 신청 가능**하다.
  - → **가장 적합하다.** 꺾기(bending) 라벨이 있는 유일한 한국어 데이터다.
- **AIHub 다화자 가창 데이터** [V] — https://aihub.or.kr/aihubdata/data/view.do?dataSetSn=465
  - 내용: wav와 JSON/MIDI. 장르는 발라드/R&B, 록/팝, **트로트**. 가수 18명, 약 4,500곡. 라이선스를 받은 가요 MIDI와 가사를 썼다.
  - 노트 필드 구조는 샘플을 받아 확인해야 한다. 트로트가 있어 꺾기 연구에 흥미롭다.
- **CSD — Children's Song Dataset** [V] — https://zenodo.org/record/4916302
  - 내용: 여성 프로 가수 1명이 한국어/영어 동요 각 50곡을 곡마다 키 2개로 불렀다(녹음 총 200개).
  - 아카펠라이고, 수작업으로 보정한 음절 정렬 MIDI와 가사(grapheme·IPA)가 있다. CC BY-NC-SA 4.0, 바로 받을 수 있다.
  - 기법 라벨은 없고 꺾기도 거의 없다.
- **GTSinger** [V] — https://github.com/GTSinger/GTSinger (NeurIPS 2024 D&B)
  - 9개 언어이며 **한국어 포함**(KO-Soprano-1·2, KO-Tenor-1).
  - 실제 악보 MIDI, phoneme 정렬, **기법 6종 phoneme 단위 라벨**, 기법 사용/미사용 대조 녹음이 있다. CC BY-NC-SA 4.0.
- **KVT (K-pop Vocal Tag)** [V] — https://khlukekim.github.io/kvtdataset (Kim et al., TASLP 2020)
  - K-pop 보컬 구간에 기법·음색 태그(whisper, vibrato, falsetto, shouty 등)를 붙였다. 노트 라벨은 없다.
- **K-pop 노트 라벨 공개 데이터셋**은 찾지 못했다 [V].

### 그 외 (형식·방법론 참고)

| 데이터 | 내용 | 접근 |
|---|---|---|
| **DALI v1/v2** [V] | 5,358곡 / 7,756곡, 보컬 노트와 음절~문단 단위 가사 정렬. **UltraStar 커뮤니티 차트에서 만들었다**. 오디오는 YouTube 링크 | CC BY-NC-SA, 신청 필요 |
| **MIR-ST500** [V] | 중국어 팝 500곡, 노트 라벨과 YouTube URL | 공개 |
| **Opencpop / M4Singer / PopCS** [V] | 중국어 가창, 노트와 음소 경계 | M4Singer·PopCS는 CC BY-NC-SA (PopCS는 요청 필요) |
| **SingStyle111** [V] | 111곡, 스타일·감정 라벨, performance MIDI | 연구용 무료 |
| **VocalSet** [V/K] | 20명, 17개 기법별 녹음(곡이 아니라 모음과 음계) | CC BY 4.0 [K] |
| **NUS-48E, Kiritan, URSing** [V] | 영어/일본어 소규모 가창 | 연구용 |
| **Sing! DAMP (Smule)** [V] | 아마추어 노래방 녹음 | **CCRMA에서 더 이상 다운로드 불가** |
| **MIR-1K, MedleyDB, MUSDB18, Jamendo-lyrics** [K] | stem, f0, 가사 정렬 등 보조 용도 | 다양함 |
| **ACE-KiSing** [V] | 합성 가창(실제 가창 아님) | CC BY-NC |

### mp3로 우리 차트를 직접 만들 때 쓸 도구

| 단계 | 도구 (라이선스) |
|---|---|
| Stem 분리 | Demucs/htdemucs (MIT, 2024 archived), **UVR** (MIT, 활발, MDX/Roformer) |
| f0 / 노트 | CREPE·torchcrepe (MIT), PESTO (LGPL, 실시간 경량), **RMVPE** (Apache-2.0, 반주 섞여도 강함), Basic Pitch (Apache-2.0), ROSVOT (MIT), **SOME** (MIT, 소수점 MIDI 출력이라 꺾기 표현에 유리) |
| 가사 정렬 | **WhisperX** (BSD-2, 단어 타임스탬프), NeMo Forced Aligner (Apache-2.0) |
| 전체 파이프라인 | **UltraSinger** (MIT) — https://github.com/rakuri255/UltraSinger |

## B. 오픈소스 노래방 / 피치 채점 소프트웨어

| 이름 | 플랫폼 | 라이선스 | 상태 | 비고 |
|---|---|---|---|---|
| UltraStar Deluxe | Pascal 데스크톱 | GPL-2.0 | 활발 | UltraStar txt 원조 |
| Vocaluxe | C# 데스크톱 | GPL-3.0 | 유지 | |
| Performous | C++ 데스크톱 | GPLv2+ | 활발 | |
| **AllKaraoke** (allkaraoke.party) | TypeScript 웹 | package.json에 MIT (LICENSE 파일 없음 → 확인 필요) | 매우 활발 | 웹 마이크, 폰을 마이크로 쓰는 WebRTC, YouTube 영상 동기화 |

- **USDX 채점** [V, `src/base/UNote.pas`]
  - 옥타브 접기는 ±6반음 이내가 될 때까지 12반음씩 이동한다.
  - 허용 범위는 `2 - Difficulty` 반음이다(Easy ±2, Medium ±1, Hard 0).
  - 만점 10,000점 중 line bonus가 1,000점이고, 나머지는 노트 길이 × 타입 계수에 비례한다.
- **AllKaraoke**: 옥타브 무시 거리에 tolerance를 적용한다. Star 노트는 보너스, Rap/Freestyle은 소리만 나면 인정한다.
- **우리 베이스라인과의 관계**:
  - 연구용으로 시각 채널을 자유롭게 바꾸려면 자체 구현(`karaoke/`)이 가볍다.
  - "상용 수준 노래방" 비교군이 필요하면 AllKaraoke를 그대로 쓰는 것도 방법이다.
  - 두 앱 모두 UltraStar 차트 형식을 지원한다.

### JS 피치 검출
- **pitchy** (MPM, MIT/0BSD): 우리 `pitch.js`와 같은 알고리즘이다.
- **pitchfinder** (YIN 등, **GPL-3.0**).
- **aubiojs** (래퍼는 MIT, 본체는 GPL-3.0).
- **essentia.js** (AGPL-3.0, 비브라토 등 descriptor가 풍부하다).
- **ml5 CREPE**: 구버전 ml5에 있었다.

### TJ / KY 퍼펙트 스코어
- 공개된 채점 알고리즘은 없다 [V]. 일반 노래방 채점 특허(KR960038953A, US5715179)만 확인했다.
- **참고: 일본 DAM 精密採点**은 음정 바, 音程正確率, 安定性, 表現力과 **비브라토, しゃくり(스쿱), こぶし(꺾기와 유사), フォール** 검출을 표시한다. 꺾기 시각화 UI의 좋은 레퍼런스다 [V, 비공식 출처].
