import AppKit

private struct StableRelease: Decodable {
    struct Asset: Decodable { let name: String }
    let tag_name: String
    let draft: Bool
    let prerelease: Bool
    let assets: [Asset]
}

enum ReleaseVersion {
    static func parts(_ value: String) -> [Int]? {
        let components = value.split(separator: ".", omittingEmptySubsequences: false)
        guard (1...3).contains(components.count) else { return nil }
        var result: [Int] = []
        for component in components {
            guard !component.isEmpty, component.allSatisfy({ "0123456789".contains($0) }),
                  let number = Int(component) else { return nil }
            result.append(number)
        }
        return result + Array(repeating: 0, count: 3 - result.count)
    }
}

extension AppDelegate {
    @objc func checkForUpdates(_ sender: NSMenuItem) {
        guard updateTask == nil else { return }
        sender.title = "Checking for Updates…"
        let endpoint = URL(string: "https://api.github.com/repos/ngriffo/movie-writer/releases/latest")!
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 15)
        request.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        request.setValue("MovieWriter-Updater", forHTTPHeaderField: "User-Agent")
        updateTask = URLSession.shared.dataTask(with: request) { data, response, error in
            DispatchQueue.main.async {
                self.updateTask = nil
                sender.title = "Check for Updates…"
                let alert = NSAlert()
                let installed = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
                var download: URL?
                if let http = response as? HTTPURLResponse, http.statusCode == 200, let data,
                   let release = try? JSONDecoder().decode(StableRelease.self, from: data),
                   !release.draft, !release.prerelease, release.tag_name.hasPrefix("v"),
                   let latest = ReleaseVersion.parts(String(release.tag_name.dropFirst())),
                   let current = ReleaseVersion.parts(installed) {
                    let version = String(release.tag_name.dropFirst())
                    if current.lexicographicallyPrecedes(latest) {
                        alert.messageText = "Movie Writer \(version) is available"
                        let asset = release.assets.first { $0.name.hasSuffix("-AppleSilicon.dmg") && $0.name.hasPrefix("MovieWriter-") && !$0.name.contains("/") }
                        if let asset {
                            download = URL(string: "https://github.com/ngriffo/movie-writer/releases/download")?.appendingPathComponent(release.tag_name).appendingPathComponent(asset.name)
                            alert.informativeText = "Download the disk image, quit Movie Writer, and drag the new version into Applications."
                            alert.addButton(withTitle: "Download Update")
                        } else {
                            download = URL(string: "https://github.com/ngriffo/movie-writer/releases/latest")
                            alert.informativeText = "Visit the release page for installation details."
                            alert.addButton(withTitle: "View Release")
                        }
                        alert.addButton(withTitle: "Later")
                    } else {
                        alert.messageText = "You’re up to date"
                        alert.informativeText = "Movie Writer \(installed) is installed."
                    }
                } else {
                    alert.messageText = "Couldn’t check for updates"
                    alert.informativeText = error?.localizedDescription ?? "GitHub’s release information is unavailable. Try again later."
                }
                if alert.buttons.isEmpty { alert.addButton(withTitle: "OK") }
                alert.beginSheetModal(for: self.startupLibrary?.window ?? self.window) { result in
                    if result == .alertFirstButtonReturn, let download { NSWorkspace.shared.open(download) }
                }
            }
        }
        updateTask?.resume()
    }
}
