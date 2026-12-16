import AppKit
import WebKit
import PDFKit

extension AppDelegate {
    @objc func useReferencePDF(_ sender:Any?) {
        let panel=NSOpenPanel()
        panel.allowedContentTypes=[.pdf]; panel.prompt="Match Pages"
        panel.message="Choose a US Letter PDF of this draft. Movie Writer will match its text before applying page breaks."
        panel.beginSheetModal(for:window){reply in
            guard reply == .OK,let url=panel.url else{return}
            DispatchQueue.global(qos:.userInitiated).async{
                guard let pages=Self.referenceLines(url) else{
                    DispatchQueue.main.async{self.toast("Choose an unlocked, searchable US Letter PDF.")};return
                }
                DispatchQueue.main.async{
                    self.web.callAsyncJavaScript("return MW.referencePages.adopt(pages)",arguments:["pages":pages],in:nil,in:.page){result in
                        if case .failure = result { self.toast("Could not match the PDF to the current draft.") }
                    }
                }
            }
        }
    }
    static func referenceLines(_ url:URL) -> [[[String:Any]]]? {
        guard let doc=PDFDocument(url:url),!doc.isLocked,doc.pageCount>0 else{return nil}
        var pages=[[[String:Any]]]()
        for i in 0..<doc.pageCount {
            guard let page=doc.page(at:i) else{return nil}
            let media=page.bounds(for:.mediaBox)
            guard abs(media.width-612)<2,abs(media.height-792)<2,page.rotation%360==0 else{return nil}
            let selected=page.selection(for:media)?.selectionsByLine() ?? []
            pages.append(selected.compactMap{line in
                guard let text=line.string?.trimmingCharacters(in:.whitespacesAndNewlines),!text.isEmpty else{return nil}
                let bounds=line.bounds(for:page)
                let font=line.attributedString?.attribute(.font,at:0,effectiveRange:nil) as? NSFont
                return ["text":text,"x":bounds.minX-media.minX,"y":media.maxY-bounds.maxY+(font?.ascender ?? 10),"size":font?.pointSize ?? 12]
            })
        }
        return pages
    }
}
