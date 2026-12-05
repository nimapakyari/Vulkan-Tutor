import AppKit

let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let mark = NSImage(contentsOfFile: CommandLine.arguments[2])!
try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)

func image(size: Int) -> Data {
    let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size,
                                  bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                  colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
    let context = NSGraphicsContext.current!.cgContext
    context.scaleBy(x: CGFloat(size) / 1024, y: CGFloat(size) / 1024)
    let tile = NSBezierPath(roundedRect: NSRect(x: 92, y: 92, width: 840, height: 840), xRadius: 209, yRadius: 209)
    tile.addClip()
    let color: (CGFloat, CGFloat, CGFloat) -> NSColor = { NSColor(srgbRed: $0, green: $1, blue: $2, alpha: 1) }
    let gradient = NSGradient(starting: color(0.28, 0.35, 0.48), ending: color(0.09, 0.13, 0.20))!
    gradient.draw(in: tile, angle: -55)
    let depth = NSGradient(starting: color(0.37, 0.52, 0.71), ending: .clear)!
    depth.draw(fromCenter: NSPoint(x: 324, y: 852), radius: 0, toCenter: NSPoint(x: 324, y: 852), radius: 700)
    context.interpolationQuality = .high
    mark.draw(in: NSRect(x: 130, y: 130, width: 764, height: 764))
    context.setStrokeColor(NSColor.white.withAlphaComponent(0.22).cgColor)
    context.setLineWidth(3)
    tile.stroke()
    NSGraphicsContext.restoreGraphicsState()
    return bitmap.representation(using: .png, properties: [:])!
}

for size in [16, 32, 128, 256, 512] {
    try image(size: size).write(to: output.appendingPathComponent("icon_\(size)x\(size).png"))
    try image(size: size * 2).write(to: output.appendingPathComponent("icon_\(size)x\(size)@2x.png"))
}
