import AppKit

private final class InspectorDocument:NSView { override var isFlipped:Bool { true } }

private final class InspectorMasthead: NSView {
    override var intrinsicContentSize: NSSize { NSSize(width: NSView.noIntrinsicMetric, height: 77) }
    override func draw(_ dirtyRect: NSRect) {
        let face=NSFont(name:"Baskerville-Italic",size:38) ?? .systemFont(ofSize:36)
        ("Movie Writer" as NSString).draw(at:NSPoint(x:18,y:24),withAttributes:[.font:face,.kern:-1.15,.foregroundColor:StudioChrome.ink])
        ("FORMAT" as NSString).draw(at:NSPoint(x:20,y:9),withAttributes:[.font:NSFont.monospacedSystemFont(ofSize:10,weight:.medium),.kern:1.0,.foregroundColor:NSColor.secondaryLabelColor])
        NSColor.separatorColor.setFill()
        NSRect(x:22,y:0,width:max(0,bounds.width-44),height:1).fill()
    }
}

private final class TypefaceSpecimen: NSButton {
    var specimenFont: NSFont = .userFixedPitchFont(ofSize: 42) ?? .systemFont(ofSize: 42)
    var family = ""
    override var intrinsicContentSize: NSSize { NSSize(width: NSView.noIntrinsicMetric, height: 89) }
    override func draw(_ dirtyRect: NSRect) {
        let ink = cell?.isHighlighted == true ? NSColor.controlAccentColor : .labelColor
        ("Aa" as NSString).draw(at: NSPoint(x: 0, y: 2), withAttributes: [.font: specimenFont, .foregroundColor: ink, .kern: -1.6])
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byTruncatingTail
        (family as NSString).draw(in: NSRect(x: 2, y: 48, width: max(1,bounds.width - 20), height: 20),
                                  withAttributes: [.font: NSFont.systemFont(ofSize: 13), .foregroundColor: ink, .paragraphStyle: paragraph])
        let arrow = NSImage(systemSymbolName: "chevron.up.chevron.down", accessibilityDescription: nil)
        arrow?.draw(in: NSRect(x: bounds.maxX-15, y: 35, width: 11, height: 14), from: .zero, operation: .sourceOver, fraction: 0.7, respectFlipped: true, hints: nil)
    }
    override func resetCursorRects() { super.resetCursorRects();addCursorRect(bounds, cursor: .pointingHand) }
}

final class PagesInspector: NSView {
    var onElement: ((String) -> Void)?
    var onTypeface: (() -> Void)?
    var onInsertPicture: (() -> Void)?
    var onPictureScale: ((Double) -> Void)?
    var onPictureAlign: ((String) -> Void)?
    var onDocument: (() -> Void)?

    private let kinds = ["scene", "action", "character", "dialogue", "parenthetical", "transition", "image"]
    private let elements = NSPopUpButton()
    private let faceButton = TypefaceSpecimen()
    private let leftMargin = NSTextField(labelWithString: "")
    private let rightMargin = NSTextField(labelWithString: "")
    private let rows = NSStackView()
    private let scale = NSPopUpButton()
    private let alignment = NSPopUpButton()
    private var typeRows = [NSView]()
    private var imageRows = [NSView]()
    private var paragraphRows = [NSView]()

    var preferredPanelHeight:CGFloat {ceil(rows.fittingSize.height)+146}

