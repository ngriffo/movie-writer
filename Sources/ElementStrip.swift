import AppKit

private final class ElementKey:NSButton {
    var isCurrent=false {didSet{needsDisplay=true}}
    override func draw(_ dirtyRect:NSRect){
        let names=["SCENE","ACTION","CHARACTER","DIALOGUE","PAREN.","TRANS."]
        let name=names[tag] as NSString
        let shortcut=("⌘"+String(tag+1)) as NSString
        let ink=isCurrent ? NSColor.labelColor : NSColor.secondaryLabelColor
        let text:[NSAttributedString.Key:Any]=[.font:NSFont.monospacedSystemFont(ofSize:9.5,weight:.medium),.kern:0.3,.foregroundColor:ink]
        let key:[NSAttributedString.Key:Any]=[.font:NSFont.monospacedSystemFont(ofSize:8,weight:.regular),.foregroundColor:NSColor.secondaryLabelColor]
        let w=name.size(withAttributes:text).width
        let x=round((bounds.width-w-shortcut.size(withAttributes:key).width-4)/2)
        name.draw(at:NSPoint(x:x,y:round(bounds.midY-name.size(withAttributes:text).height/2)),withAttributes:text)
        shortcut.draw(at:NSPoint(x:x+w+4,y:round(bounds.midY-shortcut.size(withAttributes:key).height/2)),withAttributes:key)
    }
}

final class ElementStrip: NSView {
    var onSelect: ((String) -> Void)?
    private let elements = [
        ("scene", "Scene"), ("action", "Action"), ("character", "Character"),
        ("dialogue", "Dialogue"), ("parenthetical", "Parenthetical"), ("transition", "Transition")
    ]
    private let row = NSStackView()
    private let popup = NSPopUpButton()
    private let underline = NSView()
    private var buttons: [NSButton] = []
    private var selection = -1

    override init(frame: NSRect) {
        super.init(frame: frame)
        row.orientation = .horizontal
        row.spacing = 0
        row.distribution = .fillEqually
        addSubview(row)
        addSubview(popup)
        underline.wantsLayer = true
        underline.layer?.cornerRadius = 1.5
        underline.layer?.backgroundColor = NSColor.systemOrange.cgColor
        addSubview(underline)
        popup.controlSize = .small
        popup.target = self
        popup.action = #selector(pickFromMenu)
        popup.setAccessibilityLabel("Screenplay element")
        for (index, element) in elements.enumerated() {
            let button = ElementKey(title: element.1, target: self, action: #selector(pick(_:)))
            button.tag = index
            button.bezelStyle = .inline
            button.isBordered = false
            button.font = .systemFont(ofSize: 12, weight: .medium)
            button.toolTip = "\(element.1) (⌘\(index + 1))"
            button.setAccessibilityHelp(button.toolTip)
            row.addArrangedSubview(button)
            buttons.append(button)
            popup.addItem(withTitle: element.1)
        }
        popup.addItem(withTitle: "Illustration")
        popup.lastItem?.isHidden = true
        select("scene")
    }

    required init?(coder: NSCoder) { nil }

    func select(_ kind: String) {
        selection = elements.firstIndex { $0.0 == kind } ?? -1
        for (index, button) in buttons.enumerated() {
            (button as? ElementKey)?.isCurrent = index == selection
            button.contentTintColor = index == selection ? .labelColor : .secondaryLabelColor
            button.setAccessibilityValue(index == selection ? "Selected" : "")
            button.isEnabled = selection >= 0
        }
        popup.lastItem?.isHidden = selection >= 0
        popup.selectItem(at: selection >= 0 ? selection : elements.count)
        popup.isEnabled = selection >= 0
        needsLayout = true
    }

    override func layout() {
        super.layout()
        let compact = bounds.width < 470
        row.isHidden = compact
        popup.isHidden = !compact
        underline.isHidden = compact || selection < 0
        if compact {
            popup.frame = NSRect(x: 4, y: (bounds.height - 24)/2, width: max(1,bounds.width-8), height: 24)
        } else {
            row.frame = bounds.insetBy(dx: 4, dy: 4)
            row.layoutSubtreeIfNeeded()
            if selection >= 0 {
                let selected = convert(buttons[selection].bounds, from: buttons[selection])
                underline.frame = NSRect(x: selected.midX - 12, y: 2, width: 24, height: 2)
            }
        }
    }

    @objc private func pick(_ sender: NSButton) {
        onSelect?(elements[sender.tag].0)
    }

    @objc private func pickFromMenu() {
        let index = popup.indexOfSelectedItem
        if elements.indices.contains(index) { onSelect?(elements[index].0) }
    }
}
