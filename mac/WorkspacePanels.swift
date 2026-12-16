import AppKit
import WebKit

/// Each utility window presents the current editor; no screenplay data is stored by the panel.
final class WorkspacePanels:NSObject, NSWindowDelegate, NSTableViewDataSource, NSTableViewDelegate, NSSearchFieldDelegate {
    private weak var owner:AppDelegate?
    private var windows=[String:NSPanel]()
    private var menu=[String:NSMenuItem]()
    private var sceneRows=[[String:String]](), shownRows=[[String:String]]()
    private var document="", selected="", syncing=false
    private var shuttingDown=false
    private let panelIDs=["scenes","tools"]
    private var geometry=[String:[String:Any]]()
    private var frameNotificationPending=false

    private let table=NSTableView(), search=NSSearchField()
    private let goal=NSButton(), read=NSButton()
    private let scenesTitle=NSTextField(labelWithString:""),toolsTitle=NSTextField(labelWithString:"")
    init(_ owner:AppDelegate){
        self.owner=owner;super.init()
        geometry=UserDefaults.standard.dictionary(forKey:"WorkspacePanel.geometry") as? [String:[String:Any]] ?? [:]
        NotificationCenter.default.addObserver(self,selector:#selector(displaysChanged),name:NSApplication.didChangeScreenParametersNotification,object:nil)
    }
    private func rectData(_ rect:NSRect)->[String:Double]{
        ["x":rect.origin.x,"y":rect.origin.y,"width":rect.width,"height":rect.height]
    }
    private func rect(_ raw:Any?)->NSRect?{
        guard let d=raw as? [String:Double],let x=d["x"],let y=d["y"],let w=d["width"],let h=d["height"],
              [x,y,w,h].allSatisfy(\.isFinite),w>0,h>0 else{return nil}
        return NSRect(x:x,y:y,width:w,height:h)
    }
    private func screenID(_ s:NSScreen)->String {
        guard let n=s.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber,
              let uuid=CGDisplayCreateUUIDFromDisplayID(n.uint32Value)?.takeRetainedValue() else{return s.localizedName}
        return CFUUIDCreateString(nil,uuid) as String
    }
    private func remember(_ p:NSPanel,_ id:String){
        guard let s=p.screen else{return}
        geometry[id]=["frame":rectData(p.frame),"screen":screenID(s),"visible":rectData(s.visibleFrame)]
    }
    private func place(_ p:NSPanel,_ data:[String:Any]){
        guard let f=rect(data["frame"]),
              let screen=NSScreen.screens.first(where:{screenID($0)==data["screen"] as? String}) ?? owner?.window?.screen ?? NSScreen.main else{return}
        let v=screen.visibleFrame
        let old=rect(data["visible"]) ?? v
        let minimum=p.frameRect(forContentRect:NSRect(origin:.zero,size:p.contentMinSize)).size
        let w=min(v.width,max(minimum.width,f.width)), h=min(v.height,max(minimum.height,f.height))
        // Remember the distance from the display’s top left even when its desktop origin changes.
        let x=min(max(v.minX+f.minX-old.minX,v.minX),v.maxX-w)
        let y=min(max(v.maxY-(old.maxY-f.maxY)-h,v.minY),v.maxY-h)
        p.setFrame(NSRect(x:x,y:y,width:w,height:h),display:true)
    }
    private func publishFrames(){
        for (id,p) in windows{remember(p,id)}
        UserDefaults.standard.set(geometry,forKey:"WorkspacePanel.geometry")
        var snapshot=[String:[String:Any]]()
        for id in panelIDs{var item=geometry[id] ?? [:];item["open"]=windows[id] != nil;snapshot[id]=item}
        invoke("updateFrames(snapshot)",["snapshot":snapshot])
    }
    private func frameChanged(_ n:Notification){
        guard let p=n.object as? NSPanel,let id=p.identifier?.rawValue,windows[id]===p,!frameNotificationPending else{return}
        frameNotificationPending=true
        DispatchQueue.main.async {[weak self] in self?.frameNotificationPending=false;self?.publishFrames()}
    }
    func windowDidMove(_ n:Notification){frameChanged(n)}
    func windowDidResize(_ n:Notification){frameChanged(n)}
    @objc private func displaysChanged(){
        // AppKit may already be moving windows. Use the last mirrored locations.
        let saved=geometry
        for (id,p) in windows{if let data=saved[id]{place(p,data)}}
        publishFrames()
    }
    func apply(_ snapshot:[String:Any]){
        for id in panelIDs{
            guard let data=snapshot[id] as? [String:Any],let visible=data["open"] as? Bool else{continue}
            if visible{if windows[id]==nil{open(id)};if let p=windows[id]{place(p,data)}}
            else {
                windows[id]?.close()
                if let frame=rect(data["frame"]){
                    var saved:[String:Any]=["frame":rectData(frame)]
                    if let screen=data["screen"] as? String{saved["screen"]=screen}
                    if let visible=rect(data["visible"]){saved["visible"]=rectData(visible)}
                    geometry[id]=saved
                }
            }
        }
        publishFrames()
    }
    func install(in windowMenu:NSMenu) {
        windowMenu.addItem(.separator())
        for (id,name) in [("scenes","Scene Navigator Window"),("tools","Writing Tools Window")] {
            let entry=NSMenuItem(title:name,action:#selector(toggle(_:)),keyEquivalent:"")
            entry.target=self;entry.representedObject=id
            windowMenu.addItem(entry);menu[id]=entry
        }
    }
    @objc private func toggle(_ sender:NSMenuItem){
        guard let id=sender.representedObject as? String else{return}
        if windows[id]?.isVisible==true{windows[id]?.close()}else{open(id)}
    }
    func restore(){
        shuttingDown=false
        for id in panelIDs where UserDefaults.standard.bool(forKey:"WorkspacePanel.open."+id){open(id)}
        publishFrames()
    }
    func editorClosing(){
        shuttingDown=true
        for panel in Array(windows.values){panel.close()}
    }
    private func invoke(_ method:String,_ args:[String:Any]){
        owner?.web?.callAsyncJavaScript("return MW.workspacePanels."+method,arguments:args,in:nil,in:.page,completionHandler:nil)
    }
    func open(_ id:String){
        guard ["scenes","tools"].contains(id),let editor=owner?.window else{return}
        shuttingDown=false
        if let existing=windows[id]{existing.makeKeyAndOrderFront(nil);return}
        let scene=id=="scenes"
        let frame=NSRect(x:0,y:0,width:scene ? 290:245,height:scene ? 505:255)
        let p=NSPanel(contentRect:frame,styleMask:[.titled,.closable,.resizable,.utilityWindow],backing:.buffered,defer:false)
        p.title=scene ? "Scene Navigator":"Writing Tools"
        p.identifier=NSUserInterfaceItemIdentifier(id);p.delegate=self
        p.isReleasedWhenClosed=false;p.isFloatingPanel=true;p.hidesOnDeactivate=false
        p.collectionBehavior=[.fullScreenAuxiliary,.moveToActiveSpace]
        p.contentMinSize=NSSize(width:scene ? 215:195,height:scene ? 180:235)
        let header=scene ? scenesTitle:toolsTitle
        header.font = .systemFont(ofSize:12,weight:.semibold);header.textColor = .secondaryLabelColor
        header.lineBreakMode = .byTruncatingTail
        let root=NSView();p.contentView=root
        let spacer:NSView
        if scene {
            search.placeholderString="Find scene";search.delegate=self;search.stringValue=""
            if table.tableColumns.isEmpty{
                let col=NSTableColumn(identifier:NSUserInterfaceItemIdentifier("scene"));col.title="Scene"
                table.addTableColumn(col);table.headerView=nil;table.usesAlternatingRowBackgroundColors=false
                table.style = .plain;table.rowHeight=28;table.columnAutoresizingStyle = .firstColumnOnlyAutoresizingStyle
                table.delegate=self;table.dataSource=self;table.allowsEmptySelection=true
                table.setAccessibilityLabel("Screenplay scenes")
            }
            let scroll=NSScrollView();scroll.hasVerticalScroller=true;scroll.autohidesScrollers=true
            scroll.documentView=table;spacer=scroll
        }else{
            let controls=[("goal","Daily Progress","chart.bar"),("note","Margin Note","note.text.badge.plus"),("proof","Page Proof","doc.text.magnifyingglass"),("read","Table Read","speaker.wave.2")]
            let stack=NSStackView();stack.orientation = .vertical;stack.alignment = .leading;stack.spacing=6
            for (key,label,symbol) in controls{
                let button=key=="goal" ? goal:key=="read" ? read:NSButton()
                button.identifier=NSUserInterfaceItemIdentifier(key);button.target=self;button.action=#selector(tool(_:))
                button.title=label;button.bezelStyle = .rounded;button.image=NSImage(systemSymbolName:symbol,accessibilityDescription:nil)
                button.imagePosition = .imageLeading;button.alignment = .left;button.setAccessibilityLabel(label)
                stack.addArrangedSubview(button);button.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true
            }
            stack.addArrangedSubview(NSView());spacer=stack
        }
        let dock=NSButton(title:"Return to Editor",target:self,action:#selector(dock(_:)))
        dock.identifier=NSUserInterfaceItemIdentifier(id);dock.bezelStyle = .inline
        let parts=scene ? [header,search,spacer,dock]:[header,spacer,dock]
        let stack=NSStackView(views:parts);stack.orientation = .vertical;stack.alignment = .leading;stack.spacing=8
        stack.translatesAutoresizingMaskIntoConstraints=false;root.addSubview(stack)
        NSLayoutConstraint.activate([stack.topAnchor.constraint(equalTo:root.topAnchor,constant:12),stack.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:12),stack.trailingAnchor.constraint(equalTo:root.trailingAnchor,constant:-12),stack.bottomAnchor.constraint(equalTo:root.bottomAnchor,constant:-10),spacer.widthAnchor.constraint(equalTo:stack.widthAnchor),header.widthAnchor.constraint(lessThanOrEqualTo:stack.widthAnchor)])
        if scene {search.widthAnchor.constraint(equalTo:stack.widthAnchor).isActive=true}
        let autosave="MovieWriterDetached."+id
        p.setFrameTopLeftPoint(NSPoint(x:scene ? editor.frame.minX+18:editor.frame.maxX-frame.width-18,y:editor.frame.maxY-64))
        p.setFrameAutosaveName(autosave)
        if let g=geometry[id]{place(p,g)}
        windows[id]=p;menu[id]?.state = .on
        UserDefaults.standard.set(true,forKey:"WorkspacePanel.open."+id)
        p.makeKeyAndOrderFront(nil)
        invoke("setDetached(id,true)",["id":id]);publishFrames()
    }
    @objc private func dock(_ sender:NSButton){if let id=sender.identifier?.rawValue{windows[id]?.close()}}
    func windowWillClose(_ notification:Notification){
        guard let p=notification.object as? NSPanel,let id=p.identifier?.rawValue else{return}
        p.saveFrame(usingName:"MovieWriterDetached."+id)
        remember(p,id);windows.removeValue(forKey:id);menu[id]?.state = .off
        if !shuttingDown{
            UserDefaults.standard.set(false,forKey:"WorkspacePanel.open."+id)
            invoke("setDetached(id,false)",["id":id]);publishFrames()
        }
    }
    func receive(_ message:[String:Any]){
        let doc=message["doc"] as? String ?? ""
        if document != doc { search.stringValue="" }
        document=doc
        let title=message["name"] as? String ?? "Untitled"
        scenesTitle.stringValue=title;toolsTitle.stringValue=title
        if let rows=message["rows"] as? [[String:String]]{
            sceneRows=rows;selected=message["current"] as? String ?? "";filter()
        }
        if windows["tools"] != nil {
            let progress=message["progress"] as? String ?? ""
            goal.title=progress.isEmpty ? "Daily Progress":"Progress · "+progress
            read.title=message["reading"] as? Bool == true ? "Stop Table Read":"Table Read"
        }
    }
    private func filter(){
        let query=search.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        shownRows=sceneRows.filter{query.isEmpty || [$0["name"],$0["full"],$0["number"]].compactMap{$0}.joined(separator:" ").localizedCaseInsensitiveContains(query)}
        syncing=true;defer {syncing=false}
        table.reloadData()
        if let i=shownRows.firstIndex(where:{$0["key"]==selected}){
            table.selectRowIndexes(IndexSet(integer:i),byExtendingSelection:false)
        }else{table.deselectAll(nil)}
    }
    func controlTextDidChange(_ obj:Notification){filter()}
    func numberOfRows(in tableView:NSTableView)->Int{shownRows.count}
    func tableView(_ tableView:NSTableView,viewFor column:NSTableColumn?,row:Int)->NSView?{
        guard shownRows.indices.contains(row) else{return nil}
        let data=shownRows[row];let name=data["name"] ?? ""
        let field=NSTextField(labelWithString:(data["number"] ?? "")+"   "+name)
        field.font = .systemFont(ofSize:12);field.lineBreakMode = .byTruncatingTail;field.toolTip=data["full"]
        return field
    }
    func tableViewSelectionDidChange(_ n:Notification){
        let row=table.selectedRow
        guard !syncing,shownRows.indices.contains(row),let key=shownRows[row]["key"] else{return}
        invoke("jump(doc,key)",["doc":document,"key":key])
    }
    @objc private func tool(_ sender:NSButton){
        guard let key=sender.identifier?.rawValue else{return}
        owner?.window?.makeKeyAndOrderFront(nil)
        invoke("tool(doc,key)",["doc":document,"key":key])
    }
}