    override init(frame: NSRect) {
        super.init(frame: frame)
        let surface=StudioGlassSurface(frame:bounds)
        surface.autoresizingMask=[.width,.height]
        addSubview(surface)
        let host=surface.host
        let scroll=NSScrollView()
        scroll.hasVerticalScroller=true
        scroll.autohidesScrollers=true
        scroll.scrollerStyle = .overlay
        scroll.drawsBackground=false
        scroll.contentView.drawsBackground=false
        scroll.translatesAutoresizingMaskIntoConstraints=false
        host.addSubview(scroll)
        let document=InspectorDocument()
        document.translatesAutoresizingMaskIntoConstraints=false
        scroll.documentView=document
        let masthead = InspectorMasthead()
        masthead.setAccessibilityElement(true)
        masthead.setAccessibilityRole(.staticText)
        masthead.setAccessibilityLabel("Movie Writer")
        masthead.translatesAutoresizingMaskIntoConstraints = false
        host.addSubview(masthead)
        rows.orientation = .vertical
        rows.alignment = .leading
        rows.spacing = 7
        rows.translatesAutoresizingMaskIntoConstraints = false
        document.addSubview(rows)
        NSLayoutConstraint.activate([
            masthead.leadingAnchor.constraint(equalTo:host.leadingAnchor),masthead.trailingAnchor.constraint(equalTo:host.trailingAnchor),
            masthead.topAnchor.constraint(equalTo:host.topAnchor),
            scroll.topAnchor.constraint(equalTo:masthead.bottomAnchor),scroll.bottomAnchor.constraint(equalTo:host.bottomAnchor,constant:-12),
            scroll.leadingAnchor.constraint(equalTo:host.leadingAnchor),scroll.trailingAnchor.constraint(equalTo:host.trailingAnchor),
            document.widthAnchor.constraint(equalTo:scroll.contentView.widthAnchor),
            document.topAnchor.constraint(equalTo:scroll.contentView.topAnchor),
            document.leadingAnchor.constraint(equalTo:scroll.contentView.leadingAnchor),
            rows.topAnchor.constraint(equalTo:document.topAnchor,constant:16),rows.bottomAnchor.constraint(equalTo:document.bottomAnchor,constant:-18),
            rows.leadingAnchor.constraint(equalTo:document.leadingAnchor,constant:20),rows.trailingAnchor.constraint(equalTo:document.trailingAnchor,constant:-20)
        ])
        heading("Element")
        elements.controlSize = .regular
        elements.setAccessibilityLabel("Screenplay element")
        elements.addItems(withTitles: ["Scene Heading", "Action", "Character", "Dialogue", "Parenthetical", "Transition", "Illustration"])
        elements.target = self
        elements.action = #selector(chooseElement)
        full(elements)
        rows.setCustomSpacing(15, after: elements)
        let typeTitle = heading("Typeface")
        faceButton.target = self
        faceButton.action = #selector(chooseTypeface)
        faceButton.isBordered = false
        faceButton.title = ""
        faceButton.toolTip = "Try typefaces on this paragraph"
        full(faceButton)
        faceButton.heightAnchor.constraint(equalToConstant:70).isActive=true
        typeRows = [typeTitle,faceButton]
        let sizeTitle = heading("Picture size")
        scale.addItems(withTitles: ["Choose Width…", "Small · 40%", "Medium · 65%", "Full Width"])
        scale.target = self
        scale.action = #selector(resizePicture)
        full(scale)
        let alignTitle = heading("Alignment")
        alignment.addItems(withTitles: ["Choose Alignment…", "Left", "Center", "Right"])
        alignment.target = self
        alignment.action = #selector(alignPicture)
        full(alignment)
        imageRows = [sizeTitle, scale, alignTitle, alignment]
        let paragraphLine = separator()
        let layoutTitle = heading("Margins")
        let measurements = NSStackView()
        measurements.distribution = .fillEqually
        measurements.orientation = .horizontal
        measurements.alignment = .top
        for (title, value) in [("Left", leftMargin), ("Right", rightMargin)] {
            let caption = NSTextField(labelWithString: title)
            caption.font = .systemFont(ofSize: 11)
            caption.textColor = .secondaryLabelColor
            value.font = .monospacedDigitSystemFont(ofSize: 20, weight: .regular)
            let column = NSStackView(views: [value, caption])
            column.orientation = .vertical
            column.alignment = .leading
            column.spacing = 2
            measurements.addArrangedSubview(column)
        }
        full(measurements)
        paragraphRows = [paragraphLine, layoutTitle, measurements]
        separator()
        control("Insert Picture…", symbol: "photo", action: #selector(insertPicture))
        control("Document Settings…", symbol: "doc.badge.gearshape", action: #selector(showDocument))
        refresh(kind: "scene", face: "Courier")
    }
    required init?(coder: NSCoder) { return nil }

    private func full(_ view: NSView) {
        rows.addArrangedSubview(view)
        view.widthAnchor.constraint(equalTo: rows.widthAnchor).isActive = true
    }
    @discardableResult private func heading(_ title: String) -> NSTextField {
        let label = NSTextField(labelWithString: title)
        label.attributedStringValue = NSAttributedString(string:title.uppercased(),attributes:[
            .font:NSFont.monospacedSystemFont(ofSize:10,weight:.medium),
            .kern:0.75,.foregroundColor:NSColor.secondaryLabelColor
        ])
        rows.addArrangedSubview(label)
        return label
    }
    @discardableResult private func separator() -> NSView {
        if let last = rows.arrangedSubviews.last { rows.setCustomSpacing(15, after: last) }
        let line = NSBox()
        line.boxType = .separator
        full(line)
        rows.setCustomSpacing(13, after: line)
        return line
    }
    private func control(_ title: String, symbol: String, action: Selector) {
        let button = NSButton(title: title, target: self, action: action)
        button.bezelStyle = .accessoryBarAction
        button.isBordered = false
        button.font = .systemFont(ofSize: 12,weight:.medium)
        button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)
        button.imagePosition = .imageLeading
        rows.addArrangedSubview(button)
        button.heightAnchor.constraint(greaterThanOrEqualToConstant:24).isActive=true
    }
    func refresh(kind: String, face: String) {
        let image = kind == "image"
        elements.lastItem?.isHidden = !image
        elements.selectItem(at: kinds.firstIndex(of: kind) ?? 1)
        elements.isEnabled = !image
        for view in typeRows + paragraphRows { view.isHidden = image }
        for view in imageRows { view.isHidden = !image }
        let font = NSFont(name: face, size: 44)
        faceButton.family = font?.displayName ?? (face.isEmpty ? "Choose Typeface…" : face)
        faceButton.specimenFont = font ?? .systemFont(ofSize: 44)
        faceButton.setAccessibilityLabel("Choose typeface, " + faceButton.family)
        faceButton.needsDisplay = true
        let margins: (String, String)
        switch kind {
        case "character": margins = ("3.40", "1.00")
        case "dialogue": margins = ("2.50", "2.50")
        case "parenthetical": margins = ("2.85", "2.68")
        default: margins = ("1.50", "1.00")
        }
        leftMargin.stringValue = margins.0 + "″"
        rightMargin.stringValue = margins.1 + "″"
    }
    @objc private func chooseElement() { onElement?(kinds[elements.indexOfSelectedItem]) }
    @objc private func chooseTypeface() { onTypeface?() }
    @objc private func insertPicture() { onInsertPicture?() }
    @objc private func showDocument() { onDocument?() }
    @objc private func resizePicture() {
        let i = scale.indexOfSelectedItem
        if i > 0 { onPictureScale?([0.4, 0.65, 1.0][i - 1]) }
        scale.selectItem(at: 0)
    }
    @objc private func alignPicture() {
        let i = alignment.indexOfSelectedItem
        if i > 0 { onPictureAlign?(["left", "center", "right"][i - 1]) }
        alignment.selectItem(at: 0)
    }
}
