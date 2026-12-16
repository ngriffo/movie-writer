import AppKit

enum StudioChrome {
    static let ink=NSColor.labelColor
    static let accent=NSColor(name:nil){ appearance in
        appearance.bestMatch(from:[.aqua,.darkAqua]) == .darkAqua
            ? NSColor(srgbRed:1,green:0.56,blue:0.37,alpha:1)
            : NSColor(srgbRed:0.64,green:0.24,blue:0.10,alpha:1)
    }
    static let workspace=NSColor(name:nil){ appearance in
        appearance.bestMatch(from:[.aqua,.darkAqua]) == .darkAqua
            ? NSColor(srgbRed:0.029,green:0.033,blue:0.040,alpha:1)
            : NSColor(srgbRed:0.795,green:0.799,blue:0.803,alpha:1)
    }
    static let pearl=NSColor.controlBackgroundColor
}

final class PaneDivider:NSView {
    var showsRule=true
    var onMove:((CGFloat)->Void)?
    var onRestore:(()->Void)?
    private var lastX:CGFloat=0
    override func resetCursorRects() {super.resetCursorRects();addCursorRect(bounds,cursor:.resizeLeftRight)}
    override func mouseDown(with event:NSEvent) {
        lastX=event.locationInWindow.x
        if event.clickCount==2 {onRestore?()}
    }
    override func mouseDragged(with event:NSEvent) {
        let x=event.locationInWindow.x
        onMove?(x-lastX)
        lastX=x
    }
    override func draw(_ dirtyRect:NSRect) {
        guard showsRule else{return}
        StudioChrome.ink.withAlphaComponent(0.14).setFill()
        NSRect(x:bounds.midX-0.5,y:0,width:0.5,height:bounds.height).fill()
        NSColor.white.withAlphaComponent(0.8).setFill()
        NSRect(x:bounds.midX,y:0,width:0.5,height:bounds.height).fill()
    }
}

/// Embed the controls in AppKit's clear glass so the compositor owns both
/// the material and its response to the user's accessibility preferences.
final class StudioGlassSurface:NSView {
    let host=NSView()
    private let material:NSView
    var radius:CGFloat=18 {didSet{updateRadius()}}
    override init(frame:NSRect){
        if let type=NSClassFromString("NSGlassEffectView") as? NSView.Type{
            material=type.init(frame:.zero)
            material.setValue(1,forKey:"style")
        }else{
            let fallback=NSVisualEffectView()
            fallback.material = .popover;fallback.blendingMode = .withinWindow
            material=fallback
        }
        super.init(frame:frame)
        material.frame=bounds;material.autoresizingMask=[.width,.height];addSubview(material)
        if material.responds(to:NSSelectorFromString("setContentView:")){
            material.setValue(host,forKey:"contentView")
        }else{
            material.addSubview(host);host.frame=material.bounds;host.autoresizingMask=[.width,.height]
        }
        updateRadius()
    }
    required init?(coder:NSCoder){nil}
    private func updateRadius(){
        if material.responds(to:NSSelectorFromString("setCornerRadius:")){material.setValue(radius,forKey:"cornerRadius")}
        else{material.wantsLayer=true;material.layer?.cornerRadius=radius;material.layer?.masksToBounds=true}
    }
}
