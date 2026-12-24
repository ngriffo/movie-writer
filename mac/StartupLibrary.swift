import Cocoa
import UniformTypeIdentifiers

/// The launch window reads the on-disk index without opening a screenplay.
final class StartupLibrary: NSWindowController, NSTableViewDataSource, NSTableViewDelegate {
    struct Entry {
        let id: String
        let title: String
        let updated: Date
    }
    let entries: [Entry]
    private let table = NSTableView()
    private let openButton = NSButton(title: "Open", target: nil, action: nil)
    private let choose: (String?) -> Void
    private let importFiles: ([URL]) -> Void

    init(library: [String: [String: Any]], last: String?, choose: @escaping (String?) -> Void, importFiles: @escaping ([URL]) -> Void) {
        entries = library.map { id, doc in
            Entry(id: id, title: doc["name"] as? String ?? "Untitled",
                  updated: Date(timeIntervalSince1970: (doc["updated"] as? Double ?? 0) / 1000))
        }.sorted {
            if ($0.id == last) != ($1.id == last) { return $0.id == last }
            if $0.updated != $1.updated { return $0.updated > $1.updated }
            return $0.id < $1.id
        }
        self.choose = choose
        self.importFiles = importFiles
        let panel = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 480, height: 324), styleMask: [.titled,.closable,.miniaturizable], backing: .buffered, defer: false)
        super.init(window: panel)
        panel.title = "Library"
        panel.isReleasedWhenClosed = false
        let list = NSScrollView()
        list.hasVerticalScroller = true
        table.addTableColumn(NSTableColumn(identifier: NSUserInterfaceItemIdentifier("Script")))
        table.headerView = nil
        table.style = .inset
        table.rowHeight = 36
        table.dataSource = self
        table.delegate = self
        table.allowsEmptySelection = false
        table.target = self
        table.doubleAction = #selector(openSelected)
        table.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        list.documentView = table
        let create = NSButton(title: "New Script", target: self, action: #selector(newScript))
        let load = NSButton(title: "Import…", target: self, action: #selector(pickFiles))
        openButton.target = self
        openButton.action = #selector(openSelected)
        openButton.keyEquivalent = "\r"
        let bar = NSStackView(views: [create, load, NSView(), openButton])
        bar.orientation = .horizontal
        bar.spacing = 8
        let body = panel.contentView!
        for view in [list,bar] { view.translatesAutoresizingMaskIntoConstraints = false; body.addSubview(view) }
        NSLayoutConstraint.activate([
            list.topAnchor.constraint(equalTo: body.topAnchor, constant: 8),
            list.leadingAnchor.constraint(equalTo: body.leadingAnchor, constant: 12),
            list.trailingAnchor.constraint(equalTo: body.trailingAnchor, constant: -12),
            list.bottomAnchor.constraint(equalTo: bar.topAnchor, constant: -12),
            bar.leadingAnchor.constraint(equalTo: body.leadingAnchor, constant: 16),
            bar.trailingAnchor.constraint(equalTo: body.trailingAnchor, constant: -16),
            bar.bottomAnchor.constraint(equalTo: body.bottomAnchor, constant: -14)
        ])
        table.reloadData()
        openButton.isEnabled = !entries.isEmpty
        if !entries.isEmpty { table.selectRowIndexes(IndexSet(integer: 0), byExtendingSelection: false) }
        panel.initialFirstResponder = table
        panel.center()
    }
    required init?(coder: NSCoder) { fatalError("Use init(library:last:choose:importFiles:)") }
    func numberOfRows(in tableView: NSTableView) -> Int { entries.count }
    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        let entry = entries[row]
        let name = NSTextField(labelWithString: entry.title)
        name.lineBreakMode = .byTruncatingTail
        let date = NSTextField(labelWithString: entry.updated.formatted(date: .abbreviated, time: .omitted))
        date.textColor = .secondaryLabelColor
        date.font = .preferredFont(forTextStyle: .caption1)
        date.setContentCompressionResistancePriority(.required, for: .horizontal)
        return NSStackView(views: [name,NSView(),date])
    }
    func tableViewSelectionDidChange(_ notification: Notification) { openButton.isEnabled = table.selectedRow >= 0 }
    @objc func openSelected() { if entries.indices.contains(table.selectedRow) { choose(entries[table.selectedRow].id) } }
    @objc func newScript() { choose(nil) }
    @objc func pickFiles() {
        guard let window else { return }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.allowedContentTypes = AppDelegate.importExts.union(AppDelegate.pictureExts).compactMap { UTType(filenameExtension: $0) }
        panel.beginSheetModal(for: window) { [weak self] response in
            if response == .OK { self?.importFiles(panel.urls) }
        }
    }
}
