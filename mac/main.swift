// MOVIE WRITER — native macOS shell
// A full-bleed WKWebView window whose web UI draws its own glass titlebar.
import Cocoa
import Sparkle
import WebKit
import ScreenCaptureKit
import UniformTypeIdentifiers

// MARK: - Web view that lets the glass top bar drag the window
final class MWWebView: WKWebView {
    /// The last press, kept so the page can turn it into a window drag (empty parts of the toolbar).
    var press: NSEvent?
    func grab(twice: Bool) {
        if twice { window?.performZoom(nil) } else if let press, NSEvent.pressedMouseButtons & 1 == 1 { window?.performDrag(with: press) }
    }

    override func mouseDown(with event: NSEvent) {
        press = event
        super.mouseDown(with: event)
    }

    // Screenplay files dropped anywhere on the window are imported instead of opened as a page.
    var onDropFiles: (([URL]) -> Void)?
    private func screenplayURLs(_ info: NSDraggingInfo) -> [URL] {
        let urls = info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        return urls.filter { u in
            var dir: ObjCBool = false
            FileManager.default.fileExists(atPath: u.path, isDirectory: &dir)
            return dir.boolValue || AppDelegate.importExts.contains(u.pathExtension.lowercased())
        }
    }
    override func draggingEntered(_ info: NSDraggingInfo) -> NSDragOperation {
        if !screenplayURLs(info).isEmpty { evaluateJavaScript("document.body.classList.add('dropping')"); return .copy }
        return super.draggingEntered(info)
    }
    override func draggingUpdated(_ info: NSDraggingInfo) -> NSDragOperation {
        if !screenplayURLs(info).isEmpty { return .copy }
        return super.draggingUpdated(info)
    }
    override func draggingExited(_ info: NSDraggingInfo?) {
        evaluateJavaScript("document.body.classList.remove('dropping')")
        super.draggingExited(info)
    }
    override func performDragOperation(_ info: NSDraggingInfo) -> Bool {
        let urls = screenplayURLs(info)
        evaluateJavaScript("document.body.classList.remove('dropping')")
        if urls.isEmpty { return super.performDragOperation(info) }
        onDropFiles?(urls)
        return true
    }
}

// MARK: - App
final class AppDelegate: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate, NSWindowDelegate {
    let floatingMenu = NSMenu(title: "Floating Tools")
    var floatingItems: [String:NSMenuItem] = [:]
    var viewToggles:[String:NSMenuItem]=[:]
    var appearanceItems:[String:NSMenuItem]=[:]
    let proofComparison=ProofComparison()
    @objc func compareOriginal(_ sender:Any?){proofComparison.begin(web:web,parent:window)}
    lazy var workspacePanels=WorkspacePanels(self)
    let updateController = SPUStandardUpdaterController(startingUpdater: false, updaterDelegate: nil, userDriverDelegate: nil)
    var window: NSWindow!
    var web: MWWebView!
    var startupLibrary: StartupLibrary?
    var editorMenu: NSMenu?
    var editorStarted = false
    let support: URL = {
        let u = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Movie Writer Studio", isDirectory: true)
        try? FileManager.default.createDirectory(at: u, withIntermediateDirectories: true)
        return u
    }()
    var libraryFile: URL { support.appendingPathComponent("library.json") }
    var savedURLs: [String: String] {
        get { UserDefaults.standard.dictionary(forKey: "savedURLs") as? [String: String] ?? [:] }
        set { UserDefaults.standard.set(newValue, forKey: "savedURLs") }
    }

