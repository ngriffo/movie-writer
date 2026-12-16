import AppKit
import PDFKit

private struct RecentScreenplay {
    let url:URL?
    let title:String
    let author:String
    let modified:Date?
}

private final class ManuscriptRow:NSTableRowView {
    override var interiorBackgroundStyle:NSView.BackgroundStyle {.normal}
    override func drawSelection(in dirtyRect:NSRect){
        let dark=effectiveAppearance.bestMatch(from:[.aqua,.darkAqua]) == .darkAqua
        (dark ? NSColor(white:0.22,alpha:1):NSColor(srgbRed:0.895,green:0.917,blue:0.890,alpha:1)).setFill()
        NSBezierPath(roundedRect:bounds.insetBy(dx:2,dy:2),xRadius:8,yRadius:8).fill()
        (dark ? NSColor(srgbRed:0.64,green:0.75,blue:0.64,alpha:1):NSColor(srgbRed:0.24,green:0.37,blue:0.27,alpha:1)).setFill()
        NSBezierPath(roundedRect:NSRect(x:6,y:bounds.midY-10,width:2,height:20),xRadius:1,yRadius:1).fill()
    }
}

private final class LibraryWindowContent:NSView{
    weak var search:NSSearchField?
    override func performKeyEquivalent(with event:NSEvent)->Bool{
        if event.modifierFlags.intersection(.deviceIndependentFlagsMask)==[.command],event.charactersIgnoringModifiers?.lowercased()=="f",let search{
            window?.makeFirstResponder(search);search.selectText(nil);return true
        }
        return super.performKeyEquivalent(with:event)
    }
}
private final class RecentTable:NSTableView {
    override func keyDown(with event:NSEvent){
        if [36,76].contains(event.keyCode),selectedRow>=0,let action=doubleAction{
            NSApp.sendAction(action,to:target,from:self)
        }else{super.keyDown(with:event)}
    }
}

