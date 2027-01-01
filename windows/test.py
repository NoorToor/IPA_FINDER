"""Test the Windows app outside its project directory. Requires network for Delta."""
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile


def main():
    root = Path(__file__).resolve().parents[1]
    exe = root / 'dist' / 'IPA-Finder.exe'
    if not exe.is_file():
        raise SystemExit('No Windows build yet. Run python windows/build.py first.')
    raw = exe.read_bytes()
    pe, = struct.unpack_from('<I', raw, 60)
    assert raw[:2] == b'MZ' and raw[pe:pe+6] == b'PE\0\0\x64\x86'
    assert struct.unpack_from('<H', raw, pe+92)[0] == 2
    assert (root/'index.html').read_bytes() in raw
    for name in ('WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'LICENSE.txt', 'NOTICE.txt'):
        assert name.encode() in raw
    for path in (str(Path.home()), Path.home().as_posix()):
        for enc in ('utf-8', 'utf-16le'):
            assert path.encode(enc).lower() not in raw.lower(), 'Private build path embedded'
    print('PASS: Windows x64 GUI, embedded page and components, no local profile path.')
    with tempfile.TemporaryDirectory(dir=os.getenv('TMPDIR')) as tmp:
        isolated = shutil.copy2(exe, tmp)
        run = subprocess.run([isolated, '--smoke-test'], cwd=tmp, timeout=45, capture_output=True, text=True)
        if run.returncode:
            raise SystemExit('App smoke test failed: ' + str(run.returncode))
    print('PASS: external link rules, Delta on GitHub and AltStore, web or archive pages, and folder navigation.')


if __name__ == '__main__':
    try:
        main()
    except subprocess.TimeoutExpired:
        raise SystemExit('App smoke test timed out.') from None
    except OSError:
        raise SystemExit('Windows test failed to access files or launch the app.') from None
    except Exception:
        raise SystemExit('Windows build validation failed.') from None
