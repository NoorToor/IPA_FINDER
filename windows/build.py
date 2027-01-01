"""Build the Windows x64 app with the .NET Framework compiler and WebView2 SDK."""
import hashlib
import io
import os
from pathlib import Path
import re
import subprocess
import tempfile
import urllib.request
import zipfile

windows = Path(__file__).resolve().parent
root = windows.parent


def build():
    csc = Path(os.environ.get('WINDIR', 'C:/Windows')) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    version = '1.0.4402.50'
    sha256 = 'ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b'
    url = f'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/{version}/microsoft.web.webview2.{version}.nupkg'
    if not csc.is_file():
        raise SystemExit('Install .NET Framework 4.8 on 64-bit Windows to build.')
    with urllib.request.urlopen(url, timeout=45) as response:
        package = response.read()
    if hashlib.sha256(package).hexdigest() != sha256:
        raise SystemExit('Unexpected WebView2 package checksum. Build stopped.')
    output = root / 'dist' / 'IPA-Finder.exe'
    output.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=os.getenv('TMPDIR')) as folder, zipfile.ZipFile(io.BytesIO(package)) as sdk:
        command = [str(csc), '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/debug-',
                   '/out:' + str(output), '/win32manifest:' + str(windows/'app.manifest'),
                   '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
                   '/resource:' + str(root/'index.html') + ',index.html']
        for entry in ('lib/net462/Microsoft.Web.WebView2.Core.dll',
                      'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
                      'runtimes/win-x64/native/WebView2Loader.dll', 'LICENSE.txt', 'NOTICE.txt'):
            name = Path(entry).name
            target = Path(folder) / name
            target.write_bytes(sdk.read(entry))
            if entry.startswith('lib/'):
                command.append('/reference:' + str(target))
            command.append('/resource:' + str(target) + ',' + name)
        compiler = subprocess.run(command + [str(windows/'Desktop.cs')], cwd=folder,
                                  capture_output=True, timeout=90)
        if compiler.returncode:
            codes = sorted(set(re.findall(rb'\bCS[0-9]{4,5}\b', compiler.stdout + compiler.stderr)))
            detail = ', '.join(code.decode('ascii') for code in codes) or 'check compiler installation'
            raise SystemExit('C# compilation failed: ' + detail)
    print(output.relative_to(root), output.stat().st_size, 'bytes')
    print('SHA-256:', hashlib.sha256(output.read_bytes()).hexdigest())


if __name__ == '__main__':
    try:
        build()
    except Exception as error:
        raise SystemExit(f'Build failed ({type(error).__name__}). Check the SDK download and folder permissions.') from None