final class Opening:NSViewController,NSTableViewDataSource,NSTableViewDelegate,NSSearchFieldDelegate {
    var onNew:(()->Void)?,onOpen:(()->Void)?,onResume:(()->Void)?,onDraft:((URL)->Void)?
    private let table=RecentTable()
    private let pageImage=NSImageView()
    private let pageInfo=NSTextField(labelWithString:"")
    private let previewQueue=DispatchQueue(label:"MovieWriter.selectionPreview",qos:.userInitiated)
    private var currentScript:Script?
    private var thumbnailTicket=0
    private var previewWork:DispatchWorkItem?
    private let search=NSSearchField()
    private let resume=NSButton()
    private let summary=NSTextField(labelWithString:"")
    private let empty=NSTextField(labelWithString:"No matching scripts")
    private let queue=DispatchQueue(label:"MovieWriter.recentDocuments",qos:.userInitiated)
    private var generation=0
    private var documents:[RecentScreenplay]=[],rows:[RecentScreenplay]=[]
    private let dates:DateFormatter={
        let formatter=DateFormatter();formatter.dateStyle = .medium;formatter.timeStyle = .short;formatter.doesRelativeDateFormatting=true;return formatter
    }()
    override func loadView(){
        let root=LibraryWindowContent(frame:NSRect(x:0,y:0,width:830,height:480));root.search=search
        root.wantsLayer=true;view=root
        func add(_ part:NSView){part.translatesAutoresizingMaskIntoConstraints=false;root.addSubview(part)}
        let brand=NSTextField(labelWithString:"")
        let mark=NSMutableAttributedString(string:"MOVIE  ",attributes:[.font:NSFont.monospacedSystemFont(ofSize:10,weight:.medium),.kern:1.7,.foregroundColor:NSColor.secondaryLabelColor,.baselineOffset:3])
        mark.append(NSAttributedString(string:"Writer",attributes:[.font:NSFont(name:"InstrumentSerif-Italic",size:29) ?? NSFont.systemFont(ofSize:26),.foregroundColor:NSColor.labelColor]))
        brand.attributedStringValue=mark;add(brand)
        search.placeholderString="Search scripts";search.delegate=self;search.setAccessibilityLabel("Search recent scripts");add(search)
        let heading=NSTextField(labelWithString:"Recent Scripts");heading.font = .systemFont(ofSize:27,weight:.semibold);add(heading)
        summary.font = .systemFont(ofSize:12);summary.textColor = .secondaryLabelColor;add(summary)
        let scroller=NSScrollView()
        scroller.hasVerticalScroller=true;scroller.autohidesScrollers=true;scroller.borderType = .noBorder
        table.style = .plain;table.rowHeight=60;table.intercellSpacing=NSSize(width:0,height:1)
        scroller.drawsBackground=false;table.backgroundColor = .clear;table.headerView=nil
        table.allowsMultipleSelection=false;table.allowsEmptySelection=false;table.columnAutoresizingStyle = .firstColumnOnlyAutoresizingStyle
        for (id,name,width) in [("name","Screenplay",323),("modified","Last Modified",142)]{
            let col=NSTableColumn(identifier:.init(id));col.title=name;col.width=CGFloat(width);col.minWidth=id=="name" ? 160:95;table.addTableColumn(col)
        }
        table.delegate=self;table.dataSource=self;table.target=self;table.doubleAction=#selector(openSelection);table.setAccessibilityLabel("Recent scripts")
        scroller.documentView=table;add(scroller)
        let mount=NSView();mount.wantsLayer=true;mount.layer?.backgroundColor=NSColor.clear.cgColor
        mount.layer?.cornerRadius=8;mount.layer?.cornerCurve = .continuous;add(mount)
        pageImage.imageScaling = .scaleProportionallyUpOrDown
        let shadow=NSShadow();shadow.shadowBlurRadius=6;shadow.shadowOffset=NSSize(width:0,height:-2);shadow.shadowColor=NSColor.black.withAlphaComponent(0.18);pageImage.shadow=shadow
        add(pageImage)
        pageInfo.font = .systemFont(ofSize:12,weight:.regular)
        pageInfo.alignment = .center;pageInfo.textColor = .secondaryLabelColor;add(pageInfo)
        let split=NSView();split.wantsLayer=true;split.layer?.backgroundColor=NSColor.separatorColor.cgColor;add(split)
        NSLayoutConstraint.activate([split.leadingAnchor.constraint(equalTo:mount.leadingAnchor),split.widthAnchor.constraint(equalToConstant:1),split.topAnchor.constraint(equalTo:mount.topAnchor,constant:5),split.bottomAnchor.constraint(equalTo:mount.bottomAnchor,constant:-8)])
        empty.textColor = .secondaryLabelColor;add(empty)
        let rule=NSBox();rule.boxType = .separator;add(rule)
        let new=NSButton(title:"New Screenplay",target:self,action:#selector(newDocument))
        let open=NSButton(title:"Open Other…",target:self,action:#selector(openDocument))
        new.image=NSImage(systemSymbolName:"square.and.pencil",accessibilityDescription:nil)
        open.image=NSImage(systemSymbolName:"folder",accessibilityDescription:nil)
        for (button,key) in [(new,"n"),(open,"o")]{
            button.bezelStyle = .rounded;button.imagePosition = .imageLeading;button.keyEquivalent=key;button.keyEquivalentModifierMask = .command;add(button)
        }
        resume.title="Resume";resume.bezelStyle = .rounded;resume.bezelColor=NSColor(srgbRed:0.18,green:0.29,blue:0.22,alpha:1);resume.keyEquivalent="\r";resume.keyEquivalentModifierMask=[];resume.target=self;resume.action=#selector(openSelection);add(resume)
        NSLayoutConstraint.activate([
            brand.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:84),brand.topAnchor.constraint(equalTo:root.topAnchor,constant:7),
            search.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-24),search.centerYAnchor.constraint(equalTo:brand.centerYAnchor),search.widthAnchor.constraint(equalToConstant:194),
            heading.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:26),heading.topAnchor.constraint(equalTo:root.topAnchor,constant:65),
            summary.leadingAnchor.constraint(equalTo:heading.trailingAnchor,constant:12),summary.lastBaselineAnchor.constraint(equalTo:heading.lastBaselineAnchor),
            scroller.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:16),scroller.trailingAnchor.constraint(equalTo:mount.leadingAnchor,constant:-12),
            scroller.topAnchor.constraint(equalTo:heading.bottomAnchor,constant:16),scroller.bottomAnchor.constraint(equalTo:rule.topAnchor,constant:-8),
            mount.topAnchor.constraint(equalTo:scroller.topAnchor),mount.bottomAnchor.constraint(equalTo:scroller.bottomAnchor),mount.widthAnchor.constraint(equalToConstant:218),mount.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-22),
            pageImage.centerXAnchor.constraint(equalTo:mount.centerXAnchor),pageImage.centerYAnchor.constraint(equalTo:mount.centerYAnchor,constant:-12),pageImage.widthAnchor.constraint(equalToConstant:166),pageImage.heightAnchor.constraint(equalToConstant:215),
            pageInfo.centerXAnchor.constraint(equalTo:mount.centerXAnchor),pageInfo.bottomAnchor.constraint(equalTo:mount.bottomAnchor,constant:-13),
            empty.centerXAnchor.constraint(equalTo:scroller.centerXAnchor),empty.centerYAnchor.constraint(equalTo:scroller.centerYAnchor),
            rule.leadingAnchor.constraint(equalTo:root.leadingAnchor),rule.trailingAnchor.constraint(equalTo:root.trailingAnchor),rule.bottomAnchor.constraint(equalTo:root.bottomAnchor,constant:-61),
            new.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:24),new.centerYAnchor.constraint(equalTo:root.bottomAnchor,constant:-30),
            open.leadingAnchor.constraint(equalTo:new.trailingAnchor,constant:10),open.centerYAnchor.constraint(equalTo:new.centerYAnchor),
            resume.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-24),resume.centerYAnchor.constraint(equalTo:new.centerYAnchor),resume.widthAnchor.constraint(equalToConstant:100)
        ])
    }
    func show(_ script:Script,id:String,store:URL,dark:Bool){
        _=view;currentScript=script;view.appearance=NSAppearance(named:dark ? .darkAqua:.aqua)
        search.stringValue=""
        let activeURL=store.appendingPathComponent(id+".moviewriter")
        let modified=(try? activeURL.resourceValues(forKeys:[.contentModificationDateKey]))?.contentModificationDate
        let current=RecentScreenplay(url:nil,title:script.title,author:script.author,modified:modified)
        documents=[current];filter(selectFirst:true)
        generation+=1;let ticket=generation
        queue.async { [weak self] in
            let files=(try? FileManager.default.contentsOfDirectory(at:store,includingPropertiesForKeys:[.contentModificationDateKey],options:[.skipsHiddenFiles])) ?? []
            let dated=files.filter{$0.pathExtension=="moviewriter" && $0 != activeURL}.map{($0,(try? $0.resourceValues(forKeys:[.contentModificationDateKey]))?.contentModificationDate)}
            var seen=Set([FadePageMap.key(script) ?? id]),recent=[current]
            for (url,date) in dated.sorted(by:{($0.1 ?? .distantPast)>($1.1 ?? .distantPast)}){
                guard let draft=try? ScriptFiles.read(url),seen.insert(FadePageMap.key(draft) ?? url.path).inserted else{continue}
                recent.append(RecentScreenplay(url:url,title:draft.title,author:draft.author,modified:date))
            }
            DispatchQueue.main.async{[weak self] in
                guard let self,self.generation==ticket else{return}
                self.documents=recent;self.filter(selectFirst:false)
            }
        }
    }
    private func filter(selectFirst:Bool){
        let old=rows.indices.contains(table.selectedRow) ? rows[table.selectedRow].url:nil
        let query=search.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        rows=documents.filter{query.isEmpty || $0.title.localizedCaseInsensitiveContains(query) || $0.author.localizedCaseInsensitiveContains(query)}
        table.reloadData()
        if !rows.isEmpty{table.selectRowIndexes(IndexSet(integer:selectFirst ? 0:rows.firstIndex(where:{$0.url==old}) ?? 0),byExtendingSelection:false)}
        empty.isHidden = !rows.isEmpty;resume.isEnabled = !rows.isEmpty
        summary.stringValue=String(rows.count);summary.setAccessibilityLabel(String(rows.count)+" recent scripts")
        updateButton();previewSelection()
    }
    func control(_ control:NSControl,textView:NSTextView,doCommandBy selector:Selector)->Bool{
        guard control===search,!rows.isEmpty else{return false}
        if selector == #selector(NSResponder.moveDown(_:)){view.window?.makeFirstResponder(table);return true}
        if selector == #selector(NSResponder.insertNewline(_:)){openSelection();return true}
        return false
    }
    func controlTextDidChange(_ obj:Notification){filter(selectFirst:true)}
    func numberOfRows(in tableView:NSTableView)->Int{rows.count}
    func tableViewSelectionDidChange(_ notification:Notification){updateButton();previewSelection()}
    private func previewSelection(){
        previewWork?.cancel();thumbnailTicket+=1;let ticket=thumbnailTicket
        pageImage.image=nil;pageInfo.stringValue=""
        guard rows.indices.contains(table.selectedRow) else{pageImage.image=nil;pageInfo.stringValue="";return}
        let selected=rows[table.selectedRow],current=currentScript
        let work=DispatchWorkItem{[weak self] in
            guard let script=selected.url.map({try? ScriptFiles.read($0)}) ?? current,
                  let data=try? ScreenplayPrint.makePDF(script),let pdf=PDFDocument(data:data),let first=pdf.page(at:0) else{return}
            let image=first.thumbnail(of:NSSize(width:380,height:492),for:.mediaBox)
            let count=ScreenplayPrint.bodyPageCount(script)
            DispatchQueue.main.async{[weak self] in
                guard let self,self.thumbnailTicket==ticket else{return}
                self.pageImage.image=image;self.pageInfo.stringValue="Title page   ·   "+String(count)+(count==1 ? " script page":" script pages")
            }
        }
        previewWork=work;previewQueue.asyncAfter(deadline:.now()+0.12,execute:work)
    }
    func tableView(_ tableView:NSTableView,rowViewForRow row:Int)->NSTableRowView? {ManuscriptRow()}
    private func updateButton(){resume.title=rows.indices.contains(table.selectedRow) && rows[table.selectedRow].url==nil ? "Resume":"Open"}
    func tableView(_ tableView:NSTableView,viewFor column:NSTableColumn?,row:Int)->NSView?{
        let doc=rows[row],id=column?.identifier.rawValue
        let cell=NSTableCellView()
        if id=="name"{
            let name=NSTextField(labelWithString:doc.title)
            name.font=NSFont(name:"Baskerville",size:21) ?? .systemFont(ofSize:18,weight:.medium)
            let metadata=[doc.author,doc.url==nil ? "Current":""].filter{!$0.isEmpty}.joined(separator:"  ·  ")
            let subtitle=NSTextField(labelWithString:metadata)
            subtitle.font = .systemFont(ofSize:12);subtitle.textColor = .secondaryLabelColor
            let stack=NSStackView(views:metadata.isEmpty ? [name]:[name,subtitle])
            stack.orientation = .vertical;stack.spacing=2;stack.alignment = .leading
            stack.translatesAutoresizingMaskIntoConstraints=false;cell.addSubview(stack)
            name.lineBreakMode = .byTruncatingTail;subtitle.lineBreakMode = .byTruncatingTail
            cell.textField=name;cell.toolTip=[doc.title,doc.author].filter{!$0.isEmpty}.joined(separator:" — ")
            NSLayoutConstraint.activate([stack.leadingAnchor.constraint(equalTo:cell.leadingAnchor,constant:19),stack.centerYAnchor.constraint(equalTo:cell.centerYAnchor),stack.trailingAnchor.constraint(lessThanOrEqualTo:cell.trailingAnchor,constant:-4)])
        }else{
            let stamp=NSTextField(labelWithString:doc.modified.map{dates.string(from:$0)} ?? "—")
            stamp.font = .systemFont(ofSize:11);stamp.textColor = .secondaryLabelColor;stamp.lineBreakMode = .byTruncatingTail
            stamp.translatesAutoresizingMaskIntoConstraints=false;cell.addSubview(stamp);cell.textField=stamp
            cell.toolTip="Last modified "+stamp.stringValue
            NSLayoutConstraint.activate([stamp.trailingAnchor.constraint(equalTo:cell.trailingAnchor,constant:-12),stamp.leadingAnchor.constraint(greaterThanOrEqualTo:cell.leadingAnchor,constant:2),stamp.centerYAnchor.constraint(equalTo:cell.centerYAnchor)])
        }
        return cell
    }
    @objc private func openSelection(){guard rows.indices.contains(table.selectedRow) else{return};if let url=rows[table.selectedRow].url{onDraft?(url)}else{onResume?()}}
    @objc private func newDocument(){onNew?()}
    @objc private func openDocument(){onOpen?()}
}
