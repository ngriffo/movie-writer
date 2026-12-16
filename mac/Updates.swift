import AppKit
import Sparkle

extension AppDelegate {
    func updateMenuItems() -> [NSMenuItem] {
        let check = NSMenuItem(title: "Check for Updates…", action: #selector(SPUStandardUpdaterController.checkForUpdates(_:)), keyEquivalent: "")
        check.target = updateController
        let automatic = NSMenuItem(title: "Automatic Updates", action: #selector(toggleUpdateChecks(_:)), keyEquivalent: "")
        automatic.target = self
        automatic.state = updateController.updater.automaticallyChecksForUpdates ? .on : .off
        return [check, automatic]
    }

    @objc func toggleUpdateChecks(_ sender: NSMenuItem) {
        let updater = updateController.updater
        let enabled = !updater.automaticallyChecksForUpdates
        updater.automaticallyChecksForUpdates = enabled
        updater.automaticallyDownloadsUpdates = enabled
        sender.state = updater.automaticallyChecksForUpdates ? .on : .off
    }
}
