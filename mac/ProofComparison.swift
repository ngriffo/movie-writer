import AppKit
import PDFKit
import WebKit

final class ProofComparison: NSObject {
    private var window:NSWindow?
    private let original=PDFView(), draft=PDFView()
    private let position=NSTextField(labelWithString:"")
    private var page=0, count=0, syncing=false
    private var watches=[NSObjectProtocol]()
    private var reference:PDFDocument?
    private var generated:URL?
    weak var editor:WKWebView?

    static func firstDifference(_ a:PDFDocument,_ b:PDFDocument)->Int? {
        for index in 0..<min(a.pageCount,b.pageCount) {
            func words(_ doc:PDFDocument)->[Substring] {
                (doc.page(at:index)?.string ?? "").precomposedStringWithCanonicalMapping.split(whereSeparator:{$0.isWhitespace})
            }
            if words(a) != words(b){return index}
        }
        return a.pageCount==b.pageCount ? nil : min(a.pageCount,b.pageCount)
    }

    func begin(web:WKWebView, parent:NSWindow){
        guard generated==nil else{return}
        let panel=NSOpenPanel()
        panel.allowedContentTypes=[.pdf];panel.prompt="Compare";panel.message="Choose the original screenplay PDF."
        panel.beginSheetModal(for:parent){answer in
            guard answer == .OK,let url=panel.url else{return}
            guard let pdf=PDFDocument(url:url),pdf.pageCount>0,!pdf.isLocked else{self.error("The original PDF could not be read.");return}
            self.compare(pdf,web:web,parent:parent)
        }
    }
    func compare(_ pdf:PDFDocument,web:WKWebView,parent:NSWindow){
            self.reference=pdf;self.editor=web
            let path=FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString+".pdf")
            self.generated=path
            web.callAsyncJavaScript("await document.fonts.ready; MW.pagination.buildPrint(); await Promise.all(Array.from(document.querySelectorAll('#paginationPrint img'), img=>img.decode())); return true",arguments:[:],in:nil,in:.page){result in
                guard case .success = result else {self.finish(false);return}
                let info=NSPrintInfo.shared.copy() as! NSPrintInfo
                info.paperSize=NSSize(width:612,height:792)
                info.topMargin=0;info.bottomMargin=0;info.leftMargin=0;info.rightMargin=0
                info.horizontalPagination = .fit;info.verticalPagination = .automatic
                info.isHorizontallyCentered=false;info.isVerticallyCentered=false
                info.jobDisposition = .save;info.dictionary()[NSPrintInfo.AttributeKey.jobSavingURL]=path
                let operation=web.printOperation(with:info)
                operation.showsPrintPanel=false;operation.showsProgressPanel=false
                operation.view?.frame=web.bounds
                operation.runModal(for:parent,delegate:self,didRun:#selector(self.printed(_:success:context:)),contextInfo:nil)
            }
    }
    @objc private func printed(_ op:NSPrintOperation,success:Bool,context:UnsafeMutableRawPointer?){DispatchQueue.main.async {self.finish(success)}}
    private func finish(_ success:Bool){
        editor?.evaluateJavaScript("MW.pagination.removePrint()")
        guard let path=generated else{return}
        defer {try? FileManager.default.removeItem(at:path);generated=nil;reference=nil}
        guard success,let reference,let data=try? Data(contentsOf:path),let current=PDFDocument(data:data),current.pageCount>0 else{error("The current screenplay proof could not be generated.");return}
        show(reference,current)
    }
    private func error(_ message:String){let a=NSAlert();a.messageText=message;a.runModal()}
    func show(_ a:PDFDocument,_ b:PDFDocument){
        watches.forEach(NotificationCenter.default.removeObserver);watches.removeAll()
        let win=NSWindow(contentRect:NSRect(x:0,y:0,width:1080,height:730),styleMask:[.titled,.closable,.resizable,.miniaturizable],backing:.buffered,defer:false)
        win.title="Compare with Original";win.isReleasedWhenClosed=false
        let before=NSButton(title:"Previous",target:self,action:#selector(prev))
        let after=NSButton(title:"Next",target:self,action:#selector(next))
        count=max(a.pageCount,b.pageCount)
        let delta=Self.firstDifference(a,b)
        let message=NSTextField(labelWithString:delta.map{"First text difference on page "+String($0+1)} ?? "Extracted page text matches")
        let toolbar=NSStackView(views:[message,NSView(),before,position,after])
        original.document=a;draft.document=b
        func column(_ name:String,_ view:PDFView)->NSView{
            view.autoScales=true;view.displayMode = .singlePage
            let stack=NSStackView(views:[NSTextField(labelWithString:name),view])
            stack.orientation = .vertical;stack.alignment = .leading
            view.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true
            return stack
        }
        let pair=NSStackView(views:[column("Original · "+String(a.pageCount)+" pages",original),column("Current proof · "+String(b.pageCount)+" pages",draft)])
        pair.distribution = .fillEqually
        let root=NSStackView(views:[toolbar,pair]);root.orientation = .vertical;root.edgeInsets=NSEdgeInsets(top:12,left:12,bottom:12,right:12)
        toolbar.widthAnchor.constraint(equalTo:pair.widthAnchor).isActive=true
        win.contentView=root
        pair.widthAnchor.constraint(equalTo:root.widthAnchor,constant:-24).isActive=true
        for view in [original,draft]{
            watches.append(NotificationCenter.default.addObserver(forName:.PDFViewPageChanged,object:view,queue:.main){[weak self,weak view]_ in
                guard let self,!self.syncing,let view,let doc=view.document,let p=view.currentPage else{return}
                let index=doc.index(for:p);if index != self.page && index != NSNotFound {self.go(index)}
            })
        }
        window?.close();window=win;win.center();win.makeKeyAndOrderFront(nil);go(delta ?? 0)
    }
    @objc private func prev(){go(page-1)}
    @objc private func next(){go(page+1)}
    private func go(_ index:Int){
        syncing=true;defer{syncing=false}
        page=max(0,min(index,count-1));position.stringValue="Page "+String(page+1)+" of "+String(count)
        for view in [original,draft]{
            if let p=view.document?.page(at:page){view.isHidden=false;view.go(to:p)}else{view.isHidden=true}
        }
    }
    deinit {watches.forEach(NotificationCenter.default.removeObserver)}
}
