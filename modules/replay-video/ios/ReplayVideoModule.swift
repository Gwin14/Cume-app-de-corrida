import AVFoundation
import CoreImage
import ExpoModulesCore
@preconcurrency import MapKit
import Photos
import UIKit

/// Everything the renderer needs. The camera path, stats and copy are computed
/// in JS (src/services/replayVideo.ts); this side only draws frames.
struct ReplaySpec: Record {
  @Field var id: String = ""
  /// "satellite" | "map"
  @Field var look: String = "satellite"
  @Field var width: Int = 1080
  @Field var height: Int = 1920
  @Field var fps: Int = 30
  /// file:// URI of the MP4 to write
  @Field var output: String = ""

  /// route as [lat, lng, lat, lng, …] and cumulative meters per point
  @Field var route: [Double] = []
  @Field var cum: [Double] = []
  /// meters along the route where photos were taken (markers)
  @Field var stops: [Double] = []
  /// [lat, lng] of the route's middle, and the camera spans used (meters across)
  @Field var center: [Double] = []
  @Field var followSpan: Double = 600
  @Field var overviewSpan: Double = 2000

  // one entry per frame
  @Field var lat: [Double] = []
  @Field var lng: [Double] = []
  @Field var heading: [Double] = []
  @Field var span: [Double] = []
  @Field var tilt: [Double] = []
  @Field var meters: [Double] = []
  @Field var photo: [Int] = []
  @Field var photoK: [Double] = []
  @Field var outro: [Double] = []
  /// three formatted values per frame: distance, time, pace
  @Field var stats: [String] = []

  // burned-in copy
  @Field var labels: [String] = []
  @Field var kicker: String = ""
  @Field var headline: String = ""
  @Field var brand: String = "cume"
  @Field var iconUri: String = ""
  @Field var photos: [String] = []
  @Field var accent: String = "#D4FF3A"
}

public class ReplayVideoModule: Module {
  private var jobs: [String: RenderJob] = [:]

