# 문헌 조사 — 노래방 연습 도구에서 무엇을, 어떻게 시각화할 것인가 (2026-11-26)

> **검증 범례**
> - [V] 서지(저자·venue·연도)를 웹에서 직접 확인했다.
> - [V2] 다른 논문의 참고문헌이나 저장소로만 확인했다.
> - [U] 확인하지 못했다. **인용 전에 반드시 재확인할 것.**
>
> 상용 앱이나 노래방 기기 정보는 비학술 출처다.

---

## 1. 가창을 이루는 요소

### 1.1 평가 기준 분류 (pedagogy / perceptual rating)

| 문헌 | 기준 |
|---|---|
| Wapnick & Ekholm (1997), *J. Voice* 11(4) [V2] | 클래식 성악 12개 기준. vibrato, resonance/ring, color/warmth, intensity, dynamic range, breath management, evenness of registration, flexibility, freedom throughout range, intonation, legato, diction |
| Oates et al. (2006), *J. Voice* 20(1) [V2] | 오페라 평가 5개 기준. vibrato, ring, pitch accuracy, evenness, strain |
| **Chuan et al. (2008), ICSP** [V2] | **비훈련 가창자** 평가 6개 기준. intonation(키 이조 허용), rhythm consistency, timbre brightness, appropriate vibrato, dynamic range, vocal clarity → **노래방 사용자에게 가장 직접적으로 쓸 수 있는 분류** |
| Gupta, Li & Wang (2017), APSIPA ASC [V] | 위 6개 기준을 음향 특징으로 옮긴 PESnQ 점수 제안. 후속 연구는 APSIPA Trans. 2018 (DOI 10.1017/ATSIP.2018.10), TASLP 2019 "Automatic Leaderboard" |

### 1.2 자동 가창 평가 (MIR)

- **Nakano, Goto & Hiraga (2006)**, Interspeech [V]
  - 악보 없이 **상대 음정 정확도**와 **비브라토** 두 특징만으로 good/poor를 83.5% 분류했다.
  - → 음정 다음으로 숙련도를 가르는 단서가 비브라토라는 근거가 된다.
- **Molina et al. (2013)**, "F0 alignment vs. note-based melodic similarity for singing voice assessment," ICASSP, DOI 10.1109/ICASSP.2013.6637747 [V]
  - f0 곡선을 DTW로 정렬해 평가하는 방식이 효과적임을 보였다.
  - → 노트 막대 판정만 하지 말고 연속 곡선으로 피드백할 근거가 된다.
- **Tsai & Lee (2012)**, "Automatic Evaluation of Karaoke Singing Based on Pitch, Volume, and Rhythm Features," *IEEE TASLP* 20(4) [V]
  - 음정·음량·리듬을 결합해 인간 평가와 r=0.82를 얻었다.
  - 상용 노래방 채점이 음량에 치우쳐 있다고 비판한다.
- **Mauch, Frieler & Dixon (2014)**, "Intonation in unaccompanied singing," *JASA* 136(1), DOI 10.1121/1.4881915 [V]
  - 음정 오류를 **절대 음정 오차, 음정 간격 오차, 드리프트**로 나누었다.
  - → 이 세 가지를 그대로 시각 인코딩 단위로 쓸 수 있다.
- **dos Santos & Masiero (2026)**, "A Survey on 30+ Years of Automatic Singing Assessment…," arXiv:2601.12153 [V]
  - 평가 차원(pitch, timing, vibrato, dynamics, voice quality, breath, timbre, expressivity, lyrical precision)과 피드백 시스템의 계보를 정리했다.
  - → **related work의 뼈대로 쓸 수 있다.**

### 1.3 기법(technique): 장식음, 성구, 음색

- **VocalSet** (Wilkins et al., ISMIR 2018) [V]: 20명, 17개 기법.
- **GTSinger** (NeurIPS 2024 D&B, arXiv:2409.13832) [V]: 6개 기법(mixed, falsetto, breathy, pharyngeal, vibrato, glissando)을 phoneme 단위로 라벨링했다. 한국어가 포함된다.
- **Yamamoto, Nam & Terasawa (2022)**, "Analysis and Detection of Singing Techniques in Repertoires of J-POP Solo Singers," ISMIR [V] — KAIST 남주한 교수 공저
  - 168곡에 15개 기법을 주석했다.
    - **pitch 기법**: vibrato, scooping, drop, **bend**, hiccup, melisma, trill
    - **timbre 기법**: falsetto, breathy, whisper, rasp, fry
  - 자동 검출 macro-F는 40.4%다.
  - → 꺾기 계열(bend/drop/scoop)을 f0 윤곽으로 정의하는 방식은 우리가 직접 참조할 수 있다.
