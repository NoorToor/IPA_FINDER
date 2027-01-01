# IPA Finder

Search for iOS app packages (`.ipa` files) by app name. Version 2 searches GitHub releases by default. You can also check publisher catalogs and see related web pages and Internet Archive entries. Web results can be unrelated, outdated or missing a download.

> [!WARNING]
> **IPA Finder does not scan files for malware.** It does not verify publishers or signatures, and it has no VirusTotal integration yet. Check the repository owner and read the release notes before downloading.

## Run IPA Finder

1. On this page, choose **Code → Download ZIP** and extract the archive. If you prefer Git, clone the repository instead.
2. Open `index.html` from the extracted folder in a modern browser. Searches need an internet connection, but you don't need a server, a GitHub account or an API key.
3. Select a folder under **Browse by app**, or enter a name and press **Search**. To search beyond GitHub, check **Include web results and app catalogs** before searching.
4. Check **View release** or **View publisher** and the download host. **Open page** is a web result, not a verified file.

On Windows x64, you can also use the unsigned desktop build. It needs .NET Framework 4.8 and Microsoft Edge WebView2 Runtime. To build from this folder, run `python windows/build.py`, then `python windows/test.py` for a live search test. The build downloads a checksum-pinned WebView2 SDK and writes `dist/IPA-Finder.exe`.

| Search | What it does |
| --- | --- |
| `Delta` | Checks `rileytestut/Delta`. With web results enabled, it also checks catalogs and public indexes. |
| `UTM SE` | Looks for the SE edition in `utmapp/UTM`. |
| `utmapp/UTM` | Lists matching IPA files from that repository, including other editions. |

If two projects share a name, enter `owner/repository` to pick the one you want. Select **All apps** or press **Esc** to return to the folders.

## What the search covers

IPA Finder has shortcuts for AltStore, Delta, PPSSPP, Provenance, SideStore and UTM. For other names, it searches GitHub for matching repositories and checks up to four candidates.

For each repository, it checks the first ten releases GitHub returns and shows files from the first matching release. It skips drafts, prereleases and filenames marked for tvOS, watchOS or visionOS. A missing result can mean the IPA is in an older release or the publisher uses a different filename.

With web results enabled, IPA Finder checks the AltStore, UTM and Provenance feeds. It matches catalog entries by app name, filters download paths against expected hosts and projects, and merges identical URLs. A catalog may list the same version under another filename.

The web section includes up to six related HTTPS pages from the [Mwmbl index](https://mwmbl.org/) and four Internet Archive item pages for iOS packages. Mwmbl results are filtered and titles may be shortened ([CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)). Check the host yourself. Neither the title nor a place in search results proves who published a file. Only use apps you have permission to download.

Search coverage is limited. The source list distinguishes unavailable providers from those that replied. Use **Search Google** or **Search DuckDuckGo** to continue in your browser.

## Privacy

**Never enter passwords, API keys or personal details.** IPA Finder checks input locally before making a request. It blocks common credential formats and some personal identifiers, but it can miss secrets that look like names or reject legitimate searches.

By default, only GitHub receives an app or repository lookup. With web results enabled, Mwmbl and Internet Archive also receive app-name searches. The catalog feeds get no search text. Explicit `owner/repository` searches always contact GitHub alone. Google and DuckDuckGo links open in your browser only if you choose them. Services you contact can see your IP address and may log requests.

Select **All apps** or press **Esc** from results to clear the query and turn off web results. IPA Finder does not keep a search history or reuse cached results. Search requests omit cookies and referrers and use `no-store`. Your browser and websites you open can still retain data. The Windows build keeps WebView2 files under `%LOCALAPPDATA%\IPAFinder`.

## Run the tests

With Node.js 22 or newer, run this command from the project folder:

```sh
node --test search.test.cjs
```

The tests use local sample data, so they work offline. Node.js is only needed for testing.
