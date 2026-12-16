import AppKit
import Metal

// The studio artwork is rendered once per backing size. Manuscript editing never starts a GPU loop.
final class StudioOptics {
    private let device: MTLDevice
    private let pipeline: MTLComputePipelineState
    private let queue: MTLCommandQueue
    private var cached: (Int, Int, NSImage)?
    private(set) static var verifiedDevice: String?

    init?() {
        guard let device = MTLCreateSystemDefaultDevice(),
              let queue = device.makeCommandQueue(),
              let source = Bundle.main.url(forResource:"StudioOptics",withExtension:"metal"),
              let code = try? String(contentsOf:source,encoding:.utf8),
              let library = try? device.makeLibrary(source:code,options:nil),
              let function = library.makeFunction(name:"studioOptic"),
              let pipeline = try? device.makeComputePipelineState(function:function) else { return nil }
        self.device=device;self.queue=queue;self.pipeline=pipeline
    }
    func image(size:NSSize,scale:CGFloat)->NSImage? {
        let w=max(1,Int(size.width*scale)), h=max(1,Int(size.height*scale))
        if let (cw,ch,image)=cached,cw==w,ch==h{return image}
        let descriptor=MTLTextureDescriptor.texture2DDescriptor(pixelFormat:.rgba8Unorm,width:w,height:h,mipmapped:false)
        descriptor.usage = .shaderWrite;descriptor.storageMode = .shared
        guard let texture=device.makeTexture(descriptor:descriptor),let command=queue.makeCommandBuffer(),
              let encoder=command.makeComputeCommandEncoder() else{return nil}
        encoder.setComputePipelineState(pipeline);encoder.setTexture(texture,index:0)
        let width=pipeline.threadExecutionWidth,height=min(8,pipeline.maxTotalThreadsPerThreadgroup/width)
        encoder.dispatchThreads(MTLSize(width:w,height:h,depth:1),threadsPerThreadgroup:MTLSize(width:width,height:height,depth:1))
        encoder.endEncoding();command.commit();command.waitUntilCompleted()
        guard command.status == .completed else{return nil}
        var bytes=Data(count:w*h*4)
        bytes.withUnsafeMutableBytes{texture.getBytes($0.baseAddress!,bytesPerRow:w*4,from:MTLRegionMake2D(0,0,w,h),mipmapLevel:0)}
        guard let provider=CGDataProvider(data:bytes as CFData),let cg=CGImage(width:w,height:h,bitsPerComponent:8,bitsPerPixel:32,bytesPerRow:w*4,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.noneSkipLast.rawValue),provider:provider,decode:nil,shouldInterpolate:true,intent:.defaultIntent) else{return nil}
        let image=NSImage(cgImage:cg,size:size)
        cached=(w,h,image);Self.verifiedDevice=device.name
        return image
    }
}
