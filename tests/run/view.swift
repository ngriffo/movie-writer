// Safari's engine, off screen: wk url script.js out.png [w h]
import WebKit
import AppKit
class D: NSObject, WKNavigationDelegate { var done:(()->Void)?; func webView(_ w: WKWebView, didFinish n: WKNavigation!) { done?(); done=nil } }
let a = CommandLine.arguments, app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let W = a.count>5 ? Double(a[4])! : 1440, H = a.count>5 ? Double(a[5])! : 900
let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
let win = NSWindow(contentRect: NSRect(x:-20000,y:0,width:W,height:H), styleMask:[.borderless], backing:.buffered, defer:false)
let v = WKWebView(frame: NSRect(x:0,y:0,width:W,height:H), configuration:c), d = D(); v.navigationDelegate = d; win.contentView = v; win.ignoresMouseEvents = true; v.perform(NSSelectorFromString("_setWindowOcclusionDetectionEnabled:"), with: nil); win.orderBack(nil)
let js = try! String(contentsOfFile:a[2], encoding:.utf8)
d.done = { v.callAsyncJavaScript(js, arguments:[:], in:nil, in:.page) { r in
  switch r { case .success(let x): print(x); case .failure(let e): print("ERR", (e as NSError).userInfo) }
  v.takeSnapshot(with:nil) { i,_ in if let i=i, let t=i.tiffRepresentation, let b=NSBitmapImageRep(data:t) { try? b.representation(using:.png, properties:[:])!.write(to:URL(fileURLWithPath:a[3])) }; exit(0) } } }
v.load(URLRequest(url:URL(string:a[1])!)); DispatchQueue.main.asyncAfter(deadline:.now()+100){ print("TIMEOUT"); exit(1) }; app.run()