- **Ikemiya, Itoyama & Okuno (2014)** [V2]: 비브라토, 글리산도, **kobushi(일본식 꺾기)**를 f0 윤곽 규칙으로 파라미터화했다.
- **KVT dataset** (Kim et al., TASLP 2020) [V]: K-pop 보컬 기법·음색 태그.
- **한국 꺾기/트로트 관련 연구**
  - Yoo, Jeong & Kwon (2005), "Acoustic Analyses of Vocal Vibrato of Korean Singers," *음성과학* 12(1) [V]: 트로트 가수가 발라드 가수보다 비브라토를 더 많이 쓴다.
  - **꺾기를 f0로 정량 분석한 논문은 찾지 못했다. 이 공백이 우리가 기여를 주장할 수 있는 지점이다.**

### 1.4 지각: 청자는 무엇을 듣는가

- **Larrouy-Maestri et al. (2013)**, *J. Voice* 27(2) [V]
  - 객관적 측정과 전문가 평가가 높게 상관한다.
  - 같은 그룹 발표(ESCOM 2015) [V2]: 전문가는 약 10¢, 일반인은 약 20¢ 이상 벗어나면 "틀렸다"고 판단한다.
  - → 노래방의 ±50¢ 이상 밴드는 너그러운 편이다. 숙련도별로 허용 밴드를 조절할 근거가 된다.
- **Larrouy-Maestri & Pfordresher (2018)**, "Pitch perception in music: Do scoops matter?" *JEP:HPP* 44(10) [V]
  - 음 시작과 끝의 scoop이 음정 판단에 영향을 준다.
  - → **장식음을 "오류"와 다른 범주로 표시해야 한다는 근거가 된다.**
- **Prame (1994)**, *JASA* 96 [V]: 비브라토 rate는 약 5.5–6.7 Hz다(extent 약 ±60¢는 [V2]).

## 2. 아마추어는 어디서 실패하는가 / 노래방 사용자의 관심사

- **Dalla Bella, Giguère & Peretz (2007)**, *JASA* 121(2) [V]
  - 일반인 대부분은 꽤 정확하게 부른다.
  - **템포를 늦추면 정확도가 올라간다.** → 연습 모드에서 속도를 조절하게 할 근거다.
- **Pfordresher & Brown (2007)**, "Poor-Pitch Singing in the Absence of 'Tone Deafness'," *Music Perception* 25(2) [V]
  - 10–15%가 poor-pitch이지만 음 지각은 정상이다. 원인은 지각이 아니라 **음을 발성 동작으로 옮기는 매핑의 실패**다.
  - 이들은 **음정 간격을 좁게 압축해서 부르고**, 반주가 있으면 오히려 방해를 받는다.
  - → 음정 간격을 시각화할 근거이자, 반주 on/off 옵션이 필요한 근거다.
- **Hutchins & Peretz (2012)**, *JEP: General* 141(1) [V]
  - 슬라이더로는 음을 맞추지만 목소리로는 못 맞춘다. 다른 음색의 소리를 자기 목소리로 옮기는 timbre translation 문제다.
  - → 가이드 멜로디는 사람 목소리 음색으로 들려주는 편이 유리하다. 우리 베이스라인의 triangle 합성음은 개선할 대상이다.
- **옥타브 오류**: 남녀 키 차이에서 생긴다. octave folding이나 키 이조로 처리한다(Chuan 2008, Nakano 2006).
- **노래방 사용자의 관심사**
  - 학술 근거는 빈약하다 [U].
  - 일본 DAM 精密採点의 공개 항목이 사실상의 "사용자 관심 모델" 역할을 한다. 항목은 음정, 안정성, 표현력(억양·**こぶし(꺾기)**·**しゃくり(스쿱)**·フォール), 리듬, 비브라토 & 롱톤이다.
  - TJ/KY 채점 기준은 공개되어 있지 않다.

## 3. 어떻게 연습하는가: 피드백 교수법

### 3.1 운동학습 이론

- **KR vs KP**: KR(knowledge of results)은 결과·점수이고, KP(knowledge of performance)는 동작 패턴 정보다.
  - 노래방 총점 = KR.
  - 음정 곡선이나 꺾기 윤곽 = KP.
- **Salmoni, Schmidt & Walter (1984)**, *Psychological Bulletin* 95 [V] — **guidance hypothesis**
  - 피드백이 너무 잦거나 쉬우면 연습 중 수행은 좋아진다.
  - 그러나 학습자가 내재적 감각에 의존하지 않게 되어 **파지(retention)가 나빠진다.**
- **Wulf & Shea (2002)**, *Psychonomic Bull. & Rev.* 9(2) [V]: 복잡한 기술에서는 잦은 피드백이 오히려 유익할 수 있다.
- → **설계 함의: 피드백 fading.** 처음에는 실시간 곡선을 보여 주고, 익숙해지면 구간이 끝난 뒤에만 요약하고, 마지막에는 블라인드 모드로 연습한다.

