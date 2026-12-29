"""Makes a test copy of the Mac app: separate id and data folder, off screen, no updater, save panel answers itself."""
import os,shutil,subprocess,sys,glob,re
S=sys.argv[1].rstrip("/")+"/"
B=S+"src/"; T=S+"mac/"; APP=T+"MWTest.app"
shutil.rmtree(T+"swift",ignore_errors=True); os.makedirs(T+"swift",exist_ok=True)
for f in glob.glob(B+"mac/*.swift"):
    if not f.endswith("icon.swift"): shutil.copy(f,T+"swift/")
p=T+"swift/main.swift"; s=open(p,encoding='utf-8').read()
def r(a,b,n=1):
    global s
    assert s.count(a)>=1,a
    s=s.replace(a,b)
r('FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Movie Writer Studio", isDirectory: true)','URL(fileURLWithPath: ProcessInfo.processInfo.environment["MWT_DATA"]!)')
r('updateController.startUpdater()','')
r('NSApp.activate(ignoringOtherApps: true)','')
r('app.setActivationPolicy(.regular)','app.setActivationPolicy(.prohibited)')
r('window.setFrameAutosaveName("MovieWriterMain")','')
r('if !window.setFrameUsingName("MovieWriterMain") { window.center() }','')
r('window.makeKeyAndOrderFront(nil)','window.setFrameOrigin(NSPoint(x:-20000,y:0)); window.orderBack(nil)')
r('let direct = !pendingImports.isEmpty','let direct = true || !pendingImports.isEmpty')
r('NSWorkspace.shared.open(u)','print("OPEN",u)')
r('cfg.websiteDataStore = .default()','cfg.websiteDataStore = ProcessInfo.processInfo.environment["MWT_KEEP"] == nil ? .nonPersistent() : .default()')
r('web.uiDelegate = self','web.perform(NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"), with: nil); web.uiDelegate = self')
r('var isFull: Bool { window.styleMask.contains(.fullScreen) }','var isFull: Bool { (window as! OffWindow).full }')
r('window = NSWindow(contentRect','window = OffWindow(contentRect')
r('final class AppDelegate:','''final class OffWindow: NSWindow { override func constrainFrameRect(_ f: NSRect, to s: NSScreen?) -> NSRect { f }
    var full = false
    override func toggleFullScreen(_ x: Any?) { // same calls in the same order as macOS, without taking the screen
        let d = delegate as! AppDelegate, n = Notification(name: .init("test")); full.toggle(); let on = full; print("FULL", on)
        if on { d.windowWillEnterFullScreen(n) } else { d.windowWillExitFullScreen(n) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { if on { d.windowDidEnterFullScreen(n) } else { d.windowDidExitFullScreen(n) } }
    } }
final class AppDelegate:''')
# copying and sharing are told back to the page: never his clipboard, never a menu on his screen
r('NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string)','web.callAsyncJavaScript("window.__copied=t", arguments: ["t": t], in: nil, in: .page)')
r('NSSharingServicePicker(items: t.isEmpty ? [u] : [t, u]).show(relativeTo: NSRect(x: n("x"), y: n("y"), width: n("w"), height: n("h")), of: web, preferredEdge: .maxY)','web.callAsyncJavaScript("window.__shared={text:t,url:u,x:x,y:y}", arguments: ["t": t, "u": u.absoluteString, "x": n("x"), "y": n("y")], in: nil, in: .page)')
# saving: same code, but the panel answers by itself
r('panel.beginSheetModal(for: window) { r in done(r == .OK ? panel.url : nil) }','done(URL(fileURLWithPath: ProcessInfo.processInfo.environment["MWT_DATA"]!).appendingPathComponent(panel.nameFieldStringValue))')
# the print window saves a PDF instead of waiting for someone
r('op.showsPrintPanel = true\n        op.showsProgressPanel = true','op.showsPrintPanel = false; op.showsProgressPanel = false; op.printInfo.jobDisposition = .save; op.printInfo.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL] = URL(fileURLWithPath: ProcessInfo.processInfo.environment["MWT_DATA"]!).appendingPathComponent("Printed script.pdf"); DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.toast("Saved Printed script.pdf") }')
# the page is tested by a script, then the app quits the normal way
s=s.replace('        pageReady = true\n','''        pageReady = true
        let env = ProcessInfo.processInfo.environment
        let code = try! String(contentsOfFile: env["MWT_JS"]!, encoding: .utf8)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            self.window.ignoresMouseEvents = true; if let z = env["MWT_SIZE"]?.split(separator: "x").compactMap({ Double($0) }), z.count == 2 { self.window.setContentSize(NSSize(width: z[0], height: z[1])) }; self.window.orderFrontRegardless(); print("WINDOW", self.window.isVisible, self.window.frame, self.window.occlusionState.rawValue)
            w.callAsyncJavaScript(code, arguments: [:], in: nil, in: .page) { res in
                switch res { case .success(let x): print(x); case .failure(let e): print("ERR", (e as NSError).userInfo) }
                let tf = self.window.contentView!.superview! // themeframe
                func at(_ w: String) { let b = self.window.standardWindowButton(.closeButton)!; print("BUTTONS after", w, b.convert(b.bounds, to: tf).minX) }
                at("start"); if env["MWT_RESIZE"] != nil { let was = self.window.frame.size; self.window.setContentSize(NSSize(width: 900, height: 600)); at("resize"); self.window.setContentSize(was); at("back"); let ap = self.window.appearance; self.window.appearance = NSAppearance(named: .darkAqua); self.window.layoutIfNeeded(); self.window.update(); at("dark"); self.window.appearance = ap; self.window.update(); at("day") }
                for k in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton] { if let b = self.window.standardWindowButton(k) { let r = b.convert(b.bounds, to: tf); print("LIGHT", r.minX, tf.bounds.height - r.maxY, r.width, r.height) } }
                w.takeSnapshot(with: nil) { i, _ in
                    if let i, let t = i.tiffRepresentation, let b = NSBitmapImageRep(data: t) { try? b.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: env["MWT_PNG"]!)) }
                    fflush(stdout); NSApp.terminate(nil)
                }
            }
        }
''',1)
s=s.replace('app.run()','setvbuf(stdout, nil, _IOLBF, 0); DispatchQueue.main.asyncAfter(deadline: .now() + 100) { print("TIMEOUT"); fflush(stdout); exit(1) }\napp.run()')
# menu items can be pressed from the page
s=s.replace('case "grab":','case "grab": print("GRAB", body["twice"] ?? ""); ',1)
s=s.replace('        default: break\n        }\n    }\n\n    // MARK: Library on disk','''        case "greenButton": window.toggleFullScreen(nil)
        case "listMenus": // [[menu, [[row, ticked]]]], a line is null
            func rows(_ m: NSMenu) -> [Any] { m.items.filter { !$0.isHidden }.map { $0.isSeparatorItem ? NSNull() as Any : [$0.title, $0.state == .on] as [Any] } }
            let all = NSApp.mainMenu!.items.compactMap { $0.submenu }.map { [$0.title, rows($0)] as [Any] }
            web.evaluateJavaScript("window.__menus=" + String(data: try! JSONSerialization.data(withJSONObject: all), encoding: .utf8)!)
        case "press":
            func find(_ m: NSMenu) -> NSMenuItem? { for i in m.items { if i.title == body["title"] as? String, i.submenu == nil { return i }; if let x = i.submenu.flatMap(find) { return x } }; return nil }
            if let i = find(NSApp.mainMenu!), let a = i.action { NSApp.sendAction(a, to: i.target, from: i) } else { print("NO MENU ITEM", body["title"] ?? "") }
        default: break
        }
    }

    // MARK: Library on disk''',1)
