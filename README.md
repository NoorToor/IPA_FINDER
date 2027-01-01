# IPA Finder

Find iOS app packages (`.ipa` files) in public GitHub releases. Search by app name or go straight to a repository. Each result shows the filename, source repository, version, file size and release date.

> [!WARNING]
> **IPA Finder does not scan files for malware.** It does not verify publishers or signatures, and it has no VirusTotal integration yet. Check the repository owner and read the release notes before downloading.

## Run IPA Finder

1. On this page, choose **Code → Download ZIP** and extract the archive. If you prefer Git, clone the repository instead.
2. Open `index.html` from the extracted folder in a modern browser. Searches need an internet connection, but you don't need a server, a GitHub account or an API key.
3. Select a folder under **Browse by app**, or enter a name and press **Search**.
4. Select **View release** to check the source. **Download IPA** links directly to the file on GitHub.

| Search | What it does |
| --- | --- |
| `Delta` | Checks releases from `rileytestut/Delta`. |
| `UTM SE` | Looks for the SE edition in `utmapp/UTM`. |
| `utmapp/UTM` | Lists matching IPA files from that repository, including other editions. |

If two projects share a name, enter `owner/repository` to pick the one you want. Select **All apps** or press **Esc** to return to the folders.

## What the search covers

IPA Finder has shortcuts for AltStore, Delta, PPSSPP, Provenance, SideStore and UTM. For other names, it searches GitHub for matching repositories and checks up to four candidates.

For each repository, it checks the first ten releases GitHub returns and shows files from the first matching release. It skips drafts, prereleases and filenames marked for tvOS, watchOS or visionOS. A missing result can mean the IPA is in an older release or the publisher uses a different filename.

## Privacy

Your browser sends search terms or repository names directly to GitHub's public API. IPA Finder reuses results in memory for five minutes. It doesn't save a search history to disk or host copies of the apps. If GitHub limits your requests, wait and try again later.

## Run the tests

With Node.js 22 or newer, run this command from the project folder:

```sh
node --test search.test.cjs
```

The tests use local sample data, so they work offline. Node.js is only needed for testing.