    func applicationDidFinishLaunching(_ n: Notification) {
        updateController.startUpdater()
        buildMenu()

        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()
        cfg.preferences.setValue(true, forKey: "allowFileAccessFromFileURLs")
        cfg.preferences.setValue(true, forKey: "developerExtrasEnabled")
        cfg.preferences.isElementFullscreenEnabled = true
        let ucc = WKUserContentController()
        ucc.add(self, name: "mw")
        ucc.addScriptMessageHandler(ReferenceLayouts(),contentWorld:.page,name:"originalLayout")
        // Hand the native library mirror to the page before any script runs.
        var lib = "null"
        if let d = try? Data(contentsOf: libraryFile), let s = String(data: d, encoding: .utf8), !s.isEmpty { lib = s }
        let boot = """
        window.__MW_NATIVE = true;
        window.__MW_NATIVE_LIBRARY = \(lib);
        window.print = function(){ window.webkit.messageHandlers.mw.postMessage({type:'print'}); };
        """
        ucc.addUserScript(WKUserScript(source: boot, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc

        let frame = NSRect(x: 0, y: 0, width: 1440, height: 920)
        window = NSWindow(contentRect: frame,
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.title = "MOVIE WRITER"
        window.backgroundColor = NSColor(srgbRed: 0.106, green: 0.106, blue: 0.11, alpha: 1)
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 820, height: 560)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.setFrameAutosaveName("MovieWriterMain")
        if !window.setFrameUsingName("MovieWriterMain") { window.center() }

        web = MWWebView(frame: window.contentView!.bounds, configuration: cfg)
        web.autoresizingMask = [.width, .height]
        web.uiDelegate = self
        web.navigationDelegate = self
        web.onDropFiles = { [weak self] urls in self?.importURLs(urls) }
        web.setValue(false, forKey: "drawsBackground")
        if #available(macOS 13.3, *) { web.isInspectable = true }
        window.contentView!.addSubview(web)

        let index = (try? JSONSerialization.jsonObject(with: Data(lib.utf8))) as? [String:[String:Any]] ?? [:]
        let args = CommandLine.arguments
        let direct = !pendingImports.isEmpty || ["--welcome","--open-script","--capture-window"].contains(where: args.contains)
        if !direct && (!index.isEmpty || UserDefaults.standard.bool(forKey:"didLaunchEditor")) {
            showStartupLibrary(index)
        } else { startEditor() }
        NSApp.activate(ignoringOtherApps: true)
    }

    func showStartupLibrary(_ index: [String:[String:Any]]) {
        let picker = StartupLibrary(library:index,last:UserDefaults.standard.string(forKey:"lastScriptID"),
            choose:{ [weak self] id in self?.startEditor(choice:id.map { ["id":$0] } ?? ["new":true]) },
            importFiles:{ [weak self] urls in self?.importURLs(urls) })
        startupLibrary = picker
        picker.window?.delegate = self
        editorMenu = NSApp.mainMenu
        let menu = NSMenu()
        if let app = editorMenu?.items.first?.copy() as? NSMenuItem {
            if let reference = app.submenu?.item(withTitle:"Keyboard Reference") { app.submenu?.removeItem(reference) }
            menu.addItem(app)
        }
        let file = NSMenuItem(), commands = NSMenu(title:"File"); file.submenu = commands; menu.addItem(file)
        for (label,action,key) in [("New Script",#selector(StartupLibrary.newScript),"n"),("Open Selected Script",#selector(StartupLibrary.openSelected),"o"),("Import Scripts…",#selector(StartupLibrary.pickFiles),"")] {
            let item = commands.addItem(withTitle:label,action:action,keyEquivalent:key); item.target = picker
        }
        NSApp.mainMenu = menu
        picker.showWindow(nil)
        picker.window?.makeKeyAndOrderFront(nil)
    }

    func startEditor(choice:[String:Any] = [:]) {
        guard !editorStarted else { return }
        editorStarted = true
        if let editorMenu { NSApp.mainMenu = editorMenu; self.editorMenu = nil }
        if !choice.isEmpty, let data = try? JSONSerialization.data(withJSONObject:choice), let json = String(data:data,encoding:.utf8) {
            web.configuration.userContentController.addUserScript(WKUserScript(source:"window.__MW_START_CHOICE = "+json, injectionTime:.atDocumentStart,forMainFrameOnly:true))
        }
        let webDir = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory:true)
        web.loadFileURL(webDir.appendingPathComponent("index.html"),allowingReadAccessTo:webDir)
        window.makeKeyAndOrderFront(nil)
        startupLibrary?.close()
        startupLibrary = nil
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationShouldHandleReopen(_ s: NSApplication, hasVisibleWindows f: Bool) -> Bool {
        (startupLibrary?.window ?? window)?.makeKeyAndOrderFront(nil); return true
    }
    func applicationShouldTerminate(_ s: NSApplication) -> NSApplication.TerminateReply {
        guard editorStarted, pageReady else { return .terminateNow }
        // Flush the current script before quitting.
        web.evaluateJavaScript("(function(){ if(!window.MW) return null; MW.saveNow && MW.saveNow(); return JSON.stringify(MW.lib()); })()") { res, _ in
            // Write the library exactly as the page holds it, synchronously, before exiting.
            if let json = res as? String, json.count > 2, let d = json.data(using: .utf8) {
                self.pendingLibrary = nil
                try? d.write(to: self.libraryFile, options: .atomic)
            } else { self.flushLibrarySync() }
            NSApp.reply(toApplicationShouldTerminate: true)
        }
        return .terminateLater
    }

    // MARK: JS → native
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let body = m.body as? [String: Any], let type = body["type"] as? String else { return }
        switch type {
        case "openedScript":
            if let id=body["id"] as? String {UserDefaults.standard.set(id,forKey:"lastScriptID");UserDefaults.standard.set(true,forKey:"didLaunchEditor")}
        case "copy":
            if let t = body["text"] as? String { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) }
        case "share": // Messages, Mail, AirDrop, beside the button that asked
            guard let t = body["text"] as? String, let l = body["url"] as? String, let u = URL(string: l), u.scheme == "https" else { return }
            let n = { (k: String) in body[k] as? Double ?? 0 }
            NSSharingServicePicker(items: t.isEmpty ? [u] : [t, u]).show(relativeTo: NSRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")), of: web, preferredEdge: .maxY)
        case "attention": NSApp.requestUserAttention(.informationalRequest) // does nothing when the app is in front
        case "appearanceState":
            if let mode=body["mode"] as? String {
                for (key,entry) in appearanceItems { entry.state=key==mode ? .on : .off }
            }
        case "viewStates":
            if let values=body["values"] as? [String:Bool] {
                for (key,on) in values {viewToggles[key]?.state=on ? .on : .off}
            }
        case "menus": // the page says what the Tools menu holds and what is ticked
            for (key,on) in body["ticks"] as? [String:Bool] ?? [:] {viewToggles[key]?.state=on ? .on : .off}
            toolsMenu.removeAllItems()
            for row in body["tools"] as? [[String:Any]] ?? [] {
                guard let label=row["label"] as? String else { toolsMenu.addItem(.separator()); continue }
                let entry=cmd(label,label); entry.state=row["on"] as? Bool == true ? .on : .off
                toolsMenu.addItem(entry) // shortcuts stay handled by the page
            }
        case "floatingState":
            if let choices = body["choices"] as? [String:Bool] {
                for (id, entry) in floatingItems { entry.state = choices[id] == true ? .on : .off }
            }
        case "floatingMenu":
            floatingMenu.popUp(positioning:nil, at:NSEvent.mouseLocation, in:nil)
        case "openWorkspacePanel":
            if let kind=body["kind"] as? String {workspacePanels.open(kind)}
        case "restoreWorkspacePanels":
            if let layout=body["snapshot"] as? [String:Any]{workspacePanels.apply(layout)}
        case "workspacePanelState": workspacePanels.receive(body)
        case "focusScreen": focusWants = body["on"] as? Bool ?? false; settleScreen()
        case "grab": web.grab(twice: body["twice"] as? Bool ?? false)
        case "persist":
            if let s = body["data"] as? String { persist(s) }
        case "backupLegacy":
            if let s = body["data"] as? String {
                let u = support.appendingPathComponent("library.pre-v2.json")
                if !FileManager.default.fileExists(atPath: u.path) { try? s.data(using: .utf8)?.write(to: u, options: .atomic) }
            }
        case "save":
            save(name: body["name"] as? String ?? "Untitled", text: body["text"] as? String ?? "",
                 key: body["key"] as? String, forceDialog: body["saveAs"] as? Bool ?? false)
        case "print":
            if let page = m.webView, page !== web { saveExport(page) } else { printPage() }
        case "theme":
            let paper = body["paper"] as? Bool ?? false
            window.appearance = NSAppearance(named: paper ? .aqua : .darkAqua)
            DispatchQueue.main.async { self.placeButtons() }
            window.backgroundColor = paper ? NSColor(srgbRed: 0.933, green: 0.929, blue: 0.918, alpha: 1) : NSColor(srgbRed: 0.106, green: 0.106, blue: 0.11, alpha: 1)
        case "title":
            if let t = body["title"] as? String { window.title = t; window.representedURL = nil }
            placeButtons()
        default: break
        }
    }

    // MARK: Library on disk
    let ioQueue = DispatchQueue(label: "app.moviewriter.io", qos: .utility)
    var pendingLibrary: String?
    func persist(_ json: String) {
        // Coalesce rapid saves; write atomically off the main thread.
        let first = pendingLibrary == nil
        pendingLibrary = json
        guard first else { return }
        ioQueue.asyncAfter(deadline: .now() + 0.15) { [weak self] in
            guard let self = self else { return }
            var data: String?
            DispatchQueue.main.sync { data = self.pendingLibrary; self.pendingLibrary = nil }
            guard let d = data?.data(using: .utf8) else { return }
            do { try d.write(to: self.libraryFile, options: .atomic) }
            catch { DispatchQueue.main.async { self.js("MW.toast && MW.toast('Could not save to disk: \(error.localizedDescription.replacingOccurrences(of: "'", with: "’"))', 5000)") } }
            self.dailyBackup(d)
        }
    }
    func dailyBackup(_ d: Data) {
        let dir = support.appendingPathComponent("Backups", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
        let today = dir.appendingPathComponent("library-\(f.string(from: Date())).json")
        try? d.write(to: today, options: .atomic)   // newest state of the day
        // keep the last 30 days
        if let all = try? FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil) {
            let backups = all.filter { $0.lastPathComponent.hasPrefix("library-") }.sorted { $0.lastPathComponent > $1.lastPathComponent }
            backups.dropFirst(30).forEach { try? FileManager.default.removeItem(at: $0) }
        }
    }
    func flushLibrarySync() {
        guard let json = pendingLibrary, let d = json.data(using: .utf8) else { return }
        pendingLibrary = nil
        try? d.write(to: libraryFile, options: .atomic)
    }

    // MARK: Importing files (double-click, Dock, drag and drop, menus)
    static let importExts: Set<String> = ["moviewriter", "fadein", "fdx", "fdxt", "osf", "fountain", "spmd", "highland", "pdf", "celtx", "trelby", "docx", "rtf", "txt", "md", "markdown"]
    static let pictureExts: Set<String> = ["png", "jpg", "jpeg", "heic", "webp"] // screenshots of a script, chosen one by one, never swept up from a folder
    var pageReady = false
    var pendingImports: [URL] = []
    var pendingImportRoots: [URL: URL] = [:]
    func application(_ app: NSApplication, open urls: [URL]) { importURLs(urls) }
    func importURLs(_ urls: [URL], root: URL? = nil) {
        // Folders are searched for screenplay files; subfolder names become project folders.
        var files: [(URL, String)] = []
        for u in urls {
            var dir: ObjCBool = false
            guard FileManager.default.fileExists(atPath: u.path, isDirectory: &dir) else { continue }
            if dir.boolValue {
                let base = u.deletingLastPathComponent().path
                if let e = FileManager.default.enumerator(at: u, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants]) {
                    for case let f as URL in e where AppDelegate.importExts.contains(f.pathExtension.lowercased()) {
                        files.append((f, String(f.path.dropFirst(base.count + 1))))
                    }
                }
            } else if AppDelegate.importExts.union(AppDelegate.pictureExts).contains(u.pathExtension.lowercased()) {
                files.append((u, u.lastPathComponent))
            }
        }
        if files.isEmpty { return }
        if !pageReady { pendingImports.append(contentsOf: urls); if startupLibrary != nil { startEditor() }; return }
        var items: [[String: Any]] = []
        for (f, rel) in files {
            guard let d = try? Data(contentsOf: f) else { continue }
            var it: [String: Any] = ["name": f.lastPathComponent, "base64": d.base64EncodedString(), "path": rel]
            if let attrs = try? FileManager.default.attributesOfItem(atPath: f.path), let m = attrs[.modificationDate] as? Date { it["modified"] = m.timeIntervalSince1970 * 1000 }
            items.append(it)
        }
        guard let json = try? JSONSerialization.data(withJSONObject: items), let s = String(data: json, encoding: .utf8) else { return }
        window.makeKeyAndOrderFront(nil)
        js("window.MW && MW.importFiles && MW.importFiles(\(s))")
    }
    @objc func importFolder(_ sender: Any?) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true; panel.canChooseFiles = false; panel.allowsMultipleSelection = true
        panel.prompt = "Import"
        panel.message = "Choose a folder of scripts. Final Draft, Fade In, Fountain and PDF scripts inside it, and in its subfolders, are imported."
        panel.beginSheetModal(for: window) { r in if r == .OK { self.importURLs(panel.urls) } }
    }

    func js(_ s: String) { web.evaluateJavaScript(s, completionHandler: nil) }
    func toast(_ s: String) {
        let esc = s.replacingOccurrences(of: "\\", with: "\\\\").replacingOccurrences(of: "'", with: "\\'")
        js("window.MW && MW.toast('\(esc)')")
    }

    func save(name: String, text: String, key: String?, forceDialog: Bool) {
        if !forceDialog, let k = key, let path = savedURLs[k] {
            let url = URL(fileURLWithPath: path)
            if FileManager.default.fileExists(atPath: url.deletingLastPathComponent().path),
               (try? text.write(to: url, atomically: true, encoding: .utf8)) != nil {
                toast("Saved " + url.lastPathComponent); return
            }
        }
        askWhere(name) { url in
            guard let url else { return }
            do {
                try text.write(to: url, atomically: true, encoding: .utf8)
                if let k = key { var d = self.savedURLs; d[k] = url.path; self.savedURLs = d }
                self.toast("Saved " + url.lastPathComponent)
            } catch { self.toast("Could not save: " + error.localizedDescription) }
        }
    }

    // Every file the app writes is placed here first.
    func askWhere(_ name: String, _ done: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        panel.isExtensionHidden = false
        if let t = UTType(filenameExtension: (name as NSString).pathExtension) { panel.allowedContentTypes = [t] }
        panel.beginSheetModal(for: window) { r in done(r == .OK ? panel.url : nil) }
    }

    // Export Insights and the location list draw their own page and print it. Here that page is saved as a PDF.
    var exportPage: WKWebView?, exportFile: URL?
    func saveExport(_ page: WKWebView) {
        page.evaluateJavaScript("[document.title, document.body.dataset.paper || '']") { res, _ in
            let r = res as? [String] ?? ["Insights", ""]
            self.askWhere(r[0].replacingOccurrences(of: "/", with: "-").replacingOccurrences(of: ":", with: "-") + ".pdf") { url in
                guard let url else { self.exportPage = nil; return }
                let info = NSPrintInfo.shared.copy() as! NSPrintInfo
                info.paperSize = NSSize(width: 612, height: 792); info.orientation = r[1] == "landscape" ? .landscape : .portrait
                info.topMargin = 0; info.bottomMargin = 0; info.leftMargin = 0; info.rightMargin = 0 // the page brings its own margins
                info.horizontalPagination = .fit; info.verticalPagination = .automatic
                info.isHorizontallyCentered = false; info.isVerticallyCentered = false
                info.jobDisposition = .save; info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = url
                let op = page.printOperation(with: info)
                op.showsPrintPanel = false; op.showsProgressPanel = false
                op.view?.frame = page.bounds
                self.exportFile = url
                op.runModal(for: self.window, delegate: self, didRun: #selector(self.exportDone(_:success:info:)), contextInfo: nil)
            }
        }
    }
    @objc func exportDone(_ op: NSPrintOperation, success: Bool, info: UnsafeMutableRawPointer?) {
        DispatchQueue.main.async { // macOS reports this from a background thread
            self.toast(success ? "Saved " + (self.exportFile?.lastPathComponent ?? "") : "Could not save the PDF")
            self.exportPage = nil; self.exportFile = nil
        }
    }

    func printPage() {
        let info = NSPrintInfo.shared.copy() as! NSPrintInfo
        info.paperSize = NSSize(width: 612, height: 792)
        info.topMargin = 0; info.bottomMargin = 0; info.leftMargin = 0; info.rightMargin = 0
        info.horizontalPagination = .fit
        info.verticalPagination = .automatic
        info.isHorizontallyCentered = false
        info.isVerticallyCentered = false
        let op = web.printOperation(with: info)
        op.showsPrintPanel = true
        op.showsProgressPanel = true
        op.view?.frame = web.bounds
        op.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    // MARK: WKUIDelegate — file input, alerts, confirms
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { r in done(r == .OK ? panel.urls : nil) }
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = msg; a.addButton(withTitle: "OK")
        a.beginSheetModal(for: window) { _ in done() }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage msg: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = msg
        a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        if msg.lowercased().contains("delete") { a.alertStyle = .critical; a.buttons[0].hasDestructiveAction = true; a.buttons[0].title = "Delete" }
        a.beginSheetModal(for: window) { r in done(r == .alertFirstButtonReturn) }
    }
    func webView(_ w: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (String?) -> Void) {
        let a = NSAlert(); a.messageText = prompt
        let tf = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24)); tf.stringValue = defaultText ?? ""
        a.accessoryView = tf; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        a.window.initialFirstResponder = tf
        a.beginSheetModal(for: window) { r in done(r == .alertFirstButtonReturn ? tf.stringValue : nil) }
    }
    // Hands-free, recorded parts and Self Tape. macOS still asks the writer the first time.
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame f: WKFrameInfo, type: WKMediaCaptureType, decisionHandler d: @escaping (WKPermissionDecision) -> Void) {
        d(f.isMainFrame && f.request.url?.isFileURL == true ? .grant : .deny)
    }
    // PDFs and takes made by the page: ask where to save them.
    var downloads: [ObjectIdentifier: URL] = [:]
    func webView(_ w: WKWebView, navigationAction a: WKNavigationAction, didBecome d: WKDownload) { d.delegate = self }
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler done: @escaping (URL?) -> Void) {
        askWhere(name) { url in
            guard let url else { return done(nil) }
            // A download never replaces a file, so it lands beside it first.
            let part = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
            self.downloads[ObjectIdentifier(d)] = url
            done(part)
            self.parts[ObjectIdentifier(d)] = part
        }
    }
    var parts: [ObjectIdentifier: URL] = [:]
    func downloadDidFinish(_ d: WKDownload) {
        let id = ObjectIdentifier(d)
        guard let url = downloads.removeValue(forKey: id), let part = parts.removeValue(forKey: id) else { return }
        do {
            if FileManager.default.fileExists(atPath: url.path) { _ = try FileManager.default.replaceItemAt(url, withItemAt: part) }
            else { try FileManager.default.moveItem(at: part, to: url) }
            toast("Saved " + url.lastPathComponent)
        } catch { toast("Could not save: " + error.localizedDescription) }
    }
    func download(_ d: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        let id = ObjectIdentifier(d)
        parts.removeValue(forKey: id)
        if downloads.removeValue(forKey: id) != nil { toast("Could not save: " + error.localizedDescription) }
    }
    // Open external links in the default browser, never inside the app.
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler d: @escaping (WKNavigationActionPolicy) -> Void) {
        if a.shouldPerformDownload { d(.download); return }
        if let u = a.request.url, a.navigationType == .linkActivated, u.scheme == "http" || u.scheme == "https" {
            NSWorkspace.shared.open(u); d(.cancel); return
        }
        d(.allow)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, !u.absoluteString.isEmpty, u.absoluteString != "about:blank" { NSWorkspace.shared.open(u); return nil }
        exportPage = WKWebView(frame: NSRect(x: 0, y: 0, width: 1200, height: 900), configuration: c) // an export's own page, never shown
        return exportPage
    }

    // MARK: Full screen: Focus goes there and back; a window that was already full screen stays so afterwards
    var focusWants: Bool?, focusFull = false, screenMoving = false
    var isFull: Bool { window.styleMask.contains(.fullScreen) }
    func settleScreen() {
        guard !screenMoving, let on = focusWants else { return } // macOS ignores a second change while one is sliding
        focusWants = nil
        if on != isFull, on || focusFull { focusFull = on; window.toggleFullScreen(nil) }
    }
    func windowWillClose(_ notification:Notification){
        if let closing = notification.object as? NSWindow, closing === startupLibrary?.window {
            if !editorStarted { NSApp.terminate(nil) }
        } else { workspacePanels.editorClosing() }
    }
    /// Close, minimize and zoom sit in the corner of the sidebar, level with the bar's words. macOS keeps putting them back, so this runs after every window change.
    func placeButtons() {
        guard let window, !window.styleMask.contains(.fullScreen) else { return }
        for (i, kind) in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton].enumerated() {
            guard let b = window.standardWindowButton(kind) else { continue }
            let at = NSPoint(x: 20 + CGFloat(i) * 23, y: (b.superview?.bounds.height ?? 32) - 24 - b.frame.height / 2)
            if b.frame.origin != at { b.setFrameOrigin(at) }
        }
    }
    func windowDidResize(_ n: Notification) { placeButtons() }
    func windowDidEnterFullScreen(_ n: Notification) { screenMoving = false; settleScreen() }
    func windowDidExitFullScreen(_ n: Notification) {
        screenMoving = false; focusFull = false; placeButtons()
        if focusWants == nil { js("MW.leftFullScreen()") } else { settleScreen() }
    }
    func windowDidFailToEnterFullScreen(_ w: NSWindow) { screenMoving = false; focusFull = false; focusWants = nil; js("document.body.classList.remove('fullscreen')") }
    func windowDidFailToExitFullScreen(_ w: NSWindow) { screenMoving = false; js("document.body.classList.add('fullscreen')") }
    func windowDidBecomeKey(_ n: Notification) { placeButtons() }
    func windowDidUpdate(_ n: Notification) { placeButtons() }
    func windowWillEnterFullScreen(_ n: Notification) { screenMoving = true; js("document.body.classList.add('fullscreen')") }
    func windowWillExitFullScreen(_ n: Notification) { screenMoving = true; js("document.body.classList.remove('fullscreen')") }

    // MARK: Menu
    @objc func runJS(_ sender: NSMenuItem) { if let s = sender.representedObject as? String { js(s); window.makeFirstResponder(web) } }

    func item(_ title: String, _ script: String, _ key: String = "", _ mods: NSEvent.ModifierFlags = [.command]) -> NSMenuItem {
        let i = NSMenuItem(title: title, action: #selector(runJS(_:)), keyEquivalent: key)
        i.keyEquivalentModifierMask = mods
        i.representedObject = script
        i.target = self
        return i
    }
    /// Writing commands do nothing while Movie Maker or Movie Actor covers the script.
    func writing(_ i: NSMenuItem) -> NSMenuItem {
        if let s = i.representedObject as? String { i.representedObject = "if(!window.MW?.maker?.on&&!window.MW?.actor?.on){\(s)}" }
        return i
    }
    /// Runs a command-bar command by label; silently ignored if that feature isn't present.
    func cmd(_ title: String, _ label: String, _ key: String = "", _ mods: NSEvent.ModifierFlags = [.command]) -> NSMenuItem {
        let esc = label.replacingOccurrences(of: "'", with: "\\'")
        return item(title, "window.MW && MW.runCommand && MW.runCommand('\(esc)')", key, mods)
    }

    func buildMenu() {
        let main = NSMenu()
        func top(_ title: String, _ items: [NSMenuItem]) -> NSMenu {
            let mi = NSMenuItem(); let m = NSMenu(title: title); items.forEach { m.addItem($0) }
            mi.submenu = m; main.addItem(mi); return m
        }
        let app = top("MOVIE WRITER", [
            NSMenuItem(title: "About MOVIE WRITER", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: ""),
            .separator(),
        ] + updateMenuItems() + [
            item("Keyboard Reference", "MW.ACTIONS.keys()", "/"),
            .separator(),
            NSMenuItem(title: "Hide MOVIE WRITER", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h"),
            NSMenuItem(title: "Quit MOVIE WRITER", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q"),
        ])
        _ = app
        _ = top("File", [
            item("New Script", "MW.ACTIONS.new()", "n"),
            item("Open…", "MW.ACTIONS.import()", "o"),
            item("Scripts…", "MW.ACTIONS.library()", "o", [.command, .shift]),
            { let i = NSMenuItem(title: "Import Folder…", action: #selector(importFolder(_:)), keyEquivalent: "o"); i.keyEquivalentModifierMask = [.command, .option, .shift]; i.target = self; return i }(),
            .separator(),
            item("Write Together…", "MW.together.open()"),
            .separator(),
            item("Save", "MW.ACTIONS.save()", "s"),
            item("Save As…", "MW.ACTIONS.save(true)", "s", [.command, .option]),
            item("Save as Final Draft…", "MW.ACTIONS.exportFdx()", "e", [.command, .shift]),
            item("Save as Fountain…", "MW.ACTIONS.exportFountain()"),
            .separator(),
            item("Print or Export PDF…", "MW.maker?.on?MW.maker.makePdf():MW.actor?.on?MW.actor.pdf():MW.ACTIONS.print()", "p"),
            cmd("Print Revised Pages…","Print Revised Pages…"),
            toggle("printColors","Print in Color","MW.setOpt('printColors',!MW.state.opts.printColors)"),
            .separator(),
            { let i=NSMenuItem(title:"Compare with Original PDF…",action:#selector(compareOriginal(_:)),keyEquivalent:"");i.target=self;return i }(),
            { let i=NSMenuItem(title:"Use Original PDF Page Breaks…",action:#selector(useReferencePDF(_:)),keyEquivalent:"");i.target=self;return i }(),
        ])
        let edit = NSMenu(title: "Edit")
        edit.addItem(item("Undo", "MW.actor?.on||MW.maker?.undo(false)||MW.doUndo()", "z"))
        edit.addItem(item("Redo", "MW.actor?.on||MW.maker?.undo(true)||MW.doRedo()", "z", [.command, .shift]))
        edit.addItem(.separator())
        edit.addItem(NSMenuItem(title: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x"))
        edit.addItem(NSMenuItem(title: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c"))
        edit.addItem(NSMenuItem(title: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v"))
        let pp = NSMenuItem(title: "Paste and Match Style", action: #selector(NSTextView.pasteAsPlainText(_:)), keyEquivalent: "v"); pp.keyEquivalentModifierMask = [.command, .option, .shift]
        edit.addItem(pp)
        edit.addItem(NSMenuItem(title: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a"))
        edit.addItem(.separator())
        edit.addItem(cmd("Find…", "Find…"))
        edit.addItem(cmd("Find & Replace…", "Find & Replace…"))
        let emi = NSMenuItem(); emi.submenu = edit; main.addItem(emi)

        _ = top("Format", [
            item("Title Page…", "MW.ACTIONS.titlepage()"),
            .separator(),
            writing(item("Bold", "MW.ACTIONS.bold && MW.ACTIONS.bold()", "b")),
            writing(item("Italic", "MW.ACTIONS.italic && MW.ACTIONS.italic()", "i")),
            writing(item("Underline", "MW.ACTIONS.underline && MW.ACTIONS.underline()", "u")),
            writing(item("Strikethrough", "MW.ACTIONS.strike && MW.ACTIONS.strike()", "x", [.command, .shift])),
            .separator(),
            writing(cmd("Dual Dialogue","Dual Dialogue","d")),
            .separator(),
            writing(cmd("Insert Picture…","Insert Picture…")),
            writing(cmd("Format Picture…","Format Picture…")),
            .separator(),
            toggle("boldHeadings","Bold Scene Headings","MW.setOpt('plainHeadings',!MW.state.opts.plainHeadings)"),
            toggle("underlineHeadings","Underline Scene Headings","MW.setOpt('underlineHeadings',!MW.state.opts.underlineHeadings)"),
            toggle("numbers","Scene Numbers","MW.ACTIONS.numbers()"),
            toggle("contd","Automatic (CONT'D)","MW.runCommand('Automatic (CONT\\'D)')"),
        ])
        _ = top("Script", [
            writing(item("Scene Heading", "MW.runCommand('Element: Scene Heading')", "1")),
            writing(item("Action", "MW.runCommand('Element: Action')", "2")),
            writing(item("Character", "MW.runCommand('Element: Character')", "3")),
            writing(item("Parenthetical", "MW.runCommand('Element: Parenthetical')", "4")),
            writing(item("Dialogue", "MW.runCommand('Element: Dialogue')", "5")),
            writing(item("Transition", "MW.runCommand('Element: Transition')", "6")),
            writing(item("Shot", "MW.runCommand('Element: Shot')", "7")),
        ])
        func toggle(_ key:String,_ title:String,_ script:String,_ shortcut:String="")->NSMenuItem {
            let entry=item(title,script,shortcut,[.command,.shift]);viewToggles[key]=entry;return entry
        }
        let appearanceEntry=NSMenuItem(title:"Appearance",action:nil,keyEquivalent:"")
        let appearances=NSMenu(title:"Appearance")
        for (id,title) in [("light","Light"),("dark","Dark"),("mixed","Black Desk · Light Page")] {
            let choice=item(title,"MW.chooseAppearance('\(id)')")
            appearanceItems[id]=choice;appearances.addItem(choice)
        }
        appearances.addItem(.separator())
        appearances.addItem(item("Cycle Appearance","MW.ACTIONS.theme()","d",[.command,.shift]))
        appearances.addItem(item("Customize…","MW.workspaceSettings.open()"))
        appearanceEntry.submenu=appearances
        let sidebar=item("Sidebar","MW.ACTIONS.sidebar()","\\"); viewToggles["sidebar"]=sidebar
        let view = top("View", [
            item("Scene Board","MW.board.open('cards')"),
            item("Insights", "MW.insights.toggle()", "i", [.command, .shift]),
            toggle("vision","Vision","MW.vision.toggle()"),
            .separator(),
            item("Movie Writer", "MW.maker?.leave();MW.actor?.leave()"),
            item("Movie Maker", "MW.maker?.enter()"),
            item("Movie Actor", "MW.actor?.enter()"),
            .separator(),
            toggle("focus","Focus", "MW.ACTIONS.focus()", "f"),
            sidebar,
            toggle("writingPages","Separate Pages","MW.writingPages.choose(!MW.state.opts.writingPages)"),
            item("Page View","MW.pagination.openView()", "p", [.command, .shift]),
            .separator(),
            toggle("dim","Spotlight Current Line", "MW.ACTIONS.dim()"),
            toggle("typewriter","Typewriter Scrolling", "MW.ACTIONS.typewriter()"),
            toggle("sceneColors","Color Scene Headings","MW.setOpt('sceneColors',!MW.state.opts.sceneColors)"),
            toggle("characterColors","Color Character Names","MW.setOpt('characterColors',!MW.state.opts.characterColors)"),
            .separator(),
            item("Zoom In", "MW.zoomWritingPage('in')", "="),
            item("Zoom Out", "MW.zoomWritingPage('out')", "-"),
            item("Actual Size", "MW.zoomWritingPage('100')", "0"),
            item("Fit to Width", "MW.zoomWritingPage('fit')", "0", [.command,.shift]),
            .separator(),
            appearanceEntry,
            cmd("Customize Toolbar…","Customize Toolbar…"),
            item("Workspace Settings…","MW.workspaceSettings.open()"),
            item("Search…", "MW.ACTIONS.palette()", "k"),
            .separator(),
        ])
        for (id, title) in [("visible","Show Floating Tools"), ("note","Margin Note"), ("proof","Page Proof"), ("read","Table Read")] {
            let entry = item(title, "MW.floatingTools.toggle('\(id)')")
            floatingMenu.addItem(entry)
            floatingItems[id] = entry
            if id == "visible" { floatingMenu.addItem(.separator()) }
        }
        view.addItem(NSMenuItem(title: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f"))
        view.items.last!.keyEquivalentModifierMask = [.command, .control]
        let tools = top("Tools", [])
        toolsMenu = tools

        let win = top("Window", [
            NSMenuItem(title: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m"),
            NSMenuItem(title: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: ""),
        ])
        workspacePanels.install(in:win)
        let help = top("Help", [item("Movie Writer Help","document.getElementById('browser-help').click()"),item("Quick Start", "MW.openWelcomeGuide()")])
        NSApp.helpMenu = help
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }
    var toolsMenu: NSMenu!

    func webView(_ w: WKWebView, didFinish nav: WKNavigation!) {
        placeButtons()
        pageReady = true
        workspacePanels.restore()
        let args=CommandLine.arguments
        if args.contains("--welcome"),pendingImports.isEmpty { js("MW.openWelcomeGuide()") }
        if let index=args.firstIndex(of:"--open-script"),args.indices.contains(index+1) {
            w.callAsyncJavaScript("const hit=Object.entries(MW.lib()).filter(([,d])=>d.name===name).sort(([,a],[,b])=>(b.updated||0)-(a.updated||0))[0]; if(hit){ MW.openScript(hit[0]); if(first) requestAnimationFrame(() => {const b=MW.blocks().find(MW.isSceneHeading); if(b) MW.jumpTo(b);}); }",arguments:["name":args[index+1],"first":args.contains("--first-scene")],in:nil,in:.page,completionHandler:nil)
        }
        if #available(macOS 14.4,*),let i=args.firstIndex(of:"--capture-window"),args.indices.contains(i+1) {
            Task { @MainActor in
                do {
                    try await Task.sleep(nanoseconds:2_500_000_000)
                    if args.contains("--light-pages-on-black") {
                        _ = try await w.evaluateJavaScript("MW.chooseAppearance('mixed'); MW.setOpt('focus',false); true")
                    }
                    if let k=args.firstIndex(of:"--writing-page"),args.indices.contains(k+1),let page=Int(args[k+1]){
                        w.callAsyncJavaScript("return MW.writingPages.go(page)",arguments:["page":page],in:nil,in:.page,completionHandler:nil)
                        try await Task.sleep(nanoseconds:650_000_000)
                    }
                    if args.contains("--warm-paper-on-black") {
                        _ = try await w.evaluateJavaScript("MW.workspace.set({deskColor:'black',paperColor:'ivory'}); true")
                    }
                    if args.contains("--show-illustration") {
                        _ = try await w.evaluateJavaScript("document.querySelector('#editor img')?.scrollIntoView({block:'center'}); true")
                        try await Task.sleep(nanoseconds:400_000_000)
                    }
                    if args.contains("--show-workspace-settings") {
                        _ = try await w.evaluateJavaScript("MW.workspaceSettings.open(); true")
                        try await Task.sleep(nanoseconds:300_000_000)
                    }
                    let own=try await SCShareableContent.currentProcess
                    guard let win=own.windows.first(where:{Int($0.windowID)==self.window.windowNumber}) else{return}
                    let cfg=SCStreamConfiguration()
                    cfg.width=Int(win.frame.width*self.window.backingScaleFactor)
                    cfg.height=Int(win.frame.height*self.window.backingScaleFactor)
                    cfg.showsCursor=false;cfg.ignoreShadowsSingleWindow=true
                    let image=try await SCScreenshotManager.captureImage(contentFilter:SCContentFilter(desktopIndependentWindow:win),configuration:cfg)
                    try NSBitmapImageRep(cgImage:image).representation(using:.png,properties:[:])?.write(to:URL(fileURLWithPath:args[i+1]))
                } catch { NSLog("Window capture failed %@",error.localizedDescription) }
            }
        }
        if !pendingImports.isEmpty { let p = pendingImports; pendingImports = []; DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self.importURLs(p) } }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