  public func definition() -> ModuleDefinition {
    Name("ReplayVideo")

    Events("onProgress")

    Function("isAvailable") { () -> Bool in
      true
    }

    AsyncFunction("renderAsync") { (spec: ReplaySpec, promise: Promise) in
      self.jobs[spec.id]?.cancel()
      let id = spec.id
      let job = RenderJob(spec: spec) { [weak self] progress in
        self?.sendEvent("onProgress", ["id": id, "progress": progress])
      }
      self.jobs[id] = job
      job.run { result in
        DispatchQueue.main.async {
          if self.jobs[id] === job { self.jobs[id] = nil }
          switch result {
          case .success(let url): promise.resolve(url.absoluteString)
          case .failure(let error as RenderError): promise.reject(error.code, error.message)
          case .failure(let error): promise.reject("E_RENDER", error.localizedDescription)
          }
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("cancelAsync") { (id: String) in
      self.jobs[id]?.cancel()
      self.jobs[id] = nil
    }.runOnQueue(.main)
  }
}

struct RenderError: Error {
  let code: String
  let message: String
  static let cancelled = RenderError(code: "E_CANCELLED", message: "Cancelled")
}

/// An image placed on the Web Mercator plane.
private struct GeoImage {
  let image: CIImage
  /// CI pixel (origin bottom-left) → MKMapPoint
  let toMap: CGAffineTransform
  /// map rect it covers, for culling
  let rect: MKMapRect
}

private final class Flag {
  private let lock = NSLock()
  private var value = false
  var isSet: Bool {
    lock.lock()
    defer { lock.unlock() }
    return value
  }
  func set(_ v: Bool) {
    lock.lock()
    value = v
    lock.unlock()
  }
}

/// Renders one replay video: map imagery from MKMapSnapshotter, a tilted
/// ground plane drawn with Core Image, overlays with UIKit, written with
/// AVAssetWriter. Runs faster than real time and needs no permission.
private final class RenderJob {
  private let spec: ReplaySpec
  private let onProgress: (Double) -> Void
  private let cancelled = Flag()
  /// Metal can't be used in the background: frames wait until the app is back
  private let paused = Flag()
  private var observers: [NSObjectProtocol] = []
  private var bgTask: UIBackgroundTaskIdentifier = .invalid
  private var lastSent = -1.0

  private let W: Int
  private let H: Int
  private let ci = CIContext(options: [.cacheIntermediates: false, .workingColorSpace: CGColorSpace(name: CGColorSpace.sRGB)!])
  private let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!

  init(spec: ReplaySpec, onProgress: @escaping (Double) -> Void) {
    self.spec = spec
    self.onProgress = onProgress
    W = max(2, spec.width - spec.width % 2)
    H = max(2, spec.height - spec.height % 2)
  }

  func cancel() {
    cancelled.set(true)
  }

  /// Called on the main queue.
  func run(_ done: @escaping (Result<URL, Error>) -> Void) {
    paused.set(UIApplication.shared.applicationState == .background)
    let nc = NotificationCenter.default
    observers.append(nc.addObserver(forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: .main) { [weak self] _ in self?.paused.set(true) })
    observers.append(nc.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in self?.paused.set(false) })
    bgTask = UIApplication.shared.beginBackgroundTask(withName: "replay-video") { [weak self] in self?.endBackgroundTask() }

    Task.detached(priority: .userInitiated) {
      let result: Result<URL, Error>
      do {
        let imagery = try await self.loadImagery()
        let url = try await self.render(imagery)
        result = .success(url)
      } catch {
        result = .failure(error)
      }
      await MainActor.run {
        self.observers.forEach { NotificationCenter.default.removeObserver($0) }
        self.observers = []
        self.endBackgroundTask()
      }
      done(result)
    }
  }

  private func endBackgroundTask() {
    if bgTask != .invalid {
      UIApplication.shared.endBackgroundTask(bgTask)
      bgTask = .invalid
    }
  }

  private func report(_ p: Double) {
    let v = min(1, max(0, p))
    if v - lastSent >= 0.01 || v >= 1 {
      lastSent = v
      onProgress(v)
    }
  }

  private func checkCancelled() throws {
    if cancelled.isSet { throw RenderError.cancelled }
  }

  // MARK: - Map imagery

  private struct Imagery {
    let overview: GeoImage?
    let tiles: [GeoImage]
    /// px per meter the overview has
    let overviewDensity: Double
  }

  private var centerCoord: CLLocationCoordinate2D {
    if spec.center.count >= 2 { return CLLocationCoordinate2D(latitude: spec.center[0], longitude: spec.center[1]) }
    if spec.route.count >= 2 { return CLLocationCoordinate2D(latitude: spec.route[0], longitude: spec.route[1]) }
    return CLLocationCoordinate2D(latitude: 0, longitude: 0)
  }

  private func loadImagery() async throws -> Imagery {
    let center = centerCoord
    let mpPerMeter = MKMapPointsPerMeterAtLatitude(center.latitude)
    let c = MKMapPoint(center)

    // overview: the whole route plus the far side of the tilted plane
    let ovPx = 2048.0
    // must also cover the far side of the plane when the chase camera is closer
    // than (or as wide as) the overview, as on short routes
    let ovSideM = max(1200, max(spec.overviewSpan, spec.followSpan) * 3.6)
    let ovSide = ovSideM * mpPerMeter
    let ovRect = MKMapRect(x: c.x - ovSide / 2, y: c.y - ovSide / 2, width: ovSide, height: ovSide)
    let overviewDensity = ovPx / ovSideM

    // close-up tiles along the route, sharp enough for the chase camera
    let need = Double(W) / max(50, spec.followSpan) * 1.15
    var tileRects: [MKMapRect] = []
    if overviewDensity < need * 0.8 {
      let tilePx = 1024.0
      var tileM = tilePx / need
      let margin = spec.followSpan * 0.7
      let routePts = stride(from: 0, to: spec.route.count - 1, by: 2).map { MKMapPoint(CLLocationCoordinate2D(latitude: spec.route[$0], longitude: spec.route[$0 + 1])) }
      for _ in 0..<6 {
        let tile = tileM * mpPerMeter
        let r = margin * mpPerMeter
        var cells = Set<[Int]>()
        for p in routePts {
          let x0 = Int(floor((p.x - r) / tile)), x1 = Int(floor((p.x + r) / tile))
          let y0 = Int(floor((p.y - r) / tile)), y1 = Int(floor((p.y + r) / tile))
          for x in x0...x1 { for y in y0...y1 { cells.insert([x, y]) } }
        }
        if cells.count <= 32 {
          tileRects = cells.map { MKMapRect(x: Double($0[0]) * tile, y: Double($0[1]) * tile, width: tile, height: tile) }
          break
        }
        tileM *= sqrt(Double(cells.count) / 32) * 1.05
      }
    }

    let total = Double(1 + tileRects.count)
    var done = 0.0
    let overview = try? await snapshot(ovRect, px: ovPx)
    done += 1
    report(0.3 * done / total)
    try checkCancelled()

    var tiles: [GeoImage] = []
    var i = 0
    while i < tileRects.count {
      try checkCancelled()
      let batch = Array(tileRects[i..<min(tileRects.count, i + 4)])
      let got = await withTaskGroup(of: GeoImage?.self) { group -> [GeoImage] in
        for r in batch { group.addTask { try? await self.snapshot(r, px: 1024) } }
        var out: [GeoImage] = []
        for await g in group { if let g { out.append(g) } }
        return out
      }
      tiles.append(contentsOf: got)
      done += Double(batch.count)
      report(0.3 * done / total)
      i += 4
    }
    if overview == nil && tiles.isEmpty { throw RenderError(code: "E_MAP", message: "Map imagery unavailable") }
    return Imagery(overview: overview, tiles: tiles, overviewDensity: overviewDensity)
  }

  private func snapshot(_ rect: MKMapRect, px: Double) async throws -> GeoImage {
    let o = MKMapSnapshotter.Options()
    o.mapRect = rect
    o.size = CGSize(width: px / 2, height: px / 2)
    o.traitCollection = UITraitCollection(traitsFrom: [UITraitCollection(displayScale: 2), UITraitCollection(userInterfaceStyle: .dark)])
    if #available(iOS 17.0, *) {
      if spec.look == "map" {
        let conf = MKStandardMapConfiguration(elevationStyle: .flat, emphasisStyle: .muted)
        conf.pointOfInterestFilter = .excludingAll
        o.preferredConfiguration = conf
      } else {
        o.preferredConfiguration = MKImageryMapConfiguration(elevationStyle: .flat)
      }
    } else {
      o.mapType = spec.look == "map" ? .mutedStandard : .satellite
      o.pointOfInterestFilter = .excludingAll
    }
    let snapshotter = MKMapSnapshotter(options: o)
    let snap: MKMapSnapshotter.Snapshot = try await withCheckedThrowingContinuation { cont in
      DispatchQueue.main.async {
        snapshotter.start(with: .global(qos: .userInitiated)) { s, e in
          _ = snapshotter
          if let s { cont.resume(returning: s) } else { cont.resume(throwing: e ?? RenderError(code: "E_MAP", message: "Snapshot failed")) }
        }
      }
    }
    guard let cg = snap.image.cgImage else { throw RenderError(code: "E_MAP", message: "Snapshot without image") }
    // the snapshotter may nudge the rect: read the real mapping back
    let scale = Double(cg.width) / Double(snap.image.size.width)
    let p0 = snap.point(for: MKMapPoint(x: rect.minX, y: rect.minY).coordinate)
    let p1 = snap.point(for: MKMapPoint(x: rect.maxX, y: rect.maxY).coordinate)
    let dx = Double(p1.x - p0.x) * scale
    let mpPerPx = dx > 1 ? rect.width / dx : rect.width / Double(cg.width)
    let originX = rect.minX - Double(p0.x) * scale * mpPerPx
    let originY = rect.minY - Double(p0.y) * scale * mpPerPx
    let pxH = Double(cg.height)
    let toMap = CGAffineTransform(a: mpPerPx, b: 0, c: 0, d: -mpPerPx, tx: originX, ty: originY + mpPerPx * pxH)
    let covered = MKMapRect(x: originX, y: originY, width: Double(cg.width) * mpPerPx, height: pxH * mpPerPx)
    return GeoImage(image: CIImage(cgImage: cg), toMap: toMap, rect: covered)
  }

  // MARK: - Overlays

  private lazy var accent: UIColor = UIColor(hex: spec.accent) ?? UIColor(red: 0.83, green: 1, blue: 0.23, alpha: 1)

  private func font(_ names: [String], _ size: CGFloat, _ weight: UIFont.Weight, mono: Bool = false) -> UIFont {
    for n in names { if let f = UIFont(name: n, size: size) { return f } }
    return mono ? .monospacedDigitSystemFont(ofSize: size, weight: weight) : .systemFont(ofSize: size, weight: weight)
  }

  private func headFont(_ s: CGFloat) -> UIFont { font(["InterTight-Black", "InterTight_900Black", "InterTightBlack"], s, .black) }
  private func monoBold(_ s: CGFloat) -> UIFont { font(["GeistMono-Bold", "GeistMono_700Bold"], s, .bold, mono: true) }
  private func monoMedium(_ s: CGFloat) -> UIFont { font(["GeistMono-Medium", "GeistMono_500Medium"], s, .medium, mono: true) }

  private func loadImage(_ uri: String, maxSide: CGFloat) -> UIImage? {
    if uri.hasPrefix("file://") || uri.hasPrefix("/") {
      let url = uri.hasPrefix("/") ? URL(fileURLWithPath: uri) : URL(string: uri)
      guard let url, let data = try? Data(contentsOf: url) else { return nil }
      return UIImage(data: data)
    }
    if uri.hasPrefix("http://") || uri.hasPrefix("https://") {
      guard let url = URL(string: uri), let data = try? Data(contentsOf: url) else { return nil }
      return UIImage(data: data)
    }
    // photo library: "ph://<id>" or the bare local identifier expo-media-library returns
    var localId = uri
    if localId.hasPrefix("ph://") { localId = String(localId.dropFirst(5)) }
    let candidates = localId.contains("/") ? [localId] : [localId, "\(localId)/L0/001"]
    guard let asset = PHAsset.fetchAssets(withLocalIdentifiers: candidates, options: nil).firstObject else { return nil }
    let opts = PHImageRequestOptions()
    opts.isSynchronous = true
    opts.deliveryMode = .highQualityFormat
    opts.resizeMode = .fast
    opts.isNetworkAccessAllowed = true
    var out: UIImage?
    PHImageManager.default().requestImage(for: asset, targetSize: CGSize(width: maxSide, height: maxSide), contentMode: .aspectFit, options: opts) { img, _ in
      if let img { out = img }
    }
    return out
  }

  private lazy var iconImage: UIImage? = spec.iconUri.isEmpty ? nil : loadImage(spec.iconUri, maxSide: 512)

  private func drawIcon(_ rect: CGRect, in ctx: CGContext) {
    let path = UIBezierPath(roundedRect: rect, cornerRadius: rect.width * 0.2237)
    ctx.saveGState()
    if let icon = iconImage {
      path.addClip()
      icon.draw(in: rect)
    } else {
      accent.setFill()
      path.fill()
    }
    ctx.restoreGState()
    UIColor(white: 1, alpha: 0.16).setStroke()
    path.lineWidth = max(1, rect.width * 0.02)
    path.stroke()
  }

  private func renderer(_ size: CGSize, opaque: Bool = false) -> UIGraphicsImageRenderer {
    let f = UIGraphicsImageRendererFormat()
    f.scale = 1
    f.opaque = opaque
    f.preferredRange = .standard
    return UIGraphicsImageRenderer(size: size, format: f)
  }

  private var pad: CGFloat { CGFloat(W) * 0.075 }
  private var statsTop: CGFloat { CGFloat(H) - pad - CGFloat(W) * 0.135 }

  /// Gradients, brand row, headline and stat labels: identical in every frame.
  private func staticOverlay() -> CIImage {
    let w = CGFloat(W), h = CGFloat(H)
    let img = renderer(CGSize(width: w, height: h)).image { rc in
      let ctx = rc.cgContext
      let top = CGGradient(colorsSpace: sRGB, colors: [UIColor(white: 0, alpha: 0.78).cgColor, UIColor(white: 0, alpha: 0).cgColor] as CFArray, locations: [0, 1])!
      ctx.drawLinearGradient(top, start: .zero, end: CGPoint(x: 0, y: h * 0.36), options: [])
      let bottom = CGGradient(colorsSpace: sRGB, colors: [UIColor(white: 0, alpha: 0).cgColor, UIColor(white: 0, alpha: 0.88).cgColor] as CFArray, locations: [0, 1])!
      ctx.drawLinearGradient(bottom, start: CGPoint(x: 0, y: h * 0.64), end: CGPoint(x: 0, y: h), options: [])

      // brand row: the app icon, not a generic glyph
      let iconS = w * 0.085
      let iconRect = CGRect(x: pad, y: pad, width: iconS, height: iconS)
      drawIcon(iconRect, in: ctx)
      let brandAttr: [NSAttributedString.Key: Any] = [.font: headFont(w * 0.048), .foregroundColor: UIColor.white, .kern: -0.5]
      let brand = NSAttributedString(string: spec.brand, attributes: brandAttr)
      let bs = brand.size()
      brand.draw(at: CGPoint(x: iconRect.maxX + w * 0.022, y: iconRect.midY - bs.height / 2))

      let kickAttr: [NSAttributedString.Key: Any] = [.font: monoMedium(w * 0.026), .foregroundColor: UIColor(white: 1, alpha: 0.6), .kern: 1.5]
      let kick = NSAttributedString(string: spec.kicker, attributes: kickAttr)
      let ks = kick.size()
      let kx = max(iconRect.maxX + w * 0.022 + bs.width + w * 0.03, w - pad - ks.width)
      kick.draw(in: CGRect(x: kx, y: iconRect.midY - ks.height / 2, width: max(0, w - pad - kx), height: ks.height))

      // headline, up to two lines, shrinking to fit
      let maxW = w - pad * 2
      var size = w * 0.1
      var headRect = CGRect.zero
      var head = NSAttributedString()
      let para = NSMutableParagraphStyle()
      para.lineBreakMode = .byWordWrapping
      while size > w * 0.05 {
        para.maximumLineHeight = size * 1.04
        para.minimumLineHeight = size * 1.04
        head = NSAttributedString(string: spec.headline, attributes: [.font: headFont(size), .foregroundColor: UIColor.white, .kern: -size * 0.03, .paragraphStyle: para])
        headRect = head.boundingRect(with: CGSize(width: maxW, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin], context: nil)
        if headRect.height <= size * 1.04 * 2 + 2 { break }
        size *= 0.92
      }
      head.draw(with: CGRect(x: pad, y: iconRect.maxY + w * 0.05, width: maxW, height: ceil(headRect.height)), options: [.usesLineFragmentOrigin], context: nil)

      // stats: hairline + labels (values change per frame)
      ctx.setFillColor(UIColor(white: 1, alpha: 0.2).cgColor)
      ctx.fill(CGRect(x: pad, y: statsTop, width: w - pad * 2, height: max(1, w * 0.0015)))
      let colW = (w - pad * 2) / 3
      let labAttr: [NSAttributedString.Key: Any] = [.font: monoMedium(w * 0.026), .foregroundColor: UIColor(white: 1, alpha: 0.6), .kern: 1.2]
      for (j, l) in spec.labels.prefix(3).enumerated() {
        let s = NSAttributedString(string: l.uppercased(), attributes: labAttr)
        s.draw(in: CGRect(x: pad + colW * CGFloat(j) + (j > 0 ? w * 0.03 : 0), y: statsTop + w * 0.035, width: colW - w * 0.03, height: w * 0.04))
      }
    }
    return CIImage(cgImage: img.cgImage!)
  }

  private var statsCache: (key: String, image: CIImage)?

  /// The three ticking values, as a band placed at the bottom.
  private func statsBand(_ f: Int) -> CIImage {
    let vals = (0..<3).map { k -> String in
      let i = f * 3 + k
      return i < spec.stats.count ? spec.stats[i] : ""
    }
    let key = vals.joined(separator: "|")
    if let c = statsCache, c.key == key { return c.image }
    let w = CGFloat(W)
    let bandH = w * 0.075
    let colW = (w - pad * 2) / 3
    let img = renderer(CGSize(width: w, height: bandH)).image { _ in
      for (j, v) in vals.enumerated() {
        let maxW = colW - (j > 0 ? w * 0.03 : 0) - 4
        var size = w * 0.054
        var s = NSAttributedString()
        repeat {
          s = NSAttributedString(string: v, attributes: [.font: monoBold(size), .foregroundColor: UIColor.white, .kern: -0.5])
          size *= 0.94
        } while s.size().width > maxW && size > w * 0.025
        s.draw(at: CGPoint(x: pad + colW * CGFloat(j) + (j > 0 ? w * 0.03 : 0), y: (bandH - s.size().height) / 2))
      }
    }
    let yTop = statsTop + w * 0.085
    let out = CIImage(cgImage: img.cgImage!).transformed(by: CGAffineTransform(translationX: 0, y: CGFloat(H) - yTop - bandH))
    statsCache = (key, out)
    return out
  }

  /// End card: the app icon, big, on black.
  private func outroOverlay() -> CIImage {
    let w = CGFloat(W), h = CGFloat(H)
    let img = renderer(CGSize(width: w, height: h), opaque: true).image { rc in
      UIColor(white: 0.02, alpha: 1).setFill()
      rc.fill(CGRect(x: 0, y: 0, width: w, height: h))
      let s = w * 0.3
      let r = CGRect(x: (w - s) / 2, y: h * 0.42 - s / 2, width: s, height: s)
      let glow = CGGradient(colorsSpace: sRGB, colors: [accent.withAlphaComponent(0.22).cgColor, accent.withAlphaComponent(0).cgColor] as CFArray, locations: [0, 1])!
      rc.cgContext.drawRadialGradient(glow, startCenter: CGPoint(x: r.midX, y: r.midY), startRadius: 0, endCenter: CGPoint(x: r.midX, y: r.midY), endRadius: s * 1.4, options: [])
      drawIcon(r, in: rc.cgContext)
      let brand = NSAttributedString(string: spec.brand, attributes: [.font: headFont(w * 0.1), .foregroundColor: UIColor.white, .kern: -1.5])
      let bs = brand.size()
      brand.draw(at: CGPoint(x: (w - bs.width) / 2, y: r.maxY + w * 0.05))
    }
    return CIImage(cgImage: img.cgImage!)
  }

  /// Photos as small prints with a white border and a soft shadow.
  private func prints() -> [CIImage?] {
    let w = CGFloat(W), h = CGFloat(H)
    return spec.photos.map { uri in
      guard let photo = loadImage(uri, maxSide: 1400) else { return nil }
      let ratio = photo.size.height > 0 ? photo.size.width / photo.size.height : 0.75
      var pw = w * 0.78
      var ph = pw / ratio
      if ph > h * 0.6 {
        ph = h * 0.6
        pw = ph * ratio
      }
      let border = w * 0.016
      let shadow = w * 0.06
      let size = CGSize(width: pw + border * 2 + shadow * 2, height: ph + border * 2 + shadow * 2)
      let img = renderer(size).image { rc in
        let card = CGRect(x: shadow, y: shadow, width: pw + border * 2, height: ph + border * 2)
        rc.cgContext.setShadow(offset: CGSize(width: 0, height: w * 0.02), blur: shadow * 0.8, color: UIColor(white: 0, alpha: 0.5).cgColor)
        UIColor.white.setFill()
        UIBezierPath(roundedRect: card, cornerRadius: w * 0.04).fill()
        rc.cgContext.setShadow(offset: .zero, blur: 0, color: nil)
        let inner = card.insetBy(dx: border, dy: border)
        UIBezierPath(roundedRect: inner, cornerRadius: w * 0.03).addClip()
        photo.draw(in: inner)
      }
      return CIImage(cgImage: img.cgImage!)
    }
  }

  // MARK: - Frames

  private func render(_ imagery: Imagery) async throws -> URL {
    guard let url = URL(string: spec.output), url.isFileURL else { throw RenderError(code: "E_OUTPUT", message: "Bad output URI") }
    try? FileManager.default.removeItem(at: url)
    try? FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)

    let fps = max(1, spec.fps)
    let frames = [spec.lat.count, spec.lng.count, spec.heading.count, spec.span.count, spec.tilt.count, spec.meters.count].min() ?? 0
    guard frames > 1 else { throw RenderError(code: "E_SPEC", message: "No frames") }

    let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
    let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
      AVVideoCodecKey: AVVideoCodecType.h264,
      AVVideoWidthKey: W,
      AVVideoHeightKey: H,
      AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: 12_000_000,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoExpectedSourceFrameRateKey: fps,
        AVVideoMaxKeyFrameIntervalKey: fps * 2,
      ],
    ])
    input.expectsMediaDataInRealTime = false
    let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: W,
      kCVPixelBufferHeightKey as String: H,
      kCVPixelBufferIOSurfacePropertiesKey as String: [:] as [String: Any],
    ])
    writer.add(input)
    guard writer.startWriting() else { throw writer.error ?? RenderError(code: "E_WRITER", message: "Writer failed") }
    writer.startSession(atSourceTime: .zero)

    let overlay = staticOverlay()
    let outro = outroOverlay()
    let photoPrints = prints()
    let routeMP = stride(from: 0, to: spec.route.count - 1, by: 2).map { MKMapPoint(CLLocationCoordinate2D(latitude: spec.route[$0], longitude: spec.route[$0 + 1])) }
    let ground = GroundRenderer(width: W, height: H, accent: accent, route: routeMP, cum: spec.cum, stops: spec.stops)
    let base = CIImage(color: CIColor(red: 0.04, green: 0.04, blue: 0.045))

    func cleanup() {
      writer.cancelWriting()
      try? FileManager.default.removeItem(at: url)
    }

    for f in 0..<frames {
      while paused.isSet && !cancelled.isSet { try await Task.sleep(nanoseconds: 150_000_000) }
      if cancelled.isSet {
        cleanup()
        throw RenderError.cancelled
      }
      while !input.isReadyForMoreMediaData {
        if writer.status == .failed { break }
        try await Task.sleep(nanoseconds: 2_000_000)
      }
      if writer.status == .failed {
        cleanup()
        throw writer.error ?? RenderError(code: "E_WRITER", message: "Writer failed")
      }

      // drain each frame: CIImages, CGImages and the route bitmap are autoreleased,
      // and without this a whole video's worth piles up (GBs) before the task ends
      try autoreleasepool {
        let outroK = f < spec.outro.count ? spec.outro[f] : 0
        var frame: CIImage
        if outroK >= 0.999 {
          frame = outro
        } else {
          let cam = GroundRenderer.Camera(
            center: MKMapPoint(CLLocationCoordinate2D(latitude: spec.lat[f], longitude: spec.lng[f])),
            latitude: spec.lat[f],
            heading: spec.heading[f],
            span: spec.span[f],
            tilt: spec.tilt[f],
            meters: spec.meters[f]
          )
          frame = ground.frame(cam, imagery: imagery.overview, tiles: imagery.tiles, overviewDensity: imagery.overviewDensity, base: base)
          frame = overlay.composited(over: frame)
          frame = statsBand(f).composited(over: frame)
          let pi = f < spec.photo.count ? spec.photo[f] : -1
          let pk = f < spec.photoK.count ? spec.photoK[f] : 0
          if pi >= 0, pi < photoPrints.count, let print = photoPrints[pi], pk > 0.001 {
            frame = placePrint(print, k: pk).composited(over: frame)
          }
          if outroK > 0.001 { frame = fade(outro, outroK).composited(over: frame) }
        }

        guard let pool = adaptor.pixelBufferPool else {
          cleanup()
          throw RenderError(code: "E_WRITER", message: "No pixel buffer pool")
        }
        var pb: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pb)
        guard let buffer = pb else {
          cleanup()
          throw RenderError(code: "E_WRITER", message: "No pixel buffer")
        }
        ci.render(frame.cropped(to: CGRect(x: 0, y: 0, width: W, height: H)), to: buffer, bounds: CGRect(x: 0, y: 0, width: W, height: H), colorSpace: sRGB)
        if !adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(f), timescale: CMTimeScale(fps))) {
          cleanup()
          throw writer.error ?? RenderError(code: "E_WRITER", message: "Append failed")
        }
      }
      report(0.3 + 0.69 * Double(f + 1) / Double(frames))
      // Core Image keeps textures for images it has seen; one route bitmap per frame adds up
      if f % fps == fps - 1 { ci.clearCaches() }
    }

    input.markAsFinished()
    await withCheckedContinuation { (cont: CheckedContinuation<Void, Never>) in
      writer.finishWriting { cont.resume() }
    }
    guard writer.status == .completed else {
      try? FileManager.default.removeItem(at: url)
      throw writer.error ?? RenderError(code: "E_WRITER", message: "Could not finish the video")
    }
    report(1)
    return url
  }

  private func fade(_ img: CIImage, _ k: Double) -> CIImage {
    img.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: CGFloat(k))])
  }

  /// Gentle pop: scale 0.82 → 1 with a fade, tilted a little, centered.
  private func placePrint(_ img: CIImage, k: Double) -> CIImage {
    let e = 1 - pow(1 - k, 3)
    let s = 0.82 + 0.18 * e
    let ext = img.extent
    let t = CGAffineTransform(translationX: -ext.midX, y: -ext.midY)
      .concatenating(CGAffineTransform(scaleX: s, y: s))
      .concatenating(CGAffineTransform(rotationAngle: 2 * .pi / 180))
      .concatenating(CGAffineTransform(translationX: CGFloat(W) / 2, y: CGFloat(H) / 2))
    return fade(img.transformed(by: t), min(1, k * 1.4))
  }
}