### 3.2 가창용 실시간 시각 피드백(RTVF)

| 문헌 | 요지 |
|---|---|
| Welch (1985), *Psychology of Music* 13 [V] | 아동이 음정을 익히는 과정의 schema theory, KR의 역할 |
| Welch, Howard & Rush (1989), *Psych. of Music* 17 [V] | SINGAD 실시간 음정 피드백이 아동의 음정 정확도를 높였다 |
| Rossiter & Howard (1996), ALBERT, *J. Voice* 10(4) [V] | EGG closed quotient, SPL, jitter 등을 표시 |
| Howard et al. (2004), WinSingAD, *Logoped. Phoniatr. Vocol.* 29(3) [V] | f0, 스펙트럼, 스펙트로그램 디스플레이 |
| Howard et al. (2007), *J. Voice* 21(1) [V] | 성악 스튜디오에서의 실시간 디스플레이. 질적으로 긍정적이었다 |
| Hoppe, Sadakata & Desain (2006), *J. Computer Assisted Learning* 22(4) [V2] | 가창 RTVF 리뷰 |
| Sadakata et al. (2008), *JNMR* [V2] | 리듬·음량 RTVF |
| Wilson, Thorpe & Callaghan (2005), APSCOM [V2]; JIMS 게재본(연도 [U]) | **초보자가 숙련자보다 RTVF의 이득을 더 크게 본다.** 피드백을 받는 순간에는 수행이 일시적으로 나빠진다 |
| **Blanco, Tassani & Ramirez (2021)**, *Frontiers in Psychology* 12:684693 [V] | 시각 피드백 집단만 transfer 단계에서 향상을 유지했다 |
| **Paney & Tharp (2019/2021)**, *Psych. of Music* 49 [V] | 10주 실시간 시각 피드백 훈련에서 유의한 차이가 없었다 → **효과가 일관되지 않다는 반례** |
| arXiv:2603.19698 (2026) [V2] | 초보자가 다차원 시각 피드백을 볼 때 생길 수 있는 인지 과부하 |

- **연습 순서**(듣기 → 멜로디 → 리듬 → 가사 → 표현)를 실증한 논문은 찾지 못했다 [U].
- 대신 Dalla Bella(템포)와 Wilson(초보자) 연구로 **기초 차원(음정·박)을 먼저, 표현 차원(꺾기·비브라토·다이나믹스)을 나중에 보여 주는 단계적 공개**를 정당화할 수 있다.
- → 연습 순서는 **formative study(인터뷰/관찰)로 직접 확인할 가치가 있다.**

## 4. 유사 시스템

### 연구 시스템

- **MiruSinger** (Nakano, Goto & Hiraga, Interaction 2007) [V]
  - CD 보컬을 기준으로 사용자의 f0와 비브라토를 실시간으로 겹쳐 보여 준다.
  - **가장 직접적인 선행 연구다.** 영문판 venue는 [U].
- **VocaListener** (Nakano & Goto, SMC 2009) [V], **Songle** (Goto et al., ISMIR 2011) [V].
- **TextAlive** (Kato, Nakano & Goto, CHI 2015, DOI 10.1145/2702123.2702140) [V]
  - 가사를 음악에 맞춰 움직이는 kinetic typography 도구다.
  - → **가사에 가창 특징을 입히는 방식의 선행 연구다.**
- **AVA** (Yang, Rajab & Chew, ISMIR 2016) [V]: 비브라토·포르타멘토 검출과 파라미터 시각화. **장식음 인코딩 레퍼런스다.**
- AcaMate (아카펠라 사후 피드백, DOI 10.1145/3746058.3758370, venue [U]), Singing Coach Pro, Cantus 등 [V2].

### 시각화 일반

- **Khulusi et al. (2020)**, "A Survey on Visualizations for Musical Data," *CGF* 39(6), DOI 10.1111/cgf.13905 [V]: 129편을 분류했는데 가창 피드백은 거의 없다. → 이것이 공백의 근거다.
- **Cheng et al. (2024)**, *Music & Science* [V]: 10개 기보법을 비교했다. **피아노롤이 초보자에게 가장 이해하기 쉬웠다.** → 오선보 대신 피아노롤을 쓸 근거다.

### 상용 제품과 국내 연구

- **상용 앱**: SingStar, UltraStar, Yousician, Smule, Singing Carrots, Vanido, Sing&See 등.
  - 공통 패턴은 **피아노롤 목표 막대와 실시간 f0 선, 그리고 정답 여부 색상**이다.
  - 꺾기, 다이나믹스, 비음, 호흡은 거의 표시하지 않는다.
