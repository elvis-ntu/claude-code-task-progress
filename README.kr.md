<div align="center">

# Task Progress for Claude Code

### Claude가 지금 무엇을 하고 있는지, 어디까지 진행됐는지 알 수 있습니다.

작업마다 실시간 진행률 바와 실제 퍼센트, 걸린 시간을<br>
프롬프트 바로 위에 보여 줍니다. 무료 오픈 소스입니다.

[![버전](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Felvis-ntu%2Fclaude-code-task-progress%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=%EB%B2%84%EC%A0%84&color=5b6cff)](docs/release-notes.md)
[![라이선스: MIT](https://img.shields.io/badge/%EB%9D%BC%EC%9D%B4%EC%84%A0%EC%8A%A4-MIT-22c55e)](LICENSE)
[![가격: 무료](https://img.shields.io/badge/%EA%B0%80%EA%B2%A9-%EB%AC%B4%EB%A3%8C-22c55e)](#설치)
[![Claude Code 2.1.275+](https://img.shields.io/badge/Claude%20Code-2.1.275%2B-d97757)](#설치)
[![8개 언어](https://img.shields.io/badge/%EC%96%B8%EC%96%B4-8%EA%B0%9C-8a5cf6)](#내-언어로-표시)

**최신 버전: <!-- version -->0.2.41<!-- /version -->** · [릴리스 노트: 버전별 변경 사항(영어)](docs/release-notes.md)

[English](README.md) · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · [日本語](README.jp.md) · **한국어**

<img src="docs/kr/hero.gif" width="836" alt="프롬프트 위에 Task Progress 패널이 표시된 Claude Code 세션: 다섯 개의 작업마다 진행률 바가 있고, 바가 차오르다가 초록색 '모두 완료' 배지가 나타남">

</div>

## 한 줄로 설치하기

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

`/reload-plugins`를 실행하면 끝입니다. 계정도, API 키도, 설정도 필요 없습니다. [단계별 안내 ↓](#설치)

## Task Progress가 필요한 이유

Claude Code에서 오래 걸리는 작업을 돌리면 추측만 하게 됩니다. 멈춘 걸까? 어디까지 진행됐을까? 커피 한 잔 마시고 올 시간이 될까? Task Progress는 이 세 가지를 한눈에 알려 줍니다.

| | |
|---|---|
| 📊 **작업마다 진행률 바 하나** | Claude가 계획한 단계마다 진행률 바가 하나씩 생기고, 헤더에는 전체 진행 상황과 퍼센트가 표시됩니다. |
| 🎯 **추측 없는 실제 숫자** | 퍼센트는 Claude가 실제로 보고한 값입니다. 파일 12개 중 7개를 끝냈다면 58%입니다. 개수가 없는 단계는 `—`로 표시하며, 숫자를 지어내지 않습니다. |
| ⏱️ **한눈에 보는 시간 정보** | 작업마다 걸린 시간을 초 단위로 보여 줍니다. 남은 시간은 완료된 작업을 바탕으로 추정한 값이며, 참고용입니다. |
| 🚦 **누구 차례인지 항상 분명하게** | 기다리면 되는지 답해야 하는지 배지로 알 수 있습니다: 완료, 백그라운드에서 계속 작업 중, 답변 대기, 미완료 상태로 멈춤. |
| 🎨 **원하는 대로 꾸미기** | 바 스타일 10종, 색상 테마 5종, 아이콘 세트 5종, 레이아웃 3종. |
| 🌏 **내 언어로 표시** | 한국어, English, 繁體中文, 简体中文, 日本語, Español, Deutsch, Français 중에서 자동으로 선택됩니다. |
| 🖥️ **Claude Code를 쓰는 곳 어디서나** | 터미널, VS Code, 데스크톱 앱의 Code 탭. |
| 🔒 **개인정보 보호를 기본으로** | 작업 제목과 상태, 백그라운드 명령의 진행 정도만 읽고, 그 밖의 것은 읽지 않습니다. 텔레메트리도 없고, 업로드하는 것도 없습니다. |
| 🪶 **적은 토큰 부담** | 패널을 그리는 데는 토큰이 전혀 들지 않습니다. 바, 타이머, 애니메이션은 모두 내 컴퓨터에서 실행됩니다. |

## 지금 상황을 한눈에

패널은 작업 상태에 따라 달라집니다. 한 번만 보면 계속 기다릴지, 질문에 답할지, 남은 작업을 이어받을지 바로 알 수 있습니다.

<div align="center">
<img src="docs/kr/states.webp" width="820" alt="패널의 여섯 가지 상태: Claude가 작업 중일 때, 백그라운드에서 계속 작업 중일 때, Claude가 답변을 기다릴 때, 모두 끝났을 때, 미완료 상태로 멈췄을 때, 차단되어 결정을 기다릴 때">
</div>

Claude가 작업 중일 때는 움직이는 하이라이트와 계속 올라가는 시간으로 동작 중임을 알 수 있습니다. 응답이 끝난 뒤에는 기다리면 되는지 답해야 하는지 배지로 알 수 있습니다.

| 배지 | Claude가 아직 작업 중인가요? | 할 일 |
|---|---|---|
| 🟢 **✔ 완료** | 아니요, 끝났습니다 | 없음 |
| 🔵 **◐ 작업 중: … (백그라운드)** | 예, 알아서 계속합니다 | 없음(기다리면 됩니다) |
| 🟡 **⏸ 답변을 기다리는 중** | 아니요, 질문을 했습니다 | 질문에 답하기 |
| 🟡 **⏸ 답변을 기다리는 중** 🔵 **◐ 백그라운드에서 2개 실행 중** | 백그라운드 작업은 계속되지만, 질문을 했습니다 | 질문에 답하기(백그라운드 작업은 그대로 두면 됩니다) |
| 🟠 **⚠ 미완료, 답변 대기 중** | 아니요, 멈췄습니다 | "계속"이라고 답하거나 차단된 작업을 결정하기 |
| 🔴 **✖ 중단됨** | 아니요, 중단되었거나 오류가 났습니다 | 이어서 하려면 답하기 |

터미널에서는 각 응답을 마무리하는 줄에 이 배지가 붙으므로, 일반 대화 응답도 어떻게 끝났는지 알 수 있습니다. 백그라운드에서 작업이 계속되는 동안에는 무슨 작업인지, 얼마나 진행됐는지(12/45), 얼마나 걸렸는지도 패널에 표시됩니다.

## 원하는 대로 꾸미기

터미널에서는 여섯 가지 바 스타일을 쓸 수 있습니다.

<div align="center">
<img src="docs/kr/bars.webp" width="820" alt="터미널의 여섯 가지 바 스타일: solid, blocks, dots, line, segments, ascii">
</div>

데스크톱 앱과 VS Code 확장에서는 그래픽으로 그리는 네 가지 스타일이 더 있습니다.

<div align="center">
<img src="docs/kr/bars-desktop.webp" width="820" alt="그래픽으로 그리는 네 가지 바 스타일: candy, stripes, glossy, neon">
</div>

색상 테마는 다섯 가지이며, 더 가벼운 느낌을 원하면 트랙을 점선으로 바꿀 수 있습니다.

<div align="center">
<img src="docs/kr/themes.webp" width="820" alt="다섯 가지 색상 테마(default, ocean, sunset, neon, mono)와 점선 트랙 스타일">
</div>

공간이 부족한가요? 한 줄짜리 레이아웃이 두 가지 있습니다.

<div align="center">
<img src="docs/kr/layouts.webp" width="728" alt="각각 한 줄로 표시되는 compact 레이아웃과 header 레이아웃">
</div>

`~/.claude/settings.json`에서 원하는 항목을 설정한 뒤 `/reload-plugins`를 실행하세요.

```json
{
  "pluginConfigs": {
    "task-progress@claude-code-task-progress": {
      "options": {
        "barStyle": "blocks",
        "theme": "ocean",
        "layout": "detailed"
      }
    }
  }
}
```

모든 옵션은 생략할 수 있습니다. [전체 옵션 보기(영어) →](docs/guide.md#configuring-styles)

## 내 언어로 표시

패널은 Claude Code의 언어 설정을 먼저 따르고, 그다음 시스템 로캘을 따릅니다. 지원 언어는 **한국어, English, 繁體中文, 简体中文, 日本語, Español, Deutsch, Français**입니다. 직접 고르려면 `"language"`를 `kr`, `en`, `zh-TW`, `zh-CN`, `jp`, `es`, `de`, `fr` 중 하나로 설정하세요. 작업 제목은 Claude가 응답하는 언어로 직접 작성합니다.

## 데스크톱 앱에서

Claude 데스크톱 앱의 Code 탭에서는 별도 설정 없이 바가 그래픽으로 그려집니다.

<div align="center">
<img src="docs/kr/desktop.webp" width="758" alt="데스크톱 앱에서 광택 있는 그래픽 바로 표시된 패널">
</div>

## 설치

**요구 사항:** Claude Code 2.1.275 이상.

**1. 설치.** Claude Code에서 다음을 입력합니다.

```
/plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

또는 셸에서 실행합니다.

```bash
claude plugin install task-progress --marketplace elvis-ntu/claude-code-task-progress
```

범위를 물어보면 **user scope**(사용자 범위)를 선택하세요. 그러면 모든 프로젝트에서, 터미널과 데스크톱 앱 모두에서 사용할 수 있습니다.

**2. 다시 불러오기.** `/reload-plugins`를 실행하거나 새 세션을 시작합니다.

**3. 동작 확인.** 예시 작업 네 개를 불러옵니다.

```
/task-progress demo
```

프롬프트 위에 패널이 나타납니다. `/task-progress clear`로 지울 수 있습니다. 이후에는 Claude가 여러 단계로 이루어진 작업을 진행할 때마다 패널이 자동으로 나타납니다.

## 업데이트

**새 버전이 나오면 Task Progress가 알려 줍니다.** 세션이 시작될 때 확인하고, 무엇을 입력하면 되는지 한 줄로 정확히 보여 줍니다.

```
task-progress: GitHub는 0.2.35, 이 컴퓨터는 0.2.34입니다. /task-progress update를 실행하세요
```

그다음에는 명령어 두 개면 됩니다.

```
/task-progress update
/reload-plugins
```

| 명령어 | 하는 일 |
|---|---|
| `/task-progress version` | 실행 중인 버전, 설치된 버전, 최신 버전을 보여 주고, 할 일이 있으면 알려 줍니다 |
| `/task-progress update` | 최신 버전을 설치하고 실제로 설치되었는지 확인합니다 |
| `/task-progress clean` | 이 컴퓨터에 남은 이전 버전을 바로 삭제합니다 |

**신경 쓰고 싶지 않나요?** 자동 업데이트를 켜세요. `/plugin`을 실행하고 **Marketplaces**를 연 다음, `claude-code-task-progress`를 선택하고 auto-update를 켭니다. 그러면 Claude Code가 백그라운드에서 새 버전을 받아 오고, `/reload-plugins`를 실행할 때가 되면 알려 줍니다.

**기본으로 깔끔하게.** 업데이트할 때마다 이전 버전이 컴퓨터에서 삭제되므로 쌓이지 않습니다.

<details>
<summary>셸에서 직접 업데이트하기</summary>

```bash
claude plugin marketplace update claude-code-task-progress
claude plugin update task-progress
```

그런 다음 `/reload-plugins`를 실행하거나 새 세션을 시작하세요. 자세한 내용은 [가이드(영어)](docs/guide.md#update)를, 버전별 변경 사항은 [릴리스 노트(영어)](docs/release-notes.md)를 참고하세요.

</details>

## 명령어

| 명령어 | 하는 일 |
|---|---|
| `/task-progress demo` | 패널을 확인할 수 있도록 예시 작업 네 개를 불러옵니다 |
| `/task-progress clear` | 패널을 비웁니다 |
| `/task-progress list` | 대화에 있는 모든 작업을 개수와 상관없이 출력합니다 |
| `/task-progress saver` | 토큰 절약 모드를 켜거나 끕니다 |
| `/task-progress version` · `update` · `clean` | [업데이트](#업데이트) 참고 |

## 자주 묻는 질문

<details>
<summary><b>토큰이 드나요?</b></summary>

그리는 데는 토큰이 들지 않습니다. 바, 타이머, 애니메이션, 스타일은 모두 내 컴퓨터에서 실행됩니다. Claude가 보는 내용은 적습니다. 실제 세션에서 측정한 값은 다음과 같습니다. 요청마다 도구 정의에 약 580토큰(대개 캐시 요금으로 과금), 프롬프트마다 붙는 짧은 알림에 약 130토큰, Claude가 진행 상황을 보고할 때마다 150~300토큰(이 마지막 수치는 추정값)입니다. 토큰 절약 모드(`/task-progress saver`)를 쓰면 고정으로 드는 부분을 줄일 수 있습니다. [측정 결과(영어) →](docs/guide.md#token-usage)

</details>

<details>
<summary><b>무엇을 읽나요? 어딘가로 전송되는 것이 있나요?</b></summary>

Claude가 만든 작업, 즉 각 작업의 제목과 상태를 읽습니다. Claude가 백그라운드에서 시작한 명령이 실행되는 동안에는 진행 정도를 보여 주기 위해 그 출력의 끝부분도 읽습니다(`"backgroundOutput": "off"`로 끌 수 있습니다). 프롬프트, 파일, 코드, 그 밖의 명령 출력은 읽지 않으며, 모델을 직접 호출하지도 않습니다. 네트워크 요청은 버전 확인 하나뿐이며, GitHub에서 이 플러그인의 `plugin.json`을 읽습니다. `"updateCheck": "off"`로 끌 수 있습니다. 코드는 전부 파일 하나에 들어 있어 직접 읽어 볼 수 있습니다: [`hooks/register.tsx`](hooks/register.tsx). [개인정보 보호 자세히 보기(영어) →](docs/guide.md#privacy-and-security)

</details>

<details>
<summary><b>퍼센트는 어디서 나오나요?</b></summary>

Claude에게서 나옵니다. Claude는 시작하기 전에 작업량(파일, 단계, 항목)을 세고, 진행하면서 몇 개를 끝냈는지 보고합니다. 그래서 10개 중 3개를 끝내면 30%로 표시됩니다. 시간으로 추정하는 값은 없습니다. 한 단계가 오래 걸리면 그 단계가 끝날 때까지 숫자는 그대로이고, "처리 중" 행이 계속 초를 세므로 아직 실행 중임을 알 수 있습니다. [진행률 계산 방식(영어) →](docs/guide.md#how-progress-is-calculated)

</details>

<details>
<summary><b>패널이 나타나지 않습니다</b></summary>

`/task-progress demo`를 실행해 보세요. 패널이 나타나면 플러그인은 정상이고 아직 작업이 없을 뿐입니다. 패널은 Claude가 여러 단계로 이루어진 작업을 진행할 때 나타납니다. 나타나지 않으면 `/reload-plugins`를 실행하고 `claude plugin list`에 `task-progress`가 있는지 확인하세요. 참고로 플러그인은 Claude Code 세션에서만 로드되며, Chat 탭에서는 로드되지 않습니다. [문제 해결 더 보기(영어) →](docs/guide.md#troubleshooting)

</details>

<details>
<summary><b>어떤 플랫폼에서 테스트했나요?</b></summary>

Windows 11의 Claude Code 터미널, VS Code 터미널, 데스크톱 앱의 Code 탭에서 테스트했습니다. macOS와 Linux는 아직 테스트하지 않았습니다. 사용 중인 환경에서 이상하게 보이는 부분이 있으면 스크린샷과 함께 [이슈를 등록](https://github.com/elvis-ntu/claude-code-task-progress/issues)해 주세요. [테스트 환경(영어) →](docs/guide.md#tested-environment)

</details>

## 더 알아보기

- **[전체 가이드(영어)](docs/guide.md)**: 모든 옵션, 진행률 계산 방식, 토큰 비용, 개인정보 보호, 문제 해결, 메인테이너를 위한 참고 사항.
- **[Issues](https://github.com/elvis-ntu/claude-code-task-progress/issues)**: 버그 제보와 아이디어를 환영합니다.

Task Progress 덕분에 추측할 일이 줄었다면, GitHub에서 ⭐를 눌러 주세요. 다른 사람들이 이 플러그인을 찾는 데 도움이 됩니다.

## 라이선스

[MIT](LICENSE). 자유롭게 사용하고, 수정하고, 공유할 수 있습니다.

<sub>Task Progress는 커뮤니티 플러그인이며 Anthropic과 관련이 없습니다. 이 페이지의 이미지는 예시 작업에 대해 플러그인이 실제로 출력한 내용으로 그렸습니다.</sub>
