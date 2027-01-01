using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("IPA Finder")]
[assembly: AssemblyProduct("IPA Finder")]
[assembly: AssemblyDescription("Look up iOS packages in public GitHub releases")]
[assembly: AssemblyVersion("2.0.1.0")]

static class Program
{
    internal static byte[] Resource(string name)
    {
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (var bytes = new MemoryStream())
        {
            stream.CopyTo(bytes);
            return bytes.ToArray();
        }
    }

    static Assembly Resolve(object sender, ResolveEventArgs e)
    {
        string name = new AssemblyName(e.Name).Name;
        if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
        return Assembly.Load(Resource(name + ".dll"));
    }

    [STAThread]
    static int Main(string[] args)
    {
        bool test = args.Length == 1 && args[0] == "--smoke-test";
        AppDomain.CurrentDomain.AssemblyResolve += Resolve;
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try
        {
            string home = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "IPAFinder");
            string folder = Path.Combine(home, "WebView2-1.0.4402.50-x64");
            Directory.CreateDirectory(folder);
            foreach (string name in new[] { "WebView2Loader.dll", "LICENSE.txt", "NOTICE.txt" })
            {
                string file = Path.Combine(folder, name);
                byte[] content = Resource(name);
                if (!File.Exists(file))
                {
                    using (var output = new FileStream(file, FileMode.CreateNew, FileAccess.Write, FileShare.None))
                        output.Write(content, 0, content.Length);
                }
                if (!File.ReadAllBytes(file).SequenceEqual(content)) throw new InvalidDataException("Unexpected component: " + name);
            }
            return Finder.Run(folder, home, test);
        }
        catch (Exception)
        {
            if (!test) MessageBox.Show("IPA Finder could not start. Check app folder permissions and reinstall from the release page.", "IPA Finder");
            return 1;
        }
    }
}

sealed class Finder : Form
{
    readonly WebView2 view = new WebView2();
    int result;

    public static int Run(string folder, string home, bool test)
    {
        CoreWebView2Environment.SetLoaderDllFolderPath(folder);
        using (var window = new Finder())
        {
            window.result = test ? 2 : 0;
            window.Shown += async (s, e) => await window.Open(home, test);
            Application.Run(window);
            return window.result;
        }
    }

    Finder()
    {
        Text = "IPA Finder v2";
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        AutoScaleDimensions = new SizeF(96, 96);
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(860, area.Width), Math.Min(820, area.Height));
        MinimumSize = new Size(350, 400);
        view.Dock = DockStyle.Fill;
        view.AllowExternalDrop = false;
        Controls.Add(view);
    }

    static bool BrowserLink(string text)
    {
        Uri uri;
        if (String.IsNullOrEmpty(text) || text.Length > 4096 || text.Any(Char.IsControl) ||
            !Uri.TryCreate(text, UriKind.Absolute, out uri) || uri.Scheme != "https" ||
            !uri.IsDefaultPort || uri.UserInfo.Length != 0 || uri.IsLoopback ||
            uri.HostNameType != UriHostNameType.Dns || !uri.Host.Contains(".")) return false;
        if (new[] { ".local", ".internal", ".localhost", ".lan", ".home", ".onion", ".arpa" }.Any(s => uri.Host.EndsWith(s, StringComparison.OrdinalIgnoreCase))) return false;
        string path = Uri.UnescapeDataString(uri.AbsolutePath).ToLowerInvariant();
        if (path.EndsWith(".ipa"))
            return (uri.Host == "github.com" && path.Contains("/releases/download/")) ||
                (uri.Host == "cdn.altstore.io" && path.StartsWith("/file/altstore/apps/"));
        return !new[] { ".exe", ".msi", ".cmd", ".bat", ".ps1", ".mobileconfig" }.Any(s => path.EndsWith(s));
    }

    async Task Open(string home, bool test)
    {
        try
        {
            var environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(home, "Browser"), null);
            if (IsDisposed) return;
            await view.EnsureCoreWebView2Async(environment);
            if (IsDisposed) return;
            var browser = view.CoreWebView2;
            browser.Settings.AreHostObjectsAllowed = false;
            browser.Settings.IsWebMessageEnabled = false;
            browser.Settings.IsStatusBarEnabled = false;
            browser.Settings.IsGeneralAutofillEnabled = false;
            browser.Settings.IsPasswordAutosaveEnabled = false;
            bool initialPage = true;
            browser.NavigationStarting += (s, e) => {
                e.Cancel = !initialPage;
                initialPage = false;
            };
            browser.NewWindowRequested += (s, e) => {
                e.Handled = true;
                if (!test && e.IsUserInitiated && BrowserLink(e.Uri))
                {
                    try { Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true }); }
                    catch (Exception) { MessageBox.Show(this, "Check your default browser and try again.", Text); }
                }
            };
            var loaded = new TaskCompletionSource<bool>();
            browser.NavigationCompleted += (s, e) => loaded.TrySetResult(e.IsSuccess);
            browser.NavigateToString(Encoding.UTF8.GetString(Program.Resource("index.html")));
            if (!await loaded.Task) throw new InvalidOperationException("The search page could not open.");
            if (!test) return;
            result = await SmokeTest(browser);
            Close();
        }
        catch (Exception e)
        {
            if (IsDisposed) return;
            result = 3;
            if (test) Console.Error.WriteLine(e.GetBaseException().GetType().Name);
            else MessageBox.Show(this, "IPA Finder could not open the search page. Check the WebView2 Runtime and restart the app.", Text);
            Close();
        }
    }

    static async Task<int> SmokeTest(CoreWebView2 browser)
    {
        if (await browser.ExecuteScriptAsync("document.querySelectorAll('[data-project]').length") != "6") return 4;
        if (!BrowserLink("https://cdn.altstore.io/file/altstore/apps/delta/example.ipa") ||
            !BrowserLink("https://archive.org/details/example") || !BrowserLink("https://www.example.org/ios") ||
            BrowserLink("https://example.org/app.ipa") || BrowserLink("https://127.0.0.1/") ||
            BrowserLink("https://example.org/a.exe") || BrowserLink("file:///example")) return 9;
        if (await browser.ExecuteScriptAsync("document.querySelector('#expanded')?.checked === false") != "true") return 10;
        await browser.ExecuteScriptAsync("document.querySelector('#expanded').click(); document.querySelector('[data-project=Delta]').click()");
        for (int i = 0; i < 100; ++i)
        {
            await Task.Delay(180);
            if (await browser.ExecuteScriptAsync("document.querySelector('#sources')?.dataset.done === 'true'") != "true") continue;
            if (await browser.ExecuteScriptAsync("!!document.querySelector('#results a[href^=\"https://cdn.altstore.io/\"]') && !!document.querySelector('#pages a')") != "true") return 8;
            if (await browser.ExecuteScriptAsync("document.querySelector('#results a:last-child').href.startsWith('https://github.com/rileytestut/Delta/releases/download/') && !document.querySelector('#notice').hidden") != "true") return 5;
            await browser.ExecuteScriptAsync("document.querySelector('#back').click()");
            return await browser.ExecuteScriptAsync("!document.querySelector('#browse').hidden && !document.querySelector('#query').value && !document.querySelector('#expanded').checked && !document.querySelector('#more a')") == "true" ? 0 : 6;
        }
        return 7;
    }
}
