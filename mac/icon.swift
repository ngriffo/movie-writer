// MOVIE WRITER app icon: the wordmark as a monogram. A mono "M" and an italic serif "W" on white.
// swift icon.swift out.png [liquid|frosted] fontsDir
import Cocoa
import CoreText

let S: CGFloat = 1024
let args = CommandLine.arguments
let out = args.count > 1 ? args[1] : "icon.png"
let LIQUID = (args.count > 2 ? args[2] : "liquid") != "frosted"
let fontsDir = args.count > 3 ? args[3] : "fonts"
let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func C(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat, _ a: CGFloat = 1) -> CGColor { CGColor(srgbRed: r/255, green: g/255, blue: b/255, alpha: a) }
func G(_ c: [CGColor], _ l: [CGFloat]) -> CGGradient { CGGradient(colorsSpace: rgb, colors: c as CFArray, locations: l)! }

func font(_ file: String, _ size: CGFloat, _ axes: [String: CGFloat] = [:]) -> CTFont {
    let url = URL(fileURLWithPath: fontsDir + "/" + file) as CFURL
    let d = (CTFontManagerCreateFontDescriptorsFromURL(url) as! [CTFontDescriptor])[0]
    var f = CTFontCreateWithFontDescriptor(d, size, nil)
    if !axes.isEmpty, let list = CTFontCopyVariationAxes(f) as? [[String: Any]] {
        var v: [NSNumber: CGFloat] = [:]
        for a in list { if let n = a[kCTFontVariationAxisNameKey as String] as? String, let id = a[kCTFontVariationAxisIdentifierKey as String] as? NSNumber {
            if n.lowercased().contains("width"), let x = axes["wdth"] { v[id] = x }
            if n.lowercased().contains("weight"), let x = axes["wght"] { v[id] = x } } }
        let vd = CTFontDescriptorCreateCopyWithAttributes(d, [kCTFontVariationAttribute: v] as CFDictionary)
        f = CTFontCreateWithFontDescriptor(vd, size, nil)
    }
    return f
}
func glyphPath(_ f: CTFont, _ ch: Character) -> CGPath {
    var u = Array(String(ch).utf16), g = [CGGlyph](repeating: 0, count: u.count)
    CTFontGetGlyphsForCharacters(f, &u, &g, u.count)
    return CTFontCreatePathForGlyph(f, g[0], nil)!
}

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

// ---------- monogram: exactly the wordmark's pairing ----------
let serif = font("InstrumentSerif-Italic.ttf", 440)
let W = glyphPath(serif, "W"), M = glyphPath(serif, "M")
let wb = W.boundingBoxOfPath, mb = M.boundingBoxOfPath
let gap: CGFloat = 26
let total = mb.width + gap + wb.width
let baseline: CGFloat = 512 - max(wb.height, mb.height) / 2 - min(wb.minY, mb.minY)
let mx = 512 - total / 2 - mb.minX + 4
let wx = 512 - total / 2 + mb.width + gap - wb.minX + 4
var tM = CGAffineTransform(translationX: mx, y: baseline)
var tW = CGAffineTransform(translationX: wx, y: baseline)
let Mp = M.copy(using: &tM)!, Wp = W.copy(using: &tW)!

func ink(_ p: CGPath, _ color: CGColor) {
    if LIQUID {
        // letters set into glass: a soft cast shadow, then the ink, then a hairline of light on the top edge
        ctx.saveGState(); ctx.setShadow(offset: CGSize(width: 0, height: -6), blur: 14, color: C(0, 0, 0, 0.18))
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath(); ctx.restoreGState()
        ctx.saveGState(); ctx.addPath(p); ctx.clip()
        var up = CGAffineTransform(translationX: 0, y: -3); let shifted = p.copy(using: &up)!
        ctx.addRect(CGRect(x: 0, y: 0, width: S, height: S)); ctx.addPath(shifted); ctx.setFillColor(C(255, 255, 255, 0.22)); ctx.fillPath(using: .evenOdd)
        ctx.restoreGState()
    } else {
        ctx.addPath(p); ctx.setFillColor(color); ctx.fillPath()
    }
}
ink(Mp, C(18, 18, 22))       // MOVIE: the quiet mono
ink(Wp, C(18, 18, 22))          // Writer: the italic

// rim
ctx.saveGState()
ctx.addPath(squircle(tileRect.insetBy(dx: 1, dy: 1), 144)); ctx.setLineWidth(2); ctx.replacePathWithStrokedPath(); ctx.clip()
ctx.drawLinearGradient(G([C(255, 255, 255, 1), C(205, 205, 207, 0.6)], [0, 1]), start: CGPoint(x: 512, y: 924), end: CGPoint(x: 512, y: 100), options: [])
ctx.restoreGState()

try! NSBitmapImageRep(cgImage: ctx.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: out))
print("wrote \(out)")
