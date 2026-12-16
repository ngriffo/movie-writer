import AppKit
import CoreText
import PDFKit
import ImageIO

enum ScreenplayMeasure {
    static func capitals(_ kind:String)->Bool {kind=="scene" || kind=="character" || kind=="transition"}
    static func columns(_ kind:String)->(left:CGFloat,right:CGFloat){
        switch kind{
        case "character":return (252,504)
        case "dialogue":return (168,432)
        case "parenthetical":return (198,414)
        default:return (108,540)
        }
    }
    static func pitch(_ font:NSFont)->CGFloat {
        if font.fontName.hasPrefix("Courier"){return font.pointSize*1.08}
        return max(font.pointSize*1.08,font.ascender-font.descender)
    }
}
enum ScreenplayPrint {
    static func makePDF(_ script:Script)throws->Data {
        let data=NSMutableData()
        var page=CGRect(x:0,y:0,width:612,height:792)
        guard let consumer=CGDataConsumer(data:data as CFMutableData),
              let ctx=CGContext(consumer:consumer,mediaBox:&page,[kCGPDFContextTitle:script.title,kCGPDFContextAuthor:script.author] as CFDictionary) else {throw CocoaError(.fileWriteUnknown)}
        if let map=FadePageMap.load(script){map.render(script,in:ctx)}else{_=layout(script,context:ctx)}
        ctx.closePDF()
        return data as Data
    }
    static func bodyPageCount(_ script:Script)->Int {FadePageMap.load(script)?.pages.count ?? layout(script,context:nil)}
    private static func layout(_ script:Script,context ctx:CGContext?)->Int {
        let page=CGRect(x:0,y:0,width:612,height:792)
        let style=script.style ?? ManuscriptStyle()
        let paper=style.paperColor.usingColorSpace(.sRGB) ?? .white
        let ink:NSColor=(paper.redComponent*0.21+paper.greenComponent*0.72+paper.blueComponent*0.07)<0.45 ? .white:.black
        let size=12*min(2,max(0.6,style.textScale))
        let body=NSFont(name:style.fontName,size:size) ?? .monospacedSystemFont(ofSize:size,weight:.regular)
        let lead=max(12,ceil(body.ascender-body.descender))
        func newPage(){
            guard let ctx else{return};ctx.beginPDFPage(nil);ctx.setFillColor(paper.cgColor);ctx.fill(page);ctx.textMatrix = .identity
        }
        func lines(_ string:String,_ face:NSFont,_ width:CGFloat)->[CTLine]{
            var result=[CTLine]()
            for raw in string.components(separatedBy:"\n"){
                let a=NSAttributedString(string:raw,attributes:[.font:face,.foregroundColor:ink])
                if a.length == 0{result.append(CTLineCreateWithAttributedString(a));continue}
                let setter=CTTypesetterCreateWithAttributedString(a)
                var pos=0
                while pos<a.length{
                    let len=CTTypesetterSuggestLineBreak(setter,pos,Double(width))
                    let n=len>0 ? len:(raw as NSString).rangeOfComposedCharacterSequence(at:pos).length
                    result.append(CTTypesetterCreateLine(setter,CFRange(location:pos,length:n)));pos+=n
                }
            }
            return result
        }
        func draw(_ line:CTLine,x:CGFloat,y:CGFloat,width:CGFloat,align:CGFloat=0){
            guard let ctx else{return};ctx.textPosition=CGPoint(x:x+CGFloat(CTLineGetPenOffsetForFlush(line,align,Double(width))),y:y)
            CTLineDraw(line,ctx)
        }
        let small=NSFont(name:style.fontName,size:12) ?? .monospacedSystemFont(ofSize:12,weight:.regular)
        if let ctx, let imported=script.cover?.importedLines {
            newPage()
            var top:CGFloat=720
            for paragraph in imported {
                let alignment:CGFloat
                switch paragraph.alignment.lowercased() {
                case "right": alignment=1
                case "center", "centre": alignment=0.5
                default: alignment=0
                }
                let text=paragraph.text.replacingOccurrences(of:"\r\n",with:"\n").replacingOccurrences(of:"\r",with:"\n")
                let points=CGFloat(paragraph.pointSize ?? 12)
                let lineHeight=points.isFinite ? max(4,min(144,points)) : 12
                let face=NSFont(name:paragraph.fontName ?? style.fontName,size:lineHeight)
                    ?? NSFontManager.shared.convert(small,toSize:lineHeight)
                for line in lines(text,face,468){
                    if top-lineHeight<54 {
                        ctx.endPDFPage();newPage();top=720
                    }
                    draw(line,x:72,y:top-face.ascender,width:468,align:alignment)
                    top-=lineHeight
                }
            }
            ctx.endPDFPage()
        } else if let ctx {
            newPage()
            var coverY:CGFloat=514
            func coverText(_ value:String,font:NSFont,center:Bool=true){
                guard !value.isEmpty else{return}
                let step=ceil(font.ascender-font.descender)+3
                for line in lines(value,font,444){
                    draw(line,x:84,y:coverY,width:444,align:center ? 0.5:0);coverY-=step
                }
                coverY-=9
            }
            let coverFont=NSFont(name:style.titleFontName ?? "Baskerville",size:31) ?? .systemFont(ofSize:31)
            coverText(script.title,font:coverFont)
            coverText(script.cover?.credit ?? (script.author.isEmpty ? "":"Written by"),font:small)
            coverText(script.author,font:small)
            coverText(script.cover?.source ?? "",font:small)
            func lowerCover(_ value:String,x:CGFloat,width:CGFloat,alignment:CGFloat){
                guard !value.isEmpty else{return}
                let rows=lines(value,small,width),step=ceil(small.ascender-small.descender+3)
                for (i,line) in rows.enumerated(){
                    draw(line,x:x,y:72+CGFloat(rows.count-1-i)*step,width:width,align:alignment)
                }
            }
            lowerCover(script.cover?.contact ?? "",x:72,width:270,alignment:0)
            lowerCover(script.cover?.date ?? "",x:360,width:180,alignment:1)
            ctx.endPDFPage()
        }
        let source=script.fadeFormat
        let pageTop:CGFloat=792-(source?.top ?? 72),pageBottom:CGFloat=source?.bottom ?? 72
        var number=0,y=pageTop,speaker="",lastCue=""
        func cue(_ value:String,_ x:CGFloat,_ face:NSFont){
            if let line=lines(value,face,432).first{draw(line,x:x,y:y-face.ascender,width:432)}
        }
        func bodyPage(){
            if number>0{ctx?.endPDFPage()}
            newPage();number+=1;y=pageTop
            if ctx != nil,number>1,let num=lines("\(number).",small,100).first{draw(num,x:440,y:752,width:100,align:1)}
        }
        bodyPage()
        for (index,b) in script.blocks.enumerated(){
            let kind=b.type
            if kind=="image"{
                guard let bytes=Data(base64Encoded:b.text),let src=CGImageSourceCreateWithData(bytes as CFData,nil),
                      let metadata=CGImageSourceCopyPropertiesAtIndex(src,0,nil) as? [CFString:Any],
                      let pixelsWide=metadata[kCGImagePropertyPixelWidth] as? CGFloat,
                      let pixelsHigh=metadata[kCGImagePropertyPixelHeight] as? CGFloat,
                      pixelsWide>0,pixelsHigh>0 else{continue}
                let rotated=(5...8).contains(metadata[kCGImagePropertyOrientation] as? Int ?? 1)
                let aspect=rotated ? pixelsHigh/pixelsWide : pixelsWide/pixelsHigh
                let scale=CGFloat(min(1,max(0.1,b.pictureScale ?? 1)))
                let width=min(432,500*aspect)*scale,h=width/aspect
                if y-h<pageBottom{bodyPage()}
                let dx=b.pictureAlignment=="right" ? 432-width : b.pictureAlignment=="center" ? (432-width)/2:0
                if let ctx,let img=CGImageSourceCreateThumbnailAtIndex(src,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:2000] as CFDictionary){
                    ctx.draw(img,in:CGRect(x:108+dx,y:y-h,width:width,height:h))
                }
                y-=h+lead;continue
            }
            let inDialogue=kind=="dialogue" || kind=="parenthetical"
            var font=NSFont(name:b.fontOverride ?? (inDialogue ? style.dialogueFontName ?? style.fontName:style.fontName),size:size) ?? body
            if kind=="scene" && source==nil{font=NSFont(descriptor:font.fontDescriptor.withSymbolicTraits(.bold),size:size) ?? font}
            let (left,right)=source?.columns(kind) ?? ScreenplayMeasure.columns(kind)
            var displayed=ScreenplayMeasure.capitals(kind) ? b.text.unicodeScalars.map{scalar in
                (97...122).contains(scalar.value) ? String(UnicodeScalar(scalar.value-32)!):String(scalar)
            }.joined():b.text
            if kind=="scene"{lastCue=""}
            if kind=="character"{
                speaker=displayed
                if let source,source.continued,speaker==lastCue && !speaker.isEmpty{displayed+=" "+source.cont}
                lastCue=speaker
            }
            let wrapped=lines(displayed,font,max(12,right-left))
            let step=source.map{$0.pitch*CGFloat(style.textScale)} ?? ScreenplayMeasure.pitch(font)
            let previous=index>0 ? script.blocks[index-1].type:""
            let gap:CGFloat=source.map{y>=pageTop ? 0:$0.space(kind)*step} ?? ((y>=pageTop || (inDialogue && ["parenthetical","character","dialogue"].contains(previous))) ? 0:(kind=="scene" ? size*1.5:size))
            var keep=1
            if kind=="scene" || kind=="character"{
                keep=min(4,wrapped.count)+1
                if index+1<script.blocks.count && script.blocks[index+1].type=="parenthetical"{keep+=1}
            } else if kind=="parenthetical"{keep=min(3,wrapped.count)+1}
            if y-gap-CGFloat(keep)*step<pageBottom{bodyPage()}else{y-=gap}
            for (lineIndex,line) in wrapped.enumerated(){
                if let source,source.splitDialogue,kind=="dialogue",lineIndex>0,!speaker.isEmpty,
                   lineIndex<wrapped.count-1,y-2*step<pageBottom{
                    cue(source.more,source.columns("character").left,font);bodyPage()
                    cue(speaker+" "+source.cont,source.columns("character").left,font);y-=step
                }
                if y-step<pageBottom{bodyPage()}
                draw(line,x:left,y:y-font.ascender,width:right-left,align:kind=="transition" ? 1:0);y-=step
            }
        }
        ctx?.endPDFPage();return number
    }
    static func pdf(_ script:Script,to url:URL)throws{try makePDF(script).write(to:url,options:.atomic)}
    static func printScript(_ script:Script){
        do{
            let data=try makePDF(script)
            guard let document=PDFDocument(data:data),let op=document.printOperation(for:.shared,scalingMode:.pageScaleDownToFit,autoRotate:true) else{throw CocoaError(.fileReadCorruptFile)}
            op.jobTitle=script.title;op.run()
        }catch{NSApp.presentError(error)}
    }
}
