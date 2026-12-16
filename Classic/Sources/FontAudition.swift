import AppKit

private final class FaceTable:NSTableView {
    var commit:(()->Void)?
    var cancel:(()->Void)?
    override func keyDown(with event:NSEvent){
        switch event.keyCode {
        case 36,76: commit?()
        case 53: cancel?()
        default: super.keyDown(with:event)
        }
    }
}

final class FontAudition:NSViewController,NSTableViewDataSource,NSTableViewDelegate,NSSearchFieldDelegate {
    var role="title",currentFace="Baskerville"
    var allParagraphs=false
    var onScopeChanged:((Bool)->Void)?
    private var scope:NSSegmentedControl?
    func setStartingFace(_ face:String){
        currentFace=face;chosen=face
        if isViewLoaded{
            if !faces.contains(face),let font=NSFont(name:face,size:16){faces.insert(face,at:0);names[face]=font.displayName ?? face}
            search.stringValue="";filter()
        }
    }
    @objc private func changeScope(_ sender:NSSegmentedControl){
        allParagraphs=sender.selectedSegment==1;onScopeChanged?(allParagraphs)
    }
    var onPreview:((String)->Void)?,onApply:((String)->Void)?,onCancel:(()->Void)?
    private let search=NSSearchField(),table=FaceTable(),apply=NSButton()
    private var faces=[String](),visible=[String](),names=[String:String](),chosen="",silent=false
    override func loadView(){
        view=NSView(frame:NSRect(x:0,y:0,width:273,height:role=="title" ? 335:368));preferredContentSize=view.frame.size
        let heading=NSTextField(labelWithString:role.capitalized+" typeface");heading.font = .systemFont(ofSize:13,weight:.semibold)
        search.placeholderString="Search typefaces";search.delegate=self;search.sendsSearchStringImmediately=true
        let column=NSTableColumn(identifier:.init("face"));column.resizingMask = .autoresizingMask;table.addTableColumn(column);table.headerView=nil;table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        table.intercellSpacing = .zero;table.rowHeight=29;table.style = .inset;table.backgroundColor = .clear;table.delegate=self;table.dataSource=self;table.allowsEmptySelection=true
        table.target=self;table.doubleAction=#selector(commit);table.commit={ [weak self] in self?.commit() };table.cancel={ [weak self] in self?.onCancel?() };table.setAccessibilityLabel("Typeface")
        let scroller=NSScrollView();scroller.drawsBackground=false;scroller.hasVerticalScroller=true;scroller.documentView=table
        let cancel=NSButton(title:"Cancel",target:self,action:#selector(discard));cancel.keyEquivalent="\u{1b}"
        apply.title="Apply";apply.target=self;apply.action=#selector(commit);apply.bezelStyle = .rounded;apply.keyEquivalent="\r"
        let buttons=NSStackView(views:[cancel,apply]);buttons.spacing=6
        for v in [heading,search,scroller,buttons]{v.translatesAutoresizingMaskIntoConstraints=false;view.addSubview(v)}
        var searchAbove=heading.bottomAnchor
        if role != "title"{
            let picker=NSSegmentedControl(labels:["This paragraph",role=="dialogue" ? "Dialogue default":"Body default"],trackingMode:.selectOne,target:self,action:#selector(changeScope(_:)))
            picker.segmentStyle = .rounded;picker.controlSize = .small;picker.segmentDistribution = .fillEqually
            picker.selectedSegment=allParagraphs ? 1:0;picker.setAccessibilityLabel("Typeface scope");picker.translatesAutoresizingMaskIntoConstraints=false
            view.addSubview(picker);scope=picker
            NSLayoutConstraint.activate([picker.leadingAnchor.constraint(equalTo:heading.leadingAnchor),picker.trailingAnchor.constraint(equalTo:search.trailingAnchor),picker.topAnchor.constraint(equalTo:heading.bottomAnchor,constant:8)])
            searchAbove=picker.bottomAnchor
        }
        NSLayoutConstraint.activate([heading.topAnchor.constraint(equalTo:view.topAnchor,constant:15),heading.leadingAnchor.constraint(equalTo:view.leadingAnchor,constant:16),search.topAnchor.constraint(equalTo:searchAbove,constant:9),search.leadingAnchor.constraint(equalTo:heading.leadingAnchor),search.trailingAnchor.constraint(equalTo:view.trailingAnchor,constant:-15),scroller.topAnchor.constraint(equalTo:search.bottomAnchor,constant:8),scroller.leadingAnchor.constraint(equalTo:view.leadingAnchor,constant:5),scroller.trailingAnchor.constraint(equalTo:view.trailingAnchor,constant:-5),scroller.bottomAnchor.constraint(equalTo:buttons.topAnchor,constant:-8),buttons.trailingAnchor.constraint(equalTo:search.trailingAnchor),buttons.bottomAnchor.constraint(equalTo:view.bottomAnchor,constant:-12)])
        let preferred=[currentFace,"Baskerville-Italic","CourierNewPSMT","Courier","Menlo-Regular","Georgia","Palatino-Roman","Avenir-Book"]
        var seen=Set<String>()
        for face in preferred+NSFontManager.shared.availableFonts.sorted() where !face.hasPrefix(".") && seen.insert(face).inserted {
            guard let font=NSFont(name:face,size:16) else{continue}
            names[face]=font.displayName ?? face;faces.append(face)
        }
        chosen=currentFace;filter()
    }
    private func filter(){
        let query=search.stringValue.trimmingCharacters(in:.whitespaces)
        visible=query.isEmpty ? faces:faces.filter{(names[$0] ?? $0).localizedCaseInsensitiveContains(query) || $0.localizedCaseInsensitiveContains(query)}
        silent=true;table.reloadData();table.deselectAll(nil)
        if let i=visible.firstIndex(of:chosen){table.selectRowIndexes(IndexSet(integer:i),byExtendingSelection:false);table.scrollRowToVisible(i)}
        silent=false;apply.isEnabled=table.selectedRow>=0
    }
    func controlTextDidChange(_ obj:Notification){filter()}
    func control(_ control:NSControl,textView:NSTextView,doCommandBy selector:Selector)->Bool{
        if selector == #selector(NSResponder.moveDown(_:)),!visible.isEmpty{
            let row=min(table.selectedRow+1,visible.count-1);table.selectRowIndexes(IndexSet(integer:row),byExtendingSelection:false);table.scrollRowToVisible(row);view.window?.makeFirstResponder(table);return true
        }
        if selector == #selector(NSResponder.cancelOperation(_:)){onCancel?();return true}
        if selector == #selector(NSResponder.insertNewline(_:)),!visible.isEmpty {
            if table.selectedRow<0{table.selectRowIndexes(IndexSet(integer:0),byExtendingSelection:false)};commit();return true
        }
        return false
    }
    func numberOfRows(in tableView:NSTableView)->Int{visible.count}
    func tableView(_ tableView:NSTableView,viewFor col:NSTableColumn?,row:Int)->NSView?{
        let face=visible[row],cell=NSTableCellView(),label=NSTextField(labelWithString:names[face] ?? face)
        label.font=NSFont(name:face,size:16);label.lineBreakMode = .byTruncatingTail;cell.addSubview(label);cell.textField=label
        label.translatesAutoresizingMaskIntoConstraints=false;NSLayoutConstraint.activate([label.leadingAnchor.constraint(equalTo:cell.leadingAnchor,constant:6),label.trailingAnchor.constraint(equalTo:cell.trailingAnchor,constant:-4),label.centerYAnchor.constraint(equalTo:cell.centerYAnchor)])
        return cell
    }
    func tableViewSelectionDidChange(_ note:Notification){
        guard !silent,visible.indices.contains(table.selectedRow) else{return}
        chosen=visible[table.selectedRow];apply.isEnabled=true;onPreview?(chosen)
    }
    @objc private func commit(){if visible.indices.contains(table.selectedRow){onApply?(visible[table.selectedRow])}}
    @objc private func discard(){onCancel?()}
}
