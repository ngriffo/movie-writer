import AppKit

final class StudioCommandPanel: NSObject, NSSearchFieldDelegate, NSTableViewDelegate, NSTableViewDataSource, NSPopoverDelegate {
    typealias Entry = (title:String,detail:String,run:()->Void)
    private var entries:[Entry]=[], matches:[Entry]=[]
    private let popover=NSPopover(), field=NSSearchField(), table=NSTableView()
    private let empty=NSTextField(labelWithString:"No matching commands or scenes")
    private weak var previous:NSResponder?
    private weak var owner:NSWindow?

    override init(){
        super.init()
        let controller=NSViewController()
        let root=NSView(frame:NSRect(x:0,y:0,width:450,height:320))
        controller.view=root
        field.frame=NSRect(x:16,y:275,width:418,height:28)
        field.placeholderString="Find a command or scene"
        field.setAccessibilityLabel("Find a command or scene")
        field.delegate=self;field.sendsSearchStringImmediately=true
        root.addSubview(field)
        let scroll=NSScrollView(frame:NSRect(x:8,y:8,width:434,height:256))
        scroll.hasVerticalScroller=true;scroll.autohidesScrollers=true
        scroll.drawsBackground=false
        table.headerView=nil;table.backgroundColor = .clear
        table.style = .fullWidth;table.rowHeight=38
        table.delegate=self;table.dataSource=self;table.allowsMultipleSelection=false
        let column=NSTableColumn(identifier:.init("result"));column.width=426
        table.addTableColumn(column);table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        table.target=self;table.action=#selector(clicked)
        scroll.documentView=table;root.addSubview(scroll)
        empty.frame=NSRect(x:18,y:223,width:408,height:26)
        empty.textColor = .secondaryLabelColor;root.addSubview(empty)
        popover.contentViewController=controller;popover.contentSize=root.bounds.size
        popover.behavior = .transient;popover.delegate=self
    }
    func present(in window:NSWindow,entries:[Entry]){
        if popover.isShown { close();return }
        guard let root=window.contentView else{return}
        self.entries=entries;owner=window;previous=window.firstResponder
        field.stringValue="";filter()
        let rect=NSRect(x:root.bounds.midX,y:root.safeAreaRect.maxY-12,width:1,height:1)
        popover.show(relativeTo:rect,of:root,preferredEdge:.minY)
        field.window?.makeFirstResponder(field)
    }
    func close(){popover.performClose(nil)}
    func popoverDidClose(_ notification:Notification){
        if let previous{owner?.makeFirstResponder(previous)}
        previous=nil
    }
    func controlTextDidChange(_ obj:Notification){filter()}
    private func filter(){
        let query=field.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
        matches=entries.filter{query.isEmpty || ($0.title+" "+$0.detail).localizedCaseInsensitiveContains(query)}
        table.reloadData();empty.isHidden = !matches.isEmpty
        if !matches.isEmpty {select(0)}
    }
    private func select(_ index:Int){
        guard matches.indices.contains(index) else{return}
        table.selectRowIndexes(IndexSet(integer:index),byExtendingSelection:false)
        table.scrollRowToVisible(index)
    }
    func numberOfRows(in tableView:NSTableView)->Int{matches.count}
    func tableView(_ tableView:NSTableView,viewFor tableColumn:NSTableColumn?,row:Int)->NSView?{
        let entry=matches[row],cell=NSTableCellView()
        let title=NSTextField(labelWithString:entry.title),detail=NSTextField(labelWithString:entry.detail)
        title.font = .systemFont(ofSize:13,weight:.medium)
        detail.font = .systemFont(ofSize:11);detail.textColor = .secondaryLabelColor
        for label in [title,detail]{label.lineBreakMode = .byTruncatingTail;label.translatesAutoresizingMaskIntoConstraints=false;cell.addSubview(label)}
        NSLayoutConstraint.activate([title.leadingAnchor.constraint(equalTo:cell.leadingAnchor,constant:10),title.trailingAnchor.constraint(equalTo:cell.trailingAnchor,constant:-8),title.topAnchor.constraint(equalTo:cell.topAnchor,constant:2),detail.leadingAnchor.constraint(equalTo:title.leadingAnchor),detail.trailingAnchor.constraint(equalTo:title.trailingAnchor),detail.topAnchor.constraint(equalTo:title.bottomAnchor,constant:1)])
        return cell
    }
    func control(_ control:NSControl,textView:NSTextView,doCommandBy command:Selector)->Bool{
        switch command{
        case #selector(NSResponder.moveDown(_:)):select(min(matches.count-1,table.selectedRow+1))
        case #selector(NSResponder.moveUp(_:)):select(max(0,table.selectedRow-1))
        case #selector(NSResponder.insertNewline(_:)):execute(table.selectedRow)
        case #selector(NSResponder.cancelOperation(_:)):close()
        default:return false
        }
        return true
    }
    @objc private func clicked(){execute(table.clickedRow)}
    private func execute(_ index:Int){
        guard matches.indices.contains(index) else{return}
        let action=matches[index].run
        popover.animates=false;close();popover.animates=true
        action()
    }
}
