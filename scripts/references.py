# /// script
# requires-python = ">=3.14"
# dependencies = ["tinycss2==1.5.1", "tinyhtml5==2.1.0"]
# ///
"""HTML と CSS の直接参照を、文字参照やエスケープを解釈して取り出す。"""

import json
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

import tinycss2
import tinyhtml5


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


def references(file: Path) -> Iterator[str]:
    if file.suffix == ".css":
        css = file.read_text(encoding="utf-8")
        yield from css_urls(tinycss2.parse_component_value_list(css))
    else:
        with file.open(encoding="utf-8") as stream:
            for element in tinyhtml5.parse(stream).iter():
                for name in ("src", "href"):
                    if name in element.attrib:
                        yield element.attrib[name]


if __name__ == "__main__":
    files = {name: list(references(Path("docs") / name)) for name in sys.argv[1:]}
    print(json.dumps(files))
