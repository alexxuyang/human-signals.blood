"""Keep process permissions in a temporary consumer, outside the library."""
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import tempfile

repo = Path(__file__).resolve().parents[1]
def example(name):
    text = (repo / name).read_text(encoding="utf-8")
    return re.search(r"```blood\n(namespace app.*?)```", text, re.S).group(1)

with tempfile.TemporaryDirectory() as parent:
    root = Path(parent) / "workspace"
    app = root / "app"
    (app / "src").mkdir(parents=True)
    shutil.copytree(repo / "src", root / "lib/src")
    shutil.copy(repo / "package.blood", root / "lib")
    (root / "workspace.blood").write_text('Workspace { members: ["lib", "app"] }\n')
    (app / "package.blood").write_text(
        'Package { name: "app", src: "src", caps: [.Process], deps: [Dep { name: "human_signals" }] }\n'
    )
    snippet = example("README.md")
    if snippet != example("README.zh-CN.md"):
        raise ValueError("README examples differ")
    (app / "src/example_tests.blood").write_text(snippet, encoding="utf-8")
    shutil.copy(repo / "tools/process_tests.blood.in", app / "src/process_tests.blood")
    if os.name == "nt":
        checks = ['namespace app', 'test "Windows CRT matches Python signal constants" {']
        for name in ("SIGINT", "SIGILL", "SIGFPE", "SIGSEGV", "SIGTERM", "SIGBREAK", "SIGABRT"):
            number = int(getattr(signal, name))
            checks.append(f'    let s{number} = human_signals.from_windows_crt({number}) ?? fail std.Malformed {{ at: 0 }}')
            checks.append(f'    assert s{number}.name == "{name}" && s{number}.number == {number}')
        checks.append('}')
        (app / "src/crt_tests.blood").write_text("\n".join(checks) + "\n", encoding="utf-8")
    subprocess.run(["blood", "test", "--release"], cwd=root, check=True,
                   env={**os.environ, "BLOOD_DB": str(Path(parent) / "db")})
