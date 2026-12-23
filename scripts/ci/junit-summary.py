"""실패한 테스트의 이름과 첫 줄 메시지를 GitHub 실행 요약에 표로 기록. 표준 라이브러리만 사용.

    python3 scripts/ci/junit-summary.py build/test-results/test
"""

import os
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

MAX_ROWS = 50
MAX_MESSAGE = 200


def cell(text):
    line = next((part.strip() for part in (text or "").splitlines() if part.strip()), "")
    if len(line) > MAX_MESSAGE:
        line = line[: MAX_MESSAGE - 1] + "…"
    return line.replace("&", "&amp;").replace("<", "&lt;").replace("|", "\\|").replace("`", "'")


def collect(directory):
    total, failures, unreadable = 0, [], []
    for path in sorted(directory.glob("*.xml")):
        try:
            root = ET.parse(path).getroot()
        except ET.ParseError:
            unreadable.append(path.name)
            continue
        for case in root.iter("testcase"):
            total += 1
            problem = case.find("failure")
            if problem is None:
                problem = case.find("error")
            if problem is not None:
                name = case.get("classname", "").rsplit(".", 1)[-1]
                message = problem.get("message") or problem.text
                failures.append((name, case.get("name", ""), message))
    return total, failures, unreadable


def render(total, failures, unreadable):
    if total == 0 and not unreadable:
        return "### 테스트 결과 없음\n\n컴파일이나 의존성 단계에서 멈춘 것으로 보임. 해당 단계의 로그 확인.\n"
    lines = [f"### 실패한 테스트 {len(failures)}개 / 전체 {total}개", ""]
    if failures:
        lines += ["| 클래스 | 테스트 | 메시지 |", "| --- | --- | --- |"]
        lines += [f"| {cell(c)} | {cell(n)} | {cell(m)} |" for c, n, m in failures[:MAX_ROWS]]
        if len(failures) > MAX_ROWS:
            lines += ["", f"나머지 {len(failures) - MAX_ROWS}개는 테스트 보고서 아티팩트에서 확인."]
    if unreadable:
        lines += ["", "끝까지 기록되지 않은 결과 파일: " + ", ".join(cell(name) for name in unreadable)]
    return "\n".join(lines) + "\n"


def main():
    if len(sys.argv) != 2:
        sys.exit("사용법: junit-summary.py <테스트 결과 폴더>")
    summary = render(*collect(Path(sys.argv[1])))
    target = os.environ.get("GITHUB_STEP_SUMMARY")
    if target:
        with open(target, "a", encoding="utf-8") as output:
            output.write(summary)
    else:
        sys.stdout.buffer.write(summary.encode("utf-8"))


if __name__ == "__main__":
    main()
