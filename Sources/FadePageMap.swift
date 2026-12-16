import AppKit
import CoreText
import CryptoKit
import ImageIO

// The map stores measured baselines and UTF-16 ranges into the author's document.
// It is scoped to an exact revision, including its illustrations and typography.
struct FadePageMap:Decodable {
    struct Line:Decodable {
        let x:CGFloat,y:CGFloat
        let block:Int?,start:Int?,length:Int?,cap:Bool?,suffix:String?,cue:String?
        let width:CGFloat?,height:CGFloat?,size:CGFloat?
    }
    let cover:[Line],pages:[[Line]]
    static var directory:URL {
        FileManager.default.urls(for:.applicationSupportDirectory,in:.userDomainMask)[0]
            .appendingPathComponent("Movie Writer/Page Layouts",isDirectory:true)
    }
    static func key(_ script:Script)->String? {
        let encoder=JSONEncoder();encoder.outputFormatting=[.sortedKeys,.withoutEscapingSlashes]
        guard let data=try? encoder.encode(script) else{return nil}
        return SHA256.hash(data:data).map{String(format:"%02x",$0)}.joined()
    }
    static func load(_ script:Script)->FadePageMap? {
        guard let key=key(script),let data=try? Data(contentsOf:directory.appendingPathComponent(key+".json")),
              let map=try? JSONDecoder().decode(Self.self,from:data),!map.pages.isEmpty else{return nil}
        return map
    }
    func page(for block:Int)->Int {
        pages.firstIndex{rows in rows.contains{$0.block==block}}.map{$0+1} ?? 1
    }
    func render(_ script:Script,in ctx:CGContext){
        let titles=script.cover?.importedLines ?? []
        for (page,rows) in ([cover]+pages).enumerated(){
            ctx.beginPDFPage(nil);ctx.setFillColor(NSColor.white.cgColor);ctx.fill(CGRect(x:0,y:0,width:612,height:792))
            ctx.textMatrix = .identity;ctx.setFillColor(NSColor.black.cgColor)
            func draw(_ text:String,_ x:CGFloat,_ y:CGFloat,_ size:CGFloat){
                let face=NSFont(name:"Courier Screenplay",size:size) ?? NSFont(name:"Courier",size:size) ?? .monospacedSystemFont(ofSize:size,weight:.regular)
                let line=CTLineCreateWithAttributedString(NSAttributedString(string:text,attributes:[.font:face,.foregroundColor:NSColor.black,.ligature:0]))
                ctx.textPosition=CGPoint(x:x,y:792-y);CTLineDraw(line,ctx)
            }
            if page>1 {draw("\(page).",514.34-CGFloat(String(page).count)*7.224,40.62,12)}
            for line in rows{
                if let cue=line.cue{draw(cue,line.x,line.y,12);continue}
                guard let index=line.block else{continue}
                if let w=line.width,let h=line.height,script.blocks.indices.contains(index),
                   let bytes=Data(base64Encoded:script.blocks[index].text),let src=CGImageSourceCreateWithData(bytes as CFData,nil),let image=CGImageSourceCreateImageAtIndex(src,0,nil){
                    ctx.draw(image,in:CGRect(x:line.x,y:792-line.y,width:w,height:h));continue
                }
                let raw:String
                if page==0{guard titles.indices.contains(index) else{continue};raw=titles[index].text}
                else{guard script.blocks.indices.contains(index) else{continue};raw=script.blocks[index].text}
                let source=raw as NSString
                guard let start=line.start,let length=line.length,start>=0,length>=0,start<=source.length,length<=source.length-start else{continue}
                let value=source.substring(with:NSRange(location:start,length:length))
                draw((line.cap==true ? value.uppercased():value)+(line.suffix ?? ""),line.x,line.y,line.size ?? 12)
            }
            ctx.endPDFPage()
        }
    }
}

struct FadeFormat:Codable {
    struct Element:Codable {var left:CGFloat=0,right:CGFloat=0,before:CGFloat=0}
    var left:CGFloat=89.49,right:CGFloat=89.49,top:CGFloat=75.4,bottom:CGFloat=64.6
    var pitch:CGFloat=12,continued=true,splitDialogue=true
    var more="(MORE)",cont="(cont'd)"
    var elements:[String:Element]=[:]
    static var standard:Self {
        var f=Self()
        f.elements=["scene":Element(before:2),"action":Element(before:1),"character":Element(left:180,before:1),"dialogue":Element(left:93.6,right:72),"parenthetical":Element(left:144,right:144),"transition":Element(left:288,right:36,before:1)]
        return f
    }
    func columns(_ kind:String)->(left:CGFloat,right:CGFloat){
        let el=elements[kind] ?? Element()
        return (left+el.left,612-right-el.right)
    }
    func space(_ kind:String)->CGFloat{elements[kind]?.before ?? 0}
}