/// Draws the map as a ground plane seen from a tilted camera.
///
/// The plane is a flat image ("plane pixels", y up) that is warped to the
/// frame with a perspective transform. For a pitch θ and a camera at distance
/// d, a plane point (x, y) lands at x·d/(d + y·sinθ), y·cosθ·d/(d + y·sinθ).
/// The plane rect is sized so its warped trapezoid always covers the frame.
private final class GroundRenderer {
  struct Camera {
    let center: MKMapPoint
    let latitude: Double
    let heading: Double
    let span: Double
    let tilt: Double
    let meters: Double
  }

  private let W: Double
  private let H: Double
  private let accent: UIColor
  private let route: [MKMapPoint]
  private let cum: [Double]
  private let stops: [Double]
  private var ctx: CGContext?
  private var ctxSize = CGSize.zero

  init(width: Int, height: Int, accent: UIColor, route: [MKMapPoint], cum: [Double], stops: [Double]) {
    W = Double(width)
    H = Double(height)
    self.accent = accent
    self.route = route
    self.cum = cum
    self.stops = stops
  }

  private func context(_ size: CGSize) -> CGContext? {
    if let ctx, ctxSize.width >= size.width, ctxSize.height >= size.height { return ctx }
    let w = Int(ceil(max(size.width, ctxSize.width) * 1.05))
    let h = Int(ceil(max(size.height, ctxSize.height) * 1.05))
    ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
    ctxSize = CGSize(width: w, height: h)
    ctx?.setLineCap(.round)
    ctx?.setLineJoin(.round)
    ctx?.interpolationQuality = .high
    return ctx
  }

