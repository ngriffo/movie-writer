import AppKit

private final class CompositionControls: NSStackView {
    override func didAddSubview(_ subview: NSView) {
        super.didAddSubview(subview)
        guard let control = subview as? NSControl else { return }
        control.heightAnchor.constraint(greaterThanOrEqualToConstant: 30).isActive = true
    }
}

final class CompositionBar: NSView {
    let row: NSStackView = CompositionControls()
    override init(frame:NSRect) {
        super.init(frame:frame)
        let glass:NSView
        if let kind=NSClassFromString("NSGlassEffectView") as? NSView.Type {
            glass=kind.init(frame:.zero)
            if glass.responds(to:NSSelectorFromString("setCornerRadius:")){glass.setValue(18,forKey:"cornerRadius")}
        }else{
            let fx=NSVisualEffectView()
            fx.material = .headerView;fx.blendingMode = .withinWindow;fx.state = .active;glass=fx
        }
        addSubview(glass);glass.translatesAutoresizingMaskIntoConstraints=false
        glass.wantsLayer=true;glass.layer?.cornerRadius=18;glass.layer?.cornerCurve = .continuous;glass.layer?.masksToBounds=true
        addSubview(row);row.orientation = .horizontal;row.alignment = .centerY;row.spacing=2;row.translatesAutoresizingMaskIntoConstraints=false
        NSLayoutConstraint.activate([glass.leadingAnchor.constraint(equalTo:leadingAnchor),glass.trailingAnchor.constraint(equalTo:trailingAnchor),glass.topAnchor.constraint(equalTo:topAnchor),glass.bottomAnchor.constraint(equalTo:bottomAnchor),row.leadingAnchor.constraint(equalTo:leadingAnchor,constant:10),row.trailingAnchor.constraint(equalTo:trailingAnchor,constant:-10),row.centerYAnchor.constraint(equalTo:centerYAnchor),heightAnchor.constraint(equalToConstant:36)])
    }
    func separator(){let rule=NSBox();rule.boxType = .separator;row.addArrangedSubview(rule);rule.widthAnchor.constraint(equalToConstant:1).isActive=true;rule.heightAnchor.constraint(equalToConstant:13).isActive=true}
    required init?(coder:NSCoder){fatalError()}
}

final class SceneCard:NSButton {
    var sequence=0,slug="",excerpt=""
    override func draw(_ dirtyRect:NSRect) {
        let shape=NSBezierPath(roundedRect:bounds.insetBy(dx:1,dy:1),xRadius:6,yRadius:6)
        NSColor(srgbRed:0.998,green:0.995,blue:0.982,alpha:isHighlighted ? 0.70:1).setFill();shape.fill()
        NSColor(srgbRed:0.80,green:0.80,blue:0.78,alpha:1).setStroke();shape.lineWidth=0.65;shape.stroke()
        let ink=NSColor(srgbRed:0.22,green:0.24,blue:0.29,alpha:1)
        let clip=NSMutableParagraphStyle();clip.lineBreakMode = .byTruncatingTail
        func line(_ text:String,_ y:CGFloat,_ h:CGFloat,_ font:NSFont,_ color:NSColor){(text as NSString).draw(in:NSRect(x:19,y:y,width:bounds.width-38,height:h),withAttributes:[.font:font,.foregroundColor:color,.paragraphStyle:clip])}
        // Button views use flipped coordinates.
        let top=isFlipped
        line(String(format:"SCENE   %02d",sequence),top ? 16:bounds.height-30,15,.monospacedSystemFont(ofSize:10,weight:.semibold),ink)
        line(slug,top ? 39:bounds.height-70,30,NSFont(name:"Baskerville-Italic",size:20) ?? .systemFont(ofSize:18),.labelColor)
        line(excerpt,top ? 78:16,20,.systemFont(ofSize:12),.secondaryLabelColor)
    }
    required init?(coder:NSCoder){super.init(coder:coder)}
    override init(frame:NSRect){super.init(frame:frame);isBordered=false}
}
