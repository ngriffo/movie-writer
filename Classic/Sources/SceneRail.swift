import AppKit

private let seaInk = NSColor.labelColor
private let seaAccent = NSColor.secondaryLabelColor
private final class FilmRow:NSTableRowView {
    private var selectionGlass:StudioGlassSurface?
    override var isSelected:Bool {
        didSet {
            if isSelected && selectionGlass == nil {
                let surface=StudioGlassSurface(frame:bounds.insetBy(dx:2,dy:2))
                surface.radius=10
                surface.autoresizingMask=[.width,.height]
                addSubview(surface,positioned:.below,relativeTo:nil)
                selectionGlass=surface
            } else if !isSelected { selectionGlass?.removeFromSuperview();selectionGlass=nil }
        }
    }
    override var interiorBackgroundStyle:NSView.BackgroundStyle { .normal }
    override func drawSelection(in dirtyRect:NSRect) {
        let shape=NSBezierPath(roundedRect:bounds.insetBy(dx:4,dy:3),xRadius:5,yRadius:5)
        NSColor.labelColor.withAlphaComponent(0.065).setFill()
        shape.fill()
        StudioChrome.accent.setFill()
        NSBezierPath(roundedRect:NSRect(x:4,y:bounds.midY-6,width:2,height:12),xRadius:1,yRadius:1).fill()

    }
}
final class SceneRail:NSView,NSTableViewDelegate,NSTableViewDataSource,NSSearchFieldDelegate {
    var onSelect:((Int)->Void)?
    var onAdd:(()->Void)?
    private let sceneCount=NSTextField(labelWithString:"0 scenes")
    private let pageCount=NSTextField(labelWithString:"—")
    private let runtime=NSTextField(labelWithString:"—")
    private let wordCount=NSTextField(labelWithString:"0")
    private let table=NSTableView()
    private var ids:[Int]=[], headings:[String]=[]
    private let tabs=NSSegmentedControl(labels:["Scenes","Cast"],trackingMode:.selectOne,target:nil,action:nil)
    private var isCast:Bool {tabs.selectedSegment==1}
    private var cast:[String]=[], firstCue:[Int]=[], counts:[Int]=[]
    private var cueOwner:[Int:Int]=[:]
    var preferredRailHeight:CGFloat { 151+CGFloat(max(1,isCast ? cast.count : ids.count))*42 }
    private let search=NSSearchField()
    private var visible:[Int]=[]
    private var activeBlock=0
    private var refreshing=false
    private func label(_ s:String,_ size:CGFloat,_ weight:NSFont.Weight)->NSTextField {
        let l=NSTextField(labelWithString:s);l.font = .systemFont(ofSize:size,weight:weight);l.lineBreakMode = .byTruncatingTail;l.maximumNumberOfLines=1;return l
    }
    override init(frame:NSRect){
        super.init(frame:frame)
        tabs.selectedSegment=0;tabs.target=self;tabs.action=#selector(changeTab);tabs.controlSize = .small
        tabs.setAccessibilityLabel("Navigator section")
        let controls=self
        let headerGlass=StudioGlassSurface(frame:.zero)
        let footerGlass=StudioGlassSurface(frame:.zero)
        for surface in [headerGlass,footerGlass] {
            surface.translatesAutoresizingMaskIntoConstraints=false
            surface.radius=15
            addSubview(surface)
        }
        let stats=NSStackView()
        stats.orientation = .vertical;stats.alignment = .leading;stats.spacing=5
        let timing=NSStackView(views:[pageCount,runtime])
        timing.spacing=14
        let totals=NSStackView(views:[sceneCount,wordCount])
        totals.spacing=14
        for value in [pageCount,runtime]{value.font = .systemFont(ofSize:13,weight:.medium)}
        for value in [sceneCount,wordCount]{value.font = .systemFont(ofSize:11);value.textColor = .secondaryLabelColor}
        stats.addArrangedSubview(timing)
        stats.addArrangedSubview(totals)
        runtime.toolTip="Estimated at one minute per screenplay page. The title page is excluded; illustrations use page space."
        pageCount.toolTip="Screenplay pages in the printed layout, excluding the title page."
        
        search.placeholderString="Find a scene"
        search.setAccessibilityLabel("Filter scene list")
        search.controlSize = .regular
        search.delegate=self
        let plus=NSButton(image:NSImage(systemSymbolName:"plus",accessibilityDescription:"Add scene")!,target:self,action:#selector(addScene));plus.bezelStyle = .circular;plus.controlSize = .small;plus.contentTintColor = seaAccent;plus.toolTip="Add scene"
        let scroll=NSScrollView();scroll.hasVerticalScroller=true;scroll.autohidesScrollers=true;scroll.drawsBackground=false
        let col=NSTableColumn(identifier:.init("scene"));table.addTableColumn(col);table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle;table.headerView=nil;table.rowHeight=42;table.intercellSpacing = .zero;table.backgroundColor = .clear;table.focusRingType = .default;table.style = .plain;table.delegate=self;table.dataSource=self;table.setAccessibilityLabel("Scene outline");scroll.contentView.drawsBackground=false;table.target=self;table.action=#selector(clickedRow);scroll.documentView=table
        for v in [tabs,plus,search]{v.translatesAutoresizingMaskIntoConstraints=false;headerGlass.host.addSubview(v)}
        stats.translatesAutoresizingMaskIntoConstraints=false;footerGlass.host.addSubview(stats)
        scroll.translatesAutoresizingMaskIntoConstraints=false;controls.addSubview(scroll)
        NSLayoutConstraint.activate([
            headerGlass.leadingAnchor.constraint(equalTo:leadingAnchor),headerGlass.trailingAnchor.constraint(equalTo:trailingAnchor),
            headerGlass.topAnchor.constraint(equalTo:topAnchor),headerGlass.bottomAnchor.constraint(equalTo:search.bottomAnchor,constant:12),
            footerGlass.leadingAnchor.constraint(equalTo:leadingAnchor),footerGlass.trailingAnchor.constraint(equalTo:trailingAnchor),
            footerGlass.bottomAnchor.constraint(equalTo:bottomAnchor),footerGlass.topAnchor.constraint(equalTo:stats.topAnchor,constant:-12),
            tabs.topAnchor.constraint(equalTo:controls.topAnchor,constant:15),
            tabs.leadingAnchor.constraint(equalTo:controls.leadingAnchor,constant:14),
            tabs.trailingAnchor.constraint(equalTo:plus.leadingAnchor,constant:-8),
            plus.trailingAnchor.constraint(equalTo:controls.trailingAnchor,constant:-14),
            plus.centerYAnchor.constraint(equalTo:tabs.centerYAnchor),
            stats.trailingAnchor.constraint(equalTo:controls.trailingAnchor,constant:-16),
            stats.leadingAnchor.constraint(equalTo:controls.leadingAnchor,constant:16),
            stats.bottomAnchor.constraint(equalTo:controls.bottomAnchor,constant:-12),
            search.leadingAnchor.constraint(equalTo:tabs.leadingAnchor),
            search.trailingAnchor.constraint(equalTo:plus.trailingAnchor),
            search.topAnchor.constraint(equalTo:tabs.bottomAnchor,constant:8),
            scroll.topAnchor.constraint(equalTo:headerGlass.bottomAnchor,constant:8),
            scroll.bottomAnchor.constraint(equalTo:footerGlass.topAnchor,constant:-8),

            scroll.leadingAnchor.constraint(equalTo:controls.leadingAnchor,constant:6),
            scroll.trailingAnchor.constraint(equalTo:controls.trailingAnchor,constant:-9)])

    }
    required init?(coder:NSCoder){fatalError()}
    @objc private func addScene(){onAdd?()}
    @objc private func changeTab(){
        search.stringValue=""
        search.placeholderString=isCast ? "Find a character" : "Find a scene"
        search.setAccessibilityLabel(search.placeholderString)
        table.setAccessibilityLabel(isCast ? "Character cues" : "Scene outline")
        filterScenes();window?.contentView?.needsLayout=true
    }
    func showTiming(pages:Int,hasContent:Bool){
        pageCount.stringValue=pages.formatted()+(pages==1 ? " page":" pages")
        let minutes=hasContent ? pages:0
        runtime.stringValue=minutes<60 ? "≈ "+String(minutes)+"m" : String(format:"≈ %dh %02dm",minutes/60,minutes%60)
    }
    func update(_ script:Script,active:Int){
        refreshing=true;defer{refreshing=false}
        let scenes=script.blocks.enumerated().filter{$0.element.belongsInSceneOutline}
        sceneCount.stringValue=String(scenes.count)+(scenes.count==1 ? " scene":" scenes")
        wordCount.stringValue=script.blocks.lazy.filter{$0.type != "image"}.reduce(0){$0+$1.text.split(whereSeparator:{$0.isWhitespace}).count}.formatted()+" words"
        var names:[String]=[], starts:[Int]=[], totals:[Int]=[], indexByName:[String:Int]=[:], owners:[Int:Int]=[:]
        var speaker:Int?
        for (i,block) in script.blocks.enumerated(){
            if block.type=="character" {
                let name=String(block.text.prefix(while:{$0 != "("})).trimmingCharacters(in:.whitespacesAndNewlines)
                guard !name.isEmpty else{speaker=nil;continue}
                let key=name.uppercased()
                let index=indexByName[key] ?? names.count
                if index==names.count{indexByName[key]=index;names.append(name);starts.append(i);totals.append(0)}
                totals[index]+=1;speaker=index
            }else if !["dialogue","parenthetical"].contains(block.type){speaker=nil}
            owners[i]=speaker
        }
        let castChanged=cast != names || starts != firstCue || totals != counts
        cast=names;firstCue=starts;counts=totals;cueOwner=owners
        activeBlock=active
        let nextIds=scenes.map{$0.offset},nextTitles=scenes.map{$0.element.text}
        if castChanged || nextIds != ids || nextTitles != headings {ids=nextIds;headings=nextTitles;filterScenes();window?.contentView?.needsLayout=true}
        highlight(active)
    }
    func controlTextDidChange(_ obj:Notification){filterScenes()}
    private func filterScenes(){
        let previous=refreshing;refreshing=true;defer{refreshing=previous}
        let query=search.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        let entries=isCast ? cast : headings
        visible=entries.indices.filter{ordinal in query.isEmpty || entries[ordinal].localizedCaseInsensitiveContains(query) || (Int(query).map { $0 == ordinal+1 } ?? false)}
        table.reloadData();highlight(activeBlock)
    }
    func highlight(_ block:Int){
        activeBlock=block
        let current=isCast ? cueOwner[block] : ids.lastIndex(where:{$0<=block})
        let row=current.flatMap{visible.firstIndex(of:$0)} ?? -1
        guard row != table.selectedRow else{return}
        let previous=refreshing;refreshing=true;defer{refreshing=previous}
        if row<0{table.deselectAll(nil)}else{table.selectRowIndexes(IndexSet(integer:row),byExtendingSelection:false);table.scrollRowToVisible(row)}
    }
    func numberOfRows(in tableView:NSTableView)->Int{visible.count}
    @objc private func clickedRow(){
        let i=table.clickedRow
        guard visible.indices.contains(i) else{return}
        let destination=isCast ? firstCue[visible[i]] : ids[visible[i]]
        if destination != activeBlock{onSelect?(destination)}
    }
    func tableViewSelectionDidChange(_ note:Notification){let i=table.selectedRow;if !refreshing && visible.indices.contains(i){onSelect?(isCast ? firstCue[visible[i]] : ids[visible[i]])}}
    func tableView(_ tableView:NSTableView,rowViewForRow row:Int)->NSTableRowView?{FilmRow()}
    func tableView(_ tableView:NSTableView,viewFor tableColumn:NSTableColumn?,row:Int)->NSView?{
        let ordinal=visible[row]
        let cell=NSTableCellView(), raw=isCast ? cast[ordinal] : headings[ordinal], parts=raw.components(separatedBy:" - ")
        let place=(parts.first ?? "").replacingOccurrences(of:"^(INT\\./EXT\\.|INT\\.|EXT\\.)\\s*",with:"",options:[.regularExpression,.caseInsensitive])
        let number=label(String(format:"%02d",ordinal+1),11,.medium);number.font = .monospacedDigitSystemFont(ofSize:11,weight:.medium);number.textColor=seaAccent
        number.alignment = .center;number.wantsLayer=true;number.layer?.cornerRadius=5;number.layer?.masksToBounds=true;number.widthAnchor.constraint(equalToConstant:23).isActive=true
        let locations=place.components(separatedBy:",").map{$0.trimmingCharacters(in:.whitespaces)}.filter{!$0.isEmpty}
        let room=locations.last ?? "Untitled scene"
        let name=label(room.capitalized,13,.semibold)
        name.textColor = seaInk;cell.toolTip=raw
        let prefix=raw.uppercased().hasPrefix("INT.") ? "INT." : raw.uppercased().hasPrefix("EXT.") ? "EXT." : ""
        let detail=label(([prefix]+parts.dropFirst().map{$0.capitalized}+locations.dropLast().map{$0.capitalized}).filter{!$0.isEmpty}.joined(separator:" · "),10,.regular);detail.textColor = seaAccent
        if isCast {
            name.stringValue=raw
            detail.stringValue=String(counts[ordinal])+(counts[ordinal]==1 ? " cue" : " cues")
            cell.toolTip="Go to "+raw+"’s first cue"
        }
        detail.attributedStringValue=NSAttributedString(string:detail.stringValue,attributes:[.font:NSFont.systemFont(ofSize:10,weight:.regular),.foregroundColor:seaAccent])
        for v in [number,name,detail]{v.translatesAutoresizingMaskIntoConstraints=false;cell.addSubview(v)}
        NSLayoutConstraint.activate([number.leadingAnchor.constraint(equalTo:cell.leadingAnchor,constant:8),number.centerYAnchor.constraint(equalTo:cell.centerYAnchor),name.leadingAnchor.constraint(equalTo:cell.leadingAnchor,constant:41),name.trailingAnchor.constraint(equalTo:cell.trailingAnchor,constant:-8),name.bottomAnchor.constraint(equalTo:cell.centerYAnchor,constant:1),detail.leadingAnchor.constraint(equalTo:name.leadingAnchor),detail.topAnchor.constraint(equalTo:name.bottomAnchor,constant:2),detail.trailingAnchor.constraint(equalTo:name.trailingAnchor)])
        return cell
    }
}
