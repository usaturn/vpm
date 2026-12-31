# /// script
# requires-python = ">=3.14"
# dependencies = ["tinycss2==1.5.1", "tinyhtml5==2.1.0"]
# ///
"""公開ファイルを列挙し、HTML と CSS の直接参照をファイル別に取り出す。"""

import json
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

import tinycss2
import tinyhtml5

HTML = "{http://www.w3.org/1999/xhtml}"


def css_urls(tokens: Iterable[Any]) -> Iterator[str]:
    for token in tokens:
        if token.type == "url":
            yield token.value
        elif token.type == "function":
            if token.lower_name == "url":
                for arg in token.arguments:
                    if arg.type == "string":
                        yield arg.value
            else:
                yield from css_urls(token.arguments)
        elif token.type in {"{} block", "[] block", "() block"}:
            yield from css_urls(token.content)


def public_files(directory: Path) -> Iterator[Path]:
    for path in sorted(directory.iterdir()):
        if path.is_symlink():
            continue
        if path.is_dir():
            yield from public_files(path)
        elif path.is_file():
            yield path


def html_references(file: Path) -> dict[str, str | list[str] | None]:
    with file.open(encoding="utf-8") as stream:
        document = tinyhtml5.parse(stream)
    # template 内の base は文書の基準を変更しない。
    inert = {
        element
        for template in document.iter(HTML + "template")
        for element in template.iter(HTML + "base")
    }
    base = None
    refs = []
    for element in document.iter():
        if element.tag == HTML + "base":
            # 最初の href が文書の基準を決める。base 自体は取得しない。
            if base is None and element not in inert:
                base = element.get("href")
            continue
        for name in ("src", "href"):
            if name in element.attrib:
                refs.append(element.attrib[name])
    return {"base": base, "refs": refs}


def site_references(root: Path) -> dict[str, object]:
    files = [path.relative_to(root).as_posix() for path in public_files(root)]
    sources: dict[str, object] = {}
    for page in ("index.html", "capture.html"):
        if page not in files:
            raise FileNotFoundError(root / page)
        sources[page] = html_references(root / page)
    for path in files:
        if path.lower().endswith(".css"):
            css = (root / path).read_text(encoding="utf-8")
            tokens = tinycss2.parse_component_value_list(css)
            sources[path] = {"refs": list(css_urls(tokens))}
    return {"files": files, "sources": sources}


if __name__ == "__main__":
    print(json.dumps(site_references(Path("docs").resolve())))