  private func point(at m: Double) -> MKMapPoint? {
    guard route.count > 1, cum.count == route.count else { return route.first }
    let d = min(cum[cum.count - 1], max(0, m))
    var lo = 0, hi = cum.count - 1
    while hi - lo > 1 {
      let mid = (lo + hi) / 2
      if cum[mid] <= d { lo = mid } else { hi = mid }
    }
    let seg = cum[hi] - cum[lo]
    let f = seg > 0 ? (d - cum[lo]) / seg : 0
    return MKMapPoint(x: route[lo].x + (route[hi].x - route[lo].x) * f, y: route[lo].y + (route[hi].y - route[lo].y) * f)
  }

  func frame(_ cam: Camera, imagery overview: GeoImage?, tiles: [GeoImage], overviewDensity: Double, base: CIImage) -> CIImage {
    let th = cam.tilt * .pi / 180
    let sn = sin(th), cs = cos(th)
    let d = H * 1.8
    let half = H / 2
    let yTop = half * d / (cs * d - half * sn)
    let yBot = -half * d / (cs * d + half * sn)
    let xTop = (W / 2) * (d + yTop * sn) / d
    let xBot = xTop * d / (d + yBot * sn)
    // runner sits a little below the middle of the frame
    let yScreen = -0.1 * H
    let y0 = yScreen * d / (cs * d - yScreen * sn)
    let planeRect = CGRect(x: 0, y: 0, width: 2 * xTop, height: yTop - yBot)

    // map point → plane pixel
    let pxPerM = W / max(10, cam.span)
    let k = pxPerM / MKMapPointsPerMeterAtLatitude(cam.latitude)
    let h = cam.heading * .pi / 180
    let a = k * cos(h), b = k * sin(h), c = k * sin(h), dd = -k * cos(h)
    let toPlane = CGAffineTransform(
      a: a, b: b, c: c, d: dd,
      tx: -a * cam.center.x - c * cam.center.y + xTop,
      ty: -b * cam.center.x - dd * cam.center.y + y0 - yBot
    )

    // what part of the map is visible (for culling tiles)
    let inv = toPlane.inverted()
    let corners = [CGPoint(x: 0, y: 0), CGPoint(x: planeRect.width, y: 0), CGPoint(x: 0, y: planeRect.height), CGPoint(x: planeRect.width, y: planeRect.height)].map { $0.applying(inv) }
    let minX = corners.map(\.x).min()!, maxX = corners.map(\.x).max()!
    let minY = corners.map(\.y).min()!, maxY = corners.map(\.y).max()!
    let visible = MKMapRect(x: minX, y: minY, width: maxX - minX, height: maxY - minY)

    var plane = base.cropped(to: planeRect)
    if let overview {
      plane = overview.image.transformed(by: overview.toMap.concatenating(toPlane)).composited(over: plane)
    }
    // close-up tiles fade in as the camera gets closer than the overview can show
    let tileAlpha = min(1, max(0, (pxPerM / max(0.0001, overviewDensity) - 1.1) / 0.6))
    if tileAlpha > 0.01 {
      var layer: CIImage?
      for t in tiles where t.rect.intersects(visible) {
        let img = t.image.transformed(by: t.toMap.concatenating(toPlane))
        layer = layer.map { img.composited(over: $0) } ?? img
      }
      if var layer {
        if tileAlpha < 0.99 { layer = layer.applyingFilter("CIColorMatrix", parameters: ["inputAVector": CIVector(x: 0, y: 0, z: 0, w: CGFloat(tileAlpha))]) }
        plane = layer.composited(over: plane)
      }
    }
    if let routeImg = drawRoute(planeRect.size, toPlane: toPlane, meters: cam.meters) {
      plane = routeImg.composited(over: plane)
    }
    plane = plane.cropped(to: planeRect)

    // far side fades into the night, like haze over a horizon
    let warped = plane.applyingFilter("CIPerspectiveTransform", parameters: [
      "inputTopLeft": CIVector(x: 0, y: CGFloat(H)),
      "inputTopRight": CIVector(x: CGFloat(W), y: CGFloat(H)),
      "inputBottomLeft": CIVector(x: CGFloat(W / 2 - xBot), y: 0),
      "inputBottomRight": CIVector(x: CGFloat(W / 2 + xBot), y: 0),
    ])
    let haze = CIFilter(name: "CILinearGradient", parameters: [
      "inputPoint0": CIVector(x: 0, y: CGFloat(H)),
      "inputPoint1": CIVector(x: 0, y: CGFloat(H * 0.55)),
      "inputColor0": CIColor(red: 0.02, green: 0.02, blue: 0.025, alpha: 0.55 * sn / sin(50 * .pi / 180)),
      "inputColor1": CIColor(red: 0, green: 0, blue: 0, alpha: 0),
    ])?.outputImage?.cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
    let ground = warped.composited(over: base).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
    return haze.map { $0.composited(over: ground) } ?? ground
  }

