import AppKit
let dir = URL(fileURLWithPath:CommandLine.arguments[1])
for size in [16,32,128,256,512] {
  for scale in [1,2] {
    let pixels = size*scale
    let rep = NSBitmapImageRep(bitmapDataPlanes:nil,pixelsWide:pixels,pixelsHigh:pixels,bitsPerSample:8,samplesPerPixel:4,hasAlpha:true,isPlanar:false,colorSpaceName:.deviceRGB,bytesPerRow:0,bitsPerPixel:0)!
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
    let context=NSGraphicsContext.current!.cgContext
    context.scaleBy(x:CGFloat(pixels)/1024,y:CGFloat(pixels)/1024)
    let rect=NSBezierPath(roundedRect:NSRect(x:100,y:100,width:824,height:824),xRadius:191,yRadius:191)
    NSGradient(starting:NSColor(calibratedRed:0.06,green:0.27,blue:0.82,alpha:1),ending:NSColor(calibratedRed:0.2,green:0.76,blue:1,alpha:1))!.draw(in:rect,angle:75)
    NSColor.white.withAlphaComponent(0.45).setStroke()
    rect.lineWidth=6
    rect.stroke()
    for index in 0...2 {
      let y=CGFloat(350+index*154)
      let path=NSBezierPath()
      path.move(to:NSPoint(x:512,y:y+148))
      path.line(to:NSPoint(x:800,y:y))
      path.line(to:NSPoint(x:512,y:y-148))
      path.line(to:NSPoint(x:224,y:y))
      path.close()
      path.lineJoinStyle = .round
      path.lineWidth=26
      NSColor.white.withAlphaComponent(0.55+0.2*CGFloat(index)).setStroke()
      path.stroke()
      NSGradient(starting:NSColor.white.withAlphaComponent(0.62),ending:NSColor.white.withAlphaComponent(0.19))!.draw(in:path,angle:80)
    }
    let name="icon_\(size)x\(size)"+(scale==2 ? "@2x":"")+".png"
    try rep.representation(using:.png,properties:[:])!.write(to:dir.appendingPathComponent(name))
  }
}
