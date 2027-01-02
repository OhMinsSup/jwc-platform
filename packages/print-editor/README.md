# @jwc/print-editor

이미지 인쇄 편집기의 **순수 함수** 모델. 화면·저장·단축키는 `apps/web/src/features/widgets/ui/print`에 있습니다.

## 구성

| 파일             | 역할                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `document.ts`    | 문서(`PrintDocument`) zod 스키마와 타입, 값의 범위(`LIMITS`), 읽기 함수                  |
| `paper.ts`       | 용지 크기(A3·A4·A5·레터), 여백·간격을 뺀 칸의 크기와 자리(mm)                            |
| `grid.ts`        | 한 면에 놓는 개수(1·2·4·6·8·9)마다 가로·세로 칸 수                                       |
| `guides.ts`      | 자르는 선과 접는 선의 자리(mm)                                                           |
| `geometry.ts`    | 배치(맞춤·배율·각도·위치) → 그릴 상자, 끌기·벌리기·정렬, 잘림, 해상도                    |
| `edits.ts`       | 문서 → 문서 편집 동작. 바뀔 것이 없으면 받은 문서를 그대로 돌려준다                      |
| `edit-all.ts`    | 모든 이미지에 쓰는 편집: 맞춤 통일, 한 칸의 편집 복사, 모두 빼기                         |
| `history.ts`     | 되돌리기·다시 실행. 같은 묶음 이름으로 이어지는 편집은 한 번에 되돌린다                  |
| `import.ts`      | 올린 이미지를 놓는 법: 장수로 짐작한 배치, 빈 문서에 놓기, 이어 놓기                     |
| `orientation.ts` | 용지 돌리기와 이미지가 덜 잘리는 방향 고르기                                             |
| `image-order.ts` | 이미지 차례 옮기기와 이름순 정렬. 용지의 자리는 그대로 두고 편집은 이미지를 따라간다     |
| `booklet.ts`     | 반으로 접는 소책자의 면 짜기(4쪽: 앞면 4·1, 뒷면 2·3). 가로는 옆으로, 세로는 위로 넘긴다 |
| `printing.ts`    | 인쇄할 면과 종이 수, 면 이름, 뒷면을 넘기는 쪽. 양면이면 중간의 빈 면을 남긴다           |

## 데이터 모양

```mermaid
flowchart LR
  doc["PrintDocument"] --> images["images[]<br/>크기 · 이름 · 파일 열쇠"]
  doc --> paper["paper<br/>크기 · 방향 · 칸 · 간격 · 여백"]
  doc --> sheets["sheets[]"] --> slots["slots[]<br/>배치 또는 null"]
  slots -- "image = images의 자리" --> images
```

- 길이는 모두 mm, 각도는 도(0 이상 360 미만)다. 화면은 용지에 대한 비율로 바꿔 그린다.
- 칸은 이미지를 `images`의 자리(번호)로 가리킨다. 한 장을 뺄 때는 `removeImage`가 뒤 번호를 함께 당긴다.
- 장은 차례를 바꿀 수 있어 번호가 아니라 `id`로 가리킨다(`SlotRef`).
- 값이 그대로인 장과 문서는 받은 참조를 돌려준다(`mapSlots`). 화면은 참조가 같은 장을 다시 그리지 않고, 되돌리기 기록도 늘지 않는다.

## 규칙

- I/O·React·전역 상태 금지. 의존은 `zod`뿐이다.
- 배럴 없이 모듈별 subpath로 공개한다: `@jwc/print-editor/<파일>` (예: `edits`, `geometry`).

## 검증

- `pnpm -C packages/print-editor test`