assert '"press"' in s
r('NSApp.requestUserAttention(.informationalRequest)','print("ATTENTION")')
open(p,'w',encoding='utf-8').write(s)
shutil.rmtree(APP,ignore_errors=True); shutil.copytree(B+"dist/MOVIE WRITER.app",APP,symlinks=True)
SP=B+".build/sparkle-2.11.0"
subprocess.check_call(["swiftc","-suppress-warnings","-F",SP,"-framework","Sparkle","-Xlinker","-rpath","-Xlinker","@executable_path/../Frameworks","-Onone","-swift-version","5"]+sorted(glob.glob(T+"swift/*.swift"))+["-o",APP+"/Contents/MacOS/MOVIE WRITER","-framework","Cocoa","-framework","WebKit","-target","arm64-apple-macos13.0"])
subprocess.check_call(["plutil","-replace","CFBundleIdentifier","-string","studio.moviewriter.offscreentogether",APP+"/Contents/Info.plist"])
for k in ("SUEnableAutomaticChecks","SUAutomaticallyUpdate"): subprocess.check_call(["plutil","-replace",k,"-bool","NO",APP+"/Contents/Info.plist"])
subprocess.check_call(["codesign","--force","--deep","-s","-",APP],stderr=subprocess.DEVNULL)
print("ok")