- **국내 연구**
  - 이범주 외 (2016), *한국통신학회논문지* 41(10), DOI 10.7840/kics.2016.41.10.1270 [V].
  - 조동욱·조일영 (2020), 미스터트롯 음성 분석 [V2].
  - **노래방 실시간 피드백 시각화를 다룬 HCI/vis 논문은 찾지 못했다.**

## 5. 종합

### 5.1 후보 시각 변수표

| 가창 요소 | 측정할 특징 | 후보 인코딩 | 근거 |
|---|---|---|---|
| 음정 정확도 | f0(cents), 목표와의 편차, 옥타브 접기 | 피아노롤 막대와 f0 선, diverging 색(높음/낮음), 허용 밴드 | Molina 2013; Cheng 2024; Larrouy-Maestri 2013 |
| 음정 간격 / 드리프트 | 인접 음 간격 오차, 구간 평균 편차 추세 | 간격 비교 glyph, 드리프트 스파크라인 | Mauch 2014; Pfordresher & Brown 2007 |
| 리듬 / 타이밍 | onset 오차(ms), DTW 경로 | 막대 시작점 tick, 빠름/늦음 화살표, 가사 하이라이트 지연 표시 | Tsai & Lee 2012 |
| **꺾기 / 스쿱 / 폴 / 벤드** | 음 경계 구간의 f0 기울기·곡률·방향 | **목표 윤곽 템플릿(고스트 곡선)과 사용자 곡선 중첩**, 가사 위 꺾임 기호 ↗↘ | Yamamoto 2022; Ikemiya 2014; Larrouy-Maestri & Pfordresher 2018; DAM |
| 멜리스마 | 한 음절 안의 음 개수 | 음절 블록 안에 미니 막대들 | Yamamoto 2022 |
| 비브라토 | rate(Hz), extent(¢), 규칙성 | 사인 텍스처의 진폭과 주기, 적정 범위 밴드 | Nakano 2006; Prame 1994; AVA 2016 |
| 다이나믹스 / 악센트 | RMS·loudness, onset 강도 | 막대 두께·불투명도, **가사 글자 굵기·크기** | Tsai & Lee 2012; TextAlive 2015 |
| 음색 / 밝기 | spectral centroid | hue/명도 | Gupta 2017 |
| 성구(흉성/두성/믹스/가성) | H1–H2, 분류기 | 막대 테두리 패턴이나 아이콘 | GTSinger; VocalSet |
| **비음 / 공명** | 비음 포먼트·저주파 비율 (표준 지표 [U]) | 글자 주변 glow | **근거 약함 — 연구 공백** |
| 호흡 / 프레이징 | 무성 구간, 숨소리 검출 | 숨표(V), 프레이즈 길이 게이지 | Wapnick & Ekholm 1997 |
| 긴장 / 노력 | jitter, shimmer, HNR | 경고 텍스처 | ALBERT 1996; Oates 2006 |

### 5.2 설계 원칙

1. **단계적 공개**: 초보자에게는 음정과 박을 먼저 보여 준다(Wilson; Dalla Bella).
2. **동시 차원 2–3개 이하**: 인지 부하를 막는다(arXiv 2603.19698; Wilson).
3. **장식음 ≠ 오류**: 의도된 글라이드는 별도 범주로 표시한다(Larrouy-Maestri & Pfordresher 2018).
4. **피드백 fading**: 실시간 피드백에서 사후 피드백, 블라인드 모드로 옮겨 간다(Salmoni 1984; Wulf & Shea 2002).
5. **KR과 KP 분리**: 총점 대신 차원별 프로파일을 보여 준다(Chuan 2008; Gupta 2017).

### 5.3 우리가 주장할 수 있는 연구 공백

1. **한국 꺾기·트로트 창법의 시각화와 정량화**: 일본 kobushi와 J-POP 기법 연구는 있지만 한국 꺾기는 비어 있다.
2. **아마추어용 다차원 가창 피드백 인코딩의 비교 실험**: 기존 연구는 음정만 다루거나 전문가용 스펙트로그램에 머문다.
3. **가사 중심(lyric-anchored) 인코딩**: 가사 타이포그래피에 다이나믹스, 꺾기, 숨표를 입히는 방식. TextAlive는 표현 도구일 뿐 피드백 도구가 아니다.
4. **피드백 일정(fading)의 효과 검증**: RTVF 효과도 일관되지 않다(Paney & Tharp vs Blanco).
5. **장식음 "의도성" 판정**: 의도한 스쿱과 부정확한 접근음을 구분하는 문제(검출 F 40.4%).

### 인용 전 재확인 목록 [U]

MiruSinger 영문판 venue · Wilson et al. JIMS 연도와 저자 · Thorpe/Callaghan/van Doorn 2004 · AcaMate venue · GTSinger 저자 · KAIST 학위논문 서지 · TJ/KY 채점 · 연습 순서의 실증 근거 · 가창 비음 지표