  private func drawRoute(_ size: CGSize, toPlane: CGAffineTransform, meters: Double) -> CIImage? {
    guard route.count > 1, let ctx = context(size) else { return nil }
    ctx.clear(CGRect(origin: .zero, size: ctxSize))
    ctx.saveGState()
    ctx.clip(to: CGRect(origin: .zero, size: size))
    let lw = W * 0.0105
    let pts = route.map { CGPoint(x: $0.x, y: $0.y).applying(toPlane) }

    // split at the runner
    var cut = 0
    while cut < cum.count - 1 && cum[cut + 1] <= meters { cut += 1 }
    let head = point(at: meters).map { CGPoint(x: $0.x, y: $0.y).applying(toPlane) } ?? pts[0]

    // the way ahead: a faint trace
    let ahead = CGMutablePath()
    ahead.move(to: head)
    for p in pts[min(pts.count - 1, cut + 1)...] { ahead.addLine(to: p) }
    ctx.addPath(ahead)
    ctx.setStrokeColor(UIColor(white: 1, alpha: 0.42).cgColor)
    ctx.setLineWidth(lw * 0.55)
    ctx.strokePath()

    // the way done: lime over a dark casing
    if meters > 0 {
      let done = CGMutablePath()
      done.move(to: pts[0])
      if cut >= 1 { for p in pts[1...cut] { done.addLine(to: p) } }
      done.addLine(to: head)
      ctx.addPath(done)
      ctx.setStrokeColor(UIColor(white: 0, alpha: 0.45).cgColor)
      ctx.setLineWidth(lw * 1.9)
      ctx.strokePath()
      ctx.addPath(done)
      ctx.setStrokeColor(accent.cgColor)
      ctx.setLineWidth(lw)
      ctx.strokePath()
    }

    func dot(_ p: CGPoint, _ r: CGFloat, fill: UIColor, ring: UIColor, ringW: CGFloat) {
      ctx.setFillColor(ring.cgColor)
      ctx.fillEllipse(in: CGRect(x: p.x - r - ringW, y: p.y - r - ringW, width: (r + ringW) * 2, height: (r + ringW) * 2))
      ctx.setFillColor(fill.cgColor)
      ctx.fillEllipse(in: CGRect(x: p.x - r, y: p.y - r, width: r * 2, height: r * 2))
    }
    dot(pts[0], lw * 0.8, fill: .white, ring: accent, ringW: lw * 0.4)
    for s in stops {
      if let mp = point(at: s) {
        dot(CGPoint(x: mp.x, y: mp.y).applying(toPlane), lw * 0.75, fill: .white, ring: UIColor(white: 0, alpha: 0.5), ringW: lw * 0.25)
      }
    }
    // the runner, with a soft glow
    ctx.setFillColor(accent.withAlphaComponent(0.22).cgColor)
    ctx.fillEllipse(in: CGRect(x: head.x - lw * 3.2, y: head.y - lw * 3.2, width: lw * 6.4, height: lw * 6.4))
    dot(head, lw * 1.25, fill: accent, ring: .white, ringW: lw * 0.45)
    ctx.restoreGState()

    guard let cg = ctx.makeImage() else { return nil }
    // the bitmap is taller than needed: keep its bottom-left `size`
    return CIImage(cgImage: cg).cropped(to: CGRect(origin: .zero, size: size))
  }
}

private extension UIColor {
  convenience init?(hex: String) {
    var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    if s.hasPrefix("#") { s.removeFirst() }
    guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
    self.init(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
  }
}
