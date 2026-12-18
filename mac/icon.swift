// Mac Dock icon with the outlined toolbar wordmark.
// swift icon.swift out.png [liquid|frosted] wordmarkPath
import Cocoa
import CoreText

let S: CGFloat = 1024
let args = CommandLine.arguments
let out = args.count > 1 ? args[1] : "icon.png"
let LIQUID = (args.count > 2 ? args[2] : "liquid") != "frosted"
let wordmarkPath = args.count > 3 ? args[3] : "ToolbarWordmark.svg"
let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func C(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: r/255, green: g/255, blue: b/255, alpha: a) }
func G(_ c: [CGColor], _ l: [CGFloat]) -> CGGradient { CGGradient(colorsSpace: rgb, colors: c as CFArray, locations: l)! }

func squircle(_ r: CGRect, _ radius: CGFloat) -> CGPath {
    let p = CGMutablePath(), rr = min(radius * 1.28, r.width / 2), t: CGFloat = 0.36
    let (x0, y0, x1, y1) = (r.minX, r.minY, r.maxX, r.maxY)
    p.move(to: CGPoint(x: x0 + rr, y: y0)); p.addLine(to: CGPoint(x: x1 - rr, y: y0))
    p.addCurve(to: CGPoint(x: x1, y: y0 + rr), control1: CGPoint(x: x1 - rr * t, y: y0), control2: CGPoint(x: x1, y: y0 + rr * t))
    p.addLine(to: CGPoint(x: x1, y: y1 - rr))
    p.addCurve(to: CGPoint(x: x1 - rr, y: y1), control1: CGPoint(x: x1, y: y1 - rr * t), control2: CGPoint(x: x1 - rr * t, y: y1))
    p.addLine(to: CGPoint(x: x0 + rr, y: y1))
    p.addCurve(to: CGPoint(x: x0, y: y1 - rr), control1: CGPoint(x: x0 + rr * t, y: y1), control2: CGPoint(x: x0, y: y1 - rr * t))
    p.addLine(to: CGPoint(x: x0, y: y0 + rr))
    p.addCurve(to: CGPoint(x: x0 + rr, y: y0), control1: CGPoint(x: x0, y: y0 + rr * t), control2: CGPoint(x: x0 + rr * t, y: y0))
    p.closeSubpath(); return p
}

// CoreGraphics native coordinates (y up)
let ctx = CGContext(data: nil, width: Int(S), height: Int(S), bitsPerComponent: 8, bytesPerRow: 0, space: rgb,
                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
let tileRect = CGRect(x: 100, y: 100, width: 824, height: 824)
let tile = squircle(tileRect, 145)

// tile + shadow
ctx.saveGState()
ctx.setShadow(offset: CGSize(width: 0, height: -12), blur: 30, color: C(0, 0, 0, 0.30))
ctx.addPath(tile); ctx.setFillColor(C(255, 255, 255)); ctx.fillPath()
ctx.restoreGState()
ctx.saveGState(); ctx.addPath(tile); ctx.clip()
if LIQUID {
    ctx.drawLinearGradient(G([C(255, 255, 255), C(247, 247, 247), C(232, 232, 233)], [0, 0.55, 1]),
                           start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
    // light pooled inside the glass, top
    ctx.drawRadialGradient(G([C(255, 255, 255, 0.9), C(255, 255, 255, 0)], [0, 1]), startCenter: CGPoint(x: 512, y: 980), startRadius: 0,
                           endCenter: CGPoint(x: 512, y: 980), endRadius: 560, options: [])
    // thickness: the edge catches a little shade
    for i in 0..<12 { ctx.saveGState(); ctx.addPath(tile); ctx.setLineWidth(CGFloat(48 - i * 4)); ctx.replacePathWithStrokedPath(); ctx.clip()
        ctx.setFillColor(C(120, 120, 124, 0.010)); ctx.fill(tileRect); ctx.restoreGState() }
} else {
    ctx.drawLinearGradient(G([C(250, 249, 246), C(240, 239, 235)], [0, 1]), start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
}
ctx.restoreGState()

// Use the approved toolbar outlines at every icon resolution.
let wordmark = NSImage(contentsOfFile: wordmarkPath)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
let width: CGFloat = 744
let height = width * wordmark.size.height / wordmark.size.width
wordmark.draw(in: CGRect(x: (S-width)/2, y: (S-height)/2, width: width, height: height),
              from: .zero, operation: .sourceOver, fraction: 1)
NSGraphicsContext.restoreGraphicsState()

// rim
ctx.saveGState()
ctx.addPath(squircle(tileRect.insetBy(dx: 1, dy: 1), 144)); ctx.setLineWidth(2); ctx.replacePathWithStrokedPath(); ctx.clip()
ctx.drawLinearGradient(G([C(255, 255, 255, 1), C(205, 205, 207, 0.6)], [0, 1]), start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
ctx.restoreGState()

try! NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
print("wrote \(out)")
